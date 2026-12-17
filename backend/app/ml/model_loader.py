import os
import logging
from pathlib import Path
import torch
import torch.nn as nn
from typing import Tuple, Dict, Any, Optional
from app.core.config import NUM_CLASSES
from app.core.logging import logger
from app.ml.model_factory import ModelFactory

# backend/app/ml/model_loader.py → project root is parents[3]
_PROJECT_ROOT = Path(__file__).resolve().parents[3]
_BACKEND_ROOT = Path(__file__).resolve().parents[2]


def get_device() -> torch.device:
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def resolve_checkpoint_path(checkpoint_path: str) -> str:
    """
    Resolve checkpoint paths that are absolute, cwd-relative, backend-relative,
    or project-root-relative (models/production/... from repo root).
    """
    if not checkpoint_path:
        return checkpoint_path
    raw = Path(checkpoint_path)
    candidates = [
        raw,
        _PROJECT_ROOT / checkpoint_path,
        _BACKEND_ROOT / checkpoint_path,
        Path.cwd() / checkpoint_path,
    ]
    for candidate in candidates:
        try:
            if candidate.is_file():
                return str(candidate.resolve())
        except OSError:
            continue
    return str(raw)

class ModelLoader:
    """
    Production PyTorch model loader supporting robust checkpoint ingestion,
    architecture verification, output layer checking, and device placement.
    """
    
    @staticmethod
    def load_checkpoint(checkpoint_path: str) -> Tuple[Any, Optional[Dict[str, Any]]]:
        if not os.path.exists(checkpoint_path):
            raise FileNotFoundError(f"Checkpoint file not found at: {checkpoint_path}")
        
        device = get_device()
        logger.info(f"Loading checkpoint from '{checkpoint_path}' on device '{device}'...")
        
        try:
            checkpoint = torch.load(checkpoint_path, map_location=device)
            return checkpoint, device
        except Exception as e:
            logger.error(f"Failed to load checkpoint file '{checkpoint_path}': {str(e)}")
            raise e

    @staticmethod
    def load_model(
        model_name: str,
        checkpoint_path: str,
        num_classes: int = NUM_CLASSES,
        allow_dummy: bool = True
    ) -> nn.Module:
        """
        Loads PyTorch model for production inference.
        Inspects checkpoint state_dict and maps to architectural factory.
        """
        device = get_device()
        checkpoint_path = resolve_checkpoint_path(checkpoint_path)
        
        if not os.path.exists(checkpoint_path):
            if allow_dummy:
                logger.warning(
                    f"Checkpoint not found at '{checkpoint_path}'. Initializing '{model_name}' "
                    f"with unweighted architecture (dummy mode for testing)."
                )
                model = ModelFactory.get_model(model_name, num_classes=num_classes)
                model.to(device)
                model.eval()
                return model
            else:
                raise FileNotFoundError(f"Checkpoint for '{model_name}' missing at '{checkpoint_path}'")

        checkpoint, device = ModelLoader.load_checkpoint(checkpoint_path)
        model = ModelFactory.get_model(model_name, num_classes=num_classes)

        # Handle the checkpoint formats used by the training notebooks.
        if isinstance(checkpoint, nn.Module):
            state_dict = checkpoint.state_dict()
        elif isinstance(checkpoint, dict):
            if "state_dict" in checkpoint:
                state_dict = checkpoint["state_dict"]
            elif "model_state_dict" in checkpoint:
                state_dict = checkpoint["model_state_dict"]
            elif "model" in checkpoint and isinstance(checkpoint["model"], dict):
                state_dict = checkpoint["model"]
            else:
                state_dict = checkpoint
        else:
            raise TypeError(
                f"Unsupported checkpoint type for '{model_name}': {type(checkpoint).__name__}"
            )

        if not isinstance(state_dict, dict):
            raise TypeError(f"Checkpoint for '{model_name}' does not contain a state_dict.")

        # Strip module prefix if saved with DataParallel
        cleaned_state_dict = {}
        for k, v in state_dict.items():
            key = k.replace("module.", "") if k.startswith("module.") else k
            cleaned_state_dict[key] = v

        # Require a complete architecture match. strict=False can silently
        # leave layers randomly initialized and still make the checkpoint
        # appear to have loaded successfully.
        try:
            model.load_state_dict(cleaned_state_dict, strict=True)
        except RuntimeError as e:
            raise ValueError(
                f"Checkpoint weights do not fully match the {model_name} architecture: {e}"
            ) from e

        model.to(device)
        model.eval()
        
        # Verify output dimension
        dummy_input = torch.randn(1, 3, 224, 224).to(device)
        with torch.inference_mode():
            output = model(dummy_input)
            if output.shape[-1] != num_classes:
                raise ValueError(
                    f"Model '{model_name}' produced output shape {output.shape}, "
                    f"expected last dimension {num_classes}."
                )

        logger.info(f"Model '{model_name}' loaded successfully and verified for 5 classes.")
        return model
