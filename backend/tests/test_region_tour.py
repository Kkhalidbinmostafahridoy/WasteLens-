import pytest
from PIL import Image
import torch
import io

from app.services.cascade_service import ProductionCascadeService
from app.services.region_tour_service import RegionTourService
from app.services.gradcam_service import GradCAMService

class MockModel(torch.nn.Module):
    def __init__(self, logits: torch.Tensor):
        super().__init__()
        self.logits = logits
        # Fake features.16 for Grad-CAM hook testing
        self.features = torch.nn.ModuleList([
            torch.nn.Identity() for _ in range(17)
        ])
        # Give features[16] a hookable sub-layer
        self.features[16] = torch.nn.Conv2d(3, 16, kernel_size=1)

    def forward(self, x):
        _ = self.features[16](x)
        return self.logits.repeat(x.size(0), 1)

def test_region_tour_service_real_crops_and_inferences():
    logits = torch.tensor([[10.0, 0.0, 0.0, 0.0, 0.0]]) # Class 0 = Cardboard/Glass
    mock_m = MockModel(logits)
    cascade = ProductionCascadeService(mock_m, mock_m, mock_m)
    gradcam = GradCAMService(mock_m)
    tour_service = RegionTourService(cascade, gradcam)

    img = Image.new("RGB", (224, 224), color=(200, 100, 50))
    single_res = tour_service.inspect_single_region(
        image=img,
        region_id=1,
        norm_x=0.1,
        norm_y=0.1,
        norm_w=0.4,
        norm_h=0.4,
        region_label="top-left"
    )

    assert single_res["region_id"] == 1
    assert single_res["region_label"] == "top-left"
    assert "crop_base64" in single_res
    assert single_res["crop_base64"].startswith("data:image/jpeg;base64,")
    assert single_res["bbox"]["width"] > 0
    assert single_res["bbox"]["height"] > 0
    assert "prediction" in single_res
    assert single_res["confidence"] > 0.0
    assert "class_probabilities" in single_res
    assert single_res["inference_ms"] >= 0.0
