import json
import logging
import math
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
from app.db.postgres_client import execute_query, execute_statement, is_connected

logger = logging.getLogger("backend")

# In-memory store fallback when DB is empty/disconnected
_in_memory_predictions: List[Dict[str, Any]] = []


def _normalise_record_timestamp(value: Any) -> datetime:
    """Return a timezone-aware UTC timestamp for safe merged-history ordering."""
    if isinstance(value, datetime):
        parsed = value
    else:
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            return datetime.min.replace(tzinfo=timezone.utc)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _percentile(sorted_vals: List[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    n = len(sorted_vals)
    if abs(p - 0.5) < 1e-9:
        mid = n // 2
        return sorted_vals[mid] if n % 2 != 0 else (sorted_vals[mid - 1] + sorted_vals[mid]) / 2.0
    idx = max(0, min(int(math.ceil(p * n)) - 1, n - 1))
    return sorted_vals[idx]


def _prediction_route(record: Dict[str, Any]) -> str:
    """Return an exclusive route bucket, preferring the recorded path over legacy flags."""
    path = str(record.get("prediction_path") or "").strip().lower()
    predicted_class = str(record.get("predicted_class") or "").strip().lower()
    confidence = float(record.get("confidence") or 0.0)

    if predicted_class == "uncertain" or path == "uncertain" or confidence < 0.65:
        return "uncertain"
    if path in {"verification", "verification-disagreement"}:
        return "verification"
    if path == "fast":
        return "fast"
    return "verification" if record.get("cascade_triggered") else "fast"

async def save_prediction_record(
    predicted_class: str,
    confidence: float,
    cascade_triggered: bool,
    models_used: List[str],
    prediction_path: str = "fast",
    source: str = "API",
    source_domain: str = "unknown",
    model_name: str = "MobileNetV3-Large",
    model_version: str = "unknown",
    checkpoint_hash: Optional[str] = None,
    cache_hit: bool = False,
    inference_time_ms: float = 0.0,
    e2e_time_ms: float = 0.0,
    probabilities: Optional[Dict[str, float]] = None,
    heatmap_base64: Optional[str] = None,
    image_url: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Saves a prediction record to PostgreSQL via the pure-Python pg8000 driver.
    Falls back to in-memory store if DB is unreachable.
    inference_time_ms is pure model inference; e2e_time_ms is full request time.
    """
    record_data = {
        "predicted_class": predicted_class,
        "confidence": confidence,
        "cascade_triggered": cascade_triggered,
        "models_used": models_used,
        "prediction_path": prediction_path,
        "source": source,
        "source_domain": source_domain,
        "model_name": model_name,
        "model_version": model_version,
        "checkpoint_hash": checkpoint_hash,
        "cache_hit": cache_hit,
        "inference_time_ms": inference_time_ms,
        "e2e_time_ms": e2e_time_ms,
        "probabilities": probabilities,
        "heatmap_base64": heatmap_base64,
        "image_url": image_url,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    if is_connected():
        try:
            import uuid

            model_placeholders = ", ".join(["%s"] * len(models_used))
            model_array = f"ARRAY[{model_placeholders}]::text[]" if models_used else "ARRAY[]::text[]"
            sql = f"""
                INSERT INTO predictions (
                    id, created_at, predicted_class, confidence, cascade_triggered,
                    models_used, prediction_path, source, source_domain, model_name,
                    model_version, checkpoint_hash, cache_hit, inference_time_ms,
                    e2e_time_ms, probabilities, heatmap_base64, image_url
                ) VALUES (
                    %s, %s, %s, %s, %s, {model_array}, %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s::jsonb, %s, %s
                )
                RETURNING id, created_at, predicted_class, confidence, cascade_triggered,
                    models_used, prediction_path, source, source_domain, model_name,
                    model_version, checkpoint_hash, cache_hit, inference_time_ms,
                    e2e_time_ms
            """
            params = [
                str(uuid.uuid4()), datetime.now(timezone.utc), predicted_class,
                confidence, cascade_triggered, *models_used, prediction_path, source,
                source_domain, model_name, model_version, checkpoint_hash, cache_hit,
                inference_time_ms, e2e_time_ms,
                json.dumps(probabilities) if probabilities is not None else None,
                heatmap_base64, image_url,
            ]
            rows = await execute_query(sql, params)
            created = rows[0]
            logger.info("Saved prediction record to PostgreSQL (ID: %s)", created["id"])
            record_data["id"] = created["id"]
            _in_memory_predictions.insert(0, record_data)
            if isinstance(created.get("created_at"), datetime):
                created["created_at"] = created["created_at"].isoformat()
            return created
        except Exception as e:
            logger.error(f"Failed to persist prediction to PostgreSQL: {e}")

    # Fallback to in-memory if DB save fails or is disconnected
    record_data["id"] = f"mem-{len(_in_memory_predictions) + 1}"
    _in_memory_predictions.insert(0, record_data)
    return record_data


async def fetch_recent_history(limit: int = 20) -> List[Dict[str, Any]]:
    """
    Retrieves recent predictions from PostgreSQL and in-memory fallback.
    Combines and deduplicates records by ID, sorted newest first.
    """
    db_records = []
    if is_connected():
        try:
            records = await execute_query(
                "SELECT id, created_at, predicted_class, confidence, cascade_triggered, "
                "prediction_path, source, models_used, source_domain, model_name, "
                "model_version, checkpoint_hash, cache_hit, inference_time_ms, e2e_time_ms "
                "FROM predictions ORDER BY created_at DESC LIMIT %s",
                (limit,),
            )
            db_records = [
                {
                    "id": r["id"],
                    "created_at": r["created_at"].isoformat() if hasattr(r["created_at"], "isoformat") else str(r["created_at"]),
                    "predicted_class": r["predicted_class"],
                    "confidence": r["confidence"],
                    "cascade_triggered": r["cascade_triggered"],
                    "prediction_path": r["prediction_path"] or ("verification" if r["cascade_triggered"] else "fast"),
                    "source": r["source"] or "API",
                    "models_used": r["models_used"] or [],
                    "source_domain": r["source_domain"] or "unknown",
                    "model_name": r["model_name"] or ", ".join(r["models_used"] or []),
                    "model_version": r["model_version"] or "unknown",
                    "checkpoint_hash": r["checkpoint_hash"],
                    "cache_hit": r["cache_hit"],
                    "inference_time_ms": r["inference_time_ms"],
                    "e2e_time_ms": r["e2e_time_ms"] or 0.0,
                }
                for r in records
            ]
        except Exception as e:
            logger.error("Error fetching history from PostgreSQL: %s", e)

    seen_ids = set()
    combined = []

    # Include newest in-memory records first
    for rec in _in_memory_predictions:
        rec_id = rec.get("id")
        if rec_id and rec_id not in seen_ids:
            seen_ids.add(rec_id)
            combined.append(rec)

    # Then include DB records
    for rec in db_records:
        rec_id = rec.get("id")
        if rec_id and rec_id not in seen_ids:
            seen_ids.add(rec_id)
            combined.append(rec)

    # DB and fallback records can interleave.  Sort the merged, deduplicated
    # set rather than assuming either source is always newer.
    combined.sort(key=lambda rec: _normalise_record_timestamp(rec.get("created_at")), reverse=True)
    return combined[:limit]


async def fetch_admin_stats() -> Dict[str, Any]:
    """
    Calculates aggregated statistics across predictions from PostgreSQL / in-memory.
    Includes mean, median (p50), and p95 latency metrics.
    """
    all_predictions = []

    if is_connected():
        try:
            records = await execute_query(
                "SELECT predicted_class, confidence, cascade_triggered, prediction_path, "
                "source, cache_hit, source_domain, model_version, inference_time_ms, e2e_time_ms "
                "FROM predictions"
            )
            all_predictions = [
                {
                    "predicted_class": r["predicted_class"],
                    "confidence": r["confidence"],
                    "cascade_triggered": r["cascade_triggered"],
                    "prediction_path": r["prediction_path"] or ("verification" if r["cascade_triggered"] else "fast"),
                    "source": r["source"] or "API",
                    "cache_hit": r["cache_hit"],
                    "source_domain": r["source_domain"] or "unknown",
                    "model_version": r["model_version"] or "unknown",
                    "inference_time_ms": r["inference_time_ms"],
                    "e2e_time_ms": r["e2e_time_ms"] or 0.0,
                }
                for r in records
            ]
        except Exception as e:
            logger.error("Error fetching admin stats from PostgreSQL: %s", e)

    if not all_predictions:
        all_predictions = _in_memory_predictions

    # --- Audit filter (SLA & latency reporting only) ---
    # Only records written with a complete audited runtime contract (e2e_time_ms > 0
    # AND a known model_version) are used for SLA latency percentiles.

    # We break down excluded records for UI transparency:
    predictions_with_e2e = [
        p for p in all_predictions
        if float(p.get("e2e_time_ms") or 0.0) > 0.0
    ]
    auditable_predictions = [
        p for p in predictions_with_e2e
        if p.get("model_version") not in (None, "", "unknown")
    ]
    excluded_legacy_records = len(all_predictions) - len(auditable_predictions)

    cache_hit_excluded = sum(1 for p in auditable_predictions if p.get("cache_hit", False))
    legacy_excluded = len(all_predictions) - len(predictions_with_e2e)
    unknown_version_excluded = len(predictions_with_e2e) - len(auditable_predictions)

    # Domain breakdown deliberately uses the absolute full set (including legacy records)
    # because domain tagging (or defaulting to 'unknown') is completely independent
    # of E2E timing or model version availability.
    domain_eligible_predictions = all_predictions
    all_predictions = auditable_predictions


    total = len(all_predictions)
    empty_dist = {
        "Cardboard": 0,
        "Glass": 0,
        "Metal": 0,
        "Paper": 0,
        "Plastic": 0,
    }
    empty_domain = {"Bangladesh": 0, "International": 0, "unknown": 0}
    base_counts = {
        "persisted_records_total": len(all_predictions) + excluded_legacy_records,
        "audit_eligible_predictions": total,
        "excluded_legacy_records": excluded_legacy_records,
    }
    if total == 0:
        return {
            "total_predictions": 0,
            "average_confidence": 0.0,
            "cascade_trigger_rate": 0.0,
            "average_latency_ms": 0.0,
            "p50_latency_ms": 0.0,
            "p95_latency_ms": 0.0,
            "fastpath_p50_ms": 0.0,
            "fastpath_n": 0,
            "verification_p95_ms": 0.0,
            "verification_n": 0,
            "fast_path_predictions": 0,
            "verification_path_predictions": 0,
            "uncertain_predictions": 0,
            "cascade_predictions": 0,
            "average_e2e_ms": 0.0,
            "latency_metric": "pure_model_inference_ms",
            "cached_predictions_excluded_from_sla": 0,
            "sla_eligible_samples": 0,
            "fastpath_sla_samples": 0,
            "verification_sla_samples": 0,
            **base_counts,
            "excluded_breakdown": {
                "legacy_no_e2e": legacy_excluded,
                "unknown_model_version": unknown_version_excluded,
                "cache_hits_excluded_from_sla": 0,
            },
            "class_distribution": empty_dist,
            "domain_breakdown": empty_domain,
            "domain_sample_count": 0,
        }

    avg_conf = sum(p["confidence"] for p in all_predictions) / total
    route_counts = {"fast": 0, "verification": 0, "uncertain": 0}
    for prediction in all_predictions:
        route_counts[_prediction_route(prediction)] += 1
    cascade_count = route_counts["verification"] + route_counts["uncertain"]
    cascade_rate = cascade_count / total

    measured_predictions = [p for p in all_predictions if not p.get("cache_hit", False)]
    latencies = sorted([float(p.get("inference_time_ms") or 0.0) for p in measured_predictions])
    avg_latency = sum(latencies) / len(measured_predictions) if measured_predictions else 0.0
    p50_latency = _percentile(latencies, 0.50)
    p95_latency = _percentile(latencies, 0.95)

    fast_lats = sorted(
        [float(p.get("inference_time_ms") or 0.0) for p in measured_predictions if _prediction_route(p) == "fast"]
    )
    verify_lats = sorted(
        [float(p.get("inference_time_ms") or 0.0) for p in measured_predictions if _prediction_route(p) in {"verification", "uncertain"}]
    )
    e2e_vals = [float(p.get("e2e_time_ms") or 0.0) for p in all_predictions]
    avg_e2e = sum(e2e_vals) / total if e2e_vals else 0.0

    class_dist = {"Cardboard": 0, "Glass": 0, "Metal": 0, "Paper": 0, "Plastic": 0}
    for p in all_predictions:
        cls = p.get("predicted_class")
        if cls in class_dist:
            class_dist[cls] += 1
        elif cls:
            class_dist[cls] = 1

    domain_breakdown = {"Bangladesh": 0, "International": 0, "unknown": 0}
    for p in domain_eligible_predictions:  # use broader set — domain tag is orthogonal to model_version
        dom = p.get("source_domain", "unknown")
        # Strip any emoji prefix (e.g. '🇧🇩 Bangladesh') before normalizing
        dom_clean = dom.strip()
        if dom_clean.startswith(("🇧🇩", "🌍", "🌐")):
            dom_clean = dom_clean.split(" ", 1)[-1].strip()
        dom_normalized = "Bangladesh" if dom_clean.lower() == "bangladesh" else "International" if dom_clean.lower() == "international" else "unknown"
        domain_breakdown[dom_normalized] += 1

    return {
        "total_predictions": total,
        "average_confidence": round(avg_conf, 4),
        "cascade_trigger_rate": round(cascade_rate, 4),
        "average_latency_ms": round(avg_latency, 2),
        "p50_latency_ms": round(p50_latency, 2),
        "p95_latency_ms": round(p95_latency, 2),
        "fastpath_p50_ms": round(_percentile(fast_lats, 0.50), 2) if fast_lats else 0.0,
        "fastpath_n": len(fast_lats),
        "verification_p95_ms": round(_percentile(verify_lats, 0.95), 2) if verify_lats else 0.0,
        "verification_n": len(verify_lats),
        "fast_path_predictions": route_counts["fast"],
        "verification_path_predictions": route_counts["verification"],
        "uncertain_predictions": route_counts["uncertain"],
        "cascade_predictions": cascade_count,
        "average_e2e_ms": round(avg_e2e, 2),
        "latency_metric": "pure_model_inference_ms",
        "cached_predictions_excluded_from_sla": total - len(measured_predictions),
        "sla_eligible_samples": len(measured_predictions),
        "fastpath_sla_samples": len(fast_lats),
        "verification_sla_samples": len(verify_lats),
        **base_counts,
        "excluded_breakdown": {
            "legacy_no_e2e": legacy_excluded,
            "unknown_model_version": unknown_version_excluded,
            "cache_hits_excluded_from_sla": cache_hit_excluded,
        },
        "class_distribution": class_dist,
        "domain_breakdown": domain_breakdown,
        "domain_sample_count": sum(domain_breakdown.values()),
    }


async def clear_telemetry_history() -> bool:
    """
    Deletes all historical records from PostgreSQL and in-memory cache to ensure clean benchmarks.
    """
    global _in_memory_predictions
    _in_memory_predictions = []
    
    if is_connected():
        try:
            await execute_statement("DELETE FROM predictions")
            logger.info("Cleared all prediction records from PostgreSQL.")
            return True
        except Exception as e:
            logger.error(f"Error clearing PostgreSQL predictions: {e}")
            return False
    return True
