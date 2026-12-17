"""Generate review-only Grad-CAM box proposals from the Kaggle waste dataset.

These boxes are weak proposals, NOT ground-truth annotations and NOT detections.
The source dataset is read-only; all outputs go to --output-dir.

Example (Kaggle):
  python /kaggle/working/generate_cam_box_candidates.py \
    --dataset-root /kaggle/input/notebooks/kbmhkhan/full-final-waste-dataset-structure/Waste_Dataset \
    --checkpoint /kaggle/input/<checkpoint-input>/mobilenet_v3_large/best.pt \
    --output-dir /kaggle/working/wastelens_box_review \
    --per-class 250

The checkpoint must be a compatible five-class MobileNetV3-Large state dict.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
import zipfile
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image, ImageDraw, ImageFont, ImageOps
from torchvision import models, transforms


CLASSES = ["Cardboard", "Glass", "Metal", "Paper", "Plastic"]
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


def create_model() -> nn.Module:
    model = models.mobilenet_v3_large(weights=None)
    model.classifier[3] = nn.Linear(1280, len(CLASSES))
    return model


def load_state(path: Path, device: torch.device) -> nn.Module:
    model = create_model()
    try:
        checkpoint = torch.load(path, map_location=device, weights_only=True)
    except TypeError:  # Older Kaggle torch
        checkpoint = torch.load(path, map_location=device)
    if isinstance(checkpoint, nn.Module):
        state = checkpoint.state_dict()
    elif isinstance(checkpoint, dict):
        state = next((checkpoint[k] for k in ("state_dict", "model_state_dict", "model")
                      if k in checkpoint and isinstance(checkpoint[k], dict)), checkpoint)
    else:
        raise TypeError(f"Unsupported checkpoint content: {type(checkpoint).__name__}")
    state = {(k[7:] if k.startswith("module.") else k): v for k, v in state.items()}
    model.load_state_dict(state, strict=True)
    model.to(device).eval()
    return model


def class_from_path(path: Path) -> str | None:
    by_lower = {name.lower(): name for name in CLASSES}
    for part in reversed(path.parts[:-1]):
        if part.lower().strip().replace("_", " ") in by_lower:
            return by_lower[part.lower().strip().replace("_", " ")]
    return None


def collect_images(root: Path, per_class: int, seed: int) -> list[tuple[Path, str]]:
    buckets: dict[str, list[Path]] = {c: [] for c in CLASSES}
    for p in root.rglob("*"):
        if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
            label = class_from_path(p)
            if label:
                buckets[label].append(p)
    rng = random.Random(seed)
    chosen: list[tuple[Path, str]] = []
    for label in CLASSES:
        paths = sorted(buckets[label])
        if per_class > 0 and len(paths) > per_class:
            paths = rng.sample(paths, per_class)
        chosen.extend((p, label) for p in paths)
    if not chosen:
        raise RuntimeError(
            "No class-folder images found. Expected a parent folder named Cardboard, "
            "Glass, Metal, Paper, or Plastic beneath --dataset-root."
        )
    return chosen


def component_boxes(cam: np.ndarray, threshold: float, min_area: int, max_boxes: int) -> list[dict[str, Any]]:
    mask = cam >= threshold
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    boxes: list[dict[str, Any]] = []
    for sy in range(h):
        for sx in range(w):
            if not mask[sy, sx] or seen[sy, sx]:
                continue
            stack = [(sy, sx)]
            seen[sy, sx] = True
            pts_y: list[int] = []
            pts_x: list[int] = []
            while stack:
                y, x = stack.pop()
                pts_y.append(y)
                pts_x.append(x)
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
            if len(pts_x) < min_area:
                continue
            x1, x2 = min(pts_x) / w, (max(pts_x) + 1) / w
            y1, y2 = min(pts_y) / h, (max(pts_y) + 1) / h
            vals = cam[pts_y, pts_x]
            boxes.append({"x1": x1, "y1": y1, "x2": x2, "y2": y2,
                          "mean_activation": float(vals.mean()),
                          "peak_activation": float(vals.max()),
                          "cam_cells": len(pts_x)})
    boxes.sort(key=lambda b: (b["mean_activation"], b["peak_activation"], b["cam_cells"]), reverse=True)
    return boxes[:max_boxes]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", required=True, type=Path)
    parser.add_argument("--checkpoint", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--per-class", type=int, default=250,
                        help="Balanced initial human-review sample per class; 0 means all images.")
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--cam-threshold", type=float, default=0.40)
    parser.add_argument("--max-boxes", type=int, default=3)
    args = parser.parse_args()

    if not args.dataset_root.is_dir():
        raise FileNotFoundError(f"Dataset root does not exist: {args.dataset_root}")
    if not args.checkpoint.is_file():
        raise FileNotFoundError(f"Checkpoint does not exist: {args.checkpoint}")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    preview_dir = args.output_dir / "previews"
    preview_dir.mkdir(exist_ok=True)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}")
    model = load_state(args.checkpoint, device)
    target_layer = model.features[16]
    preprocess = transforms.Compose([
        transforms.Resize((224, 224)), transforms.ToTensor(),
        transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
    ])
    selected = collect_images(args.dataset_root, args.per_class, args.seed)
    print("Selected images by folder class:", {c: sum(y == c for _, y in selected) for c in CLASSES})

    rows: list[dict[str, Any]] = []
    for idx, (image_path, folder_label) in enumerate(selected, start=1):
        try:
            image = ImageOps.exif_transpose(Image.open(image_path)).convert("RGB")
            tensor = preprocess(image).unsqueeze(0).to(device)
            captured: dict[str, torch.Tensor] = {}
            fwd = target_layer.register_forward_hook(lambda _m, _i, out: captured.__setitem__("a", out))
            bwd = target_layer.register_full_backward_hook(lambda _m, _gi, go: captured.__setitem__("g", go[0]))
            model.zero_grad(set_to_none=True)
            logits = model(tensor)
            probs = F.softmax(logits.detach(), dim=1)[0]
            target_idx = CLASSES.index(folder_label)
            logits[0, target_idx].backward()
            fwd.remove(); bwd.remove()
            if "a" not in captured or "g" not in captured:
                raise RuntimeError("Grad-CAM hooks did not capture tensors")
            weights = captured["g"].mean(dim=(2, 3), keepdim=True)
            cam = torch.relu((weights * captured["a"]).sum(dim=1, keepdim=True))
            cam = F.interpolate(cam, size=(image.height, image.width), mode="bilinear", align_corners=False)[0, 0]
            cam = cam.detach().cpu().numpy()
            cmin, cmax = float(cam.min()), float(cam.max())
            cam = (cam - cmin) / max(cmax - cmin, 1e-8)
            small = F.interpolate(torch.from_numpy(cam).float()[None, None], size=(7, 7), mode="area")[0, 0].numpy()
            boxes = component_boxes(small, args.cam_threshold, min_area=1, max_boxes=args.max_boxes)
            prediction_idx = int(probs.argmax().item())

            draw = ImageDraw.Draw(image)
            for rank, box in enumerate(boxes, start=1):
                x1, y1 = int(box["x1"] * image.width), int(box["y1"] * image.height)
                x2, y2 = int(box["x2"] * image.width), int(box["y2"] * image.height)
                draw.rectangle((x1, y1, x2, y2), outline=(255, 48, 48), width=max(3, image.width // 300))
                draw.text((x1 + 3, y1 + 3), f"CAM proposal {rank} · {folder_label}", fill=(255, 255, 0))
            if not boxes:
                draw.text((10, 10), "NO CAM BOX — draw manually or reject", fill=(255, 255, 0))

            digest = hashlib.sha1(str(image_path).encode("utf-8")).hexdigest()[:12]
            sample_id = f"{idx:05d}_{digest}"
            preview_name = sample_id + ".jpg"
            image.thumbnail((1200, 1200))
            image.save(preview_dir / preview_name, quality=88)
            rel_path = image_path.relative_to(args.dataset_root).as_posix()
            rows.append({
                "sample_id": sample_id,
                "image_relative_path": rel_path,
                "folder_class": folder_label,
                "model_top1_class": CLASSES[prediction_idx],
                "model_top1_probability": round(float(probs[prediction_idx]), 6),
                "cam_target_class": folder_label,
                "candidate_boxes_normalized_xyxy": json.dumps(boxes, separators=(",", ":")),
                "preview_file": f"previews/{preview_name}",
                "review_status": "pending",
                "reviewed_boxes_normalized_xyxy": "",
                "reviewer_note": "",
            })
        except Exception as exc:
            rows.append({"sample_id": f"error_{idx:05d}", "image_relative_path": str(image_path),
                         "folder_class": folder_label, "review_status": "generation_error",
                         "reviewer_note": f"{type(exc).__name__}: {exc}"})
        if idx % 25 == 0 or idx == len(selected):
            print(f"Processed {idx}/{len(selected)}")

    csv_path = args.output_dir / "cam_box_candidates_review.csv"
    fields = sorted({key for row in rows for key in row})
    with csv_path.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)

    readme = args.output_dir / "REVIEW_INSTRUCTIONS.txt"
    readme.write_text(
        "CAM BOX CANDIDATES — HUMAN REVIEW REQUIRED\n\n"
        "These red rectangles come from Grad-CAM on a 7x7 feature map. They are weak proposals, "
        "not object detections and not ground truth. Never train from rows still marked pending.\n\n"
        "Review each preview against the original image. Set review_status to accept, edit, reject, "
        "or no_object. If accepted/edited, enter the corrected box(es) as JSON in "
        "reviewed_boxes_normalized_xyxy using the shape [{\"class\":\"Glass\",\"x1\":0.1,\"y1\":0.2,\"x2\":0.8,\"y2\":0.9}]. "
        "Coordinates are normalized 0..1 relative to the ORIGINAL image, not the preview. "
        "For multiple visible waste items, enter multiple boxes.\n\n"
        "The source dataset and source checkpoint are only read; outputs are written to this review folder.\n",
        encoding="utf-8",
    )
    archive = args.output_dir / "wastelens_box_review.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as zf:
        for item in args.output_dir.rglob("*"):
            if item.is_file() and item != archive:
                zf.write(item, item.relative_to(args.output_dir))
    print(f"Review package written to: {args.output_dir}")
    print(f"CSV: {csv_path}")
    print(f"Downloadable review archive: {archive}")


if __name__ == "__main__":
    main()
