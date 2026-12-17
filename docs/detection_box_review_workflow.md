# WasteLens box-candidate review workflow

This is an add-on workflow. It does not edit the Kaggle source dataset, the existing classification results, or production classifier checkpoints.

## 1. Generate a balanced candidate package in Kaggle

1. Download `scripts/WasteLens_CAM_Box_Candidate_Generator.ipynb` from this project and upload it as a new Kaggle notebook.
2. Add `full-final-waste-dataset-structure` as a notebook Input.
3. Add a compatible five-class MobileNetV3-Large checkpoint as another Input. It must match the architecture in `backend/app/ml/model_factory.py`; a classifier checkpoint cannot itself predict object boxes.
4. In the first code cell, set `CHECKPOINT_PATH` to the exact `.pt`/`.pth` path shown in Kaggle's Input panel. Keep the dataset path if it exists; otherwise use the path shown there.
5. Run the cell. GPU is preferred; the candidate generator also falls back to CPU. If using CPU, set `PER_CLASS = 25` or `50` first for a small pilot; on GPU, use the default 250 images per class (1,250 balanced images). It writes `wastelens_box_review.zip` under `/kaggle/working`.
6. Download and extract that ZIP to a local folder.

If the checkpoint is inside a ZIP, extract it into `/kaggle/working` first and point `CHECKPOINT_PATH` to the extracted compatible MobileNet checkpoint. Do not substitute a CLIP or generic YOLO checkpoint.

## 2. Review/correct the boxes

Run from the project root on Windows:

```powershell
python scripts/review_cam_box_candidates.py --review-dir "C:\path\to\wastelens_box_review"
```

For each image:

- Check whether every visible waste object is boxed tightly, with no unrelated background included.
- Confirm the material class for each object. A folder class or model prediction can be wrong.
- Use **Accept suggested boxes** only when the red proposals actually match the object. Otherwise draw corrected boxes on the image; choose the class first. Use multiple boxes when multiple waste objects are visible.
- Choose **no_object** if the image contains no waste object, or **reject** if it is unsuitable/ambiguous. Do not leave reviewed images as `pending`.
- Save progress as you go. The output `reviewed_cam_box_candidates.csv` is separate from the source candidate CSV.

The coordinates saved by the review tool are normalized to the image dimensions. After review, create a separate YOLO-format train/validation/test folder from only those rows:

```powershell
python scripts/export_reviewed_boxes_yolo.py `
  --dataset-root "D:\path\to\Waste_Dataset" `
  --review-csv "D:\path\to\wastelens_box_review\reviewed_cam_box_candidates.csv" `
  --output-dir "D:\path\to\wastelens_yolo_reviewed" `
  --val-fraction 0.15 --test-fraction 0.15
```

The exporter excludes pending/rejected rows, rejects malformed boxes, keeps exact duplicate files out of separate splits, and writes a separate `images/`, `labels/`, `data.yaml`, and audit manifest. The 15% test split remains held back for final evaluation; detector training should only consume this exported human-reviewed folder, never unreviewed CAM proposals.

## 3. Train/evaluate the separate detector

1. Upload the completed `wastelens_yolo_reviewed` folder as a Kaggle Dataset and attach it to a new GPU notebook. The generated YAML uses `path: .` so it can be moved with its images/labels.
2. Upload `scripts/WasteLens_Reviewed_Box_Detector_Training.ipynb` into Kaggle, set `DATA_YAML` to the attached dataset's `data.yaml`, enable a GPU, and run all cells. This training notebook requires a CUDA GPU as written; TPU is not supported by its Ultralytics training call. Internet must be available if Kaggle needs to download the pretrained YOLO26n detector weights/package.
3. Download the output `wastelens_detector_reviewed_training.zip`. It contains the independent detector checkpoint, held-out test metrics, and a small visual prediction audit.

The existing five-class image-classifier checkpoints cannot directly become box detectors; this training notebook starts from generic pretrained detection weights and learns from your reviewed boxes. Integrating the trained detector into the webapp is the next step after examining the test metrics and visual audit. No training is run from this workspace.

## Current boundary

This workspace has the four classification checkpoints but not the Kaggle image files locally. The Kaggle notebook must be run with the dataset and compatible checkpoint attached. The CAM candidates are coarse suggestions, not guaranteed boxes; the human review is the annotation step. Begin with this balanced 1,250-image subset, inspect its quality and class balance, then decide whether more labels are needed before detector training.
