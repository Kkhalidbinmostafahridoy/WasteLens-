import torch
import torch.nn as nn
from PIL import Image
from app.services.gradcam_service import GradCAMService
from app.core.config import NUM_CLASSES


class BrokenGradCamModel(nn.Module):
    def __init__(self):
        super().__init__()
        self.param = nn.Parameter(torch.zeros(1))
        self.features = nn.Sequential(nn.Identity())

    def forward(self, x):
        raise RuntimeError("intentional Grad-CAM failure")


def test_failed_gradcam_does_not_fabricate_metrics():
    model = BrokenGradCamModel()
    # Bypass constructor target-layer lookup
    service = GradCAMService.__new__(GradCAMService)
    service.model = model
    service.target_layer = nn.Identity()
    service.device = torch.device("cpu")

    img = Image.new("RGB", (64, 64), color=(10, 20, 30))
    bundle = service.generate_explanation_bundle(img, 0, "Plastic", 0.91)

    assert bundle["heatmap_base64"] is None
    assert bundle["xai_stats"] is None
    assert bundle.get("available") is False
    text = bundle["explanation_text"]
    assert "unavailable" in text.lower() or "fabricated" in text.lower()
    assert "1.452" not in text
    assert "0.2850" not in text
