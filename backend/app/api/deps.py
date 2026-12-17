import os
import hashlib
from typing import Any, Dict, Optional
from app.core.config import settings
from app.ml.model_loader import ModelLoader, resolve_checkpoint_path
from app.services.cascade_service import ProductionCascadeService
from app.services.gradcam_service import GradCAMService
from app.services.cache_service import NearDuplicateCacheService
from app.core.logging import logger

_cascade_service: Optional[ProductionCascadeService] = None
_gradcam_service: Optional[GradCAMService] = None
_cache_service: Optional[NearDuplicateCacheService] = None
_checkpoint_status: Dict[str, Dict[str, Any]] = {}


def _checkpoint_sha256(path: str) -> Optional[str]:
    """Return a reproducible checkpoint identifier without exposing file data."""
    if not path or not os.path.isfile(path):
        return None
    digest = hashlib.sha256()
    with open(path, "rb") as checkpoint_file:
        for chunk in iter(lambda: checkpoint_file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def get_checkpoint_status() -> Dict[str, Dict[str, Any]]:
    # Force initialization if not done
    if not _checkpoint_status:
        try:
            get_cascade_service()
        except Exception:
            pass
            
    # Dynamically verify in-memory presence
    for model_name, meta in _checkpoint_status.items():
        is_actually_loaded = False
        if _cascade_service is not None:
            if model_name == "MobileNetV3-Large" and hasattr(_cascade_service, "mobile_service") and _cascade_service.mobile_service.model is not None:
                is_actually_loaded = True
            elif model_name == "DenseNet121" and hasattr(_cascade_service, "dense_service") and _cascade_service.dense_service.model is not None:
                is_actually_loaded = True
            elif model_name == "ResNet50" and hasattr(_cascade_service, "resnet_service") and _cascade_service.resnet_service.model is not None:
                is_actually_loaded = True
        
        # EfficientNet-B0 is research-only and not in cascade service, but if it successfully loaded earlier:
        if model_name == "EfficientNet-B0" and meta.get("loaded") and not meta.get("error"):
             is_actually_loaded = True
             
        # Add actual in-memory state
        meta["is_loaded"] = is_actually_loaded
        
    return _checkpoint_status


def _load_named_model(model_name: str, checkpoint_path: str, role: str, allow_dummy: bool) -> Optional[Any]:
    resolved = resolve_checkpoint_path(checkpoint_path)
    weighted = os.path.isfile(resolved)
    try:
        model = ModelLoader.load_model(
            model_name=model_name,
            checkpoint_path=resolved,
            allow_dummy=allow_dummy,
        )
        _checkpoint_status[model_name] = {
            "loaded": True,
            "weighted": weighted,
            "path": resolved,
            "role": role,
            "dummy_weights": (not weighted) and allow_dummy,
            "checkpoint_hash": _checkpoint_sha256(resolved) if weighted else None,
        }
        return model
    except Exception as e:
        logger.error(f"Failed to load '{model_name}' from '{resolved}': {e}")
        _checkpoint_status[model_name] = {
            "loaded": False,
            "weighted": False,
            "path": resolved,
            "role": role,
            "dummy_weights": False,
            "error": str(e),
        }
        return None


def get_cascade_service() -> ProductionCascadeService:
    global _cascade_service
    if _cascade_service is None:
        logger.info("Initializing production ML models for cascade service...")

        mobilenet_model = _load_named_model(
            "MobileNetV3-Large",
            settings.MOBILENET_CHECKPOINT_PATH,
            role="production_fast_path",
            allow_dummy=False,
        )
        densenet_model = _load_named_model(
            "DenseNet121",
            settings.DENSENET_CHECKPOINT_PATH,
            role="production_verification",
            allow_dummy=False,
        )
        resnet_model = _load_named_model(
            "ResNet50",
            settings.RESNET_CHECKPOINT_PATH,
            role="production_verification",
            allow_dummy=False,
        )

        # Research-only comparator — not used in the production cascade.
        _load_named_model(
            "EfficientNet-B0",
            settings.EFFICIENTNET_CHECKPOINT_PATH,
            role="research_only",
            allow_dummy=False,
        )

        if mobilenet_model is None or densenet_model is None or resnet_model is None:
            raise RuntimeError("Production cascade models failed to initialize.")

        _cascade_service = ProductionCascadeService(
            mobilenet_model=mobilenet_model,
            densenet_model=densenet_model,
            resnet_model=resnet_model,
            threshold=settings.CONFIDENCE_THRESHOLD,
        )
        logger.info("Cascade service initialized successfully.")

    return _cascade_service

def get_gradcam_service() -> GradCAMService:
    global _gradcam_service
    if _gradcam_service is None:
        cascade_service = get_cascade_service()
        # Grad-CAM always runs on the MobileNetV3-Large model instance from cascade service
        mobilenet_model = cascade_service.mobile_service.model
        _gradcam_service = GradCAMService(
            mobilenet_model,
            temperature=cascade_service.mobile_service.temperature,
        )
        logger.info("Grad-CAM explainer service initialized (target MobileNetV3-Large).")
    return _gradcam_service


def get_model_provenance(models_used: list[str]) -> Dict[str, Optional[str]]:
    """Build request-level model provenance from the loaded in-memory models."""
    statuses = get_checkpoint_status()
    hashes = [
        statuses[name].get("checkpoint_hash")
        for name in models_used
        if statuses.get(name, {}).get("checkpoint_hash")
    ]
    return {
        "model_name": ", ".join(models_used),
        "model_version": settings.MODEL_VERSION,
        "checkpoint_hash": ",".join(hashes) if hashes else None,
    }

def get_cache_service() -> NearDuplicateCacheService:
    global _cache_service
    if _cache_service is None:
        _cache_service = NearDuplicateCacheService(
            max_size=1000,
            ttl_seconds=3600,
            hamming_threshold=5
        )
        logger.info("Near-duplicate perceptual cache service initialized.")
    return _cache_service
