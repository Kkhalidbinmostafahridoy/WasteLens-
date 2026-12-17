import torch
import torch.nn as nn
import concurrent.futures
import time
from typing import Dict, Any, List, Optional
from PIL import Image

from app.core.config import (
    CLASSES,
    settings,
    UNCERTAINTY_THRESHOLD,
)
from app.ml.preprocessing import preprocess_image
from app.ml.ensemble import compute_weighted_ensemble
from app.services.inference_service import InferenceService
from app.schemas.prediction import (
    PredictionResponse,
    PredictionDetail,
    ExplanationDetail,
)

class ProductionCascadeService:
    """
    Confidence-Gated Production Cascade Service for EcoVision AI.
    
    Path selection logic (Locked 3-Tier Policy):
    1. Preprocess input image to tensor [1, 3, 224, 224].
    2. Run MobileNetV3-Large.
    3. If MobileNet confidence >= self.threshold (default 0.90):
       - FAST PATH: Return MobileNet prediction immediately.
       - DenseNet121 and ResNet50 are NOT executed.
    4. If MobileNet confidence < self.threshold (default 0.90):
       - VERIFICATION PATH: Run DenseNet121 and ResNet50 concurrently.
       - Combine the three temperature-adjusted probability vectors using configured weights.
    5. If the final ensemble confidence < UNCERTAINTY_THRESHOLD (0.65):
       - UNCERTAIN PATH: Return a low-confidence warning without forcing a class.
    """
    
    def __init__(
        self,
        mobilenet_model: nn.Module,
        densenet_model: nn.Module,
        resnet_model: nn.Module,
        threshold: Optional[float] = None,
    ):
        self.mobile_service = InferenceService(
            mobilenet_model, "MobileNetV3-Large", settings.MOBILENET_TEMPERATURE
        )
        self.dense_service = InferenceService(
            densenet_model, "DenseNet121", settings.DENSENET_TEMPERATURE
        )
        self.resnet_service = InferenceService(
            resnet_model, "ResNet50", settings.RESNET_TEMPERATURE
        )
        self.threshold = threshold if threshold is not None else settings.CONFIDENCE_THRESHOLD

    def predict_image(self, image: Image.Image) -> PredictionResponse:
        # Step 1: Preprocess image
        preprocess_started = time.perf_counter()
        tensor = preprocess_image(image)
        preprocessing_time_ms = (time.perf_counter() - preprocess_started) * 1000
        
        # Step 2: Primary MobileNetV3-Large inference
        inference_started = time.perf_counter()
        mobile_result = self.mobile_service.predict(tensor)
        
        # Step 3: Confidence Gate — Locked 3-Tier Threshold Policy
        if mobile_result.confidence >= self.threshold:
            # FAST PATH
            prob_dict = {CLASSES[i]: float(mobile_result.probabilities[i]) for i in range(len(CLASSES))}
            
            prediction_detail = PredictionDetail(
                predicted_class=mobile_result.predicted_class,
                confidence=round(mobile_result.confidence, 4),
                path="fast",
                models_used=["MobileNetV3-Large"],
                probabilities=prob_dict,
                preprocessing_time_ms=round(preprocessing_time_ms, 2),
                model_inference_time_ms=round((time.perf_counter() - inference_started) * 1000, 2),
            )
            
            return PredictionResponse(
                success=True,
                prediction=prediction_detail,
                explanation=ExplanationDetail(available=False, type=None),
            )
        
        # Step 4: VERIFICATION PATH (confidence < 0.90) — Run DenseNet121 and ResNet50 in parallel threads
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            future_dense = executor.submit(self.dense_service.predict, tensor)
            future_resnet = executor.submit(self.resnet_service.predict, tensor)
            
            dense_result = future_dense.result()
            resnet_result = future_resnet.result()
        
        # Disagreement Check: if DenseNet and ResNet disagree, flag it in path
        disagreement = dense_result.predicted_class != resnet_result.predicted_class
        
        # Compute weighted ensemble over full 5-class probability vectors
        final_class, final_conf, final_prob_list, prob_dict = compute_weighted_ensemble(
            mobile_probs=mobile_result.probabilities,
            dense_probs=dense_result.probabilities,
            resnet_probs=resnet_result.probabilities,
            mobile_w=settings.MOBILE_WEIGHT,
            dense_w=settings.DENSENET_WEIGHT,
            resnet_w=settings.RESNET_WEIGHT,
        )
        
        # If combined ensemble confidence is still below UNCERTAINTY_THRESHOLD (0.65), mark as Uncertain
        is_uncertain = final_conf < UNCERTAINTY_THRESHOLD
        if is_uncertain:
            path = "uncertain"
            predicted_class_out = "Uncertain"
        elif disagreement:
            path = "verification-disagreement"
            predicted_class_out = final_class
        else:
            path = "verification"
            predicted_class_out = final_class
        
        prediction_detail = PredictionDetail(
            predicted_class=predicted_class_out,
            confidence=round(final_conf, 4),
            path=path,
            models_used=["MobileNetV3-Large", "DenseNet121", "ResNet50"],
            probabilities=prob_dict,
            preprocessing_time_ms=round(preprocessing_time_ms, 2),
            model_inference_time_ms=round((time.perf_counter() - inference_started) * 1000, 2),
        )
        
        return PredictionResponse(
            success=True,
            prediction=prediction_detail,
            explanation=ExplanationDetail(available=False, type=None),
        )
