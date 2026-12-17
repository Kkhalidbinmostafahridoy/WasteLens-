# ============================================================
# CDFG RAW-PROBABILITY REANALYSIS — Kaggle cell
# Run after setup cells define: OUT_DIR, RUNS_DIR, RUN_MODELS, SEEDS,
# DEVICE, NUM_CLASSES, test624_df, CachedDataset, eval_tf, build_model.
# ============================================================
import gc
import json
import re
import zipfile
from datetime import datetime, timezone
import numpy as np
import pandas as pd
import torch
import torch.nn.functional as F

EXPECTED_MODELS = ["mobilenet_v3_large", "resnet50", "densenet121", "efficientnet_b0"]
EXPECTED_SEEDS = [42, 123, 2024, 3407, 777]
N_STEPS = 10
N_RANDOM = 3
BATCH_VARIANTS = 4
METRIC_VERSION = "raw_probability_deletion_auc_v1"
CDFG_RAW_DIR = OUT_DIR / "cdfg_raw_probability_v1"
CDFG_RAW_DIR.mkdir(parents=True, exist_ok=True)

assert len(test624_df) == 624, f"Expected locked N=624, got {len(test624_df)}"
assert RUN_MODELS == EXPECTED_MODELS, f"Unexpected models: {RUN_MODELS}"
assert SEEDS == EXPECTED_SEEDS, f"Unexpected seeds: {SEEDS}"
assert test624_df["original_path"].is_unique, "N=624 rows must have unique original_path"
domain_series = test624_df["source"].astype(str).str.strip().str.lower()
domain_counts = domain_series.value_counts().to_dict()
assert domain_counts == {"bangladesh": 582, "international": 42}, (
    f"Unexpected locked N=624 domain counts: {domain_counts}"
)
assert test624_df["label"].nunique() == NUM_CLASSES, "N=624 must contain all five classes"
class_domain_counts = pd.crosstab(test624_df["label"], domain_series)
assert set(class_domain_counts.columns) == {"bangladesh", "international"}
assert len(class_domain_counts) == NUM_CLASSES and (class_domain_counts > 0).all().all(), (
    "Every class must occur in both domains for the class-balanced gap"
)
expected_checkpoint_files = {
    f"{model_name}_seed{seed}_best.pt"
    for model_name in EXPECTED_MODELS
    for seed in EXPECTED_SEEDS
}
available_checkpoint_files = {path.name for path in RUNS_DIR.glob("*_best.pt")}
missing_checkpoint_files = sorted(expected_checkpoint_files - available_checkpoint_files)
assert not missing_checkpoint_files, (
    f"Missing {len(missing_checkpoint_files)} expected checkpoints in {RUNS_DIR}: "
    f"{missing_checkpoint_files}"
)
assert torch.cuda.is_available(), "Enable a Kaggle GPU accelerator before running this analysis"

# A zero in ImageNet-normalized tensor space corresponds to replacing pixels
# with the ImageNet channel means. It is explicitly the deletion baseline.

def _load_weights(path):
    try:
        obj = torch.load(path, map_location="cpu", weights_only=True)
    except TypeError:
        obj = torch.load(path, map_location="cpu")
    if isinstance(obj, dict):
        for key in ("model_state_dict", "state_dict"):
            if key in obj and isinstance(obj[key], dict):
                obj = obj[key]
                break
    if not isinstance(obj, dict):
        raise TypeError(f"Unsupported checkpoint structure: {path}")
    return obj


def _cam_layer(model, model_name):
    if model_name == "resnet50":
        return model.layer4[-1]
    if model_name == "densenet121":
        return model.features.denseblock4
    if model_name in ("efficientnet_b0", "mobilenet_v3_large"):
        return model.features[-1]
    raise ValueError(model_name)


def _gradcam_order(model, x, target_class, layer):
    captured = {}
    def _hook(_module, _inputs, output):
        captured["activation"] = output
        output.register_hook(lambda grad: captured.__setitem__("gradient", grad))
    handle = layer.register_forward_hook(_hook)
    try:
        model.zero_grad(set_to_none=True)
        with torch.enable_grad():
            logits = model(x.detach().requires_grad_(True))
            logits[0, int(target_class)].backward()
        acts = captured["activation"]
        grads = captured["gradient"]
        cam = torch.relu((grads.mean((2, 3), keepdim=True) * acts).sum(1, keepdim=True))
        cam = F.interpolate(cam, size=x.shape[-2:], mode="bilinear", align_corners=False)[0, 0]
        return torch.argsort(cam.flatten(), descending=True, stable=True)
    finally:
        handle.remove()
        model.zero_grad(set_to_none=True)
        captured.clear()


def _deletion_probability_curve(model, x, target_class, order):
    _, _, h, w = x.shape
    flat_order = order.reshape(-1)
    variants = []
    for step in range(N_STEPS + 1):
        n_remove = round(step * h * w / N_STEPS)
        masked = x.clone()
        if n_remove:
            idx = flat_order[:n_remove]
            yy = torch.div(idx, w, rounding_mode="floor")
            xx = idx % w
            masked[:, :, yy, xx] = 0.0
        variants.append(masked)

    probabilities = []
    with torch.no_grad():
        for start in range(0, len(variants), BATCH_VARIANTS):
            batch = torch.cat(variants[start:start + BATCH_VARIANTS], dim=0)
            logits = model(batch)
            probs = torch.softmax(logits.float(), dim=1)[:, int(target_class)]
            probabilities.extend(probs.cpu().tolist())
            del batch, logits, probs
    del variants
    curve = np.asarray(probabilities, dtype=np.float64)
    if curve.shape != (N_STEPS + 1,) or not np.isfinite(curve).all():
        raise RuntimeError("Invalid deletion probability curve")
    if (curve < -1e-7).any() or (curve > 1.0 + 1e-7).any():
        raise RuntimeError("Raw class probabilities must stay in [0,1]")
    # Trapezoidal area across equally spaced deletion fractions, hence AUC in [0,1].
    auc = float(np.sum((curve[:-1] + curve[1:]) * 0.5) / N_STEPS)
    return auc


# Resumable: each complete model/seed writes a fresh CSV in a new directory.
for model_name in RUN_MODELS:
    for seed in SEEDS:
        out_csv = CDFG_RAW_DIR / f"{model_name}_seed{seed}_raw_probability_per_image.csv"
        if out_csv.exists():
            old = pd.read_csv(out_csv)
            if len(old) == 624 and set(old["metric_version"]) == {METRIC_VERSION}:
                print(f"[skip] validated output exists: {out_csv.name}")
                continue
            raise RuntimeError(f"Existing output is incomplete or has a different metric: {out_csv}")

        ckpt_path = RUNS_DIR / f"{model_name}_seed{seed}_best.pt"
        if not ckpt_path.exists():
            raise FileNotFoundError(ckpt_path)
        model = build_model(model_name).to(DEVICE).eval()
        missing, unexpected = model.load_state_dict(_load_weights(ckpt_path), strict=True)
        if missing or unexpected:
            raise RuntimeError(f"Checkpoint mismatch for {ckpt_path.name}: {missing=} {unexpected=}")
        layer = _cam_layer(model, model_name)
        rows = []

        for row_idx in range(len(test624_df)):
            row = test624_df.iloc[row_idx]
            x, y = CachedDataset(test624_df.iloc[[row_idx]], eval_tf)[0]
            x = x.unsqueeze(0).to(DEVICE)
            y = int(y)
            with torch.no_grad():
                logits = model(x)
                probs = torch.softmax(logits.float(), dim=1)[0]
                pred_class = int(probs.argmax().item())
                pred_conf = float(probs[pred_class].item())
                correct = int(pred_class == y)

            # Explain the model's actual predicted class, including errors.
            cam_order = _gradcam_order(model, x, pred_class, layer)
            auc_cam = _deletion_probability_curve(model, x, pred_class, cam_order)
            random_aucs = []
            image_seed = int(seed * 1_000_003 + row_idx * 1009)
            for repeat in range(N_RANDOM):
                gen = torch.Generator(device="cpu").manual_seed(image_seed + repeat)
                random_order = torch.randperm(IMG_SIZE * IMG_SIZE, generator=gen).to(DEVICE)
                random_aucs.append(_deletion_probability_curve(model, x, pred_class, random_order))

            source = str(row["source"]).strip().lower()
            rows.append({
                "metric_version": METRIC_VERSION,
                "model": model_name,
                "seed": int(seed),
                "image_id": str(row["original_path"]),
                "filename": str(row["filename"]),
                "domain": source,
                "true_label": y,
                "predicted_label": pred_class,
                "predicted_confidence": pred_conf,
                "correct": correct,
                "target_class": pred_class,
                "auc_cam_raw_probability": auc_cam,
                "auc_random_raw_probability": float(np.mean(random_aucs)),
                "faithfulness_random_minus_cam": float(np.mean(random_aucs) - auc_cam),
                "random_repeats": N_RANDOM,
                "deletion_steps": N_STEPS,
                "deletion_baseline": "ImageNet channel mean (zero in normalized tensor space)",
            })
            del x, probs, logits, cam_order

            if row_idx % 100 == 0:
                print(f"{model_name} seed={seed}: {row_idx}/{len(test624_df)}")

        run_df = pd.DataFrame(rows)
        assert len(run_df) == 624 and run_df["image_id"].is_unique
        assert run_df["auc_cam_raw_probability"].between(0, 1).all()
        assert run_df["auc_random_raw_probability"].between(0, 1).all()
        run_df.to_csv(out_csv, index=False)
        print(f"Saved {out_csv.name}: n={len(run_df)}, correct={run_df.correct.mean():.3f}, "
              f"mean faithfulness={run_df.faithfulness_random_minus_cam.mean():+.4f}")
        del model, layer, rows, run_df
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

# Merge and verify all 20 model/seed runs.
raw_files = sorted(CDFG_RAW_DIR.glob("*_raw_probability_per_image.csv"))
assert len(raw_files) == 20, f"Expected 20 complete run CSVs, got {len(raw_files)}"
raw = pd.concat([pd.read_csv(f) for f in raw_files], ignore_index=True)
assert len(raw) == 20 * 624
assert raw.groupby(["model", "seed"]).size().eq(624).all()
assert raw.groupby(["model", "seed"])["image_id"].nunique().eq(624).all()
assert raw["auc_cam_raw_probability"].between(0, 1).all()
assert raw["auc_random_raw_probability"].between(0, 1).all()
raw.to_csv(CDFG_RAW_DIR / "cdfg_raw_probability_all_per_image.csv", index=False)

# Primary estimand: average faithfulness of the five specified seed checkpoints
# for each unique image. CI/p-values below quantify image sampling uncertainty
# conditional on those five checkpoints; they do not generalize over all seeds.
raw["domain"] = raw["domain"].astype(str).str.strip().str.lower()
assert set(raw["domain"]) == {"bangladesh", "international"}
image_level = (
    raw.groupby(["model", "domain", "image_id", "true_label"], as_index=False)
       .agg(faithfulness=("faithfulness_random_minus_cam", "mean"),
            mean_correct=("correct", "mean"),
            seeds_observed=("seed", "nunique"))
)
assert image_level["seeds_observed"].eq(5).all()
assert len(image_level) == 4 * 624
image_level.to_csv(CDFG_RAW_DIR / "cdfg_raw_probability_image_level.csv", index=False)


def _class_balanced_gap(intl, bd):
    classes = sorted(set(intl) & set(bd))
    if len(classes) != NUM_CLASSES:
        raise ValueError(f"Expected all {NUM_CLASSES} classes in both domains; shared={classes}")
    return float(np.mean([intl[c].mean() - bd[c].mean() for c in classes]))


def _image_level_tests(group, n_boot=10000, n_perm=10000, seed=20261019):
    rng = np.random.default_rng(seed)
    intl = {c: g["faithfulness"].to_numpy() for c, g in
            group[group.domain == "international"].groupby("true_label")}
    bd = {c: g["faithfulness"].to_numpy() for c, g in
          group[group.domain == "bangladesh"].groupby("true_label")}
    classes = sorted(set(intl) & set(bd))
    if len(classes) != NUM_CLASSES:
        raise ValueError(f"Not all classes represented in both domains: {classes}")
    if min(len(intl[c]) for c in classes) < 2:
        raise ValueError("At least two International images per class are required for bootstrap")

    observed = _class_balanced_gap(intl, bd)
    boot = np.empty(n_boot)
    for b in range(n_boot):
        gaps = []
        for c in classes:
            a = rng.choice(intl[c], size=len(intl[c]), replace=True)
            d = rng.choice(bd[c], size=len(bd[c]), replace=True)
            gaps.append(a.mean() - d.mean())
        boot[b] = np.mean(gaps)
    ci_lo, ci_hi = np.percentile(boot, [2.5, 97.5])

    # Permute domain membership within true class, preserving domain sample sizes.
    extreme = 0
    for _ in range(n_perm):
        perm_gaps = []
        for c in classes:
            pool = np.concatenate([intl[c], bd[c]])
            pool = rng.permutation(pool)
            n_intl = len(intl[c])
            perm_gaps.append(pool[:n_intl].mean() - pool[n_intl:].mean())
        if abs(np.mean(perm_gaps)) >= abs(observed):
            extreme += 1
    p_raw = (extreme + 1) / (n_perm + 1)
    return observed, float(ci_lo), float(ci_hi), float(p_raw)


summary_rows = []
for model_name, group in image_level.groupby("model"):
    bd = group[group.domain == "bangladesh"]
    intl = group[group.domain == "international"]
    gap, ci_lo, ci_hi, p_raw = _image_level_tests(group, seed=20261019)
    summary_rows.append({
        "model": model_name,
        "estimand": "International minus Bangladesh; equal weight per true class",
        "gap_INTL_minus_BD": gap,
        "bootstrap_95ci_lo": ci_lo,
        "bootstrap_95ci_hi": ci_hi,
        "permutation_p_raw": p_raw,
        "n_unique_Bangladesh_images": int(bd.image_id.nunique()),
        "n_unique_International_images": int(intl.image_id.nunique()),
        "n_shared_classes": NUM_CLASSES,
        "seed_scope": "conditional on the five evaluated checkpoints",
    })

summary = pd.DataFrame(summary_rows).sort_values("model").reset_index(drop=True)
# Holm step-down family-wise correction across the four model-level tests.
order = np.argsort(summary["permutation_p_raw"].to_numpy())
pvals = summary["permutation_p_raw"].to_numpy()
adjusted = np.empty(len(pvals), dtype=float)
running = 0.0
for rank, idx in enumerate(order):
    running = max(running, (len(pvals) - rank) * pvals[idx])
    adjusted[idx] = min(running, 1.0)
summary["permutation_p_holm"] = adjusted
ci_excludes_zero = (summary.bootstrap_95ci_lo > 0) | (summary.bootstrap_95ci_hi < 0)
perm_significant = summary.permutation_p_holm < 0.05
summary["decision"] = np.where(
    ci_excludes_zero & perm_significant,
    "evidence by both CI and Holm-adjusted permutation test",
    np.where(ci_excludes_zero != perm_significant,
             "tests disagree; do not claim confirmed significance",
             "not confirmed significant"),
)
summary.to_csv(CDFG_RAW_DIR / "FINAL_CDFG_RAW_PROBABILITY_IMAGE_LEVEL_HOLM.csv", index=False)

manifest = {
    "created_utc": datetime.now(timezone.utc).isoformat(),
    "metric_version": METRIC_VERSION,
    "test_images": 624,
    "domain_counts": domain_counts,
    "models": EXPECTED_MODELS,
    "seeds": EXPECTED_SEEDS,
    "checkpoints": 20,
    "deletion_steps": N_STEPS,
    "random_deletion_repeats_per_image": N_RANDOM,
    "target_class": "each checkpoint's predicted class, fixed for all deletion steps",
    "deletion_baseline": "ImageNet channel mean (zero in normalized tensor space)",
    "primary_score": "trapezoidal AUC of raw target-class softmax probability over deletion fraction; bounded [0,1]",
    "faithfulness_score": "random-deletion AUC minus Grad-CAM-deletion AUC; bounded [-1,1]",
    "domain_gap": "International minus Bangladesh; equal weight per true class",
    "uncertainty": "image-level stratified bootstrap and within-class domain permutation, conditional on these five checkpoints",
    "multiple_testing": "Holm step-down correction across four model-level permutation tests",
    "dataset_modified": False,
    "created_from": "existing trained checkpoints; no model retraining",
}
manifest_path = CDFG_RAW_DIR / "analysis_manifest.json"
manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

zip_path = OUT_DIR / "cdfg_raw_probability_reanalysis.zip"
with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    for file_path in sorted(CDFG_RAW_DIR.rglob("*")):
        if file_path.is_file():
            archive.write(file_path, file_path.relative_to(OUT_DIR))

print("\n=== Corrected raw-probability CDFG summary ===")
print(summary.to_string(index=False))
print("\nInterpretation: positive gap means higher random-minus-CAM deletion AUC in International images.")
print("AUCs are raw target-class probabilities and are constrained to [0,1].")
print("Bootstrap uncertainty is over unique images, conditional on the five specified checkpoints;")
print("it does not include uncertainty over retraining with new seeds.")
print("The analysis is class-stratified; permutation p-values are Holm-adjusted across four models.")
print("Saved files under:", CDFG_RAW_DIR)
print("Downloadable archive:", zip_path)
