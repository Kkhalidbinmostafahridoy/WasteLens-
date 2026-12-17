import pytest
import io
import torch
import torch.nn as nn
from PIL import Image
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import CLASSES, NUM_CLASSES
from app.services.cascade_service import ProductionCascadeService

client = TestClient(app)

class MockModel(nn.Module):
    def __init__(self, logits: torch.Tensor):
        super().__init__()
        # Register parameter so next(model.parameters()).device works
        self.param = nn.Parameter(torch.zeros(1))
        self.logits = logits

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.logits

def create_sample_image_bytes():
    img = Image.new("RGB", (224, 224), color=(128, 128, 128))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()

def test_fast_path_high_confidence():
    """
    Test 1 — High confidence (>= 0.90)
    MobileNet produces high confidence -> path='fast', models_used=['MobileNetV3-Large']
    DenseNet and ResNet are NOT executed.
    """
    # Softmax of [0, 0, 0, 0, 10.0] gives ~0.9999 for Plastic
    mobile_logits = torch.tensor([[0.0, 0.0, 0.0, 0.0, 10.0]])
    dense_logits = torch.tensor([[1.0, 0.0, 0.0, 0.0, 0.0]])
    resnet_logits = torch.tensor([[1.0, 0.0, 0.0, 0.0, 0.0]])

    mobile_model = MockModel(mobile_logits)
    dense_model = MockModel(dense_logits)
    resnet_model = MockModel(resnet_logits)

    cascade = ProductionCascadeService(mobile_model, dense_model, resnet_model, threshold=0.90)
    img = Image.new("RGB", (224, 224))

    result = cascade.predict_image(img)

    assert result.success is True
    assert result.prediction.path == "fast"
    assert result.prediction.models_used == ["MobileNetV3-Large"]
    assert result.prediction.predicted_class == "Plastic"
    assert result.prediction.confidence >= 0.90
    assert len(result.prediction.probabilities) == 5
    assert set(result.prediction.probabilities.keys()) == set(CLASSES)

def test_uncertain_path_below_uncertainty_threshold():
    """
    Test 2 — Low confidence (< 0.90)
    MobileNet produces confidence below 0.90 -> Verification runs.
    Ensemble produces confidence below 0.65 -> path='uncertain', predicted_class='Uncertain'.
    """
    # Softmax of [1.0, 1.0, 1.0, 1.0, 1.0] gives 0.20 for each class (< 0.90 threshold)
    mobile_logits = torch.tensor([[1.0, 1.0, 1.0, 1.0, 1.0]])
    dense_logits = torch.tensor([[1.0, 1.0, 1.0, 1.0, 1.0]])
    resnet_logits = torch.tensor([[1.0, 1.0, 1.0, 1.0, 1.0]])

    mobile_model = MockModel(mobile_logits)
    dense_model = MockModel(dense_logits)
    resnet_model = MockModel(resnet_logits)

    cascade = ProductionCascadeService(mobile_model, dense_model, resnet_model, threshold=0.90)
    img = Image.new("RGB", (224, 224))

    result = cascade.predict_image(img)

    assert result.success is True
    assert result.prediction.path == "uncertain"
    assert result.prediction.predicted_class == "Uncertain"
    assert len(result.prediction.probabilities) == 5

def test_five_classes_and_probabilities_order():
    """
    Test 3 & 4 — Five classes single source of truth and 5-element probability dict
    """
    mobile_logits = torch.tensor([[2.0, 1.0, 0.5, 0.2, 0.1]])
    cascade = ProductionCascadeService(MockModel(mobile_logits), MockModel(mobile_logits), MockModel(mobile_logits))
    img = Image.new("RGB", (224, 224))

    result = cascade.predict_image(img)
    probs = result.prediction.probabilities

    assert len(probs) == NUM_CLASSES
    for cls in CLASSES:
        assert cls in probs
        assert 0.0 <= probs[cls] <= 1.0

def test_prediction_api_endpoint():
    img_bytes = create_sample_image_bytes()
    response = client.post(
        "/api/v1/predictions/image",
        files={"file": ("test.jpg", img_bytes, "image/jpeg")},
        data={"consent": "false"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["predicted_class"] in CLASSES + ["Uncertain"]
    assert 0.0 <= data["confidence"] <= 1.0
    assert "inference_time_ms" in data
    assert data["inference_path"] in {"fast", "verification", "verification-disagreement", "uncertain"}
    assert data["source"] == "API"
    assert data["model_version"] == "inference-config-v1"
    assert data["audit_contract_version"] == "2026-08-audit-v1"


def test_invalid_prediction_source_is_rejected_before_inference():
    response = client.post("/predict?source=mobile", files={"file": ("test.jpg", create_sample_image_bytes(), "image/jpeg")})
    assert response.status_code == 422
    assert "Invalid source" in response.json()["detail"]


def test_synthetic_test_sample_cannot_inherit_a_country_domain():
    response = client.post(
        "/predict?source=TEST_SAMPLE&source_domain=bangladesh&explain=false",
        files={"file": ("synthetic-sample.jpg", create_sample_image_bytes(), "image/jpeg")},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["source"] == "TEST_SAMPLE"
    assert data["dataset_provenance"]["is_dataset_image"] is False
    assert data["dataset_provenance"]["origin_country"] == "unknown"
    assert data["audit_contract_version"] == "2026-08-audit-v1"
