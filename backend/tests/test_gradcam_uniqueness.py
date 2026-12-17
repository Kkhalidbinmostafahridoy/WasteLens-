from PIL import Image
import torch
import torchvision.models as models
import torch.nn as nn
from app.services.gradcam_service import GradCAMService

def test_gradcam_uniqueness():
    # Load mobile net architecture and service
    model = models.mobilenet_v3_large(weights=None)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, 5)
    model.eval()

    gradcam_service = GradCAMService(model)

    # Image 1: Red image
    img_red = Image.new("RGB", (224, 224), color=(255, 0, 0))
    b64_red = gradcam_service.generate_heatmap(img_red, target_class_idx=0)

    # Image 2: Blue image with white square
    img_blue = Image.new("RGB", (224, 224), color=(0, 0, 255))
    for x in range(50, 150):
        for y in range(50, 150):
            img_blue.putpixel((x, y), (255, 255, 255))

    b64_blue = gradcam_service.generate_heatmap(img_blue, target_class_idx=0)

    assert b64_red is not None
    assert b64_blue is not None
    assert b64_red != b64_blue, "Grad-CAM heatmaps MUST be unique for different images!"

    print("Grad-CAM Uniqueness test passed: Heatmaps are dynamic and per-image unique!")

if __name__ == "__main__":
    test_gradcam_uniqueness()
