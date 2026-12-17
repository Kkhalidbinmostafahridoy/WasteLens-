# Kaggle Output Reconciliation

Checked against the public Kaggle notebook output pages on 2026-11-01. These artifacts are evidence of notebook outputs, not an independent rerun or a code audit of every cell.

## Published single-run outputs: full raw test split (N=1,871)

Each notebook output reports the same dataset counts: 7,245 train, 1,552 validation, and 1,871 test images (582 Bangladesh and 1,289 international). These are supplementary single-run results. They are not the leakage-free N=624 split and must not replace or be combined with the primary comparisons.

| Notebook | Accuracy | Macro-F1 | Output evidence |
|---|---:|---:|---|
| [ResNet50 Final code](https://www.kaggle.com/code/kbmhkhan/resnet50-final-code/output) | 99.47% | 99.46% | `resnet50_classification_report.csv`, support 1,871 |
| [DenseNet121 training notebook](https://www.kaggle.com/code/kbmhkhan/model-training-setup-2nd-model-densenet121/output) | 99.47% | 99.46% | `densenet121_final_summary.json`, test N=1,871 |
| [EfficientNet-B0 notebook](https://www.kaggle.com/code/kbmhkhan/efficientnet-b0-kaggle-notebook/output) | 99.36% | 99.33% | `efficientnet_b0_final_summary.json`, test N=1,871 |
| [MobileNetV3-Large notebook](https://www.kaggle.com/code/kbmhkhan/mobilenetv3-large-complete-kaggle-research-pipel/output) | 99.04% | 99.04% | `mobilenetv3_large_final_summary.json`, test N=1,871 |

Do not present this table as a controlled architecture ranking without first verifying identical training configuration, checkpoint selection, and sample identity/leakage for all four runs. The metrics come from separate standalone notebooks.

## Published five-seed comparison: leakage-free N=624

The [Two phase multiseed output](https://www.kaggle.com/code/kbmhkhan/two-phase-multiseed/output) contains `TABLE_mean_sd_across_seeds.csv`, `TABLE_pairwise_welch_holm.csv`, and the run artifacts. The table contains five seeds for each of four models and the split is 582 Bangladesh + 42 international.

| Model | Accuracy, mean ± SD | Macro-F1, mean ± SD |
|---|---:|---:|
| ResNet50 | 97.34 ± 0.40% | 96.70 ± 0.56% |
| EfficientNet-B0 | 96.79 ± 0.32% | 95.74 ± 0.57% |
| MobileNetV3-Large | 96.67 ± 0.40% | 95.74 ± 0.56% |
| DenseNet121 | 96.54 ± 0.45% | 95.37 ± 0.46% |

All Holm-adjusted accuracy comparisons are above 0.05; the smallest is ResNet50 vs DenseNet121 at 0.1074. For macro-F1, ResNet50 vs DenseNet121 is reported at p_holm=0.0212. Interpret that one result cautiously: the Welch-Holm test uses five seed-level runs per model and does not estimate uncertainty from drawing a new test set.

**Version status:** Kaggle marks the current Version 4 as failed after 18,002.8 seconds. Its log ends with `NameError: name 'tag' is not defined`. The page serves the previous successful run (Version 3), whose result table and 20 model-seed runs are available. Cite the successful output version, and do not call the current version successful. The local notebook copy does not contain this same out-of-scope `tag` error, so the public and local notebook versions are not identical.

## Main fixed-checkpoint N=624 evaluation shown in the app

The app's `frontend/src/config/empirical_results.json` reports the separate fixed-checkpoint comparison: ResNet50 98.56%, DenseNet121 98.40%, EfficientNet-B0 98.08%, and MobileNetV3-Large 97.28%. These figures are not the five-seed means above and are not the single-run N=1,871 notebook outputs. ResNet50's original checkpoint training provenance is marked unverified in that file.

## Cascade result and current backend

The 97.92% (611/624) and 27.73 ms values belong to a historical offline majority-vote cascade evaluation/latency estimate. The production backend currently uses a weighted probability ensemble after the 0.90 MobileNet gate; the historical result does not validate that current policy. Use the values only with the historical/offline label.

## Two-phase research notebook and CDFG output

The [2-Sheed-multiple-phase output](https://www.kaggle.com/code/kbmhkhan/2-sheed-multiple-phase/output) reports a successful 20,148.8-second run and contains multiseed/result archives plus files named `fewshot_backup.zip` and `cdfg_fewshot_backup.zip`. Those archive names alone do not establish a completed Bangladesh few-shot result.

The separate [2-Sheed Version 1 output](https://www.kaggle.com/code/kbmhkhan/2-sheed-multiple-phase-version1/output) successfully ran in 2,565.5 seconds on T4 x2. It publishes a `cdfg_v3/` perturbation analysis; however, its deletion scores divide each probability by the original-image probability and clip the ratio at 20. Those are not raw-probability AUCs. Do not use its significance claims as corrected raw-probability faithfulness results.

The [raw-probability reanalysis output](https://www.kaggle.com/code/kbmhkhan/wastelens-cdfg-raw-probability-reanalysis/output) completed successfully on T4 x2 in 2,631.7 seconds. I inspected `THESIS_MASTER_BACKUP.zip` from the run: it contains all 20 model-seed CSVs, 12,480 per-checkpoint image rows, 2,496 image-level rows (five checkpoints averaged for each of 624 images per model), merged data, an analysis manifest, and the Holm-adjusted summary. Checks passed: each run has 624 unique images and the same image IDs; domains are 582 Bangladesh + 42 international; all raw AUCs are within [0,1]; faithfulness scores are within [-1,1]; labels and predicted target classes are consistent.

The image-level, equal-class-weighted International-minus-Bangladesh results are:

| Model | Gap | 95% bootstrap CI | Holm-adjusted permutation p | Interpretation in output |
|---|---:|---:|---:|---|
| DenseNet121 | −0.1554 | [−0.2383, −0.0750] | 0.0072 | Evidence by both CI and adjusted test |
| EfficientNet-B0 | +0.1032 | [+0.0363, +0.1710] | 0.0570 | Not confirmed; CI and adjusted test disagree |
| MobileNetV3-Large | +0.1325 | [+0.0687, +0.1940] | 0.0378 | Evidence by both CI and adjusted test |
| ResNet50 | +0.1110 | [+0.0134, +0.2082] | 0.0570 | Not confirmed; CI and adjusted test disagree |

Positive gap means higher random-minus-Grad-CAM deletion AUC for International images; negative means higher for Bangladesh images. The estimand is conditional on these five checkpoints, not retraining uncertainty. The international sample is small (N=42) and imbalanced across classes: only two international Plastic images. Treat the two adjusted findings as exploratory and fragile; do not claim a general domain fairness conclusion or causal explanation.

As a post-hoc sensitivity check on the archive's image-level scores, I recomputed the equal-class-weighted gap after excluding Plastic (the class with only 2 international images). All four gaps then passed Holm correction: DenseNet121 −0.1705 (95% CI −0.2760 to −0.0683; adjusted p=0.0004), EfficientNet-B0 +0.0900 (+0.0176 to +0.1617; adjusted p=0.0483), MobileNetV3-Large +0.1532 (+0.0754 to +0.2310; adjusted p=0.0051), and ResNet50 +0.1372 (+0.0590 to +0.2128; adjusted p=0.0098). This changes the estimand to four classes and was computed after inspecting the primary results, so label it exploratory sensitivity analysis, not a replacement primary result.

The Version 1 page lists a `[Private Datasource]` among its notebook inputs. The output is publicly viewable, but that input may limit independent reproduction by readers.

## Thesis-safe wording

“Across five independent seeds on the fixed leakage-free N=624 test set, accuracy ranged from 96.54% to 97.34% mean, with no statistically significant pairwise accuracy difference after Holm correction. The standalone notebook outputs also report high scores on a separate N=1,871 raw test split; those single-run scores are supplementary and are not pooled with the primary N=624 analysis. A raw-probability Grad-CAM deletion analysis found class-balanced cross-domain faithfulness gaps for DenseNet121 and MobileNetV3-Large after Holm correction, conditional on five checkpoints. These results are exploratory because the international subset has only 42 images and includes just two Plastic samples; they are not causal evidence. The historical majority-vote cascade result is not a benchmark of the current weighted-ensemble backend.”
