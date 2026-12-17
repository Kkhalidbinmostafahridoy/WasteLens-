import urllib.request
import urllib.parse
import json
from PIL import Image
import io
import uuid

def run_test():
    url = "http://localhost:8000/predict?source_domain=Bangladesh"
    
    # Create dummy image
    img = Image.new("RGB", (224, 224), color=(128, 128, 128))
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

    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST"
    )

    print("--- 1. Testing POST /predict?source_domain=Bangladesh ---")
    try:
        with urllib.request.urlopen(req) as response:
            res_body = response.read().decode('utf-8')
            data = json.loads(res_body)
            print("Prediction Response:")
            print(f"  predicted_class: {data.get('predicted_class')}")
            print(f"  confidence: {data.get('confidence')}")
            print(f"  inference_time_ms: {data.get('inference_time_ms')} ms")
            print(f"  cascade_triggered: {data.get('cascade_triggered')}")
            print(f"  models_used: {data.get('models_used')}")
            print(f"  heatmap_base64 present: {bool(data.get('heatmap_base64'))}")
            print(f"  all_class_probabilities: {data.get('all_class_probabilities')}")
    except Exception as e:
        print(f"Error in prediction: {e}")

    print("\n--- 2. Testing GET /history ---")
    try:
        with urllib.request.urlopen("http://localhost:8000/history?limit=5") as response:
            hist_data = json.loads(response.read().decode('utf-8'))
            print(f"Fetched recent records:")
            for item in hist_data[:5]:
                print(f"  - ID: {item.get('id')}, Class: {item.get('predicted_class')}, Domain: {item.get('source_domain')}, Latency: {item.get('inference_time_ms')}ms, Conf: {item.get('confidence')}")
    except Exception as e:
        print(f"Error fetching history: {e}")

    print("\n--- 3. Testing GET /admin/stats ---")
    try:
        with urllib.request.urlopen("http://localhost:8000/admin/stats") as response:
            stats = json.loads(response.read().decode('utf-8'))
            print("Admin Stats Response:")
            print(json.dumps(stats, indent=2))
    except Exception as e:
        print(f"Error fetching stats: {e}")

if __name__ == "__main__":
    run_test()
