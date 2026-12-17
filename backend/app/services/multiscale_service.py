from typing import Dict, Any, List
import io
import base64
from PIL import Image
import numpy as np

class MultiScaleService:
    """
    Multi-Scale Scale-Invariance & Crop Analysis Service for EcoVision AI.
    Evaluates model prediction consistency across discrete scale zoom factors (0.5x, 1.0x, 2.0x, 4.0x).
    """

    @staticmethod
    def generate_multiscale_crops(image: Image.Image, zoom_levels: List[float] = [0.5, 1.0, 2.0, 4.0]) -> Dict[float, Image.Image]:
        """
        Generates scaled crops/pads of an input PIL Image.
        - zoom < 1.0 : pads/shrinks image to reveal wide background context (zoom out)
        - zoom = 1.0 : original image
        - zoom > 1.0 : center crops progressively closer details (zoom in)
        """
        w, h = image.size
        crops = {}
        
        for z in zoom_levels:
            if z <= 1.0:
                new_w, new_h = max(1, int(w * z)), max(1, int(h * z))
                resized = image.resize((new_w, new_h), Image.BILINEAR)
                canvas = Image.new("RGB", (w, h), (255, 255, 255))
                offset_x = (w - new_w) // 2
                offset_y = (h - new_h) // 2
                canvas.paste(resized, (offset_x, offset_y))
                crops[z] = canvas
            else:
                crop_w = max(1, int(w / z))
                crop_h = max(1, int(h / z))
                left = (w - crop_w) // 2
                top = (h - crop_h) // 2
                cropped = image.crop((left, top, left + crop_w, top + crop_h))
                crops[z] = cropped.resize((w, h), Image.BILINEAR)
                
        return crops

    @staticmethod
    def analyze_scale_consistency(predictions_by_zoom: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
        """
        Evaluates scale invariance across zoom levels.
        If predictions remain identical across scales, the model is scale-invariant for this sample.
        """
        classes = [res["predicted_class"] for res in predictions_by_zoom.values()]
        unique_classes = set(classes)
        is_consistent = len(unique_classes) == 1

        if is_consistent:
            interpretation = "Model prediction is scale-invariant across all tested zoom levels (0.5x to 4.0x)."
        else:
            interpretation = (
                f"Model prediction changes across scales ({' -> '.join(classes)}). "
                "This indicates the model relies partly on scale-dependent local texture cues."
            )

        return {
            "is_scale_invariant": is_consistent,
            "unique_predictions_count": len(unique_classes),
            "dominant_class": max(set(classes), key=classes.count),
            "interpretation": interpretation
        }

multiscale_service = MultiScaleService()
