import os
import csv
import logging
from typing import Dict, Any, Optional
from app.core.config import settings

logger = logging.getLogger("backend")

class DatasetLookupService:
    """
    Looks up image filenames in research metadata CSVs to identify dataset provenance:
    - Train (7,245)
    - Validation (1,552)
    - Test (1,871)
    - Origin Country (Bangladesh vs International)
    """

    def __init__(self, metadata_dir: str):
        self.filename_map: Dict[str, Dict[str, str]] = {}
        self._load_metadata(metadata_dir)

    def _load_metadata(self, metadata_dir: str):
        if not os.path.exists(metadata_dir):
            logger.warning(f"Metadata directory not found: {metadata_dir}")
            return

        # Load splits in order: train, validation, test
        split_files = [
            ("train_final.csv", "Train Set (N=7,245)"),
            ("validation_final.csv", "Validation Split (N=1,552)"),
            ("test_bangladesh_final.csv", "Bangladesh Test Set (N=319/582)"),
            ("test_international_final.csv", "International Test Set (N=1,289)"),
            ("test_final.csv", "Held-out Test Set (N=1,871)"),
        ]

        loaded_count = 0
        for fname, split_label in split_files:
            fpath = os.path.join(metadata_dir, fname)
            if os.path.exists(fpath):
                try:
                    with open(fpath, "r", encoding="utf-8") as csvfile:
                        reader = csv.DictReader(csvfile)
                        for row in reader:
                            fn = row.get("filename", "").strip()
                            if fn:
                                self.filename_map[fn.lower()] = {
                                    "filename": fn,
                                    "split": split_label,
                                    "country": row.get("country", row.get("source", "Unknown")),
                                    "source": row.get("source", "Research Metadata"),
                                    "class": row.get("class", ""),
                                }
                                loaded_count += 1
                except Exception as e:
                    logger.error(f"Error loading metadata CSV {fname}: {e}")

        logger.info(f"DatasetLookupService indexed {loaded_count} dataset image entries.")

    def lookup(self, filename: str) -> Optional[Dict[str, str]]:
        if not filename:
            return None
        fn_clean = os.path.basename(filename).strip().lower()
        return self.filename_map.get(fn_clean)


# Global instance
_metadata_dir = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "..",
    "models",
    "production",
    "final_waste_research_metadata_v1.0"
)
if not os.path.exists(_metadata_dir):
    _metadata_dir = r"F:\waste_classification_web_app\models\production\final_waste_research_metadata_v1.0"

dataset_lookup_service = DatasetLookupService(_metadata_dir)
