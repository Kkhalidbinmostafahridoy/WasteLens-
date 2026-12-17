"""
CloudinaryService — Handles async image upload to Cloudinary CDN.
All uploaded waste images are stored under the 'ecovision_waste' folder
with auto-generated public IDs and transformation presets.
"""
import io
import logging
import uuid
from typing import Optional

import cloudinary
import cloudinary.uploader
from PIL import Image

from app.core.config import settings

logger = logging.getLogger("backend")

# Configure Cloudinary SDK once at import time
cloudinary.config(
    cloud_name=settings.CLOUDINARY_CLOUD_NAME,
    api_key=settings.CLOUDINARY_API_KEY,
    api_secret=settings.CLOUDINARY_API_SECRET,
    secure=True,
)


class CloudinaryService:
    """
    Service to upload PIL Images (or raw bytes) to Cloudinary and return the
    permanent CDN URL. Images are stored in the 'ecovision_waste' folder and
    tagged with their predicted waste class.
    """

    FOLDER = "ecovision_waste"

    def upload_image(
        self,
        image: Image.Image,
        predicted_class: str,
        original_filename: Optional[str] = None,
    ) -> Optional[str]:
        """
        Upload a PIL Image to Cloudinary.
        Returns the secure HTTPS CDN URL on success, or None on failure.

        Args:
            image: PIL Image object to upload.
            predicted_class: Waste class label (used as a tag and subfolder).
            original_filename: Optional original filename for logging.

        Returns:
            str: Cloudinary secure URL (https://res.cloudinary.com/...)
            None: On any upload failure.
        """
        if not (
            settings.CLOUDINARY_CLOUD_NAME
            and settings.CLOUDINARY_API_KEY
            and settings.CLOUDINARY_API_SECRET
        ):
            logger.warning("Cloudinary credentials are not configured; skipping upload.")
            return None

        try:
            # Convert PIL Image → JPEG bytes in memory
            buffer = io.BytesIO()
            image.convert("RGB").save(buffer, format="JPEG", quality=85)
            buffer.seek(0)

            # Generate a unique public_id (no folder prefix — folder param handles it)
            unique_id = uuid.uuid4().hex[:12]
            public_id = f"{predicted_class.lower()}_{unique_id}"

            result = cloudinary.uploader.upload(
                buffer,
                public_id=public_id,
                folder=self.FOLDER,
                resource_type="image",
                tags=[predicted_class.lower(), "ecovision", "waste_classification"],
                context={
                    "predicted_class": predicted_class,
                    "original_filename": original_filename or "unknown",
                },
                overwrite=False,
                unique_filename=False,
                transformation=[
                    {"width": 800, "height": 800, "crop": "limit", "quality": "auto:good"},
                ],
            )

            url: str = result.get("secure_url", "")
            if url:
                logger.info(f"Uploaded image to Cloudinary: {url} (class={predicted_class})")
                return url
            else:
                logger.warning("Cloudinary upload returned no secure_url.")
                return None

        except Exception as e:
            logger.error(f"Cloudinary upload failed: {e}")
            return None


# Singleton instance
cloudinary_service = CloudinaryService()


def get_cloudinary_service() -> CloudinaryService:
    """FastAPI dependency — returns the singleton CloudinaryService."""
    return cloudinary_service
