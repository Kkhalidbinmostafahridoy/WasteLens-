"""Small desktop UI for human review/correction of generated CAM box proposals.

Run after downloading the Kaggle review folder:
  python review_cam_box_candidates.py --review-dir path/to/wastelens_box_review

Writes reviewed_cam_box_candidates.csv beside the input CSV. The source dataset,
candidate CSV, and model checkpoints are never modified.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
import tkinter as tk
from tkinter import messagebox, ttk

from PIL import Image, ImageTk


CLASSES = ["Cardboard", "Glass", "Metal", "Paper", "Plastic"]


class ReviewApp:
    def __init__(self, review_dir: Path):
        self.review_dir = review_dir
        self.csv_path = review_dir / "cam_box_candidates_review.csv"
        self.progress_path = review_dir / "review_progress.json"
        if not self.csv_path.is_file():
            raise FileNotFoundError(f"Not found: {self.csv_path}")
        with self.csv_path.open(encoding="utf-8-sig", newline="") as f:
            self.rows = list(csv.DictReader(f))
        if not self.rows:
            raise ValueError("Candidate CSV contains no rows")
        self.fields = list(self.rows[0].keys())
        self.index = 0
        self.boxes: list[dict] = []
        self.drag_start: tuple[int, int] | None = None
        self.display_image: Image.Image | None = None
        self.tk_image = None
        self.scale_x = self.scale_y = 1.0
        self.canvas_w, self.canvas_h = 1000, 680
        self._load_progress()

        self.root = tk.Tk()
        self.root.title("WasteLens · Box Review (source data stays unchanged)")
        self.root.geometry("1200x850")
        self.root.minsize(900, 700)

        header = ttk.Frame(self.root, padding=10)
        header.pack(fill="x")
        self.title_var = tk.StringVar()
        ttk.Label(header, textvariable=self.title_var, font=("Segoe UI", 12, "bold")).pack(side="left")
        ttk.Label(header, text="Review the IMAGE; CAM boxes are only suggestions.",
                  foreground="#a33", font=("Segoe UI", 10, "bold")).pack(side="right")

        self.canvas = tk.Canvas(self.root, width=self.canvas_w, height=self.canvas_h,
                                background="#171923", highlightthickness=0)
        self.canvas.pack(padx=10, pady=4, expand=True)
        self.canvas.bind("<ButtonPress-1>", self._start_box)
        self.canvas.bind("<B1-Motion>", self._drag_box)
        self.canvas.bind("<ButtonRelease-1>", self._finish_box)

        controls = ttk.Frame(self.root, padding=8)
        controls.pack(fill="x")
        ttk.Label(controls, text="Box class:").pack(side="left")
        self.class_var = tk.StringVar(value="Cardboard")
        ttk.Combobox(controls, textvariable=self.class_var, values=CLASSES,
                     width=14, state="readonly").pack(side="left", padx=(4, 14))
        ttk.Button(controls, text="Accept suggested boxes", command=self._accept_suggestions).pack(side="left", padx=3)
        ttk.Button(controls, text="Remove last box", command=self._remove_last).pack(side="left", padx=3)
        ttk.Button(controls, text="Clear boxes", command=self._clear_boxes).pack(side="left", padx=3)
        ttk.Button(controls, text="Reject / no object", command=self._mark_reject).pack(side="left", padx=3)
        self.status_var = tk.StringVar(value="pending")
        ttk.Label(controls, text="Status:").pack(side="left", padx=(14, 3))
        ttk.Combobox(controls, textvariable=self.status_var,
                     values=["pending", "accept", "edit", "reject", "no_object"],
                     width=12, state="readonly").pack(side="left")

        nav = ttk.Frame(self.root, padding=8)
        nav.pack(fill="x")
        ttk.Button(nav, text="◀ Previous", command=self._previous).pack(side="left")
        ttk.Button(nav, text="Next ▶", command=self._next).pack(side="left", padx=6)
        ttk.Button(nav, text="Save progress", command=self._save).pack(side="right")
        self.hint_var = tk.StringVar(value="Drag on the image to draw a box. Multiple boxes are supported.")
        ttk.Label(self.root, textvariable=self.hint_var, padding=(10, 0, 10, 10)).pack(anchor="w")
        self._show_current()

    def _load_progress(self) -> None:
        if not self.progress_path.is_file():
            return
        data = json.loads(self.progress_path.read_text(encoding="utf-8"))
        by_id = {row.get("sample_id"): row for row in data}
        for row in self.rows:
            saved = by_id.get(row.get("sample_id"))
            if saved:
                row.update(saved)

    def _current(self) -> dict:
        return self.rows[self.index]

    def _serialize_current(self) -> None:
        row = self._current()
        row["reviewed_boxes_normalized_xyxy"] = json.dumps(self.boxes, separators=(",", ":"))
        row["review_status"] = self.status_var.get()

    def _show_current(self) -> None:
        row = self._current()
        self.canvas.delete("all")
        preview = self.review_dir / row.get("preview_file", "")
        if not preview.is_file():
            self.title_var.set(f"{self.index + 1}/{len(self.rows)} · preview missing: {preview.name}")
            self.hint_var.set("Make sure the previews folder from the Kaggle output is beside this CSV.")
            return
        source = Image.open(preview).convert("RGB")
        self.scale_x = self.canvas_w / source.width
        self.scale_y = self.canvas_h / source.height
        factor = min(self.scale_x, self.scale_y, 1.0)
        new_size = (max(1, round(source.width * factor)), max(1, round(source.height * factor)))
        self.display_image = source.resize(new_size, Image.Resampling.LANCZOS)
        self.scale_x = self.display_image.width / source.width
        self.scale_y = self.display_image.height / source.height
        self.offset_x = (self.canvas_w - self.display_image.width) // 2
        self.offset_y = (self.canvas_h - self.display_image.height) // 2
        self.tk_image = ImageTk.PhotoImage(self.display_image)
        self.canvas.create_image(self.offset_x, self.offset_y, image=self.tk_image, anchor="nw", tags="image")
        self.boxes = json.loads(row.get("reviewed_boxes_normalized_xyxy") or "[]")
        self.status_var.set(row.get("review_status") or "pending")
        self.class_var.set(row.get("folder_class") or "Cardboard")
        self._draw_boxes()
        self.title_var.set(
            f"{self.index + 1}/{len(self.rows)} · {row.get('sample_id')} · "
            f"folder={row.get('folder_class')} · model={row.get('model_top1_class')} "
            f"({float(row.get('model_top1_probability') or 0):.1%})"
        )
        self.hint_var.set("Drag to draw boxes around real waste objects. Ignore background; label each object by material.")

    def _draw_boxes(self) -> None:
        self.canvas.delete("review-box")
        if self.display_image is None:
            return
        for i, box in enumerate(self.boxes, start=1):
            x1 = self.offset_x + box["x1"] * self.display_image.width
            y1 = self.offset_y + box["y1"] * self.display_image.height
            x2 = self.offset_x + box["x2"] * self.display_image.width
            y2 = self.offset_y + box["y2"] * self.display_image.height
            self.canvas.create_rectangle(x1, y1, x2, y2, outline="#00e5a8", width=3, tags="review-box")
            self.canvas.create_text(x1 + 5, y1 + 5, text=f"{i}. {box['class']}", anchor="nw",
                                    fill="#00e5a8", font=("Segoe UI", 11, "bold"), tags="review-box")

    def _start_box(self, event) -> None:
        if self.display_image is None:
            return
        self.drag_start = (event.x, event.y)
        self.canvas.delete("draft")

    def _drag_box(self, event) -> None:
        if self.drag_start:
            self.canvas.delete("draft")
            self.canvas.create_rectangle(*self.drag_start, event.x, event.y,
                                         outline="#ffd166", width=2, dash=(5, 3), tags="draft")

    def _finish_box(self, event) -> None:
        if not self.drag_start or self.display_image is None:
            return
        x0, y0 = self.drag_start
        self.drag_start = None
        left, right = sorted((x0, event.x))
        top, bottom = sorted((y0, event.y))
        left = min(max(left - self.offset_x, 0), self.display_image.width)
        right = min(max(right - self.offset_x, 0), self.display_image.width)
        top = min(max(top - self.offset_y, 0), self.display_image.height)
        bottom = min(max(bottom - self.offset_y, 0), self.display_image.height)
        if right - left < 4 or bottom - top < 4:
            self.canvas.delete("draft")
            return
        self.boxes.append({"class": self.class_var.get(),
                           "x1": round(left / self.display_image.width, 6),
                           "y1": round(top / self.display_image.height, 6),
                           "x2": round(right / self.display_image.width, 6),
                           "y2": round(bottom / self.display_image.height, 6)})
        self.status_var.set("edit")
        self._draw_boxes()

    def _accept_suggestions(self) -> None:
        try:
            suggestions = json.loads(self._current().get("candidate_boxes_normalized_xyxy") or "[]")
        except json.JSONDecodeError:
            suggestions = []
        if not suggestions:
            messagebox.showinfo("No suggestion", "No CAM box was proposed for this image. Draw the box manually if an object is visible.")
            return
        label = self._current().get("folder_class") or self.class_var.get()
        self.boxes = [{"class": label, **{k: b[k] for k in ("x1", "y1", "x2", "y2")}}
                      for b in suggestions]
        self.class_var.set(label)
        self.status_var.set("accept")
        self._draw_boxes()

    def _remove_last(self) -> None:
        if self.boxes:
            self.boxes.pop()
            self.status_var.set("edit")
            self._draw_boxes()

    def _clear_boxes(self) -> None:
        self.boxes = []
        self.status_var.set("no_object")
        self._draw_boxes()

    def _mark_reject(self) -> None:
        self.boxes = []
        self.status_var.set("reject")
        self._draw_boxes()

    def _save(self) -> None:
        self._serialize_current()
        self.progress_path.write_text(json.dumps(self.rows, ensure_ascii=False, indent=2), encoding="utf-8")
        output = self.review_dir / "reviewed_cam_box_candidates.csv"
        with output.open("w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=self.fields, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(self.rows)
        self.hint_var.set(f"Saved progress and {output.name}. Source data and candidates are unchanged.")

    def _move(self, delta: int) -> None:
        self._serialize_current()
        self.index = max(0, min(len(self.rows) - 1, self.index + delta))
        self._show_current()

    def _previous(self) -> None:
        self._move(-1)

    def _next(self) -> None:
        self._move(1)

    def run(self) -> None:
        self.root.mainloop()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--review-dir", required=True, type=Path,
                        help="Folder containing the Kaggle CSV and previews/ directory")
    args = parser.parse_args()
    ReviewApp(args.review_dir).run()


if __name__ == "__main__":
    main()
