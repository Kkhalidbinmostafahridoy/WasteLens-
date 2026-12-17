import torch
import torch.nn as nn
from typing import Dict, Any, List, Tuple
from app.core.config import CLASSES
from app.schemas.prediction import ModelInferenceResult

class InferenceService:
    def __init__(self, model: nn.Module, model_name: str, temperature: float = 1.0):
        if temperature <= 0:
            raise ValueError("temperature must be greater than zero")
        self.model = model
        self.model_name = model_name
        self.temperature = float(temperature)
        self.device = next(model.parameters()).device

    @torch.inference_mode()
    def predict(self, image_tensor: torch.Tensor) -> ModelInferenceResult:
        """
        Runs single model forward pass with Softmax normalization.
        Returns predicted class, highest confidence, and full probability vector.
        """
        image_tensor = image_tensor.to(self.device)
        logits = self.model(image_tensor)
        # Only apply checkpoint-specific validation-fitted T when configured.
        scaled_logits = logits / self.temperature
        probabilities = torch.softmax(scaled_logits, dim=1).squeeze(0)
        
        prob_list = probabilities.tolist()
        best_idx = int(torch.argmax(probabilities).item())
        
        predicted_class = CLASSES[best_idx]
        confidence = float(prob_list[best_idx])
        
        return ModelInferenceResult(
            model_name=self.model_name,
            predicted_class=predicted_class,
            confidence=confidence,
            probabilities=prob_list
        )
