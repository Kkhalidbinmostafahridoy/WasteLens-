# WasteLens — Release QA Overview

## Project purpose

EcoVision AI classifies five waste categories (Cardboard, Glass, Metal, Paper, and Plastic) and presents an explainable, auditable result. It separates research benchmarking from the live application so that experimental results are not presented as runtime telemetry.

## Locked application flow

1. MobileNetV3-Large performs the initial prediction.
2. Confidence at least 0.90 returns the fast path.
3. Confidence from 0.65 to 0.89 invokes DenseNet121 and ResNet50 for verification.
4. Confidence below 0.65 returns `uncertain` and recommends manual review.
5. Grad-CAM runs as a separate explanation stage; unavailable metrics are `null`/`N/A`, never invented.
6. Each prediction records source, exact path, model version, checkpoint SHA-256 identity, pure inference time, and end-to-end timing.

## Research integrity

- N=624 (582 Bangladesh + 42 clean international) is the primary leakage-free comparison set. The N=1,871 notebook outputs use a separate full raw test split and are supplementary; do not mix their scores with N=624 results.
- The fixed-checkpoint N=624 results are ResNet50 98.56%, DenseNet121 98.40%, EfficientNet-B0 98.08%, and MobileNetV3-Large 97.28%. The ResNet50 checkpoint's original training provenance is unverified.
- The separate five-seed N=624 study reports mean ± SD accuracy of ResNet50 97.34 ± 0.40%, EfficientNet-B0 96.79 ± 0.32%, MobileNetV3-Large 96.67 ± 0.40%, and DenseNet121 96.54 ± 0.45%. No Holm-adjusted pairwise accuracy comparison was significant. The reported ResNet50–DenseNet121 macro-F1 comparison was significant (p_holm=0.0212), based on five seeds only.
- The 97.92% majority-vote cascade result and 27.73 ms latency are from a historical offline policy/estimate, not the current weighted-probability backend.
- EfficientNet-B0 is research-only and does not participate in the active cascade.
- The current backend's weighted-probability cascade has not been evaluated with the same N=624 protocol shown here. Loaded checkpoint identity is recorded using SHA-256, but that does not establish the original training-run provenance.

## Telemetry and UI safeguards

- History merges database and in-memory records using timezone-aware newest-first sorting.
- Source is shown independently from research-dataset provenance. A one-click synthetic sample records `TEST_SAMPLE`; it is not labelled as a mobile capture or Bangladesh dataset image.
- Analytics exposes the number of persisted, audit-eligible, fresh SLA, cache-excluded, and legacy-excluded records, so History and SLA counts cannot be confused.
- SLA percentiles use fresh pure-model inference only; Grad-CAM, database write, and optional cloud-upload time are excluded.
- Cloud upload is labelled `Not used` unless an opted-in upload actually produced a URL.
- A prediction cannot silently use dummy checkpoint weights: all three cascade checkpoints must load successfully.
- Health reports real checkpoint state; unavailable health data is labelled unavailable rather than as a false model state.

## Verification performed on 31 August 2026

- Backend targeted regression suite: **18 passed**.
- Python compilation check: **passed**.
- Frontend production build: **passed**.
- Full backend startup: PostgreSQL connected; MobileNetV3-Large, DenseNet121, ResNet50, and EfficientNet-B0 checkpoints loaded and verified; `/health` reported `healthy` and `models_loaded: true`.

## Honest remaining backlog

- Framework deprecations: FastAPI event handlers, FastAPI's old 422 constant, and the test client's deprecated dependency path.
- Frontend optimization: the production JavaScript bundle exceeds Vite's 500 kB advisory threshold; code-splitting is an optimization, not a correctness issue.
- A browser manual pass should still be repeated after deploying this exact build, because it validates the running host, browser configuration, and real user interaction rather than source code alone.
