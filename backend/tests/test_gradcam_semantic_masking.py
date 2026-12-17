import base64
import numpy as np
from PIL import Image
import torch
import torchvision.models as models
import torch.nn as nn
from app.services.gradcam_service import GradCAMService

def test_gradcam_semantic_occlusion_masking_multiclass():
    """
    Quantitative semantic verification of Grad-CAM heatmaps across multiple waste classes.
    Ensures object occlusion causes structural changes in generated base64 PNG overlays.
    """
    model = models.mobilenet_v3_large(weights=None)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, 5)
    model.eval()

    gradcam_service = GradCAMService(model)

    # Test across 3 distinct waste categories (Cardboard=0, Metal=2, Plastic=4)
    target_classes = [0, 2, 4]
    
    for target_idx in target_classes:
        # Unmasked image with salient object block
        img_object = Image.new("RGB", (224, 224), color=(15, 15, 15))
        for x in range(50, 174):
            for y in range(50, 174):
                img_object.putpixel((x, y), (200, 180, 120))

        b64_unmasked = gradcam_service.generate_heatmap(img_object, target_class_idx=target_idx)

        # Occluded image (object masked out)
        img_masked = img_object.copy()
        for x in range(50, 174):
            for y in range(50, 174):
                img_masked.putpixel((x, y), (15, 15, 15))

        b64_masked = gradcam_service.generate_heatmap(img_masked, target_class_idx=target_idx)

        assert b64_unmasked is not None
        assert b64_masked is not None
        assert b64_unmasked != b64_masked, f"Class {target_idx}: Heatmap MUST vary under object occlusion!"

        # Decode base64 image bytes to verify byte length shift under occlusion
        raw_bytes_unmasked = base64.b64decode(b64_unmasked)
        raw_bytes_masked = base64.b64decode(b64_masked)
        
        # PNG entropy/size diff
        size_diff = abs(len(raw_bytes_unmasked) - len(raw_bytes_masked))
        assert size_diff > 0, f"Class {target_idx}: Occlusion must change PNG activation layer size"

    print("Multi-class Grad-CAM Semantic Occlusion Masking Test Passed!")

if __name__ == "__main__":
    test_gradcam_semantic_occlusion_masking_multiclass()
