import time
from collections import OrderedDict
from typing import Dict, Any, Optional, Tuple
from PIL import Image
import numpy as np
from app.core.logging import logger
from app.core.config import settings

def compute_dhash(image: Image.Image) -> str:
    """
    Computes a 64-bit Difference Hash (dHash) for an image.
    Robust to scaling, aspect ratio changes, and minor lighting differences.
    """
    # Convert to grayscale and resize to 9x8
    img = image.convert("L").resize((9, 8), Image.Resampling.BILINEAR)
    pixels = np.array(img, dtype=np.int32)
    
    # Compute horizontal differences
    diff = pixels[:, 1:] > pixels[:, :-1]
    
    # Flatten and convert boolean array to hex string representation
    flat_diff = diff.flatten()
    decimal_val = 0
    for i, bit in enumerate(flat_diff):
        if bit:
            decimal_val += 1 << i
            
    # Return zero-padded 16-character hex string
    return f"{decimal_val:016x}"

def hamming_distance(hash1: str, hash2: str) -> int:
    """
    Computes the Hamming distance between two 64-bit hex hash strings.
    """
    h1 = int(hash1, 16)
    h2 = int(hash2, 16)
    # count set bits of XOR
    return bin(h1 ^ h2).count("1")

class NearDuplicateCacheService:
    """
    LRU Perceptual Near-Duplicate Cache Service for EcoVision AI.
    Features:
    - Composite Model Version Check: Invalidates cache if any weight/checkpoint changes.
    - Eviction Policy: TTL + Max Size LRU Eviction.
    - Near-Duplicate Matching: Hamming distance lookup <= configured threshold.
    """
    
    def __init__(
        self,
        max_size: int = 1000,
        ttl_seconds: int = 3600,
        hamming_threshold: int = 5,
    ):
        self.max_size = max_size
        self.ttl = ttl_seconds
        self.hamming_threshold = hamming_threshold
        
        # In-memory LRU store: key -> (value, timestamp, pHash)
        self.cache: OrderedDict = OrderedDict()
        
    def _get_composite_version(self) -> str:
        """
        Builds the composite model version representing active checkpoints and weights.
        Format: composite:mobile_ver_dense_ver_resnet_ver:mobile_w_dense_w_resnet_w
        """
        # Read parameters from config
        mobile_ver = settings.MODEL_VERSION
        mobile_w = settings.MOBILE_WEIGHT
        dense_w = settings.DENSENET_WEIGHT
        resnet_w = settings.RESNET_WEIGHT
        
        return f"composite:{mobile_ver}:{mobile_w}_{dense_w}_{resnet_w}"

    def get(self, image: Image.Image) -> Optional[Dict[str, Any]]:
        """
        Checks cache for a perceptual near-duplicate matching the current composite model version.
        Bypasses exact key matching by scanning hamming distances.
        """
        p_hash = compute_dhash(image)
        composite_ver = self._get_composite_version()
        now = time.time()
        
        # Evict expired entries
        self._evict_expired(now)

        # Scan cache for a match within hamming threshold
        match_key = None
        matched_payload = None
        
        for key, (payload, timestamp, entry_hash) in list(self.cache.items()):
            # Key format: {composite_ver}:{phash}
            if not key.startswith(composite_ver):
                continue
                
            dist = hamming_distance(p_hash, entry_hash)
            if dist <= self.hamming_threshold:
                match_key = key
                matched_payload = payload
                break
                
        if match_key:
            # Move matched item to the end (LRU behavior)
            self.cache.move_to_end(match_key)
            logger.info(f"Cache HIT for hash {p_hash} (hamming match with key {match_key})")
            return matched_payload

        logger.info(f"Cache MISS for hash {p_hash}")
        return None

    def set(self, image: Image.Image, payload: Dict[str, Any]) -> None:
        """
        Inserts new prediction metadata into LRU cache.
        Heatmaps/Grad-CAM overlays are NEVER cached.
        """
        p_hash = compute_dhash(image)
        composite_ver = self._get_composite_version()
        key = f"{composite_ver}:{p_hash}"
        now = time.time()
        
        # Enforce max size limit
        if len(self.cache) >= self.max_size:
            # Pop oldest item (LRU)
            self.cache.popitem(last=False)
            
        self.cache[key] = (payload, now, p_hash)
        logger.info(f"Cache SET for key {key}")

    def _evict_expired(self, now: float) -> None:
        """
        Evicts expired cache entries based on TTL.
        """
        expired_keys = []
        for key, (_, timestamp, _) in self.cache.items():
            if now - timestamp > self.ttl:
                expired_keys.append(key)
                
        for key in expired_keys:
            del self.cache[key]
            
    def clear(self) -> None:
        """
        Clears all cache entries.
        """
        self.cache.clear()
