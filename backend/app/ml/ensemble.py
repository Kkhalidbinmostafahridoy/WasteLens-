import torch
import numpy as np
from typing import List, Dict, Tuple, Optional
from app.core.config import CLASSES, settings

def compute_weighted_ensemble(
    mobile_probs: List[float],
    dense_probs: List[float],
    resnet_probs: List[float],
    mobile_w: Optional[float] = None,
    dense_w: Optional[float] = None,
    resnet_w: Optional[float] = None,
) -> Tuple[str, float, List[float], Dict[str, float]]:
    """
    Computes confidence-weighted ensemble prediction across all 5 classes.
    Formula:
    Final Probabilities = w_mobile * P_mobile + w_dense * P_dense + w_resnet * P_resnet
    """
    if mobile_w is None:
        mobile_w = settings.MOBILE_WEIGHT
    if dense_w is None:
        dense_w = settings.DENSENET_WEIGHT
    if resnet_w is None:
        resnet_w = settings.RESNET_WEIGHT

    p_mobile = np.array(mobile_probs, dtype=np.float64)
    p_dense = np.array(dense_probs, dtype=np.float64)
    p_resnet = np.array(resnet_probs, dtype=np.float64)
    
    # Normalize weights just in case
    total_w = mobile_w + dense_w + resnet_w
    w1, w2, w3 = mobile_w / total_w, dense_w / total_w, resnet_w / total_w
    
    final_probs = (w1 * p_mobile) + (w2 * p_dense) + (w3 * p_resnet)
    
    best_idx = int(np.argmax(final_probs))
    predicted_class = CLASSES[best_idx]
    confidence = float(final_probs[best_idx])
    
    prob_dict = {CLASSES[i]: float(final_probs[i]) for i in range(len(CLASSES))}
    
    return predicted_class, confidence, final_probs.tolist(), prob_dict
