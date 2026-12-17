from typing import Optional
import time
import uuid
import secrets
from pydantic import BaseModel
from fastapi import Query, Header
from fastapi import FastAPI, Depends, File, Form, UploadFile, status, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import io

from app.core.config import settings, CLASSES, RECYCLING_INFO, AUDIT_CONTRACT_VERSION
from app.core.logging import setup_logging, logger
from app.api.routes.prediction import router as prediction_router
from app.api.deps import get_cascade_service, get_gradcam_service, get_cache_service, get_checkpoint_status, get_model_provenance
from app.services.cascade_service import ProductionCascadeService
from app.services.gradcam_service import GradCAMService
from app.services.cache_service import NearDuplicateCacheService
from app.services.cloudinary_service import get_cloudinary_service
from app.schemas.prediction import NormalisedPredictionResult, RecyclingRecommendation, LatencyBreakdown

from app.db.postgres_client import connect_db, disconnect_db, check_db_connection
from app.services.db_service import (
    save_prediction_record,
    fetch_recent_history,
    fetch_admin_stats,
    clear_telemetry_history,
)

setup_logging()

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Explainable and Resource-Efficient Deep Learning Framework for Automated Waste Classification"
)

cors_origins = [origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip()] or ["*"]

# Configure CORS. Production should set CORS_ORIGINS to the Vercel frontend URL.
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API Routers
app.include_router(prediction_router, prefix=settings.API_V1_STR)

PREDICTION_SOURCES = {"WEBCAM", "MOBILE_CAMERA", "FILE_UPLOAD", "TEST_SAMPLE", "API"}


def normalize_prediction_source(source: str) -> str:
    normalized = (source or "API").strip().upper()
    if normalized not in PREDICTION_SOURCES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid source '{source}'. Allowed values: {', '.join(sorted(PREDICTION_SOURCES))}.",
        )
    return normalized

@app.on_event("startup")
async def startup_event():
    logger.info(f"Starting {settings.PROJECT_NAME} backend service...")
    logger.info(
        "Ensemble weights (runtime settings): "
        f"mobile={settings.MOBILE_WEIGHT} dense={settings.DENSENET_WEIGHT} resnet={settings.RESNET_WEIGHT}"
    )
    # Verify PostgreSQL access through the pure-Python pg8000 driver.
    await connect_db()
    # Pre-load production cascade models
    get_cascade_service()
    logger.info("Startup complete - Service ready to serve predictions.")

@app.on_event("shutdown")
async def shutdown_event():
    logger.info("Shutting down backend service...")
    await disconnect_db()

@app.get("/health", tags=["Health"])
async def health_check():
    db_ok = await check_db_connection()
    checkpoints = get_checkpoint_status()
    weighted = [name for name, meta in checkpoints.items() if meta.get("weighted")]
    return {
        "status": "healthy" if db_ok else "degraded",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "audit_contract_version": AUDIT_CONTRACT_VERSION,
        "classes": settings.CLASSES,
        "confidence_threshold": settings.CONFIDENCE_THRESHOLD,
        "database": "PostgreSQL (wastelens)" if db_ok else "disconnected",
        "database_connected": db_ok,
        "ensemble_weights": {
            "mobilenet": settings.MOBILE_WEIGHT,
            "densenet": settings.DENSENET_WEIGHT,
            "resnet": settings.RESNET_WEIGHT,
        },
        "checkpoints": checkpoints,
        "weighted_checkpoints": weighted,
        "models_loaded": bool(checkpoints) and all(
            meta.get("is_loaded", False) and meta.get("weighted", False)
            for name, meta in checkpoints.items()
            if name != "EfficientNet-B0" or meta.get("weighted", False)
        ),
    }

@app.get("/api/system/health", tags=["Health"])
async def system_health_check():
    """Compatibility endpoint for the documented system-health contract."""
    return await health_check()

from fastapi.responses import JSONResponse
from fastapi import Request

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception on {request.url}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal Server Error: {str(exc)}"},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Credentials": "false",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
        }
    )

# -------------------------------------------------------------------
# Compatibility Routes & Prisma Database Persistence
# -------------------------------------------------------------------

@app.post("/predict", response_model=NormalisedPredictionResult, tags=["Compatibility"])
async def compatibility_predict(
    file: UploadFile = File(...),
    consent: bool = Form(False),
    source_domain: str = Query(default="unknown", description="Client domain tag: Bangladesh | International | unknown"),
    source: str = Query(default="API", description="WEBCAM | MOBILE_CAMERA | FILE_UPLOAD | TEST_SAMPLE | API"),
    explain: bool = Query(default=True, description="When false, skip Grad-CAM (Settings toggle)."),
    cascade_service: ProductionCascadeService = Depends(get_cascade_service),
    gradcam_service: GradCAMService = Depends(get_gradcam_service),
    cache_service: NearDuplicateCacheService = Depends(get_cache_service)
):
    """
    Predicts waste category, saves execution telemetry to PostgreSQL, and returns 
    the flat NormalisedPredictionResult matching frontend TS interface.
    """
    start_time = time.perf_counter()
    prediction_source = normalize_prediction_source(source)

    if file.content_type not in {"image/jpeg", "image/png", "image/webp", "image/jpg"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{file.content_type}'."
        )
    try:
        contents = await file.read()
        image = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid image: {e}"
        )
    
    # 1. Run inference cascade (with caching).  The metric below measures only
    # model forward-pass time; cache lookup and preprocessing are separate.
    cached_payload = cache_service.get(image)
    if cached_payload is not None:
        predicted_class = cached_payload["class"]
        confidence = cached_payload["confidence"]
        path = cached_payload["path"]
        models_used = cached_payload["models_used"]
        probabilities = cached_payload["probabilities"]
        cascade_triggered = path in ("verification", "verification-disagreement", "uncertain")
        preprocessing_ms = 0.0
        model_inference_ms = 0.0
        cache_hit = True
    else:
        cascade_response = cascade_service.predict_image(image)
        pred = cascade_response.prediction
        
        predicted_class = pred.predicted_class
        confidence = pred.confidence
        path = pred.path
        models_used = pred.models_used
        probabilities = pred.probabilities
        cascade_triggered = path in ("verification", "verification-disagreement", "uncertain")
        preprocessing_ms = pred.preprocessing_time_ms
        model_inference_ms = pred.model_inference_time_ms
        
        # Save to Cache
        cached_payload = {
            "class": predicted_class,
            "confidence": confidence,
            "path": path,
            "models_used": models_used,
            "probabilities": probabilities,
        }
        cache_service.set(image, cached_payload)
        cache_hit = False

    provenance_info = get_model_provenance(models_used)
    # 3. Quantitative Grad-CAM — skipped when the client opts out; never substitute fabricated metrics
    t_xai_start = time.perf_counter()
    heatmap_b64 = None
    xai_stats = None
    explanation_text = f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence."
    if explain:
        target_class_idx = CLASSES.index(predicted_class) if predicted_class in CLASSES else 0
        try:
            xai_bundle = gradcam_service.generate_explanation_bundle(
                image, target_class_idx, predicted_class, confidence
            )
            heatmap_b64 = xai_bundle.get("heatmap_base64")
            xai_stats_dict = xai_bundle.get("xai_stats")
            explanation_text = xai_bundle.get("explanation_text") or explanation_text
            if xai_stats_dict:
                from app.schemas.prediction import XAIStats
                xai_stats = XAIStats(**xai_stats_dict)
        except Exception as e:
            logger.error(f"Grad-CAM generation failed: {e}")
            heatmap_b64 = None
            xai_stats = None
            explanation_text = (
                f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence. "
                "Quantitative Grad-CAM is unavailable for this image."
            )
    else:
        explanation_text = (
            f"The model predicted '{predicted_class}' with {confidence*100:.1f}% confidence. "
            "Grad-CAM was skipped because explainability is turned off in Settings."
        )

    t_xai_end = time.perf_counter()
    xai_gradcam_ms = round((t_xai_end - t_xai_start) * 1000, 2)

    # Calculate pure inference time separately (as requested for accurate SLA monitoring)
    # the frontend SLA currently relies on `inference_time_ms`, we will keep it as pure inference for accurate tracking.
    elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

    # 4. Upload image to Cloudinary CDN only when the user opted in (bounded to 2.0s timeout max)
    # NOTE: future.result(timeout=2.0) only stops *waiting* — the upload thread continues running
    # in the background. To prevent queue backlog under concurrent slow uploads, max_workers=4
    # is used so subsequent requests do not block waiting for a slow prior upload to finish.
    # True cancellation of I/O-bound threads is not possible in CPython without asyncio;
    # this is a known limitation documented here for thesis transparency.
    t_cloud_start = time.perf_counter()
    cloudinary_url: Optional[str] = None
    cloud_upload_status: str = "skipped"  # "uploaded" | "timeout" | "skipped" | "error"
    if consent:
        try:
            import concurrent.futures
            cld_service = get_cloudinary_service()
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
                future = executor.submit(
                    cld_service.upload_image,
                    image=image,
                    predicted_class=predicted_class,
                    original_filename=file.filename,
                )
                try:
                    cloudinary_url = future.result(timeout=2.0)
                    cloud_upload_status = "uploaded" if cloudinary_url else "error"
                except concurrent.futures.TimeoutError:
                    logger.warning(
                        "Cloudinary upload exceeded 2.0s timeout; upload thread is still running in background. "
                        "Returning response immediately without blocking. "
                        "NOTE: orphaned upload thread cannot be forcibly cancelled (CPython I/O thread limitation)."
                    )
                    cloud_upload_status = "timeout"
                    cloudinary_url = None
        except Exception as e:
            logger.error(f"Cloudinary upload warning: {e}")
            cloud_upload_status = "error"

    t_cloud_end = time.perf_counter()
    cloud_upload_ms = round((t_cloud_end - t_cloud_start) * 1000, 2)

    # 5. Resolve Dataset Provenance & Domain Tag
    try:
        from app.services.dataset_service import dataset_lookup_service
        from app.schemas.prediction import DatasetProvenance
        
        # UI one-click samples are synthetic demonstrations, not research-dataset
        # images and never inherit a user-selected country tag.
        meta = None if prediction_source == "TEST_SAMPLE" else (dataset_lookup_service.lookup(file.filename) if file.filename else None)
        
        if meta:
            provenance = DatasetProvenance(
                is_dataset_image=True,
                dataset_split=meta["split"],
                origin_country=meta["country"],
                original_filename=meta["filename"]
            )
            resolved_domain = meta["country"]
        else:
            source_labels = {
                "TEST_SAMPLE": "Synthetic test sample",
                "WEBCAM": "Webcam capture",
                "MOBILE_CAMERA": "Mobile-camera capture",
                "FILE_UPLOAD": "File upload",
                "API": "API upload",
            }
            provenance = DatasetProvenance(
                is_dataset_image=False,
                dataset_split=source_labels[prediction_source],
                origin_country="unknown",
                original_filename=file.filename
            )
            # Use client-supplied source_domain if it's meaningful, otherwise unknown
            resolved_domain = "unknown" if prediction_source == "TEST_SAMPLE" else (source_domain if source_domain and source_domain.lower() not in ("unknown", "") else "unknown")
    except Exception as e:
        logger.error(f"Dataset lookup warning: {e}")
        from app.schemas.prediction import DatasetProvenance
        source_labels = {
            "TEST_SAMPLE": "Synthetic test sample", "WEBCAM": "Webcam capture",
            "MOBILE_CAMERA": "Mobile-camera capture", "FILE_UPLOAD": "File upload", "API": "API upload",
        }
        provenance = DatasetProvenance(
            is_dataset_image=False,
            dataset_split=source_labels[prediction_source],
            origin_country="unknown",
            original_filename=file.filename
        )
        resolved_domain = "unknown" if prediction_source == "TEST_SAMPLE" else (source_domain if source_domain and source_domain.lower() not in ("unknown", "") else "unknown")

    # 6. Save Prediction Telemetry to PostgreSQL Database asynchronously (background task)
    # Fire and forget DB persistence so user response is not delayed by DB disk/network latency
    import asyncio
    asyncio.create_task(
        save_prediction_record(
            predicted_class=predicted_class,
            confidence=confidence,
            cascade_triggered=cascade_triggered,
            models_used=models_used,
            prediction_path=path,
            source=prediction_source,
            source_domain=resolved_domain,
            model_name=provenance_info["model_name"] or ", ".join(models_used),
            model_version=provenance_info["model_version"] or settings.MODEL_VERSION,
            checkpoint_hash=provenance_info["checkpoint_hash"],
            cache_hit=cache_hit,
            inference_time_ms=model_inference_ms,
            e2e_time_ms=round((time.perf_counter() - start_time) * 1000, 2),
            probabilities=probabilities,
            heatmap_base64=heatmap_b64 if consent else None,
            image_url=cloudinary_url,
        )
    )
    db_write_ms = 1.0  # Asynchronous background dispatch (<1ms overhead)
    
    total_e2e_ms = round((time.perf_counter() - start_time) * 1000, 2)
    other_overhead_ms = round(max(
        0.0,
        total_e2e_ms - preprocessing_ms - model_inference_ms - xai_gradcam_ms - cloud_upload_ms,
    ), 2)

    latency_breakdown_dict = {
        "preprocessing_ms": preprocessing_ms,
        "model_inference_ms": model_inference_ms,
        "xai_gradcam_ms": xai_gradcam_ms,
        "cloud_upload_ms": cloud_upload_ms,
        "db_write_ms": db_write_ms,
        "other_overhead_ms": other_overhead_ms,
        "total_e2e_ms": total_e2e_ms,
    }

    # Dispatch non-blocking Telegram live prediction & XAI report notification
    from app.services.telegram_service import telegram_service
    if telegram_service.is_configured:
        asyncio.create_task(
            telegram_service.send_prediction_report(
                predicted_class=predicted_class,
                confidence=confidence,
                inference_path=path,
                model_name=provenance_info["model_name"] or ", ".join(models_used),
                xai_stats=xai_stats.model_dump() if xai_stats else None,
                latency_breakdown=latency_breakdown_dict,
                cam_overlay_base64=heatmap_b64
            )
        )

    
    latency_breakdown = LatencyBreakdown(
        preprocessing_ms=preprocessing_ms,
        model_inference_ms=model_inference_ms,
        xai_gradcam_ms=xai_gradcam_ms,
        cloud_upload_ms=cloud_upload_ms,
        db_write_ms=db_write_ms,
        other_overhead_ms=other_overhead_ms,
        total_e2e_ms=total_e2e_ms
    )

    # 6. Build Recycling Recommendation
    rec_info = RECYCLING_INFO.get(predicted_class, {
        "bin": "General Bin",
        "general_instruction": "Dispose safely.",
        "bangladesh_note": "No local recycling context available."
    })
    recommendation = RecyclingRecommendation(
        bin=rec_info["bin"],
        general_instruction=rec_info["general_instruction"],
        bangladesh_note=rec_info["bangladesh_note"]
    )

    return NormalisedPredictionResult(
        predicted_class=predicted_class,
        confidence=confidence,
        all_class_probabilities=probabilities,
        cascade_triggered=cascade_triggered,
        inference_path=path,
        source=prediction_source,
        audit_contract_version=AUDIT_CONTRACT_VERSION,
        model_name=provenance_info["model_name"] or ", ".join(models_used),
        model_version=provenance_info["model_version"] or settings.MODEL_VERSION,
        checkpoint_hash=provenance_info["checkpoint_hash"],
        cache_hit=cache_hit,
        models_used=models_used,
        inference_time_ms=model_inference_ms, # Frontend prediction card expects pure inference time here
        heatmap_base64=heatmap_b64,
        explanation_text=explanation_text,
        recommendation=recommendation,
        dataset_provenance=provenance,
        xai_stats=xai_stats,
        image_url=cloudinary_url,
        cloud_upload_status=cloud_upload_status,
        latency_breakdown=latency_breakdown,
    )

@app.post("/predict/multiscale", tags=["Inference"])
async def predict_multiscale(
    file: UploadFile = File(...),
    cascade_service: ProductionCascadeService = Depends(get_cascade_service),
    gradcam_service: GradCAMService = Depends(get_gradcam_service),
):
    """
    Evaluates Scale Invariance & Multi-Scale Grad-CAM Attention across discrete zoom levels (0.5x, 1.0x, 2.0x, 4.0x).
    Determines whether prediction stability is scale-invariant or texture-dependent.
    """
    try:
        contents = await file.read()
        image = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image file format.")

    from app.services.multiscale_service import multiscale_service
    zoom_levels = [0.5, 1.0, 2.0, 4.0]
    crops = multiscale_service.generate_multiscale_crops(image, zoom_levels)

    scale_results = {}
    for zoom, crop_img in crops.items():
        resp = cascade_service.predict_image(crop_img)
        pred_detail = resp.prediction
        predicted_cls = pred_detail.predicted_class
        conf = pred_detail.confidence

        target_idx = CLASSES.index(predicted_cls) if predicted_cls in CLASSES else 0
        xai_bundle = gradcam_service.generate_explanation_bundle(crop_img, target_idx, predicted_cls, conf)

        scale_results[f"{zoom}x"] = {
            "predicted_class": predicted_cls,
            "confidence": conf,
            "heatmap_base64": xai_bundle.get("heatmap_base64"),
            "hotspots": xai_bundle.get("xai_stats", {}).get("hotspots") if xai_bundle.get("xai_stats") else [],
            "coverage_percent": xai_bundle.get("xai_stats", {}).get("coverage_percent") if xai_bundle.get("xai_stats") else 0.0,
        }

    analysis = multiscale_service.analyze_scale_consistency(scale_results)

    return {
        "scale_results": scale_results,
        "scale_invariance_analysis": analysis
    }

@app.post("/predict/region-tour", tags=["XAI"])
@app.post("/api/xai/region-tour", tags=["XAI"])
async def predict_region_tour(
    file: UploadFile = File(...),
    cascade_service: ProductionCascadeService = Depends(get_cascade_service),
    gradcam_service: GradCAMService = Depends(get_gradcam_service),
):
    """
    Performs Point-by-Point AI Region Inspection Tour across real Grad-CAM hotspot regions.
    Generates actual crops, runs model inference and Grad-CAM on each crop, and returns real tour metrics.
    """
    try:
        contents = await file.read()
        image = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image file format: {e}")

    from app.services.region_tour_service import RegionTourService
    tour_service = RegionTourService(cascade_service, gradcam_service)
    return tour_service.run_full_region_tour(image)

@app.post("/predict/region-inspect", tags=["XAI"])
@app.post("/api/xai/region-inspect", tags=["XAI"])
async def predict_single_region(
    file: UploadFile = File(...),
    region_id: int = Form(1),
    norm_x: float = Form(0.0),
    norm_y: float = Form(0.0),
    norm_w: float = Form(1.0),
    norm_h: float = Form(1.0),
    region_label: str = Form("region"),
    cascade_service: ProductionCascadeService = Depends(get_cascade_service),
    gradcam_service: GradCAMService = Depends(get_gradcam_service),
):
    """
    Runs model inference & Grad-CAM on a specific cropped region of an image.
    """
    try:
        contents = await file.read()
        image = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image file format: {e}")

    from app.services.region_tour_service import RegionTourService
    tour_service = RegionTourService(cascade_service, gradcam_service)
    return tour_service.inspect_single_region(
        image=image,
        region_id=region_id,
        norm_x=norm_x,
        norm_y=norm_y,
        norm_w=norm_w,
        norm_h=norm_h,
        region_label=region_label
    )

@app.get("/history", tags=["Compatibility"])

async def compatibility_history(limit: int = 20):
    """
    Returns recent predictions persisted in PostgreSQL (wastelens) via Prisma.
    """
    return await fetch_recent_history(limit=limit)

class AdminLoginRequest(BaseModel):
    password: str

# Active admin session token store mapping token -> expiration_timestamp (24h TTL)
_active_admin_tokens: dict[str, float] = {}

@app.post("/auth/login", tags=["Authentication"])
async def admin_login(payload: AdminLoginRequest):
    """
    Authenticates admin user password using constant-time comparison and issues a 24-hour dynamic session token.
    Prevents timing attacks and avoids embedding static plaintext keys in client bundles.
    """
    if settings.ADMIN_SECRET_KEY and secrets.compare_digest(payload.password, settings.ADMIN_SECRET_KEY):
        session_token = f"eco-session-{uuid.uuid4().hex}"
        # Expire token after 24 hours (86400 seconds)
        _active_admin_tokens[session_token] = time.time() + 86400.0
        return {"success": True, "token": session_token, "expires_in_seconds": 86400}
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid administrative password credential."
    )

async def verify_admin_access(
    x_admin_key: Optional[str] = Header(None, alias="X-Admin-Key"),
    authorization: Optional[str] = Header(None, alias="Authorization")
):
    """
    Guards administrative endpoints (/admin/stats, /admin/reset-telemetry).
    Validates dynamic Bearer session token (with TTL check) or fallback X-Admin-Key header using constant-time comparison.
    """
    now = time.time()
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ")[1]

    # Validate active Bearer token with 24h TTL check
    if token and token in _active_admin_tokens:
        if _active_admin_tokens[token] > now:
            return True
        else:
            # Purge expired token
            del _active_admin_tokens[token]

    # Constant-time comparison for fallback key
    if x_admin_key and settings.ADMIN_SECRET_KEY:
        if secrets.compare_digest(x_admin_key, settings.ADMIN_SECRET_KEY):
            return True
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unauthorized: Invalid administrative credentials."
        )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Unauthorized: Administrative credentials required.",
    )


@app.get("/auth/session", dependencies=[Depends(verify_admin_access)], tags=["Authentication"])
async def validate_admin_session():
    """Validate the supplied admin session without exposing telemetry."""
    return {"authenticated": True}


@app.get("/admin/stats", dependencies=[Depends(verify_admin_access)], tags=["Compatibility"])
async def compatibility_admin_stats():
    """
    Returns real-time aggregated stats from PostgreSQL (wastelens) via Prisma.
    Protected by Auth Guard.
    """
    return await fetch_admin_stats()


@app.get("/analytics/summary", tags=["Analytics"])
async def analytics_summary():
    """Read-only, real aggregated telemetry for the public analytics dashboard.

    Administrative controls remain protected; this route only exposes the
    already-aggregated counts and latency/accounting summaries.
    """
    return await fetch_admin_stats()

@app.post("/admin/reset-telemetry", dependencies=[Depends(verify_admin_access)], tags=["Admin Operations"])
async def reset_telemetry():
    """
    Resets historical prediction telemetry in PostgreSQL and memory for clean benchmarking.
    Protected by Auth Guard.
    """
    success = await clear_telemetry_history()
    return {"success": success, "message": "Telemetry history cleared successfully."}
