"""Convert human-reviewed candidate boxes into a separate YOLO detection dataset.

No source images are modified. Only rows explicitly marked accept/edit/no_object
are exported; pending/rejected rows are excluded. Exact duplicate files are
kept in one split only (the first reviewed occurrence is exported).

Example:
  python scripts/export_reviewed_boxes_yolo.py \
    --dataset-root "D:/path/to/Waste_Dataset" \
    --review-csv "D:/path/to/wastelens_box_review/reviewed_cam_box_candidates.csv" \
    --output-dir "D:/path/to/wastelens_yolo_reviewed" \
  --val-fraction 0.15 --test-fraction 0.15
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
from collections import Counter
from pathlib import Path
from typing import Any
from PIL import Image, ImageOps


CLASSES = ["Cardboard", "Glass", "Metal", "Paper", "Plastic"]
ACCEPTED_STATUSES = {"accept", "edit", "no_object"}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def parse_boxes(row: dict[str, str], row_num: int) -> list[dict[str, Any]]:
    raw = (row.get("reviewed_boxes_normalized_xyxy") or "").strip()
    if not raw or raw == "[]":
        return []
    try:
        boxes = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ValueError(f"CSV row {row_num}: malformed reviewed box JSON: {exc}") from exc
    if not isinstance(boxes, list):
        raise ValueError(f"CSV row {row_num}: reviewed boxes must be a JSON list")
    checked = []
    for i, box in enumerate(boxes, start=1):
        if not isinstance(box, dict):
            raise ValueError(f"CSV row {row_num}, box {i}: expected JSON object")
        cls = str(box.get("class", ""))
        if cls not in CLASSES:
            raise ValueError(f"CSV row {row_num}, box {i}: unknown class {cls!r}")
        try:
            x1, y1, x2, y2 = (float(box[k]) for k in ("x1", "y1", "x2", "y2"))
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError(f"CSV row {row_num}, box {i}: needs numeric x1,y1,x2,y2") from exc
        if not (0 <= x1 < x2 <= 1 and 0 <= y1 < y2 <= 1):
            raise ValueError(f"CSV row {row_num}, box {i}: invalid normalized bounds {(x1, y1, x2, y2)}")
        checked.append({"class": cls, "x1": x1, "y1": y1, "x2": x2, "y2": y2})
    return checked


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-root", required=True, type=Path)
    parser.add_argument("--review-csv", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--val-fraction", type=float, default=0.15)
    parser.add_argument("--test-fraction", type=float, default=0.15)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()
    if not args.dataset_root.is_dir():
        raise FileNotFoundError(f"Dataset root not found: {args.dataset_root}")
    if not args.review_csv.is_file():
        raise FileNotFoundError(f"Review CSV not found: {args.review_csv}")
    if not 0 < args.val_fraction < 1 or not 0 < args.test_fraction < 1 or args.val_fraction + args.test_fraction >= 1:
        raise ValueError("val/test fractions must be > 0 and their sum must be < 1")

    with args.review_csv.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    eligible = []
    excluded = Counter()
    seen_hashes: set[str] = set()
    duplicate_rows = 0
    for row_num, row in enumerate(rows, start=2):
        status = (row.get("review_status") or "pending").strip().lower()
        if status not in ACCEPTED_STATUSES:
            excluded[status] += 1
            continue
        rel = Path(row.get("image_relative_path") or "")
        if rel.is_absolute() or ".." in rel.parts:
            raise ValueError(f"CSV row {row_num}: image path must be relative to dataset root")
        source = (args.dataset_root / rel).resolve()
        root = args.dataset_root.resolve()
        if root not in source.parents or not source.is_file() or source.suffix.lower() not in IMAGE_EXTS:
            raise FileNotFoundError(f"CSV row {row_num}: image path is missing/unsafe: {source}")
        boxes = parse_boxes(row, row_num)
        if status != "no_object" and not boxes:
            raise ValueError(f"CSV row {row_num}: status={status!r} but no reviewed boxes; draw boxes or mark no_object")
        digest = hashlib.sha256(source.read_bytes()).hexdigest()
        if digest in seen_hashes:
            duplicate_rows += 1
            continue
        seen_hashes.add(digest)
        eligible.append({"row": row, "source": source, "relative": rel.as_posix(),
                         "boxes": boxes, "sha256": digest, "status": status})

    if not eligible:
        raise RuntimeError("No reviewed rows are ready. Review boxes and mark rows accept, edit, or no_object first.")

    rng = random.Random(args.seed)
    split_by_hash: dict[str, str] = {}
    stratified: dict[str, list[dict[str, Any]]] = {}
    for item in eligible:
        # Stratify using the human-checked image folder class; any additional
        # object classes in the same image remain represented in its boxes.
        stratified.setdefault(item["row"].get("folder_class", "unknown"), []).append(item)
    for group in stratified.values():
        rng.shuffle(group)
        n = len(group)
        n_test = max(1, round(n * args.test_fraction)) if n >= 3 else 0
        n_val = max(1, round(n * args.val_fraction)) if n - n_test >= 2 else 0
        if n_test + n_val >= n:
            n_test = max(0, n - 2)
            n_val = 1 if n >= 2 else 0
        for item in group[:n_test]:
            split_by_hash[item["sha256"]] = "test"
        for item in group[n_test:n_test + n_val]:
            split_by_hash[item["sha256"]] = "val"
        for item in group[n_test + n_val:]:
            split_by_hash[item["sha256"]] = "train"

    # Refuse to overwrite a non-empty destination to protect prior results.
    if args.output_dir.exists() and any(args.output_dir.iterdir()):
        raise FileExistsError(f"Output folder is not empty; choose a new path: {args.output_dir}")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    counts = {split: Counter() for split in ("train", "val", "test")}
    manifest = []
    for i, item in enumerate(eligible):
        split = split_by_hash[item["sha256"]]
        stem = f"{i:06d}_{item['sha256'][:10]}"
        suffix = item["source"].suffix.lower()
        image_out = args.output_dir / "images" / split / f"{stem}{suffix}"
        label_out = args.output_dir / "labels" / split / f"{stem}.txt"
        image_out.parent.mkdir(parents=True, exist_ok=True)
        label_out.parent.mkdir(parents=True, exist_ok=True)
        # The reviewer sees EXIF-corrected previews; save an EXIF-normalized
        # training copy so pixel orientation and normalized boxes stay aligned.
        with Image.open(item["source"]) as opened:
            normalized_image = ImageOps.exif_transpose(opened).convert("RGB")
            normalized_image.save(image_out)
        lines = []
        for box in item["boxes"]:
            cx, cy = (box["x1"] + box["x2"]) / 2, (box["y1"] + box["y2"]) / 2
            w, h = box["x2"] - box["x1"], box["y2"] - box["y1"]
            class_id = CLASSES.index(box["class"])
            lines.append(f"{class_id} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}")
            counts[split][box["class"]] += 1
        label_out.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        manifest.append({"export_name": stem, "split": split, "source_relative_path": item["relative"],
                         "sha256": item["sha256"], "review_status": item["status"],
                         "object_count": len(item["boxes"])})

    # Relative root keeps the exported dataset portable when uploaded to Kaggle.
    yaml_lines = ["path: .",
                  "train: images/train", "val: images/val", "test: images/test", "names:"]
    yaml_lines.extend(f"  {i}: {name}" for i, name in enumerate(CLASSES))
    (args.output_dir / "data.yaml").write_text("\n".join(yaml_lines) + "\n", encoding="utf-8")
    (args.output_dir / "export_manifest.json").write_text(json.dumps({
        "format": "YOLO detection labels (class_id x_center y_center width height; normalized)",
        "source_dataset_modified": False,
        "source_checkpoint_modified": False,
        "classes": CLASSES,
        "reviewed_images_exported": len(eligible),
        "exact_duplicate_rows_skipped": duplicate_rows,
        "excluded_rows_by_review_status": dict(excluded),
        "boxes_by_split_and_class": {s: dict(c) for s, c in counts.items()},
        "seed": args.seed,
        "validation_fraction": args.val_fraction,
        "test_fraction": args.test_fraction,
        "images": manifest,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"YOLO dataset written to: {args.output_dir.resolve()}")
    print(f"Images: {len(eligible)}; exact duplicate rows skipped: {duplicate_rows}; excluded rows: {dict(excluded)}")
    print(f"Class order in data.yaml: {CLASSES}")
    print("Source dataset and classifier checkpoints were read-only.")


if __name__ == "__main__":
    main()
