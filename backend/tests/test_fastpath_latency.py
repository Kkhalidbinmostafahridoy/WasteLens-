import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import torch
import torchvision.models as models
import torch.nn as nn
from PIL import Image
import time
from app.services.cascade_service import ProductionCascadeService

def measure_fastpath_vs_cascade():
    # Load model architectures
    mobile_model = models.mobilenet_v3_large(weights=None)
    mobile_model.classifier[3] = nn.Linear(mobile_model.classifier[3].in_features, 5)
    mobile_model.eval()

    dense_model = models.densenet121(weights=None)
    dense_model.classifier = nn.Linear(dense_model.classifier.in_features, 5)
    dense_model.eval()

    resnet_model = models.resnet50(weights=None)
    resnet_model.fc = nn.Linear(resnet_model.fc.in_features, 5)
    resnet_model.eval()

    cascade_service = ProductionCascadeService(mobile_model, dense_model, resnet_model, threshold=0.90)

    img = Image.new("RGB", (224, 224), color=(128, 128, 128))

    # Warmup
    _ = cascade_service.predict_image(img)

    # Test FastPath (force threshold 0.0)
    cascade_service_fast = ProductionCascadeService(mobile_model, dense_model, resnet_model, threshold=0.0)
    fast_latencies = []
    for _ in range(10):
        t0 = time.perf_counter()
        _ = cascade_service_fast.predict_image(img)
        fast_latencies.append((time.perf_counter() - t0) * 1000)

    # Test Cascade (force threshold 1.0)
    cascade_service_casc = ProductionCascadeService(mobile_model, dense_model, resnet_model, threshold=1.0)
    casc_latencies = []
    for _ in range(10):
        t0 = time.perf_counter()
        _ = cascade_service_casc.predict_image(img)
        casc_latencies.append((time.perf_counter() - t0) * 1000)

    avg_fast = sum(fast_latencies) / len(fast_latencies)
    avg_casc = sum(casc_latencies) / len(casc_latencies)

    print(f"FastPath Latency (MobileNetV3 only) : {avg_fast:.2f} ms (Min: {min(fast_latencies):.2f}ms, Max: {max(fast_latencies):.2f}ms)")
    print(f"Cascade Latency (3-Model Ensemble)  : {avg_casc:.2f} ms (Min: {min(casc_latencies):.2f}ms, Max: {max(casc_latencies):.2f}ms)")

if __name__ == "__main__":
    measure_fastpath_vs_cascade()
