import asyncio
import pytest
from app.services.db_service import save_prediction_record, fetch_admin_stats, fetch_recent_history, clear_telemetry_history


@pytest.fixture(autouse=True)
def use_in_memory_telemetry_store(monkeypatch):
    """Invariant tests must never clear or seed the configured PostgreSQL database."""
    monkeypatch.setattr("app.services.db_service.is_connected", lambda: False)

def setup_test_data():
    async def _setup():
        await clear_telemetry_history()
        await save_prediction_record(
            predicted_class="Plastic",
            confidence=0.9725,
            cascade_triggered=False,
            models_used=["MobileNetV3-Large"],
            prediction_path="fast",
            source="FILE_UPLOAD",
            source_domain="Bangladesh",
            model_name="MobileNetV3-Large",
            model_version="inference-config-v1",
            checkpoint_hash="test-mobile-hash",
            inference_time_ms=23.4,
            e2e_time_ms=100.0,
            probabilities={"Plastic": 0.9725, "Cardboard": 0.005, "Glass": 0.008, "Metal": 0.01, "Paper": 0.0041}
        )
        await save_prediction_record(
            predicted_class="Glass",
            confidence=0.8420,
            cascade_triggered=True,
            models_used=["MobileNetV3-Large", "DenseNet121", "ResNet50"],
            prediction_path="verification",
            source="WEBCAM",
            source_domain="International",
            inference_time_ms=78.1,
            e2e_time_ms=200.0,
            model_version="inference-config-v1",
            probabilities={"Glass": 0.8420, "Cardboard": 0.02, "Metal": 0.05, "Paper": 0.038, "Plastic": 0.05}
        )
        await save_prediction_record(
            predicted_class="Paper",
            confidence=0.9850,
            cascade_triggered=False,
            models_used=["MobileNetV3-Large"],
            prediction_path="fast",
            source="TEST_SAMPLE",
            source_domain="Bangladesh",
            inference_time_ms=24.1,
            e2e_time_ms=100.0,
            model_version="inference-config-v1",
            probabilities={"Paper": 0.9850, "Cardboard": 0.005, "Glass": 0.002, "Metal": 0.005, "Plastic": 0.003}
        )
    asyncio.run(_setup())

def test_domain_breakdown_sum():
    setup_test_data()
    stats = asyncio.run(fetch_admin_stats())
    total = stats["total_predictions"]
    domain_sum = sum(stats["domain_breakdown"].values())
    assert domain_sum == total, f"Domain breakdown sum ({domain_sum}) != total ({total})"

def test_class_distribution_sum():
    setup_test_data()
    stats = asyncio.run(fetch_admin_stats())
    total = stats["total_predictions"]
    class_sum = sum(stats["class_distribution"].values())
    assert class_sum == total, f"Class distribution sum ({class_sum}) != total ({total})"

def test_cascade_trigger_rate_math():
    setup_test_data()
    stats = asyncio.run(fetch_admin_stats())
    expected_rate = round(1.0 / 3.0, 4)
    assert abs(stats["cascade_trigger_rate"] - expected_rate) < 1e-3, "Cascade rate math mismatch"
    assert stats["fastpath_n"] == 2
    assert stats["verification_n"] == 1

def test_prediction_audit_provenance_round_trip():
    setup_test_data()
    history = asyncio.run(fetch_recent_history())
    file_upload = next(item for item in history if item["source"] == "FILE_UPLOAD")
    assert file_upload["prediction_path"] == "fast"
    assert file_upload["model_version"] == "inference-config-v1"
    assert file_upload["checkpoint_hash"] == "test-mobile-hash"

def test_latency_percentiles_order():
    setup_test_data()
    stats = asyncio.run(fetch_admin_stats())
    assert "p50_latency_ms" in stats
    assert "p95_latency_ms" in stats
    assert stats["p50_latency_ms"] <= stats["p95_latency_ms"], "p50 must be <= p95"

def test_probability_vector_bounds():
    setup_test_data()
    stats = asyncio.run(fetch_admin_stats())
    assert 0.0 <= stats["average_confidence"] <= 1.0, "Confidence must be between 0 and 1"


def test_history_uses_timezone_aware_newest_first_ordering():
    async def _run():
        await clear_telemetry_history()
        first = await save_prediction_record("Plastic", 0.9, False, ["MobileNetV3-Large"], model_version="inference-config-v1", e2e_time_ms=1)
        second = await save_prediction_record("Glass", 0.9, False, ["MobileNetV3-Large"], model_version="inference-config-v1", e2e_time_ms=1)
        # Simulate the mixed naive/UTC timestamps returned by memory and PostgreSQL.
        first["created_at"] = "2026-08-31T13:12:29.023703+00:00"
        second["created_at"] = "2026-08-31T14:37:58.443615"
        history = await fetch_recent_history()
        assert [item["predicted_class"] for item in history[:2]] == ["Glass", "Plastic"]
    asyncio.run(_run())


def test_stats_disclose_telemetry_sample_accounting():
    setup_test_data()
    stats = asyncio.run(fetch_admin_stats())
    assert stats["persisted_records_total"] == 3
    assert stats["audit_eligible_predictions"] == 3
    assert stats["sla_eligible_samples"] == 3
