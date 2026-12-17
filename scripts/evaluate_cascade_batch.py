import os
import sys
import csv
import json
import numpy as np

# Add backend directory to sys.path
sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'backend'))

from app.core.config import CLASSES, CONFIDENCE_THRESHOLD, MOBILE_WEIGHT, DENSENET_WEIGHT, RESNET_WEIGHT
from app.ml.ensemble import compute_weighted_ensemble

def evaluate_cascade_from_predictions(csv_file: str):
    """
    Evaluates Cascade Ensemble logic given a CSV of raw probability predictions.
    Expected CSV columns:
    filename, ground_truth,
    mobile_p0..mobile_p4,
    dense_p0..dense_p4,
    resnet_p0..resnet_p4
    """
    if not os.path.exists(csv_file):
        print(f"File not found: {csv_file}")
        return

    with open(csv_file, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        rows = list(reader)

    total_samples = len(rows)
    correct_count = 0
    fast_path_count = 0
    verification_path_count = 0
    low_confidence_count = 0

    for r in rows:
        gt = r['ground_truth']
        mobile_probs = [float(r[f'mobile_p{i}']) for i in range(5)]
        dense_probs = [float(r[f'dense_p{i}']) for i in range(5)]
        resnet_probs = [float(r[f'resnet_p{i}']) for i in range(5)]

        mobile_max_conf = max(mobile_probs)

        if mobile_max_conf >= CONFIDENCE_THRESHOLD:
            fast_path_count += 1
            pred_idx = int(np.argmax(mobile_probs))
            pred_class = CLASSES[pred_idx]
            conf = mobile_max_conf
        else:
            verification_path_count += 1
            pred_class, conf, _, _ = compute_weighted_ensemble(
                mobile_probs=mobile_probs,
                dense_probs=dense_probs,
                resnet_probs=resnet_probs,
                mobile_w=MOBILE_WEIGHT,
                dense_w=DENSENET_WEIGHT,
                resnet_w=RESNET_WEIGHT
            )

        if pred_class == gt:
            correct_count += 1

        if conf < 0.50:
            low_confidence_count += 1

    accuracy = (correct_count / total_samples) * 100
    fast_pct = (fast_path_count / total_samples) * 100
    verif_pct = (verification_path_count / total_samples) * 100

    print("=" * 60)
    print("CASCADE BATCH EVALUATION REPORT")
    print("=" * 60)
    print(f"Total Test Samples:        {total_samples}")
    print(f"Cascade Accuracy:          {accuracy:.2f}% ({correct_count}/{total_samples})")
    print(f"Fast Path Executed:        {fast_path_count} ({fast_pct:.1f}%)")
    print(f"Verification Path:         {verification_path_count} ({verif_pct:.1f}%)")
    print(f"Low Confidence (<50%):     {low_confidence_count}")
    print("=" * 60)

if __name__ == '__main__':
    if len(sys.argv) > 1:
        evaluate_cascade_from_predictions(sys.argv[1])
    else:
        print("Usage: python evaluate_cascade_batch.py <path_to_predictions_csv>")
