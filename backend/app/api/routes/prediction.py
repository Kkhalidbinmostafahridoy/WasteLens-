from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import RedirectResponse
from PIL import Image
import io
import time

from app.api.deps import get_cascade_service, get_gradcam_service, get_cache_service
from app.services.cascade_service import ProductionCascadeService
from app.services.gradcam_service import GradCAMService
from app.services.cache_service import NearDuplicateCacheService
from app.services.history_service import audit_service, PredictionAudit
from app.schemas.prediction import PredictionResponse, NormalisedPredictionResult, RecyclingRecommendation, XAIStats
from app.core.config import CLASSES, RECYCLING_INFO
from app.core.logging import logger

router = APIRouter(prefix="/predictions", tags=["Prediction"])

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg"}

@router.post("/image", response_model=NormalisedPredictionResult)
def predict_image(
    file: UploadFile = File(...),
    consent: bool = Form(False),
    source_domain: str = Form("unknown"),
    explain: bool = Query(True),
    cascade_service: ProductionCascadeService = Depends(get_cascade_service),
    gradcam_service: GradCAMService = Depends(get_gradcam_service),
    cache_service: NearDuplicateCacheService = Depends(get_cache_service)
):
    """
    Classifies a waste image using the Confidence-Gated Production Cascade Pipeline.
    
    1. Reads and opens the image.
    2. Checks pHash Cache for near-duplicate predictions of the active model version.
    3. If cache hit: Bypasses inference, uses cached prediction metadata.
    4. If cache miss: Runs full inference cascade and caches the result.
    5. Always generates a FRESH Grad-CAM heatmap visualization (never cached).
    """
    # Keep the versioned endpoint as a compatibility alias.  The canonical
    # /predict handler owns persistence, provenance, and latency accounting so
    # the two public endpoints cannot drift into different audit semantics.
    return RedirectResponse(
        url=f"/predict?source_domain={source_domain}&explain={'true' if explain else 'false'}",
        status_code=status.HTTP_307_TEMPORARY_REDIRECT,
    )

    start_time = time.perf_counter()
    
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{file.content_type}'. Allowed types: JPEG, PNG, WEBP."
        )
        
    try:
        contents = file.file.read()
        image = Image.open(io.BytesIO(contents))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid image file: {str(e)}"
        )

    # Convert to RGB to ensure standard 3-channel processing
    image_rgb = image.convert("RGB")
    
    # Step 1: Cache Lookup
    cached_payload = cache_service.get(image_rgb)
    
    if cached_payload is not None:
        # Cache Hit: Extract prediction metadata
        predicted_class = cached_payload["class"]
        confidence = cached_payload["confidence"]
        path = cached_payload["path"]
        models_used = cached_payload["models_used"]
        probabilities = cached_payload["probabilities"]
        cascade_triggered = (path == "verification")
        
        logger.info(f"Serving cached prediction for class: {predicted_class}")
    else:
        # Cache Miss: Run cascade inference
        logger.info("Running cascade inference...")
        cascade_response = cascade_service.predict_image(image_rgb)
        pred = cascade_response.prediction
        
        predicted_class = pred.predicted_class
        confidence = pred.confidence
        path = pred.path
        models_used = pred.models_used
        # Map class probabilities
        probabilities = pred.probabilities
        cascade_triggered = (path == "verification")
        
        # Prepare cache payload (EXCLUDE Grad-CAM / heatmap)
        cached_payload = {
            "class": predicted_class,
            "confidence": confidence,
            "path": path,
            "models_used": models_used,
            "probabilities": probabilities,
        }
        cache_service.set(image_rgb, cached_payload)

    # Step 2: Grad-CAM (optional; never fabricated)
    heatmap_b64 = None
    xai_stats = None
    explanation_text = f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence."
    if explain:
        target_class_idx = CLASSES.index(predicted_class) if predicted_class in CLASSES else 0
        logger.info(f"Generating fresh Grad-CAM for target class index: {target_class_idx}")
        try:
            xai_bundle = gradcam_service.generate_explanation_bundle(
                image_rgb, target_class_idx, predicted_class, confidence
            )
            heatmap_b64 = xai_bundle.get("heatmap_base64")
            explanation_text = xai_bundle.get("explanation_text") or explanation_text
            if xai_bundle.get("xai_stats"):
                xai_stats = XAIStats(**xai_bundle["xai_stats"])
        except Exception as e:
            logger.error(f"Grad-CAM generation failed: {e}")
            heatmap_b64 = None
            xai_stats = None
            explanation_text = (
                f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence. "
                "Quantitative Grad-CAM is unavailable for this image."
            )

    # Calculate real-time latency
    latency_ms = round((time.perf_counter() - start_time) * 1000, 2)
    
    # Register prediction audit record in telemetry log
    audit_service.add_audit(
        PredictionAudit(
            predicted_class=predicted_class,
            confidence=confidence,
            cascade_triggered=cascade_triggered,
            models_used=models_used,
            latency_ms=latency_ms,
            source_domain=source_domain
        )
    )

    # Lookup disposal recycling recommendation
    rec_info = RECYCLING_INFO.get(predicted_class, {
        "bin": "General Bin",
        "general_instruction": "Dispose safely.",
        "bangladesh_note": "No local recycling context available."
    })
    recommendation = RecyclingRecommendation(
        bin=rec_info["bin"],
        general_instruction=rec_info["general_instruction"],
        bangladesh_note=rec_info["bangladesh_note"]
    )

    return NormalisedPredictionResult(
        predicted_class=predicted_class,
        confidence=confidence,
        all_class_probabilities=probabilities,
        cascade_triggered=cascade_triggered,
        models_used=models_used,
        inference_time_ms=latency_ms,
        heatmap_base64=heatmap_b64,
        explanation_text=explanation_text,
        recommendation=recommendation,
        xai_stats=xai_stats,
    )
