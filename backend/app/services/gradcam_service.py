import base64
import io
import time
import threading
from typing import Dict, List, Tuple, Any, Optional
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from app.core.logging import logger
from app.ml.preprocessing import transform

# ─── Hotspot Extraction Hyperparameters ──────────────────────────────────────
# These are algorithmic thresholds, not data-derived — intentionally constant
# for reproducibility. Documented here for thesis transparency.
HOTSPOT_THRESHOLD: float = 0.40   # Normalized activation threshold for region mask
MAX_HOTSPOTS: int = 3              # Maximum number of ranked attention regions to return
# ─────────────────────────────────────────────────────────────────────────────

# Thread-safe storage for activations and gradients
_hook_data: Dict[int, Dict[str, torch.Tensor]] = {}

class GradCAMService:
    """
    Quantitative & Faithful Grad-CAM Explainer Service for EcoVision AI.
    Runs on MobileNetV3-Large for path-independent explainability consistency.
    """
    
    def __init__(self, model: nn.Module, temperature: float = 1.0):
        if temperature <= 0:
            raise ValueError("temperature must be greater than zero")
        self.model = model
        self.temperature = float(temperature)
        self.target_layer = self._find_target_layer()
        self.device = next(model.parameters()).device
        
    def _find_target_layer(self) -> nn.Module:
        try:
            return self.model.features[16]
        except Exception as e:
            logger.error(f"Failed to find target layer features.16 in MobileNetV3-Large: {e}")
            raise AttributeError("Target layer features.16 not found in MobileNetV3-Large architecture.")

    # ─── Hotspot Extraction ───────────────────────────────────────────────────

    def _get_region_label(self, cx_pct: float, cy_pct: float) -> str:
        """
        Maps centroid percentage coordinates to a deterministic 9-cell spatial label.
        Grid: col = left(<33.3%) / center / right(>66.6%)
              row = top(<33.3%) / center / bottom(>66.6%)
        All labels are fully determined by centroid position — no image-specific
        hardcoding.
        """
        col = "left" if cx_pct < 33.3 else ("right" if cx_pct > 66.6 else "center")
        row = "top"  if cy_pct < 33.3 else ("bottom" if cy_pct > 66.6 else "center")
        if row == "center" and col == "center":
            return "central"
        if row == "center":
            return f"{col}-center"
        if col == "center":
            return f"{row}-center"
        return f"{row}-{col}"

    def _label_connected_components(self, binary_mask: np.ndarray) -> np.ndarray:
        """
        Pure-numpy BFS connected-component labeling for a 2D binary mask.
        Efficient for small feature maps (e.g. 7×7 from MobileNetV3-Large features[16]).
        Returns int32 array: 0 = background, 1..N = component IDs.
        No external dependency (scipy not required).
        """
        h, w = binary_mask.shape
        labeled  = np.zeros((h, w), dtype=np.int32)
        visited  = np.zeros((h, w), dtype=bool)
        current_label = 0

        for sy in range(h):
            for sx in range(w):
                if binary_mask[sy, sx] and not visited[sy, sx]:
                    current_label += 1
                    queue: List[Tuple[int, int]] = [(sy, sx)]
                    visited[sy, sx]  = True
                    labeled[sy, sx]  = current_label
                    while queue:
                        cy, cx = queue.pop(0)
                        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                            ny, nx = cy + dy, cx + dx
                            if (0 <= ny < h and 0 <= nx < w
                                    and binary_mask[ny, nx]
                                    and not visited[ny, nx]):
                                visited[ny, nx] = True
                                labeled[ny, nx] = current_label
                                queue.append((ny, nx))
        return labeled

    def extract_hotspots(self, cam_raw: np.ndarray, n: int = MAX_HOTSPOTS) -> List[Dict[str, Any]]:
        """
        Extracts top-N ranked attention hotspots from the raw (unnormalized) Grad-CAM map.

        Algorithm:
          1. Min-max normalize cam_raw → cam_norm ∈ [0, 1]
          2. Binary threshold at HOTSPOT_THRESHOLD (0.40)
          3. BFS connected-component labeling (pure numpy)
          4. Per-region: mean_activation, peak_activation, area_pct, centroid (posX, posY)
          5. Sort regions by mean_activation descending → keep top-N
          6. Assign rank (1-indexed)

        Policy: returns [] when no real regions found.
        NEVER fabricates coordinates — callers must treat [] as
        "hotspot data unavailable" and display accordingly.
        """
        if cam_raw is None or cam_raw.size == 0:
            return []

        h, w = cam_raw.shape

        # Min-max normalize
        raw_min = float(cam_raw.min())
        raw_max = float(cam_raw.max())
        denom    = raw_max - raw_min + 1e-8
        cam_norm = (cam_raw - raw_min) / denom

        # Binary threshold mask
        binary_mask = (cam_norm >= HOTSPOT_THRESHOLD).astype(np.uint8)
        if binary_mask.sum() == 0:
            logger.debug("Hotspot extraction: no pixels exceed threshold — returning empty list.")
            return []

        labeled    = self._label_connected_components(binary_mask)
        num_labels = int(labeled.max())
        if num_labels == 0:
            return []

        hotspots: List[Dict[str, Any]] = []
        for label_id in range(1, num_labels + 1):
            region_mask        = labeled == label_id
            region_activations = cam_norm[region_mask]

            mean_act = float(region_activations.mean())
            peak_act = float(region_activations.max())
            area_pct = float(region_mask.sum()) / (h * w) * 100.0

            # Activation-weighted centroid: Σ(x⋅act)/Σ(act)
            # More accurate spatial localization than simple mean.
            # Documented here for thesis methodology reproducibility.
            ys, xs = np.where(region_mask)
            act_vals = cam_norm[ys, xs]           # activation at each pixel in region
            act_sum  = act_vals.sum() + 1e-12     # avoid div-by-zero
            cx_pct   = float((xs * act_vals).sum() / act_sum) / w * 100.0
            cy_pct   = float((ys * act_vals).sum() / act_sum) / h * 100.0

            # Real bounding box extraction from Grad-CAM activation component mask
            min_x_norm = round(float(xs.min()) / w, 4)
            max_x_norm = round(float(xs.max() + 1) / w, 4)
            min_y_norm = round(float(ys.min()) / h, 4)
            max_y_norm = round(float(ys.max() + 1) / h, 4)
            w_norm = round(max_x_norm - min_x_norm, 4)
            h_norm = round(max_y_norm - min_y_norm, 4)

            normalized_bbox = {
                "x": min_x_norm,
                "y": min_y_norm,
                "width": w_norm,
                "height": h_norm,
            }

            hotspots.append({
                "activation":      round(mean_act, 4),
                "peak_activation": round(peak_act, 4),
                "area_pct":        round(area_pct, 1),
                "posX":            round(cx_pct, 1),
                "posY":            round(cy_pct, 1),
                "region_label":    self._get_region_label(cx_pct, cy_pct),
                "normalized_bbox": normalized_bbox,
            })

        # Rank by mean activation (descending), keep top-N
        hotspots.sort(key=lambda x: x["activation"], reverse=True)
        hotspots = hotspots[:n]
        for i, spot in enumerate(hotspots):
            spot["rank"] = i + 1

        logger.debug(f"Hotspot extraction: {len(hotspots)} region(s) found from {num_labels} component(s).")
        return hotspots

    # ─────────────────────────────────────────────────────────────────────────

    def generate_raw(self, input_tensor: torch.Tensor, class_idx: int) -> np.ndarray:
        """
        Generates unnormalized, raw Grad-CAM 2D matrix (cam_raw).
        Preserves true physical gradient activation magnitudes.
        """
        thread_id = threading.get_ident()
        _hook_data[thread_id] = {"activations": None, "gradients": None}

        def forward_hook(module, input, output):
            _hook_data[thread_id]["activations"] = output

        def backward_hook(module, grad_input, grad_output):
            _hook_data[thread_id]["gradients"] = grad_output[0]

        h1 = self.target_layer.register_forward_hook(forward_hook)
        h2 = self.target_layer.register_full_backward_hook(backward_hook)

        try:
            self.model.zero_grad()
            if input_tensor.grad is not None:
                input_tensor.grad.zero_()
            
            output = self.model(input_tensor)
            score = output[0, class_idx]
            score.backward()

            activations = _hook_data[thread_id]["activations"]
            gradients = _hook_data[thread_id]["gradients"]

            if activations is None or gradients is None:
                raise RuntimeError("Grad-CAM hooks failed to capture activations or gradients.")

            weights = torch.mean(gradients, dim=(2, 3), keepdim=True)
            cam_raw = torch.sum(weights * activations, dim=1).squeeze(0)
            cam_raw = torch.clamp(cam_raw, min=0)
            
            return cam_raw.cpu().detach().numpy()

        finally:
            h1.remove()
            h2.remove()
            if thread_id in _hook_data:
                del _hook_data[thread_id]

    def analyze_heatmap(self, cam_raw: np.ndarray, threshold: float = 0.4) -> Dict[str, Any]:
        """
        Analyzes raw unnormalized CAM matrix (cam_raw):
        - Preserves raw_peak_activation BEFORE normalization.
        - Calculates image-specific spatial metrics (coverage %, region, centroid, spread).
        """
        raw_peak = float(cam_raw.max()) if cam_raw.size > 0 else 0.0
        raw_min = float(cam_raw.min()) if cam_raw.size > 0 else 0.0

        # Min-Max Normalize CAM to [0, 1] for visualization & spatial masking
        denom = raw_peak - raw_min + 1e-8
        cam = (cam_raw - raw_min) / denom if denom > 0 else np.zeros_like(cam_raw)

        h, w = cam.shape
        mask = cam >= threshold
        coverage_pct = float(mask.sum()) / (h * w) * 100.0

        if mask.sum() == 0:
            # No meaningful spatial region detected — do NOT return fake defaults.
            # Frontend must display N/A for these fields rather than misleading values.
            return {
                "coverage_percent": None,
                "region": None,
                "centroid": None,
                "peak_position": None,
                "raw_peak_activation": round(raw_peak, 4),  # raw_peak preserved for transparency
                "activation_spread": None,
                "unavailable_reason": "Heatmap mask is empty — activation too uniform or degenerate input.",
            }

        ys, xs = np.where(mask)
        centroid_y = float(ys.mean()) / h
        centroid_x = float(xs.mean()) / w

        vertical = "top" if centroid_y < 0.38 else ("bottom" if centroid_y > 0.62 else "center")
        horizontal = "left" if centroid_x < 0.38 else ("right" if centroid_x > 0.62 else "center")

        if vertical == "center" and horizontal == "center":
            region = "central"
        elif vertical == "center":
            region = f"{horizontal}-center"
        elif horizontal == "center":
            region = f"{vertical}-center"
        else:
            region = f"{vertical}-{horizontal}"

        peak_y, peak_x = np.unravel_index(np.argmax(cam_raw), cam_raw.shape)
        spread = "focused" if coverage_pct < 18.0 else ("moderate" if coverage_pct < 42.0 else "diffuse")

        return {
            "coverage_percent": round(coverage_pct, 1),
            "region": region,
            "centroid": (round(centroid_x, 3), round(centroid_y, 3)),
            "peak_position": (int(peak_x), int(peak_y)),
            "raw_peak_activation": round(raw_peak, 4),
            "activation_spread": spread,
        }

    def generate_dynamic_explanation(self, predicted_class: str, confidence: float, stats: Dict[str, Any]) -> str:
        """
        Generates image-specific explanation string with true raw peak activation.
        Handles None stats gracefully when heatmap is degenerate.
        """
        region = stats.get("region")
        coverage = stats.get("coverage_percent")
        spread = stats.get("activation_spread")

        if region is None or coverage is None or spread is None:
            # Stats are unavailable — return an honest explanation without fake spatial claims
            return (
                f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence. "
                "Grad-CAM spatial metrics are unavailable for this image "
                f"(raw peak activation: {stats.get('raw_peak_activation', 'N/A')})."
            )

        spread_phrase = {
            "focused": "a concentrated focal area",
            "moderate": "a moderate spatial region",
            "diffuse": "a broad, spread-out pattern",
        }.get(spread, "a spatial area")

        # Academically safe: Grad-CAM identifies correlation/association with prediction,
        # not causation. Language reflects this distinction for thesis correctness.
        return (
            f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence. "
            f"Grad-CAM analysis identified {spread_phrase} of high activation in the {region} region "
            f"(covering ≈{coverage}% of the frame, peak activation: {stats['raw_peak_activation']}). "
            f"This indicates where the model focused during inference — "
            f"this is a gradient-based association, not a causal proof of model reasoning."
        )

    def calculate_deletion_auc(self, input_tensor: torch.Tensor, cam_raw: np.ndarray, target_class_idx: int, steps: int = 2) -> Optional[float]:
        """
        Calculates Deletion Test AUC by progressively blacking out highest activation 224x224 spatial patches.
        Lower AUC indicates high Grad-CAM faithfulness.
        """
        try:
            th, tw = input_tensor.shape[2], input_tensor.shape[3]
            # Resize raw CAM to input tensor dimensions (224x224)
            cam_resized = Image.fromarray(cam_raw).resize((tw, th), resample=Image.BILINEAR)
            cam_grid = np.array(cam_resized)
            
            flat_indices = np.argsort(cam_grid.flatten())[::-1]
            total_pixels = th * tw
            step_size = max(1, total_pixels // steps)

            confidences = []
            img = input_tensor.clone()

            with torch.no_grad():
                for i in range(steps + 1):
                    logits = self.model(img)
                    probs = F.softmax(logits / self.temperature, dim=1)
                    confidences.append(float(probs[0, target_class_idx].item()))

                    if i < steps:
                        idx_to_remove = flat_indices[i * step_size : (i + 1) * step_size]
                        ys, xs = np.unravel_index(idx_to_remove, (th, tw))
                        img[0, :, ys, xs] = 0.0

            # Composite trapezoidal rule for AUC
            auc_val = sum((confidences[i] + confidences[i + 1]) / 2.0 for i in range(len(confidences) - 1)) / steps
            return round(float(auc_val), 4)
        except Exception as e:
            logger.error(f"Error computing deletion AUC: {e}")
            return None

    def calculate_random_deletion_auc(self, input_tensor: torch.Tensor, target_class_idx: int, steps: int = 2, seed: int = 42) -> Optional[float]:
        """
        Calculates Random Patch Deletion AUC as a faithfulness baseline.
        Pixels are deleted in random order (seeded for reproducibility) rather than by CAM activation rank.
        A faithful Grad-CAM should have lower AUC than the random baseline.
        """
        try:
            th, tw = input_tensor.shape[2], input_tensor.shape[3]
            total_pixels = th * tw
            step_size = max(1, total_pixels // steps)

            rng = np.random.RandomState(seed)
            random_indices = rng.permutation(total_pixels)

            confidences = []
            img = input_tensor.clone()

            with torch.no_grad():
                for i in range(steps + 1):
                    logits = self.model(img)
                    probs = F.softmax(logits / self.temperature, dim=1)
                    confidences.append(float(probs[0, target_class_idx].item()))

                    if i < steps:
                        idx_to_remove = random_indices[i * step_size : (i + 1) * step_size]
                        ys, xs = np.unravel_index(idx_to_remove, (th, tw))
                        img[0, :, ys, xs] = 0.0

            auc_val = sum((confidences[i] + confidences[i + 1]) / 2.0 for i in range(len(confidences) - 1)) / steps
            return round(float(auc_val), 4)
        except Exception as e:
            logger.error(f"Error computing random deletion AUC: {e}")
            return None


    def generate_explanation_bundle(self, image: Image.Image, target_class_idx: int, predicted_class: str, confidence: float, include_faithfulness: bool = True) -> Dict[str, Any]:
        """
        Generates full Grad-CAM visual overlay, quantitative spatial stats with raw_peak_activation,
        dynamic explanation string, and Deletion Test AUC score.
        """
        try:
            orig_w, orig_h = image.size
            img_tensor = transform(image.convert("RGB")).unsqueeze(0).to(self.device)
            img_tensor.requires_grad_(True)

            # 1. Generate Raw CAM Matrix
            t_cam_start = time.perf_counter()
            cam_raw = self.generate_raw(img_tensor, target_class_idx)
            cam_gen_ms = round((time.perf_counter() - t_cam_start) * 1000, 2)

            # 2. Analyze Raw Heatmap
            t_heatmap_start = time.perf_counter()
            stats = self.analyze_heatmap(cam_raw)
            heatmap_proc_ms = round((time.perf_counter() - t_heatmap_start) * 1000, 2)

            # 2b. Extract real hotspot regions
            t_hotspot_start = time.perf_counter()
            stats["hotspots"] = self.extract_hotspots(cam_raw)
            hotspot_ms = round((time.perf_counter() - t_hotspot_start) * 1000, 2)

            # 3. Dynamic Explanation Text
            explanation_text = self.generate_dynamic_explanation(predicted_class, confidence, stats)

            # Faithfulness perturbation tests require multiple extra forward
            # passes. Keep them for the main explanation, but omit them for
            # each of the 12 contextual region crops to bound tour latency.
            if include_faithfulness:
                t_del_start = time.perf_counter()
                deletion_auc = self.calculate_deletion_auc(img_tensor, cam_raw, target_class_idx)
                del_auc_ms = round((time.perf_counter() - t_del_start) * 1000, 2)

                t_rnd_start = time.perf_counter()
                random_deletion_auc = self.calculate_random_deletion_auc(img_tensor, target_class_idx)
                rnd_auc_ms = round((time.perf_counter() - t_rnd_start) * 1000, 2)
            else:
                deletion_auc = None
                random_deletion_auc = None
                del_auc_ms = 0.0
                rnd_auc_ms = 0.0

            stats["deletion_auc"] = deletion_auc
            stats["random_deletion_auc"] = random_deletion_auc

            # 5. Min-Max Normalize & Encoding
            t_enc_start = time.perf_counter()
            raw_peak = float(cam_raw.max()) if cam_raw.size > 0 else 0.0
            raw_min = float(cam_raw.min()) if cam_raw.size > 0 else 0.0
            denom = raw_peak - raw_min + 1e-8
            cam_norm = (cam_raw - raw_min) / denom if denom > 0 else np.zeros_like(cam_raw)

            # Generate Visualization Overlay
            heatmap_img = Image.fromarray((cam_norm * 255).astype(np.uint8)).resize(
                (orig_w, orig_h), resample=Image.BILINEAR
            )
            
            heatmap_np = np.array(heatmap_img)
            colored_np = np.zeros((orig_h, orig_w, 3), dtype=np.uint8)
            colored_np[..., 0] = np.clip(255 * (heatmap_np - 127) / 128, 0, 255)
            colored_np[..., 1] = np.clip(255 * (127 - np.abs(heatmap_np - 127)) / 127, 0, 255)
            colored_np[..., 2] = np.clip(255 * (127 - heatmap_np) / 128, 0, 255)

            colored_img = Image.fromarray(colored_np)
            overlay = Image.blend(image.convert("RGB"), colored_img, alpha=0.45)
            
            buffered = io.BytesIO()
            overlay.save(buffered, format="JPEG", quality=85)
            img_b64 = base64.b64encode(buffered.getvalue()).decode("utf-8")
            heatmap_b64 = f"data:image/jpeg;base64,{img_b64}"
            encoding_ms = round((time.perf_counter() - t_enc_start) * 1000, 2)

            # Sub-component profiling breakdown recorded for scientific latency audit
            stats["xai_sub_breakdown_ms"] = {
                "cam_generation_ms": cam_gen_ms,
                "heatmap_analysis_ms": heatmap_proc_ms,
                "hotspot_extraction_ms": hotspot_ms,
                "deletion_auc_ms": del_auc_ms,
                "random_auc_ms": rnd_auc_ms,
                "overlay_encoding_ms": encoding_ms,
                "total_xai_bundle_ms": round(cam_gen_ms + heatmap_proc_ms + hotspot_ms + del_auc_ms + rnd_auc_ms + encoding_ms, 2)
            }

            logger.info(f"Grad-CAM Sub-stage Profiling: {stats['xai_sub_breakdown_ms']}")

            return {
                "available": True,
                "heatmap_base64": heatmap_b64,
                "xai_stats": stats,
                "explanation_text": explanation_text,
            }
        except Exception as e:
            logger.error(f"Error generating explanation bundle: {e}")
            return {
                "available": False,
                "heatmap_base64": None,
                "xai_stats": None,
                "explanation_text": (
                    f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence. "
                    "Quantitative Grad-CAM is unavailable for this image (no fabricated metrics were substituted)."
                ),
            }

    def generate_heatmap(self, image: Image.Image, target_class_idx: int) -> Optional[str]:
        """Backward compatibility wrapper."""
        bundle = self.generate_explanation_bundle(image, target_class_idx, "Waste", 0.95)
        return bundle.get("heatmap_base64")
