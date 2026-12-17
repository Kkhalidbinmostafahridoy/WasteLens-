import time
import pytest
from PIL import Image
from app.services.cache_service import NearDuplicateCacheService, compute_dhash, hamming_distance
from app.core.config import settings

def test_dhash_and_hamming():
    img1 = Image.new("RGB", (224, 224), color=(100, 100, 100))
    img2 = Image.new("RGB", (224, 224), color=(100, 100, 101)) # extremely similar
    img3 = Image.new("RGB", (224, 224), color=(0, 0, 0)) # different

    h1 = compute_dhash(img1)
    h2 = compute_dhash(img2)
    h3 = compute_dhash(img3)

    assert len(h1) == 16
    assert hamming_distance(h1, h2) <= 2
    # Verify distance is computed
    assert isinstance(hamming_distance(h1, h3), int)

def test_cache_hits_and_misses():
    cache = NearDuplicateCacheService(max_size=10, ttl_seconds=10, hamming_threshold=5)
    img = Image.new("RGB", (224, 224), color=(128, 128, 128))
    
    payload = {"class": "Plastic", "confidence": 0.95, "path": "fast", "models_used": ["MobileNet"], "probabilities": {}}
    
    # Check cache miss
    assert cache.get(img) is None
    
    # Set cache
    cache.set(img, payload)
    
    # Check cache hit (near duplicate)
    img_similar = Image.new("RGB", (224, 224), color=(127, 128, 129))
    hit = cache.get(img_similar)
    assert hit is not None
    assert hit["class"] == "Plastic"

def test_cache_lru_eviction():
    from PIL import ImageDraw
    cache = NearDuplicateCacheService(max_size=2, ttl_seconds=100, hamming_threshold=0)
    
    # Create 3 images with very distinct geometric shapes
    img1 = Image.new("RGB", (100, 100), color="white")
    draw1 = ImageDraw.Draw(img1)
    draw1.rectangle([10, 10, 90, 90], fill="black") # A big square
    
    img2 = Image.new("RGB", (100, 100), color="white")
    draw2 = ImageDraw.Draw(img2)
    draw2.ellipse([10, 10, 90, 90], fill="black") # A big circle

    img3 = Image.new("RGB", (100, 100), color="white")
    draw3 = ImageDraw.Draw(img3)
    draw3.line([0, 0, 100, 100], fill="black", width=10) # A diagonal line

    cache.set(img1, {"id": 1})
    cache.set(img2, {"id": 2})
    cache.set(img3, {"id": 3}) # evicts img1

    assert cache.get(img1) is None
    assert cache.get(img2) is not None
    assert cache.get(img3) is not None

def test_cache_ttl_eviction():
    cache = NearDuplicateCacheService(max_size=5, ttl_seconds=1)
    img = Image.new("RGB", (10, 10), color=(20, 20, 20))
    
    cache.set(img, {"id": 1})
    assert cache.get(img) is not None
    
    # Wait for TTL to expire
    time.sleep(1.1)
    assert cache.get(img) is None

def test_cache_invalidation_on_config_change(monkeypatch):
    cache = NearDuplicateCacheService(max_size=5, ttl_seconds=100)
    img = Image.new("RGB", (10, 10), color=(30, 30, 30))
    
    cache.set(img, {"id": 1})
    assert cache.get(img) is not None
    
    # Simulate a weight change in configuration
    monkeypatch.setattr(settings, "MOBILE_WEIGHT", 0.99)
    # Get should now return None (cache invalidation)
    assert cache.get(img) is None
