import pytest
import torch
import torch.nn as nn
from PIL import Image
from app.services.gradcam_service import GradCAMService
from app.core.config import NUM_CLASSES

class MockMobileNetV3(nn.Module):
    def __init__(self):
        super().__init__()
        # Mock features containing a layer features[16]
        self.features = nn.Sequential(*[nn.Identity() for _ in range(17)])
        # Must register a parameter to expose a device
        self.param = nn.Parameter(torch.zeros(1))
        # Mock features[16] to return a tensor with gradients
        self.features[16] = nn.Conv2d(3, 3, kernel_size=3, padding=1)
        self.classifier = nn.Linear(3, NUM_CLASSES)
        
    def forward(self, x):
        # Emulate MobileNetV3-Large flow: features -> global pool -> classifier
        x = self.features(x)
        x = torch.mean(x, dim=(2, 3))
        return self.classifier(x)

def test_gradcam_generation():
    model = MockMobileNetV3()
    gradcam_service = GradCAMService(model)
    
    img = Image.new("RGB", (224, 224), color=(100, 150, 200))
    
    # Target class index 4 (Plastic)
    heatmap_b64 = gradcam_service.generate_heatmap(img, 4)
    
    assert heatmap_b64.startswith("data:image/jpeg;base64,")
    assert len(heatmap_b64) > 100
