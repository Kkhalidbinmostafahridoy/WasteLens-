"""
RegionTourService — Fixed-View Crop Analysis, Model Inference & XAI Tour

Performs real:
1. Primary classification & Grad-CAM attribution
2. Fixed full-image, grid, and context crop generation
3. Model inference per crop (reusing loaded model instances)
4. Grad-CAM generation per crop
5. Aggregated crop-view metrics & latency breakdown

These predefined crops are classifier views, not object detections or
ground-truth bounding boxes.
"""

import time
import io
import base64
from typing import Dict, List, Any, Optional
from PIL import Image
import numpy as np

from app.services.cascade_service import ProductionCascadeService
from app.services.gradcam_service import GradCAMService
from app.core.config import CLASSES, settings
from app.core.logging import logger

HIGH_VIEW_SCORE_THRESHOLD = 0.85
POSSIBLE_VIEW_SCORE_THRESHOLD = 0.65

class RegionTourService:
    def __init__(self, cascade_service: ProductionCascadeService, gradcam_service: GradCAMService):
        self.cascade_service = cascade_service
        self.gradcam_service = gradcam_service

    def inspect_single_region(
        self,
        image: Image.Image,
        region_id: int,
        norm_x: float,
        norm_y: float,
        norm_w: float,
        norm_h: float,
        region_label: str = "region",
        prediction_response=None,
        xai_bundle: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Extracts a real crop based on normalized bbox coordinates [0..1],
        runs model inference on the crop, generates crop-level Grad-CAM,
        and returns actual calculated metrics.
        """
        start_t = time.perf_counter()
        orig_w, orig_h = image.size

        # Convert normalized bbox to pixel coordinates with clamping
        x1 = max(0, min(orig_w - 1, int(norm_x * orig_w)))
        y1 = max(0, min(orig_h - 1, int(norm_y * orig_h)))
        x2 = max(x1 + 10, min(orig_w, int((norm_x + norm_w) * orig_w)))
        y2 = max(y1 + 10, min(orig_h, int((norm_y + norm_h) * orig_h)))

        crop_img = image.crop((x1, y1, x2, y2)).convert("RGB")

        # Base64 encode crop
        buf = io.BytesIO()
        crop_img.save(buf, format="JPEG", quality=85)
        crop_b64 = f"data:image/jpeg;base64,{base64.b64encode(buf.getvalue()).decode('utf-8')}"

        # Real model inference on crop
        if prediction_response is None:
            t_infer_start = time.perf_counter()
            crop_resp = self.cascade_service.predict_image(crop_img)
            pred = crop_resp.prediction
            infer_ms = round((time.perf_counter() - t_infer_start) * 1000, 2)
        else:
            pred = prediction_response.prediction
            infer_ms = pred.model_inference_time_ms

        # Real Grad-CAM on crop
        if xai_bundle is None:
            t_xai_start = time.perf_counter()
            target_idx = CLASSES.index(pred.predicted_class) if pred.predicted_class in CLASSES else 0
            crop_xai = self.gradcam_service.generate_explanation_bundle(
                crop_img, target_idx, pred.predicted_class, pred.confidence,
                include_faithfulness=False,
            )
            xai_ms = round((time.perf_counter() - t_xai_start) * 1000, 2)
        else:
            crop_xai = xai_bundle
            xai_ms = 0.0

        total_ms = round((time.perf_counter() - start_t) * 1000, 2)

        return {
            "region_id": region_id,
            "region_label": region_label,
            "bbox": {"x": x1, "y": y1, "width": x2 - x1, "height": y2 - y1},
            "normalized_bbox": {
                "x": round(norm_x, 4),
                "y": round(norm_y, 4),
                "width": round(norm_w, 4),
                "height": round(norm_h, 4)
            },
            "crop_base64": crop_b64,
            "prediction": pred.predicted_class,
            "confidence": pred.confidence,
            "model": pred.models_used[0] if pred.models_used else settings.MODEL_NAME,
            "models_used": pred.models_used,
            "class_probabilities": pred.probabilities,
            "inference_ms": pred.model_inference_time_ms or infer_ms,
            "xai_ms": xai_ms,
            "inference_reused_from_primary": prediction_response is not None,
            "xai_reused_from_primary": xai_bundle is not None,
            "total_ms": total_ms,
            "gradcam": {
                "available": crop_xai.get("available", False),
                "coverage_percent": crop_xai.get("xai_stats", {}).get("coverage_percent") if crop_xai.get("xai_stats") else None,
                "peak_activation": crop_xai.get("xai_stats", {}).get("raw_peak_activation") if crop_xai.get("xai_stats") else None,
                "heatmap_base64": crop_xai.get("heatmap_base64")
            },
            "_xai_stats": crop_xai.get("xai_stats") or {},
        }

    def run_full_region_tour(self, image: Image.Image) -> Dict[str, Any]:
        """
        Runs complete point-by-point fixed-view crop analysis:
        1. Primary Model Inference & Grad-CAM
        2. Generate predefined full-image, grid, and context crops
        3. Run model inference on each crop
        4. Generate XAI for each crop
        5. Aggregated tour results & summary
        """
        total_start = time.perf_counter()
        orig_w, orig_h = image.size

        # Step 1: Primary Pass
        t_primary_start = time.perf_counter()
        primary_resp = self.cascade_service.predict_image(image)
        primary_pred = primary_resp.prediction
        primary_infer_ms = round((time.perf_counter() - t_primary_start) * 1000, 2)

        target_idx = CLASSES.index(primary_pred.predicted_class) if primary_pred.predicted_class in CLASSES else 0
        t_primary_xai = time.perf_counter()
        primary_xai = self.gradcam_service.generate_explanation_bundle(
            image, target_idx, primary_pred.predicted_class, primary_pred.confidence
        )
        primary_xai_ms = round((time.perf_counter() - t_primary_xai) * 1000, 2)

        xai_stats = primary_xai.get("xai_stats") or {}
        # Step 2: Fixed 13-view analysis: full image, a 3x3 grid, and three
        # additional contextual crops. These are classifier views, not object
        # detections; crop probabilities are supporting evidence only.
        region_specs = [
            ("Full Image", 0.0, 0.0, 1.0, 1.0),
            ("Left-Top", 0.0, 0.0, 0.36, 0.36),
            ("Center-Top", 0.32, 0.0, 0.36, 0.36),
            ("Right-Top", 0.64, 0.0, 0.36, 0.36),
            ("Left-Center", 0.0, 0.32, 0.36, 0.36),
            ("Center", 0.32, 0.32, 0.36, 0.36),
            ("Right-Center", 0.64, 0.32, 0.36, 0.36),
            ("Left-Bottom", 0.0, 0.64, 0.36, 0.36),
            ("Center-Bottom", 0.32, 0.64, 0.36, 0.36),
            ("Right-Bottom", 0.64, 0.64, 0.36, 0.36),
            ("Top Half", 0.0, 0.0, 1.0, 0.5),
            ("Bottom Half", 0.0, 0.5, 1.0, 0.5),
            ("Center Crop", 0.2, 0.2, 0.6, 0.6),
        ]

        # Step 2: Crop & Inference Tour
        region_results: List[Dict[str, Any]] = []
        region_infer_total_ms = 0.0
        region_xai_total_ms = 0.0

        for region_id, (label, norm_x, norm_y, norm_w, norm_h) in enumerate(region_specs, 1):
            res = self.inspect_single_region(
                image=image,
                region_id=region_id,
                norm_x=norm_x,
                norm_y=norm_y,
                norm_w=norm_w,
                norm_h=norm_h,
                region_label=label,
                prediction_response=primary_resp if label == "Full Image" else None,
                xai_bundle=primary_xai if label == "Full Image" else None,
            )
            # Use this crop's own Grad-CAM metrics. They describe gradient
            # association, not causal evidence or object localization.
            crop_stats = (res.get("gradcam") or {})
            crop_xai_stats = res.get("_xai_stats") or {}
            crop_hotspots = crop_xai_stats.get("hotspots") or []
            res["activation_score"] = max(
                (float(h.get("activation", 0.0)) for h in crop_hotspots), default=0.0
            )
            res["peak_activation"] = float(crop_stats.get("peak_activation") or 0.0)
            res["coverage"] = round(norm_w * norm_h * 100.0, 1)
            res.pop("_xai_stats", None)
            res["view_type"] = "full_image" if label == "Full Image" else (
                "grid" if label in {"Left-Top", "Center-Top", "Right-Top", "Left-Center", "Center", "Right-Center", "Left-Bottom", "Center-Bottom", "Right-Bottom"} else "context_crop"
            )
            class_scores = {
                str(name): float(score)
                for name, score in (res.get("class_probabilities") or {}).items()
            }
            top_class, top_score = max(class_scores.items(), key=lambda item: item[1]) if class_scores else (None, 0.0)
            res["view_top_class"] = top_class
            res["view_top_probability"] = round(top_score, 4)
            res["view_confidence_tier"] = (
                "high" if top_score >= HIGH_VIEW_SCORE_THRESHOLD else
                "possible" if top_score >= POSSIBLE_VIEW_SCORE_THRESHOLD else
                "no_confident_class"
            )

            region_results.append(res)
            if label != "Full Image":
                region_infer_total_ms += res["inference_ms"]
                region_xai_total_ms += res["xai_ms"]

        total_tour_ms = round((time.perf_counter() - total_start) * 1000, 2)

        # Calculate real summary metrics
        avg_conf = (
            round(sum(r["confidence"] for r in region_results) / len(region_results), 4)
            if region_results else primary_pred.confidence
        )
        max_act = (
            max(r["activation_score"] for r in region_results)
            if region_results else (xai_stats.get("raw_peak_activation") or 0.0)
        )

        class_names = list(primary_pred.probabilities.keys())
        class_support = {
            class_name: round(
                sum(float(region["class_probabilities"].get(class_name, 0.0)) for region in region_results)
                / max(1, len(region_results)),
                4,
            )
            for class_name in class_names
        }
        confident_region_counts = {
            class_name: sum(
                float(region["class_probabilities"].get(class_name, 0.0)) >= 0.65
                for region in region_results
            )
            for class_name in class_names
        }
        confident_grid_counts = {
            class_name: sum(
                region["view_type"] == "grid"
                and float(region["class_probabilities"].get(class_name, 0.0)) >= 0.65
                for region in region_results
            )
            for class_name in class_names
        }
        grid_regions = [region for region in region_results if region["view_type"] == "grid"]
        grid_class_mean_probability = {
            class_name: round(
                sum(float(region["class_probabilities"].get(class_name, 0.0)) for region in grid_regions)
                / max(1, len(grid_regions)),
                4,
            )
            for class_name in class_names
        }
        high_grid_counts = {
            class_name: sum(float(region["class_probabilities"].get(class_name, 0.0)) >= HIGH_VIEW_SCORE_THRESHOLD for region in grid_regions)
            for class_name in class_names
        }
        possible_grid_counts = {
            class_name: sum(
                POSSIBLE_VIEW_SCORE_THRESHOLD <= float(region["class_probabilities"].get(class_name, 0.0)) < HIGH_VIEW_SCORE_THRESHOLD
                for region in grid_regions
            )
            for class_name in class_names
        }
        low_grid_counts = {
            class_name: sum(float(region["class_probabilities"].get(class_name, 0.0)) < POSSIBLE_VIEW_SCORE_THRESHOLD for region in grid_regions)
            for class_name in class_names
        }
        grid_tier_counts = {
            tier: sum(region["view_confidence_tier"] == tier for region in grid_regions)
            for tier in ("high", "possible", "no_confident_class")
        }
        primary_class_grid_views = [
            region for region in grid_regions
            if region["class_probabilities"].get(primary_pred.predicted_class) is not None
        ]
        highest_primary_class_grid_view = max(
            primary_class_grid_views,
            key=lambda region: float(region["class_probabilities"].get(primary_pred.predicted_class, 0.0)),
            default=None,
        )

        return {
            "image_size": {"width": orig_w, "height": orig_h},
            "primary_prediction": {
                "class": primary_pred.predicted_class,
                "confidence": primary_pred.confidence,
                "model": ", ".join(primary_pred.models_used),
                "cascade_triggered": primary_pred.path == "verification",
                "inference_ms": primary_infer_ms,
                "xai_ms": primary_xai_ms,
                "heatmap_base64": primary_xai.get("heatmap_base64"),
                "xai_stats": xai_stats,
            },
            "regions_count": len(region_results),
            "regions": region_results,
            "performance": {
                "primary_inference_ms": primary_infer_ms,
                "primary_xai_ms": primary_xai_ms,
                "regions_total_inference_ms": round(region_infer_total_ms, 2),
                "regions_total_xai_ms": round(region_xai_total_ms, 2),
                "total_region_inspection_ms": total_tour_ms,
            },
            "summary": {
                "primary_class": primary_pred.predicted_class,
                "regions_inspected": len(region_results),
                "average_region_confidence": avg_conf,
                "highest_region_activation": max_act,
                "class_support_mean_probability": class_support,
                "grid_class_mean_probability": grid_class_mean_probability,
                "confident_region_counts": confident_region_counts,
                "confident_grid_counts": confident_grid_counts,
                "high_probability_grid_counts": high_grid_counts,
                "possible_probability_grid_counts": possible_grid_counts,
                "low_probability_grid_counts": low_grid_counts,
                "grid_view_confidence_tier_counts": grid_tier_counts,
                "grid_region_count": len(grid_regions),
                "confidence_threshold": POSSIBLE_VIEW_SCORE_THRESHOLD,
                "high_confidence_threshold": HIGH_VIEW_SCORE_THRESHOLD,
                "highest_primary_class_grid_view": ({
                    "region_label": highest_primary_class_grid_view["region_label"],
                    "probability": round(float(highest_primary_class_grid_view["class_probabilities"].get(primary_pred.predicted_class, 0.0)), 4),
                } if highest_primary_class_grid_view else None),
                "aggregation_note": "The original full-image prediction remains the final result. Per-crop softmax values describe classifier scores for predefined views; they are not object detections, accuracy estimates, or ground-truth evidence, and they do not override the full-image prediction.",
            }
        }
