from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings

CLASSES: List[str] = [
    "Cardboard",
    "Glass",
    "Metal",
    "Paper",
    "Plastic",
]

NUM_CLASSES: int = 5
IMAGE_SIZE: int = 224
AUDIT_CONTRACT_VERSION: str = "2026-08-audit-v1"
PROJECT_ROOT = Path(__file__).resolve().parents[3]
MODELS_ROOT = PROJECT_ROOT / "models" / "production"

# The cascade/research decision threshold — MobileNetV3 must meet this to skip verification
CONFIDENCE_THRESHOLD: float = 0.90
# User-facing uncertainty threshold — confidence below this triggers a low-confidence warning to the user
UNCERTAINTY_THRESHOLD: float = 0.65

# Temperature scaling must be fitted for the exact checkpoint on its validation
# logits. Until such checkpoint-specific calibration metadata is registered,
# use T=1 (raw softmax) instead of borrowing a temperature from another run.
MOBILENET_TEMPERATURE: float = 1.0
DENSENET_TEMPERATURE: float = 1.0
RESNET_TEMPERATURE: float = 1.0

# Empirically verified validation accuracies read directly from production checkpoint metadata:
# MobileNetV3-Large (Epoch 13): 99.4201% | DenseNet121 (Epoch 20): 99.2912% | ResNet50 (Epoch 12): 99.3557%
# Normalized weights: 0.3336 + 0.3331 + 0.3333 = 1.0000
MOBILE_WEIGHT: float = 0.3336
DENSENET_WEIGHT: float = 0.3331
RESNET_WEIGHT: float = 0.3333

class Settings(BaseSettings):
    PROJECT_NAME: str = "WasteLens"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"

    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    CLASSES: List[str] = CLASSES
    NUM_CLASSES: int = NUM_CLASSES
    IMAGE_SIZE: int = IMAGE_SIZE
    CONFIDENCE_THRESHOLD: float = CONFIDENCE_THRESHOLD
    UNCERTAINTY_THRESHOLD: float = UNCERTAINTY_THRESHOLD
    MOBILENET_TEMPERATURE: float = MOBILENET_TEMPERATURE
    DENSENET_TEMPERATURE: float = DENSENET_TEMPERATURE
    RESNET_TEMPERATURE: float = RESNET_TEMPERATURE

    MOBILE_WEIGHT: float = MOBILE_WEIGHT
    DENSENET_WEIGHT: float = DENSENET_WEIGHT
    RESNET_WEIGHT: float = RESNET_WEIGHT

    ADMIN_SECRET_KEY: str = ""
    # Comma-separated browser origins. Set the deployed Vercel URL in production.
    CORS_ORIGINS: str = "*"
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/wastelens?schema=public"

    # Model Checkpoint Paths — relative paths resolve from the repository root
    MOBILENET_CHECKPOINT_PATH: str = str(MODELS_ROOT / "mobilenet_v3_large" / "best.pt")
    DENSENET_CHECKPOINT_PATH: str = str(MODELS_ROOT / "densenet121" / "best.pt")
    RESNET_CHECKPOINT_PATH: str = str(MODELS_ROOT / "resnet50" / "best.pt")
    EFFICIENTNET_CHECKPOINT_PATH: str = str(MODELS_ROOT / "efficientnet_b0" / "best.pt")

    # Version label used for audit records and UI display.
    # Shared identifier for the currently loaded checkpoint configuration.
    MODEL_VERSION: str = "inference-config-v2"

    # Cloudinary Image Storage (set via environment / .env — never hardcode secrets)
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""


    # Telegram Notification Service (Optional: set in .env)
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_CHAT_ID: str = ""

    model_config = {
        "case_sensitive": True,
        "env_file": ".env",
        "extra": "ignore",
    }

settings = Settings()

RECYCLING_INFO = {
    "Cardboard": {
        "bin": "Paper & Cardboard Bin",
        "general_instruction": "Flatten boxes to save space. Keep dry.",
        "bangladesh_note": "Can be sold to local old-paper collectors (Bhangari shops) for cash."
    },
    "Glass": {
        "bin": "Glass Recycling Bin",
        "general_instruction": "Rinse bottle, remove caps. Avoid breaking.",
        "bangladesh_note": "Rinse and return reusable beverage bottles to local grocery retailers."
    },
    "Metal": {
        "bin": "Metal Recycling Bin",
        "general_instruction": "Rinse aluminum cans and metal containers. Flatten if possible.",
        "bangladesh_note": "Highly valued at local scrap dealers (Bhangari shops) for metal recycling."
    },
    "Paper": {
        "bin": "Paper & Cardboard Bin",
        "general_instruction": "Recycle dry newspapers, books, and writing sheets.",
        "bangladesh_note": "Avoid recycling oiled/soiled food wrappers."
    },
    "Plastic": {
        "bin": "Plastic Recycling Bin",
        "general_instruction": "Rinse plastic bottles, squeeze to flatten. Keep caps separate.",
        "bangladesh_note": "PET bottles can be sold to local Bhangari shops for plastic recycling."
    }
}
