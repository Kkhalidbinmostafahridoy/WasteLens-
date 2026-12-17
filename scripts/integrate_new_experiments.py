import json
from pathlib import Path

path = Path("models/production/two-phase-multiseed.ipynb")
nb = json.loads(path.read_text(encoding="utf-8"))

# A summary-only completed run is not enough to initialize adaptation or
# faithfulness analysis. Save final weights and rerun such legacy entries.
run_cell = "".join(nb["cells"][8]["source"])
run_cell = run_cell.replace(
    'if summary_path.exists():\n        print(f"[skip] {tag} (already done)")',
    'checkpoint_path = RUNS_DIR / f"{tag}_best.pt"\n    if summary_path.exists() and checkpoint_path.exists():\n        print(f"[skip] {tag} (summary and checkpoint already exist)")',
)
run_cell = run_cell.replace(
    'summary_path.write_text(json.dumps(summary, indent=2))     # written LAST => marks the run as complete',
    'torch.save(model.state_dict(), RUNS_DIR / f"{tag}_best.pt")\n'
    '    summary_path.write_text(json.dumps(summary, indent=2))     # written LAST => marks the run as complete',
)
if "checkpoint_path = RUNS_DIR" not in run_cell:
    raise RuntimeError("Could not safely patch run_one checkpoint/skip logic")
nb["cells"][8]["source"] = run_cell.splitlines(keepends=True)

markdown = """## New Experiments — Few-shot Bangladesh Adaptation and Cross-domain Faithfulness

Run cells 15 and 16 after the original training cells. Cell 15 writes a final checkpoint for each newly trained model/seed. Any old summary without a checkpoint is retrained; a summary alone cannot support these experiments. Few-shot adaptation and CDFG numbers are generated only by actually running these cells. No dashboard values are populated automatically.

**Protocol cautions:** K is the total number of Bangladesh training images, allocated as evenly as possible across classes. K values above the smallest class pool are capped and recorded as the actual sample count. The same fixed 624-image test set is used, with adaptation evaluated on its 582-image Bangladesh subset. This experiment measures continued fine-tuning of the already mixed-domain model, not international-only pretraining. CDFG uses the same target-class Grad-CAM deletion-AUC and random-deletion control for each image; report the signed mean gap and class-conditional maximum disparity, with seed-level variation. These are operational evaluation metrics, not a newly validated fairness construct.
"""

fewshot = r'''# ============================================================
# 14 — FEW-SHOT BANGLADESH ADAPTATION (TRAIN ONLY)
# ============================================================
FEWSHOT_K = [10, 20, 50, 100, 200, 500]
FEWSHOT_EPOCHS = 5
FEWSHOT_LR_HEAD = 1e-4
FEWSHOT_LR_BACKBONE = 2e-5
FEWSHOT_DIR = OUT_DIR / "fewshot"
FEWSHOT_DIR.mkdir(parents=True, exist_ok=True)

bd_train_pool = train_df[train_df["source"].astype(str).str.strip().str.lower().eq("bangladesh")].copy()
bd_test_loader = DataLoader(CachedDataset(test624_df.loc[BD_MASK].copy(), eval_tf),
                            batch_size=64, shuffle=False, num_workers=2, pin_memory=PIN)
assert len(bd_train_pool) > 0 and int(BD_MASK.sum()) > 0
print("Bangladesh train pool:", len(bd_train_pool), "| locked BD test:", int(BD_MASK.sum()))

def stratified_k_sample(pool, k, seed):
    """At most k unique TRAIN rows, balanced across classes when possible."""
    rng = np.random.default_rng(seed)
    groups = {c: pool[pool["label"] == CLASS_TO_IDX[c]] for c in CLASS_NAMES}
    actual = min(int(k), len(pool))
    chosen = []
    # Round-robin allocation gives each class an equal share, then fills spare slots.
    order = rng.permutation(len(CLASS_NAMES))
    while len(chosen) < actual:
        changed = False
        for j in order:
            c = CLASS_NAMES[int(j)]
            candidates = groups[c].index.difference(pd.Index(chosen))
            if len(candidates) and len(chosen) < actual:
                chosen.append(int(rng.choice(candidates.to_numpy())))
                changed = True
        if not changed:
            break
    return pool.loc[chosen].sample(frac=1, random_state=seed).reset_index(drop=True)

@torch.no_grad()
def predict_locked_bd(model):
    model.eval(); logits, labels = [], []
    for x, y in bd_test_loader:
        with autocast(device_type=DEVICE.type, enabled=AMP_ON):
            logits.append(model(x.to(DEVICE, non_blocking=True)).float().cpu().numpy())
        labels.append(y.numpy())
    return np.concatenate(logits), np.concatenate(labels)

def adapt_on_k(model, shot_df, seed, model_name):
    set_seed(seed)
    loader = DataLoader(CachedDataset(shot_df, train_tf), batch_size=min(BATCH_SIZE, len(shot_df)),
                        shuffle=True, num_workers=0, pin_memory=PIN,
                        generator=torch.Generator().manual_seed(seed))
    prefixes = HEAD_PREFIX[model_name] + UNFREEZE_PREFIX[model_name]
    set_requires_grad(model, prefixes)
    head = [p for n, p in model.named_parameters() if p.requires_grad and name_matches(n, HEAD_PREFIX[model_name])]
    back = [p for n, p in model.named_parameters() if p.requires_grad and not name_matches(n, HEAD_PREFIX[model_name])]
    opt = torch.optim.AdamW([{"params": back, "lr": FEWSHOT_LR_BACKBONE},
                             {"params": head, "lr": FEWSHOT_LR_HEAD}], weight_decay=WEIGHT_DECAY)
    criterion = nn.CrossEntropyLoss(weight=CLASS_WEIGHTS if USE_CLASS_WEIGHTS else None)
    scaler = GradScaler("cuda", enabled=AMP_ON)
    for _ in range(FEWSHOT_EPOCHS):
        train_epoch(model, loader, opt, scaler, criterion, prefixes)
    return model

fewshot_rows = []
for model_name in RUN_MODELS:
    for seed in SEEDS:
        ckpt_path = RUNS_DIR / f"{model_name}_seed{seed}_best.pt"
        if not ckpt_path.exists():
            print("SKIP: missing checkpoint", ckpt_path, "Run training cell 09 first.")
            continue
        # Draw each K subset deterministically. K=0 evaluates the unadapted checkpoint.
        for requested_k in [0] + FEWSHOT_K:
            shot = None if requested_k == 0 else stratified_k_sample(bd_train_pool, requested_k, seed + requested_k)
            model = build_model(model_name).to(DEVICE)
            model.load_state_dict(torch.load(ckpt_path, map_location=DEVICE, weights_only=True))
            if shot is not None:
                model = adapt_on_k(model, shot, seed + requested_k, model_name)
            z, y = predict_locked_bd(model)
            metrics = metrics_from_logits(z, y)
            fewshot_rows.append(dict(model=model_name, seed=seed, k_requested=requested_k,
                                     k_actual=0 if shot is None else len(shot), **metrics))
            print(f"{model_name} seed={seed} K={requested_k} actual={0 if shot is None else len(shot)} acc={metrics['acc']:.4f}")
            del model; gc.collect(); torch.cuda.empty_cache()

fewshot_df = pd.DataFrame(fewshot_rows)
if not fewshot_df.empty:
    fewshot_df.to_csv(FEWSHOT_DIR / "fewshot_per_seed.csv", index=False)
    agg = (fewshot_df.groupby(["model", "k_requested", "k_actual"])["acc"]
           .agg(["mean", "std", "count"]).reset_index())
    agg["acc_pct"] = 100 * agg["mean"]; agg["sd_pct"] = 100 * agg["std"]
    agg.to_csv(FEWSHOT_DIR / "fewshot_aggregated.csv", index=False)
    display(agg)
    fig, ax = plt.subplots(figsize=(8, 5.5))
    for m, sub in agg.groupby("model"):
        ax.errorbar(sub["k_actual"], sub["acc_pct"], yerr=sub["sd_pct"], marker="o", capsize=3,
                    label=DISPLAY.get(m, m))
    ax.set_xscale("symlog", linthresh=1); ax.set_xlabel("Bangladesh train images used (actual K)")
    ax.set_ylabel("Accuracy on fixed Bangladesh test subset (%)")
    ax.set_title("Few-shot adaptation — mean ± SD across available seeds"); ax.legend()
    plt.tight_layout(); plt.savefig(FEWSHOT_DIR / "FIG_fewshot_adaptation_curve.png", dpi=200); plt.show()
    if (agg["count"] < len(SEEDS)).any():
        print("WARNING: some model/K groups have fewer than all configured seeds; report counts and do not describe them as 5-seed results.")
else:
    print("No few-shot rows produced. Ensure training checkpoints exist and rerun this cell.")
'''

cdfg = r'''# ============================================================
# 15 — CROSS-DOMAIN GRAD-CAM DELETION FAITHFULNESS
# ============================================================
# Per-image paired control: F = random-deletion AUC - Grad-CAM-deletion AUC.
# Positive F means CAM-ranked deletion drops target probability faster than random.
CDFG_DIR = OUT_DIR / "cdfg"
CDFG_DIR.mkdir(parents=True, exist_ok=True)
CDFG_STEPS = 10
CDFG_RANDOM_REPEATS = 3
CDFG_ROWS = []

def target_layer_for(model, model_name):
    return {"resnet50": model.layer4[-1], "densenet121": model.features.denseblock4,
            "efficientnet_b0": model.features[-1], "mobilenet_v3_large": model.features[-1]}[model_name]

def gradcam_map(model, x, class_idx, layer):
    captured = {}
    def hook(_m, _in, out):
        captured["activation"] = out
        out.register_hook(lambda grad: captured.__setitem__("gradient", grad))
    handle = layer.register_forward_hook(hook)
    try:
        model.zero_grad(set_to_none=True)
        with torch.enable_grad():
            logits = model(x.requires_grad_(True))
            logits[0, class_idx].backward()
        acts, grads = captured["activation"], captured["gradient"]
        cam = torch.relu((grads.mean((2, 3), keepdim=True) * acts).sum(1, keepdim=True))
        cam = torch.nn.functional.interpolate(cam, size=x.shape[-2:], mode="bilinear", align_corners=False)[0, 0]
        return cam.detach()[None, ...]
    finally:
        handle.remove(); model.zero_grad(set_to_none=True)

def deletion_auc_tensor(model, x, cam, class_idx, order, steps=CDFG_STEPS):
    # Each point is made from the original image; normalize by this image's p0.
    h, w = x.shape[-2:]; flat_order = order.reshape(-1)
    variants = []
    for step in range(steps + 1):
        n_remove = round(step * h * w / steps)
        masked = x.clone()
        if n_remove:
            idx = flat_order[:n_remove]
            yy, xx = torch.div(idx, w, rounding_mode="floor"), idx % w
            masked[:, :, yy, xx] = 0.0
        variants.append(masked)
    with torch.no_grad():
        probs = torch.softmax(model(torch.cat(variants, dim=0)), dim=1)[:, class_idx].float().cpu().numpy()
    p0 = max(float(probs[0]), 1e-8)
    return float(np.sum((probs[:-1] / p0 + probs[1:] / p0) * 0.5) / steps)

for model_name in RUN_MODELS:
    for seed in SEEDS:
        ckpt_path = RUNS_DIR / f"{model_name}_seed{seed}_best.pt"
        if not ckpt_path.exists():
            print("SKIP: missing checkpoint", ckpt_path, "Run training cell 09 first."); continue
        model = build_model(model_name).to(DEVICE).eval()
        model.load_state_dict(torch.load(ckpt_path, map_location=DEVICE, weights_only=True))
        layer = target_layer_for(model, model_name)
        # deterministic order and random controls per image, independent of loader ordering
        rows = []
        for index in range(len(test624_df)):
            row = test624_df.iloc[index]
            x, y = CachedDataset(test624_df.iloc[[index]], eval_tf)[0]
            x = x.unsqueeze(0).to(DEVICE); y = int(y)
            cam = gradcam_map(model, x, y, layer)[0, 0]
            cam_order = torch.argsort(cam.flatten(), descending=True, stable=True)
            auc_cam = deletion_auc_tensor(model, x, cam, y, cam_order)
            rnd_aucs = []
            img_seed = int(seed + index * 1009)
            for rep in range(CDFG_RANDOM_REPEATS):
                gen = torch.Generator(device="cpu").manual_seed(img_seed + rep)
                rnd_order = torch.randperm(IMG_SIZE * IMG_SIZE, generator=gen).to(DEVICE)
                rnd_aucs.append(deletion_auc_tensor(model, x, cam, y, rnd_order))
            rows.append(dict(model=model_name, seed=seed, image=row["filename"], source=row["source"],
                             label=y, correct=int(model(x).argmax(1).item() == y),
                             auc_cam=auc_cam, auc_random=float(np.mean(rnd_aucs)),
                             faithfulness=float(np.mean(rnd_aucs) - auc_cam)))
        run_df = pd.DataFrame(rows)
        run_df.to_csv(CDFG_DIR / f"{model_name}_seed{seed}_per_image.csv", index=False)
        for domain, group in run_df.groupby(run_df["source"].astype(str).str.strip().str.lower()):
            CDFG_ROWS.append(dict(model=model_name, seed=seed, domain=domain, n=len(group),
                                  acc=group["correct"].mean(), mean_faithfulness=group["faithfulness"].mean()))
        # equal-class mean prevents class mix from dominating; omit absent classes explicitly.
        run_df["domain"] = run_df["source"].astype(str).str.strip().str.lower()
        means = run_df.groupby(["domain", "label"])["faithfulness"].mean()
        for c in range(NUM_CLASSES):
            if ("bangladesh", c) in means.index and ("international", c) in means.index:
                CDFG_ROWS.append(dict(model=model_name, seed=seed, domain="class_gap", n=c,
                                      acc=np.nan, mean_faithfulness=float(means.loc[("international", c)] - means.loc[("bangladesh", c)])))
        del model; gc.collect(); torch.cuda.empty_cache()

cdfg_df = pd.DataFrame(CDFG_ROWS)
if not cdfg_df.empty:
    cdfg_df.to_csv(CDFG_DIR / "cdfg_domain_seed_metrics.csv", index=False)
    domain_agg = cdfg_df[cdfg_df.domain.isin(["bangladesh", "international"])].groupby(["model", "domain"])[["n", "acc", "mean_faithfulness"]].agg(["mean", "std", "count"])
    gap_rows = []
    for (m, s), sub in cdfg_df.groupby(["model", "seed"]):
        bd = sub[sub.domain == "bangladesh"]["mean_faithfulness"]
        it = sub[sub.domain == "international"]["mean_faithfulness"]
        cg = sub[sub.domain == "class_gap"]["mean_faithfulness"]
        if len(bd) and len(it):
            gap_rows.append(dict(model=m, seed=s, signed_gap_INTL_minus_BD=float(it.iloc[0] - bd.iloc[0]),
                                 abs_mean_gap=abs(float(it.iloc[0] - bd.iloc[0])),
                                 max_abs_class_gap=float(cg.abs().max()) if len(cg) else np.nan,
                                 shared_classes=len(cg)))
    gap_df = pd.DataFrame(gap_rows)
    gap_df.to_csv(CDFG_DIR / "cdfg_gap_per_seed.csv", index=False)
    display(domain_agg); display(gap_df.groupby("model").agg(["mean", "std", "count"]))
    print("Interpretation: signed gap = INTL mean F minus BD mean F; positive means lower mean F on BD. F > 0 means CAM deletion beats random. No result should be quoted until all intended seeds complete.")
else:
    print("No CDFG rows produced. Ensure checkpoints exist and rerun this cell.")
'''

def cell(kind, source):
    return {"cell_type": kind, "metadata": {}, "source": source.splitlines(keepends=True)} | ({"execution_count": None, "outputs": []} if kind == "code" else {})

# Replace prior inserted experiment cells by their stable marker if rerun.
nb["cells"] = [c for c in nb["cells"] if not any(marker in "".join(c.get("source", [])) for marker in ["New Experiments — Few-shot", "14 — FEW-SHOT BANGLADESH", "15 — CROSS-DOMAIN GRAD-CAM"])]
nb["cells"].extend([cell("markdown", markdown), cell("code", fewshot), cell("code", cdfg)])
path.write_text(json.dumps(nb, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"Updated {path}; {len(nb['cells'])} cells")
