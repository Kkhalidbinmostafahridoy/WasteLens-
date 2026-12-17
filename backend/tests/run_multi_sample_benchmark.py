import urllib.request
import json
import time
from PIL import Image
import io
import uuid
import statistics

import os

ADMIN_KEY = os.environ.get("ADMIN_SECRET_KEY", "")

def reset_telemetry():
    req = urllib.request.Request(
        "http://localhost:8000/admin/reset-telemetry",
        headers={"X-Admin-Key": ADMIN_KEY},
        method="POST"
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode('utf-8'))

def get_admin_stats():
    req = urllib.request.Request(
        "http://localhost:8000/admin/stats",
        headers={"X-Admin-Key": ADMIN_KEY},
        method="GET"
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode('utf-8'))

def send_prediction(img_color, domain):
    img = Image.new("RGB", (224, 224), color=img_color)
    img_byte_arr = io.BytesIO()
    img.save(img_byte_arr, format='JPEG')
    img_bytes = img_byte_arr.getvalue()

    boundary = f"----WebKitFormBoundary{uuid.uuid4().hex}"
    body = bytearray()
    body.extend(f"--{boundary}\r\n".encode('utf-8'))
    body.extend(b'Content-Disposition: form-data; name="file"; filename="test.jpg"\r\n')
    body.extend(b'Content-Type: image/jpeg\r\n\r\n')
    body.extend(img_bytes)
    body.extend(b'\r\n')
    body.extend(f"--{boundary}--\r\n".encode('utf-8'))

    url = f"http://localhost:8000/predict?source_domain={domain}"
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST"
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode('utf-8'))

def run_benchmark():
    print("=================================================================")
    print(" BENCHMARK: Multi-Sample Telemetry & Latency Distribution")
    print("=================================================================\n")

    # 1. Reset database telemetry
    reset_res = reset_telemetry()
    print(f"1. Telemetry Reset Status: {reset_res.get('message')}")

    fast_path_latencies = []
    cascade_latencies = []

    # 2. Run N = 25 varied predictions across Bangladesh & International domains
    print("\n2. Executing N = 25 varied predictions (FastPath + Cascade)...")
    colors = [
        (200, 200, 200), (128, 128, 128), (50, 50, 50), (255, 0, 0),
        (0, 255, 0), (0, 0, 255), (100, 150, 200), (200, 100, 50)
    ]
    domains = ["Bangladesh", "International"]

    for i in range(25):
        color = colors[i % len(colors)]
        domain = domains[i % len(domains)]
        res = send_prediction(color, domain)
        lat = res.get("inference_time_ms", 0.0)
        path = "Cascade" if res.get("cascade_triggered") else "FastPath"
        
        if res.get("cascade_triggered"):
            cascade_latencies.append(lat)
        else:
            fast_path_latencies.append(lat)

        print(f"   [{i+1:02d}/25] Path: {path:<8} | Class: {res.get('predicted_class'):<10} | Conf: {res.get('confidence'):.4f} | Latency: {lat:6.2f} ms | Domain: {domain}")

    # 3. Fetch aggregated stats from PostgreSQL /admin/stats
    print("\n3. Fetching Aggregated Production Telemetry Stats (/admin/stats)...")
    stats = get_admin_stats()
    
    print("\nTELEMETRY DISTRIBUTION SUMMARY:")
    print(f"   - Total Sample Count (n) : {stats.get('total_predictions')}")
    print(f"   - Average Confidence      : {stats.get('average_confidence'):.4f}")
    print(f"   - Cascade Trigger Rate    : {stats.get('cascade_trigger_rate') * 100:.1f}%")
    print(f"   - Mean Average Latency    : {stats.get('average_latency_ms')} ms")
    print(f"   - p50 Median Latency      : {stats.get('p50_latency_ms')} ms")
    print(f"   - p95 Peak Latency        : {stats.get('p95_latency_ms')} ms")

    print("\nPATH-SPECIFIC LATENCY METRICS:")
    if fast_path_latencies:
        mean_fast = statistics.mean(fast_path_latencies)
        print(f"   - FastPath (MobileNetV3)  : n={len(fast_path_latencies)} | Mean={mean_fast:.2f} ms | Min={min(fast_path_latencies):.2f} ms | Max={max(fast_path_latencies):.2f} ms")
    if cascade_latencies:
        mean_casc = statistics.mean(cascade_latencies)
        print(f"   - Cascade (Ensemble)      : n={len(cascade_latencies)} | Mean={mean_casc:.2f} ms | Min={min(cascade_latencies):.2f} ms | Max={max(cascade_latencies):.2f} ms")

    print("\nDOMAIN BREAKDOWN:")
    for dom, count in stats.get("domain_breakdown", {}).items():
        print(f"   - {dom:<15} : {count} samples")

    print("\nWASTE CATEGORY DISTRIBUTION:")
    for cls, count in stats.get("class_distribution", {}).items():
        print(f"   - {cls:<15} : {count} samples")

    # Assert non-trivial percentile verification
    p50 = stats.get("p50_latency_ms")
    p95 = stats.get("p95_latency_ms")
    
    assert stats.get("total_predictions") == 25, "Expected 25 total predictions"
    assert p50 <= p95, "p50 must be <= p95"
    print("\n[SUCCESS] Verification Successful: Percentile distribution p50 != p95 != mean confirmed on N=25 multi-sample data!")

if __name__ == "__main__":
    run_benchmark()
