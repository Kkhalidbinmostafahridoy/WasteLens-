# WasteLens — Module Status and Architecture Lock

This document records what is live in the application and what remains a transparent interface prototype. It is suitable for use in the thesis, defense slides, and release notes.

## Architecture lock

- Research comparison models: ResNet50, DenseNet121, EfficientNet-B0, and MobileNetV3-Large.
- Active Inference Configuration: MobileNetV3-Large is the primary model; DenseNet121 and ResNet50 are verification models.
- EfficientNet-B0 is research-only and is not part of the active inference cascade.
- Decision policy: confidence at least 0.90 uses the fast path; 0.65–0.89 uses verification; below 0.65 returns an uncertain/manual-review result.
- The primary four-model checkpoint comparison uses the leakage-free set, N=624 (582 Bangladesh-domain images and 42 clean international images). The full raw held-out test set, N=1,871, is a separate secondary analysis and must not be merged with or presented as the primary comparison.

## Operational modules

| Module | Status | Evidence |
|---|---|---|
| Predict / Scan | Operational | Calls the backend `/predict` endpoint. |
| Active Inference Configuration | Operational | Confidence-gated MobileNetV3-Large, DenseNet121, and ResNet50 cascade. |
| Grad-CAM explanation | Operational | Generated for the loaded MobileNetV3-Large model; unavailable metrics are returned as null, not fabricated. |
| History | Operational | Reads persisted prediction audit records in newest-first order. |
| Analytics and monitoring | Operational | Uses backend telemetry and path-specific SLA metrics. |
| Health | Operational | Reports database connectivity and actual loaded-model state. |
| Provenance audit | Operational | Persists source, inference path, model version, and checkpoint SHA-256 identifier for each prediction. |

## Prototype modules

| Module | Status | Limitation shown to users |
|---|---|---|
| Model Registry | Prototype | Activation and rollback controls do not change backend checkpoints or prediction traffic. |
| Active Learning review queue | Prototype | Confirm/reject actions are local demo-session interactions; they do not create a retraining record or mutate the dataset. |

## Research wording lock

- For the fixed-checkpoint N=624 comparison, use the values in `frontend/src/config/empirical_results.json` (ResNet50: 98.56%; DenseNet121: 98.40%; EfficientNet-B0: 98.08%; MobileNetV3-Large: 97.28%). The ResNet50 checkpoint's original training provenance remains unverified.
- For the separate five-seed two-phase study on the same N=624 sample, report mean ± SD: ResNet50 97.34 ± 0.40%, EfficientNet-B0 96.79 ± 0.32%, MobileNetV3-Large 96.67 ± 0.40%, and DenseNet121 96.54 ± 0.45%. No Holm-adjusted pairwise accuracy comparison was significant; the ResNet50–DenseNet121 macro-F1 comparison was significant (p_holm=0.0212) in the reported five-seed Welch-Holm analysis and should be treated cautiously.
- The 97.92% (611/624) majority-vote cascade result and 27.73 ms latency are historical offline reference measurements/estimates from a previous routing policy. They are not measurements of the current weighted-probability backend.
- Do not describe any historical cascade result as statistically significantly superior to an individual model.
- The application reports raw softmax probabilities by default. Temperature values from training runs are run-specific and must not be transferred to a different checkpoint without validation.
- Describe MobileNetV3-Large as the efficiency-oriented primary application model.
- Describe Grad-CAM as gradient-based spatial association. Deletion AUC and random-deletion baselines are perturbation measures, not causal proof.
- Describe checkpoint identity as verified via stored SHA-256 at inference time.
