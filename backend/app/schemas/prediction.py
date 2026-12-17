from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


# ─────────────────────────────────────────────────────────────────────────────
# Internal Schemas (used within services — not returned directly by API)
# ─────────────────────────────────────────────────────────────────────────────

class ModelInferenceResult(BaseModel):
    """Single-model inference output from InferenceService."""
    model_name: str
    predicted_class: str
    confidence: float
    probabilities: List[float]  # ordered by CLASSES list index


class PredictionDetail(BaseModel):
    """Prediction result enriched with cascade path and per-class probabilities."""
    predicted_class: str
    confidence: float
    path: str  # "fast" | "verification"
    models_used: List[str]
    probabilities: Dict[str, float]  # {class_name: probability}
    preprocessing_time_ms: float = 0.0
    model_inference_time_ms: float = 0.0


class ExplanationDetail(BaseModel):
    """Grad-CAM/XAI availability flag (internal use by cascade_service)."""
    available: bool = False
    type: Optional[str] = None


# ─────────────────────────────────────────────────────────────────────────────
# Public API Schemas (returned by /predict and /api/v1/predictions/image)
# ─────────────────────────────────────────────────────────────────────────────

class RecyclingRecommendation(BaseModel):
    bin: str = Field(..., description="Target disposal bin name")
    general_instruction: str = Field(..., description="Recycling instruction")
    bangladesh_note: Optional[str] = Field(None, description="Local Bangladesh recycling context")


class DatasetProvenance(BaseModel):
    is_dataset_image: bool = Field(False, description="Whether this image was identified in the research dataset")
    dataset_split: str = Field("Unmatched upload", description="Research split only when the image is matched to the dataset metadata")
    origin_country: str = Field("unknown", description="Bangladesh | International | unknown")
    original_filename: Optional[str] = Field(None, description="Original filename in research metadata")


class CamHotspot(BaseModel):
    """One ranked attention hotspot region extracted from the Grad-CAM activation map."""
    rank: int = Field(..., description="1-indexed rank by mean activation (1 = highest)")
    posX: float = Field(..., description="Centroid X position as % of image width [0–100]")
    posY: float = Field(..., description="Centroid Y position as % of image height [0–100]")
    activation: float = Field(..., description="Mean normalized activation in region [0–1]")
    peak_activation: float = Field(..., description="Peak normalized activation in region [0–1]")
    area_pct: float = Field(..., description="Region area as % of total CAM grid pixels")
    region_label: str = Field(..., description="Deterministic 9-cell spatial label (e.g. central, top-left)")


class XAIStats(BaseModel):
    model_config = {"extra": "ignore"}
    coverage_percent: Optional[float] = Field(None, description="Percentage of frame covered by activation mask; null when unavailable")
    region: Optional[str] = Field(None, description="Dominant spatial region; null when unavailable")
    activation_spread: Optional[str] = Field(None, description="Activation spread pattern; null when unavailable")
    raw_peak_activation: Optional[float] = Field(None, description="Unnormalized raw peak gradient activation magnitude; null when unavailable")
    deletion_auc: Optional[float] = Field(None, description="Deletion test AUC faithfulness score (lower = more faithful). Null if the test could not be computed.")
    random_deletion_auc: Optional[float] = Field(None, description="Random-order deletion AUC baseline for faithfulness comparison.")
    hotspots: Optional[List[CamHotspot]] = Field(
        None,
        description=(
            "Top-N ranked attention hotspot regions extracted from the Grad-CAM activation map. "
            "Empty list ([]) when Grad-CAM is unavailable or no regions exceed the threshold. "
            "Never contains fabricated coordinates."
        )
    )
    xai_sub_breakdown_ms: Optional[Dict[str, float]] = Field(
        None,
        description="Fine-grained microsecond latency profiling of Grad-CAM sub-stages."
    )



class LatencyBreakdown(BaseModel):
    preprocessing_ms: float
    model_inference_ms: float
    xai_gradcam_ms: float
    cloud_upload_ms: float
    db_write_ms: float
    other_overhead_ms: float
    total_e2e_ms: float

class NormalisedPredictionResult(BaseModel):
    """Flat API response schema matching the frontend TypeScript interface."""
    predicted_class: str = Field(..., description="Predicted waste category")
    confidence: float = Field(..., description="Prediction confidence score between 0.0 and 1.0")
    all_class_probabilities: Dict[str, float] = Field(..., description="Class probabilities for all 5 categories")
    cascade_triggered: bool = Field(..., description="Whether the verification ensemble was triggered")
    inference_path: str = Field("fast", description="fast | verification | verification-disagreement | uncertain")
    source: str = Field("API", description="WEBCAM | MOBILE_CAMERA | FILE_UPLOAD | TEST_SAMPLE | API")
    audit_contract_version: str = Field(..., description="Version of the prediction provenance and telemetry contract")
    model_name: str = Field("MobileNetV3-Large", description="Models used for this prediction")
    model_version: str = Field("unknown", description="Loaded inference configuration version")
    checkpoint_hash: Optional[str] = Field(None, description="SHA-256 hash(es) of the loaded checkpoint(s)")
    cache_hit: bool = Field(False, description="Whether the request reused a near-duplicate cached prediction")
    models_used: List[str] = Field(..., description="List of model names used for inference")
    inference_time_ms: float = Field(..., description="Model inference latency in milliseconds")
    heatmap_base64: Optional[str] = Field(None, description="Grad-CAM visualization base64 overlay")
    explanation_text: Optional[str] = Field(None, description="Reasoning text explaining model focus area")
    recommendation: RecyclingRecommendation = Field(..., description="Waste recycling and disposal recommendation")
    dataset_provenance: Optional[DatasetProvenance] = Field(None, description="Dataset split and provenance metadata")
    xai_stats: Optional[XAIStats] = Field(None, description="Quantitative XAI spatial metrics and Deletion Test AUC")
    image_url: Optional[str] = Field(None, description="Cloudinary CDN URL of the uploaded waste image")
    cloud_upload_status: str = Field(
        "skipped",
        description=(
            "Cloud upload outcome: "
            "'uploaded' = successfully stored on Cloudinary CDN; "
            "'timeout' = upload exceeded 2.0s limit, thread still running in background (CPython I/O thread cannot be cancelled); "
            "'skipped' = user did not consent to upload; "
            "'error' = upload raised an exception."
        )
    )
    latency_breakdown: Optional[LatencyBreakdown] = Field(None, description="Granular latency breakdown of request stages")



class PredictionResponse(BaseModel):
    """Internal cascade_service wrapper (also used as compatibility schema for wrapping responses)."""
    success: bool = True
    prediction: PredictionDetail
    explanation: ExplanationDetail = Field(default_factory=lambda: ExplanationDetail())
