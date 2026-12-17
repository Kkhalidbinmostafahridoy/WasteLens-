/**
 * RegionInspector — Interactive Production AI Region Inspector & Point-by-Point Tour
 *
 * Connects directly to the backend `/predict/region-tour` API for real:
 * - Fixed full-image, 3x3 grid, and context crop views
 * - Real image crop generation per region
 * - Real model inference on every region crop
 * - Real Grad-CAM heatmap generation per crop
 * - Real crop-level class probabilities and latency traces
 * - Real summary calculation
 *
 * Includes Dark/Light theme integration, Auto Tour controls, Zoom controls,
 * responsive layout, visual timeline, loading states, and error retries.
 */
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Play, Pause, RotateCcw, ChevronLeft, ChevronRight,
  ZoomIn, ZoomOut, Maximize2, Target, Sparkles, Layers,
  ShieldCheck, Clock, Cpu, Activity, AlertTriangle, Info,
  RefreshCw, CheckCircle2, FileImage, BarChart2
} from "lucide-react";
import { fetchRegionTour } from "@/api/client";
import { useTheme } from "@/context/ThemeContext";

/* ── Types ──────────────────────────────────────────────────────────── */
export interface CamHotspot {
  id: number;
  region: string;
  name: string;
  act: number;
  peak: number;
  area: string;
  posX: number;
  posY: number;
  normalized_bbox?: { x: number; y: number; width: number; height: number };
}

export interface RegionTourItem {
  region_id: number;
  region_label: string;
  bbox: { x: number; y: number; width: number; height: number };
  normalized_bbox: { x: number; y: number; width: number; height: number };
  activation_score: number;
  peak_activation: number;
  coverage: number;
  crop_base64: string;
  prediction: string;
  confidence: number;
  view_top_class?: string | null;
  view_top_probability?: number;
  view_confidence_tier?: "high" | "possible" | "no_confident_class";
  view_type?: "full_image" | "grid" | "context_crop";
  model: string;
  models_used: string[];
  class_probabilities: Record<string, number>;
  inference_ms: number;
  xai_ms: number;
  inference_reused_from_primary: boolean;
  xai_reused_from_primary: boolean;
  total_ms: number;
  gradcam: {
    available: boolean;
    coverage_percent: number | null;
    peak_activation: number | null;
    heatmap_base64: string | null;
  };
}

export interface RegionTourResponse {
  image_size: { width: number; height: number };
  primary_prediction: {
    class: string;
    confidence: number;
    model: string;
    cascade_triggered: boolean;
    inference_ms: number;
    xai_ms: number;
    heatmap_base64: string | null;
    xai_stats: any;
  };
  regions_count: number;
  regions: RegionTourItem[];
  performance: {
    primary_inference_ms: number;
    primary_xai_ms: number;
    regions_total_inference_ms: number;
    regions_total_xai_ms: number;
    total_region_inspection_ms: number;
  };
  summary: {
    primary_class: string;
    regions_inspected: number;
    average_region_confidence: number;
    highest_region_activation: number;
    class_support_mean_probability: Record<string, number>;
    grid_class_mean_probability?: Record<string, number>;
    confident_region_counts: Record<string, number>;
    confident_grid_counts: Record<string, number>;
    high_probability_grid_counts?: Record<string, number>;
    possible_probability_grid_counts?: Record<string, number>;
    low_probability_grid_counts?: Record<string, number>;
    grid_view_confidence_tier_counts?: Record<string, number>;
    grid_region_count: number;
    confidence_threshold: number;
    high_confidence_threshold?: number;
    highest_primary_class_grid_view?: { region_label: string; probability: number } | null;
    aggregation_note: string;
  };
}

export interface RegionInspectorProps {
  imagePreviewUrl: string | null;
  heatmapBase64: string | null;
  hotspots: CamHotspot[];
  xaiStats: any;
  latencyBreakdown: any;
  allClassProbabilities: Record<string, number>;
  predictedClass: string;
  confidence: number;
  cascadeTriggered: boolean;
  inferenceTimeMs: number;
  enableGradCam: boolean;
}

function TimelineDot({ state }: { state: "completed" | "current" | "pending" }) {
  if (state === "completed")
    return <span className="w-3 h-3 rounded-full bg-emerald-500 border-2 border-emerald-400 shadow-[0_0_6px_#34d399] flex-shrink-0" />;
  if (state === "current")
    return <span className="w-3 h-3 rounded-full bg-sky-400 border-2 border-sky-300 shadow-[0_0_8px_#38bdf8] animate-pulse flex-shrink-0" />;
  return <span className="w-3 h-3 rounded-full bg-slate-400/40 border-2 border-slate-400/60 flex-shrink-0" />;
}

function ScanLine({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div className="absolute inset-0 z-30 pointer-events-none overflow-hidden rounded-xl">
      <div className="absolute w-full h-0.5 bg-gradient-to-r from-transparent via-sky-400/80 to-transparent animate-[scanline_1.8s_ease-in-out_infinite]" />
      <div className="absolute inset-0 border-2 border-sky-400/30 rounded-xl animate-pulse" />
    </div>
  );
}

type ZoomScale = 1 | 2 | 4;
type HeatmapTab = "ORIGINAL" | "GRAD-CAM" | "OVERLAY";

const CLASS_COLORS_DARK: Record<string, string> = {
  Glass: "#38BDF8", Plastic: "#8B5CF6", Paper: "#F5C542",
  Cardboard: "#C98B4B", Metal: "#94A3B8", Uncertain: "#F59E0B",
};

const CLASS_COLORS_LIGHT: Record<string, string> = {
  Glass: "#0284C7", Plastic: "#7C3AED", Paper: "#D97706",
  Cardboard: "#B45309", Metal: "#64748B", Uncertain: "#D97706",
};

const TOUR_SPEEDS: Record<string, number> = {
  "0.5x": 3600, "1x": 1800, "1.5x": 1200, "2x": 900,
};

/** Helper to convert image URL/data URI to File for backend API call */
async function urlToFile(url: string, filename = "input.jpg"): Promise<File> {
  const res = await fetch(url);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || "image/jpeg" });
}

export function RegionInspector({
  imagePreviewUrl, heatmapBase64, hotspots, xaiStats,
  latencyBreakdown, allClassProbabilities, predictedClass,
  confidence, cascadeTriggered, inferenceTimeMs, enableGradCam,
}: RegionInspectorProps) {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const classColors = isLight ? CLASS_COLORS_LIGHT : CLASS_COLORS_DARK;

  /* ── Backend API Tour State ─────────────────────────────────────────── */
  const [tourData, setTourData] = useState<RegionTourResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingStep, setLoadingStep] = useState<string>("Preparing fixed image views...");
  const [error, setError] = useState<string | null>(null);

  /* ── Inspection View States ────────────────────────────────────────── */
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isTourPlaying, setIsTourPlaying] = useState(false);
  const [tourSpeed, setTourSpeed] = useState<string>("1x");
  const [zoomScale, setZoomScale] = useState<ZoomScale>(1);
  const [heatmapTab, setHeatmapTab] = useState<HeatmapTab>("OVERLAY");
  const [completedRegions, setCompletedRegions] = useState<Set<number>>(new Set());
  const [tourDone, setTourDone] = useState(false);
  const imageRef = useRef<HTMLDivElement>(null);

  /* ── Fetch Real Backend Region Tour Data ────────────────────────────── */
  const loadRegionTour = useCallback(async () => {
    if (!imagePreviewUrl) return;
    setIsLoading(true);
    setError(null);
    setLoadingStep("Loading uploaded image reference...");

    try {
      setLoadingStep("Preparing the full image, grid, and context crops...");
      const file = await urlToFile(imagePreviewUrl);
      setLoadingStep("Running model inference & Grad-CAM per crop...");
      const data: RegionTourResponse = await fetchRegionTour(file);
      setTourData(data);
      setSelectedIdx(0);
      setCompletedRegions(new Set());
      setTourDone(false);
    } catch (err: any) {
      console.error("Failed to load real backend region tour", err);
      setError(err.message || "Region analysis failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [imagePreviewUrl]);

  useEffect(() => {
    loadRegionTour();
  }, [loadRegionTour]);

  /* ── Derived Regions (using real backend tour data if loaded) ──────── */
  const realRegions = tourData?.regions ?? [];
  const hasRealRegions = realRegions.length > 0;
  const regionsCount = hasRealRegions ? realRegions.length : hotspots.length;

  const safeIdx = hasRealRegions
    ? Math.min(selectedIdx, realRegions.length - 1)
    : hotspots.length > 0 ? Math.min(selectedIdx, hotspots.length - 1) : 0;

  const activeRegion = hasRealRegions ? realRegions[safeIdx] : null;
  const activeHotspot = hotspots.length > 0 ? hotspots[safeIdx] : null;

  // Use real crop inference values if available
  const currentPredClass = activeRegion ? activeRegion.prediction : predictedClass;
  const currentConfidence = activeRegion ? activeRegion.confidence : confidence;
  const currentProbs = activeRegion ? activeRegion.class_probabilities : allClassProbabilities;
  const topScoredClass = activeRegion?.view_top_class
    ?? Object.entries(currentProbs).sort(([, a], [, b]) => b - a)[0]?.[0]
    ?? currentPredClass;
  const currentGradcam = activeRegion ? activeRegion.gradcam : null;
  const resultColor = classColors[currentPredClass] || (isLight ? "#16A34A" : "#22C55E");
  const confidencePct = Math.round(currentConfidence * 100);
  const tierLabel = activeRegion?.view_confidence_tier === "high"
    ? "HIGH VIEW SCORE (≥85%)"
    : activeRegion?.view_confidence_tier === "possible"
      ? "POSSIBLE SCORE (65–84.9%)"
      : activeRegion?.view_confidence_tier === "no_confident_class"
        ? "NO CONFIDENT CLASS (<65%)"
        : null;

  /* ── Tour Navigation ─────────────────────────────────────────────────── */
  const goTo = useCallback((idx: number) => {
    if (regionsCount === 0) return;
    const next = ((idx % regionsCount) + regionsCount) % regionsCount;
    setSelectedIdx(next);
    setCompletedRegions((prev) => new Set([...prev, safeIdx]));
    if (next === 0 && idx >= regionsCount) {
      setTourDone(true);
      setIsTourPlaying(false);
    }
  }, [regionsCount, safeIdx]);

  const goPrev = () => goTo(safeIdx - 1);
  const goNext = () => goTo(safeIdx + 1);

  const restartTour = () => {
    setSelectedIdx(0);
    setCompletedRegions(new Set());
    setTourDone(false);
    setIsTourPlaying(false);
  };

  /* ── Auto Tour Timer ─────────────────────────────────────────────────── */
  useEffect(() => {
    if (!isTourPlaying || regionsCount === 0) return;
    const ms = TOUR_SPEEDS[tourSpeed] ?? 1800;
    const timer = setInterval(() => {
      setSelectedIdx((prev) => {
        const next = (prev + 1) % regionsCount;
        setCompletedRegions((c) => new Set([...c, prev]));
        if (next === 0) {
          setTourDone(true);
          setIsTourPlaying(false);
        }
        return next;
      });
    }, ms);
    return () => clearInterval(timer);
  }, [isTourPlaying, regionsCount, tourSpeed]);

  /* ── Zoom helpers ─────────────────────────────────────────────────────── */
  const zoomIn = () => setZoomScale((z) => (z === 1 ? 2 : z === 2 ? 4 : 4));
  const zoomOut = () => setZoomScale((z) => (z === 4 ? 2 : z === 2 ? 1 : 1));
  const fitImage = () => setZoomScale(1);

  /* ─── RENDER ─────────────────────────────────────────────────────────── */
  return (
    <div
      className={`border rounded-2xl overflow-hidden shadow-2xl transition-all duration-300 ${
        isLight
          ? "border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A] shadow-sky-900/5"
          : "border-[#263244] bg-[#111827] text-[#F8FAFC] shadow-sky-900/10"
      }`}
      role="region"
      aria-label="AI Region Inspector"
    >
      {/* ── Dashboard Header ─────────────────────────────────────────────── */}
      <div className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b transition-colors ${
        isLight
          ? "border-[#E2E8F0] bg-[#F1F5F9]"
          : "border-[#263244] bg-[#172033]"
      }`}>
        <div className="flex items-center gap-2.5">
          <div className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
            isLight
              ? "bg-sky-50 border-sky-200 text-[#0284C7]"
              : "bg-sky-500/15 border-sky-500/30 text-[#38BDF8]"
          }`}>
            <ZoomIn className="h-4 w-4" />
          </div>
          <div>
            <div className={`font-mono text-xs font-bold tracking-widest uppercase flex items-center gap-2 ${
              isLight ? "text-[#0284C7]" : "text-[#38BDF8]"
            }`}>
              🔍 AI Region Inspector
              {hasRealRegions && (
                <span className={`text-[9px] px-1.5 py-0.5 rounded border font-bold ${
                  isLight
                    ? "bg-emerald-50 text-[#16A34A] border-emerald-200"
                    : "bg-emerald-500/20 text-[#22C55E] border-emerald-500/40"
                }`}>
                  BACKEND CROP ANALYSIS ACTIVE
                </span>
              )}
            </div>
            <div className={`font-mono text-[11px] ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`}>
              Views Evaluated: <span className={`font-bold ${isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"}`}>{regionsCount}</span>
              {regionsCount > 0 && (
                <> &nbsp;/&nbsp; Current Region:
                  <span className={`font-bold ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`}> {safeIdx + 1} / {regionsCount}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Primary vs Inspect badges */}
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold ${
            isLight
              ? "bg-[#F1F5F9] border-[#E2E8F0] text-[#334155]"
              : "bg-[#172033] border-[#263244] text-[#CBD5E1]"
          }`}>
            PRIMARY CLASS: <span className={isLight ? "text-[#16A34A]" : "text-[#22C55E]"}>{Math.round(confidence * 100)}% {predictedClass.toUpperCase()}</span>
          </span>
          <button
            onClick={loadRegionTour}
            disabled={isLoading}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold transition-colors disabled:opacity-50 ${
              isLight
                ? "bg-sky-50 border-sky-200 text-[#0284C7] hover:bg-sky-100"
                : "bg-sky-500/10 border-sky-500/30 text-[#38BDF8] hover:bg-sky-500/20"
            }`}
            title="Re-run Backend Region Tour Analysis"
          >
            <RefreshCw className={`h-3 w-3 ${isLoading ? "animate-spin" : ""}`} />
            {isLoading ? "INSPECTING..." : "RE-INSPECT"}
          </button>
        </div>
      </div>

      {/* ── Loading State (Spec point 28) ─────────────────────────────────── */}
      {isLoading && (
        <div className="p-8 flex flex-col items-center justify-center space-y-4 text-center font-mono">
          <div className="relative">
            <div className="w-12 h-12 rounded-full border-2 border-amber-500/20 border-t-amber-400 animate-spin" />
            <ZoomIn className="h-5 w-5 text-amber-400 absolute inset-0 m-auto" />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">{loadingStep}</div>
            <div className={`text-[11px] ${isLight ? "text-slate-600" : "text-slate-300"}`}>Executing real model forward-pass & Grad-CAM per crop</div>
          </div>
        </div>
      )}

      {/* ── Error State (Spec point 27) ───────────────────────────────────── */}
      {!isLoading && error && (
        <div className="p-6 bg-red-950/20 border-b border-red-500/30 flex items-center justify-between gap-4 font-mono">
          <div className="flex items-center gap-2.5 text-xs text-red-300">
            <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
            <div>
              <strong className="block text-red-400 font-bold">⚠ REGION ANALYSIS FAILED</strong>
              <span>{error}</span>
            </div>
          </div>
          <button
            onClick={loadRegionTour}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 border border-red-500/50 rounded-lg text-red-200 text-xs font-bold transition-colors shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {/* ── Main Body ─────────────────────────────────────────────────────── */}
      {!isLoading && (
        <div className="p-4 sm:p-5 space-y-4">

          {/* ── Row 1: Image Viewer + Region Result Panel ─────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">

            {/* ─── Image Viewer (3/5 width) ─────────────────────────────── */}
            <div className="lg:col-span-3 space-y-3">

              {/* Heatmap Tab Switcher */}
              <div className="flex items-center justify-between">
                <div className={`flex items-center gap-1 border rounded-lg p-1 w-fit ${
                  isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
                }`}>
                  {(["ORIGINAL", "GRAD-CAM", "OVERLAY"] as HeatmapTab[]).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setHeatmapTab(tab)}
                      disabled={tab !== "ORIGINAL" && !enableGradCam}
                      className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold transition-all ${
                        heatmapTab === tab
                          ? isLight
                            ? "bg-[#0284C7] text-white border border-[#0284C7]"
                            : "bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/40"
                          : isLight
                            ? "text-[#64748B] hover:text-[#0F172A]"
                            : "text-[#CBD5E1] hover:text-[#FFFFFF]"
                      }`}
                      aria-pressed={heatmapTab === tab}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                {activeRegion && (
                  <span className={`font-mono text-[9px] px-2 py-0.5 rounded border font-bold ${
                    isLight
                      ? "bg-sky-50 text-[#0284C7] border-sky-200"
                      : "bg-sky-500/10 text-[#38BDF8] border-sky-500/30"
                  }`}>
                    CROP INFERENCE: {activeRegion.prediction.toUpperCase()} ({Math.round(activeRegion.confidence * 100)}%)
                  </span>
                )}
              </div>

              {/* Large Image with Bounding Box Overlay */}
              <div
                ref={imageRef}
                className={`relative w-full aspect-square max-h-[380px] rounded-xl overflow-hidden border shadow-inner select-none ${
                  isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}
              >
                {/* Base image layer */}
                {imagePreviewUrl && heatmapTab !== "GRAD-CAM" && (
                  <img
                    src={imagePreviewUrl}
                    alt="Scan region"
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500"
                    style={activeHotspot && zoomScale > 1 ? {
                      transform: `scale(${zoomScale})`,
                      transformOrigin: `${activeHotspot.posX}% ${activeHotspot.posY}%`,
                    } : undefined}
                  />
                )}

                {/* Grad-CAM layer */}
                {enableGradCam && (heatmapTab === "GRAD-CAM" || heatmapTab === "OVERLAY") && (
                  <img
                    src={(currentGradcam?.heatmap_base64 ?? heatmapBase64)!}
                    alt="Grad-CAM Heatmap"
                    className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ${
                      heatmapTab === "OVERLAY" ? "mix-blend-screen opacity-85" : ""
                    }`}
                    style={activeHotspot && zoomScale > 1 ? {
                      transform: `scale(${zoomScale})`,
                      transformOrigin: `${activeHotspot.posX}% ${activeHotspot.posY}%`,
                    } : undefined}
                  />
                )}

                {/* Real bounding box overlay */}
                {activeRegion ? (
                  <div
                    className="absolute z-20 pointer-events-none transition-all duration-400"
                    style={{
                      left: `${activeRegion.normalized_bbox.x * 100}%`,
                      top: `${activeRegion.normalized_bbox.y * 100}%`,
                      width: `${activeRegion.normalized_bbox.width * 100}%`,
                      height: `${activeRegion.normalized_bbox.height * 100}%`,
                    }}
                  >
                    <div className={`absolute inset-0 border-2 rounded-lg animate-pulse ${
                      isLight
                        ? "border-[#0284C7] shadow-[0_0_16px_rgba(2,132,199,0.4)]"
                        : "border-[#38BDF8] shadow-[0_0_16px_rgba(56,189,248,0.5)]"
                    }`} />
                    <div className={`absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 rounded-tl ${isLight ? "border-[#0284C7]" : "border-[#38BDF8]"}`} />
                    <div className={`absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 rounded-tr ${isLight ? "border-[#0284C7]" : "border-[#38BDF8]"}`} />
                    <div className={`absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 rounded-bl ${isLight ? "border-[#0284C7]" : "border-[#38BDF8]"}`} />
                    <div className={`absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 rounded-br ${isLight ? "border-[#0284C7]" : "border-[#38BDF8]"}`} />
                    <div className={`absolute -top-5 left-0 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded shadow-md whitespace-nowrap ${
                      isLight ? "bg-[#0284C7] text-white" : "bg-[#38BDF8] text-[#0B1120]"
                    }`}>
                      #{activeRegion.region_id} {activeRegion.region_label.toUpperCase()} ({activeRegion.bbox.width}x{activeRegion.bbox.height}px)
                    </div>
                  </div>
                ) : activeHotspot && (
                  <div
                    className="absolute z-20 pointer-events-none transition-all duration-400"
                    style={{
                      left: `${Math.max(2, activeHotspot.posX - 12)}%`,
                      top: `${Math.max(2, activeHotspot.posY - 12)}%`,
                      width: "24%",
                      height: "24%",
                    }}
                  >
                    <div className={`absolute inset-0 border-2 rounded-lg animate-pulse ${
                      isLight ? "border-[#0284C7]" : "border-[#38BDF8]"
                    }`} />
                    <div className={`absolute -top-5 left-0 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded shadow-md whitespace-nowrap ${
                      isLight ? "bg-[#0284C7] text-white" : "bg-[#38BDF8] text-[#0B1120]"
                    }`}>
                      #{activeHotspot.id} {activeHotspot.region.toUpperCase()}
                    </div>
                  </div>
                )}

                <ScanLine active={isTourPlaying} />

                {/* Corner scan brackets */}
                <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 z-20 opacity-60" style={{ borderColor: resultColor }} />
                <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 z-20 opacity-60" style={{ borderColor: resultColor }} />
                <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 z-20 opacity-60" style={{ borderColor: resultColor }} />
                <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 z-20 opacity-60" style={{ borderColor: resultColor }} />

                <div className={`absolute bottom-2 left-2 z-30 font-mono text-[9px] px-1.5 py-0.5 rounded border font-bold ${
                  isLight
                    ? "bg-white/90 text-[#0284C7] border-[#E2E8F0]"
                    : "bg-[#0B1120]/90 text-[#38BDF8] border-[#263244]"
                }`}>
                  {zoomScale}× ZOOM
                </div>
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center gap-1.5 font-mono text-[10px]">
                <button
                  onClick={zoomOut}
                  disabled={zoomScale === 1}
                  className={`p-1.5 rounded-lg border transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                    isLight
                      ? "border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9]"
                      : "border-[#263244] text-[#CBD5E1] hover:bg-[#172033]"
                  }`}
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>

                {([1, 2, 4] as ZoomScale[]).map((level) => (
                  <button
                    key={level}
                    onClick={() => setZoomScale(level)}
                    className={`px-2.5 py-1 rounded-lg border font-bold transition-all ${
                      zoomScale === level
                        ? isLight
                          ? "bg-[#0284C7] text-white border-[#0284C7]"
                          : "bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/50"
                        : isLight
                          ? "border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]"
                          : "border-[#263244] text-[#CBD5E1] hover:text-[#FFFFFF]"
                    }`}
                    aria-pressed={zoomScale === level}
                  >
                    {level}x
                  </button>
                ))}

                <button
                  onClick={zoomIn}
                  disabled={zoomScale === 4}
                  className={`p-1.5 rounded-lg border transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                    isLight
                      ? "border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9]"
                      : "border-[#263244] text-[#CBD5E1] hover:bg-[#172033]"
                  }`}
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>

                <button
                  onClick={fitImage}
                  className={`px-2 py-1 rounded-lg border transition-all flex items-center gap-1 ${
                    isLight
                      ? "border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]"
                      : "border-[#263244] text-[#CBD5E1] hover:text-[#FFFFFF]"
                  }`}
                  aria-label="Fit image"
                >
                  <Maximize2 className="h-3 w-3" /> Fit
                </button>
              </div>
            </div>

            {/* ─── Region Result Panel (2/5 width) ────────────────────────── */}
            <div className="lg:col-span-2 flex flex-col gap-3">

              {/* Backend Crop-View Viewer */}
              {activeRegion && (
                <div className={`border rounded-xl p-3 space-y-2 ${
                  isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
                }`}>
                  <div className="font-mono text-[10px] uppercase tracking-widest font-bold flex justify-between items-center">
                    <span className={isLight ? "text-[#334155]" : "text-[#CBD5E1]"}>Image View Crop #{activeRegion.region_id}</span>
                    <span className={isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}>{activeRegion.bbox.width}×{activeRegion.bbox.height}px</span>
                  </div>
                  <div className={`relative h-32 w-full rounded-lg overflow-hidden border flex items-center justify-center ${
                    isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                  }`}>
                    <img
                      src={activeRegion.crop_base64}
                      alt={`Crop for region ${activeRegion.region_id}`}
                      className="w-full h-full object-cover"
                    />
                    {enableGradCam && activeRegion.gradcam?.heatmap_base64 && (
                      <img
                        src={activeRegion.gradcam.heatmap_base64}
                        alt="Region Crop Heatmap"
                        className="absolute inset-0 w-full h-full object-cover mix-blend-screen opacity-80"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Active Region Result Panel */}
              <div className={`border rounded-xl p-4 space-y-3 ${
                isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
              }`}>
                <div className={`font-mono text-[10px] uppercase tracking-widest font-bold ${
                  isLight ? "text-[#64748B]" : "text-[#CBD5E1]"
                }`}>
                  View Result #{safeIdx + 1}
                </div>
                {activeRegion || activeHotspot ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full font-mono text-xs font-extrabold flex items-center justify-center shadow-md ${
                          isLight ? "bg-[#0284C7] text-white" : "bg-[#38BDF8] text-[#0B1120]"
                        }`}>
                          {activeRegion ? activeRegion.region_id : activeHotspot!.id}
                        </span>
                        <div>
                          <div className={`font-mono text-sm font-bold uppercase ${
                            isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
                          }`}>
                            {activeRegion ? activeRegion.region_label : activeHotspot!.region}
                          </div>
                          <div className={`font-mono text-[10px] ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`}>
                            Classifier output: <span className={`font-bold ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`}>{currentPredClass.toUpperCase()}</span> ({confidencePct}%)
                          </div>
                          {activeRegion && tierLabel && (
                            <div className={`mt-1 inline-flex rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                              activeRegion.view_confidence_tier === "high"
                                ? isLight ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : activeRegion.view_confidence_tier === "possible"
                                  ? isLight ? "border-amber-200 bg-amber-50 text-amber-700" : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                                  : isLight ? "border-slate-300 bg-slate-100 text-slate-600" : "border-slate-600 bg-slate-800 text-slate-300"
                            }`}>
                              {tierLabel}{activeRegion.view_top_class ? ` · ${activeRegion.view_top_class} ${(100 * (activeRegion.view_top_probability ?? 0)).toFixed(1)}%` : ""}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Real Metric Grid */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                      <div className={`p-2 rounded-lg border ${
                        isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                      }`}>
                        <div className={`mb-0.5 flex items-center gap-1 ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`}>
                          <Activity className={`h-2.5 w-2.5 ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`} /> Attention
                        </div>
                        <div className={`font-bold text-xs tabular-nums ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`}>
                          {activeRegion ? activeRegion.activation_score.toFixed(4) : activeHotspot!.act.toFixed(4)}
                        </div>
                      </div>
                      <div className={`p-2 rounded-lg border ${
                        isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                      }`}>
                        <div className={`mb-0.5 flex items-center gap-1 ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`}>
                          <Sparkles className={`h-2.5 w-2.5 ${isLight ? "text-[#16A34A]" : "text-[#22C55E]"}`} /> View area
                        </div>
                        <div className={`font-bold text-xs tabular-nums ${isLight ? "text-[#16A34A]" : "text-[#22C55E]"}`}>
                          {activeRegion ? `${activeRegion.coverage.toFixed(1)}%` : activeHotspot!.area}
                        </div>
                      </div>
                      <div className={`p-2 rounded-lg border ${
                        isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                      }`}>
                        <div className={`mb-0.5 flex items-center gap-1 ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`}>
                          <Cpu className={`h-2.5 w-2.5 ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`} /> {activeRegion?.inference_reused_from_primary ? "Primary Inference" : "Crop Inference"}
                        </div>
                        <div className={`font-bold text-xs tabular-nums ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`}>
                          {activeRegion ? `${activeRegion.inference_ms}ms${activeRegion.inference_reused_from_primary ? " · reused" : ""}` : `${inferenceTimeMs}ms`}
                        </div>
                      </div>
                      <div className={`p-2 rounded-lg border ${
                        isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                      }`}>
                        <div className={`mb-0.5 flex items-center gap-1 ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`}>
                          <Clock className={`h-2.5 w-2.5 ${isLight ? "text-[#7C3AED]" : "text-[#8B5CF6]"}`} /> {activeRegion?.xai_reused_from_primary ? "Primary XAI" : "Crop XAI"}
                        </div>
                        <div className={`font-bold text-xs tabular-nums ${isLight ? "text-[#7C3AED]" : "text-[#8B5CF6]"}`}>
                          {activeRegion ? `${activeRegion.xai_ms}ms${activeRegion.xai_reused_from_primary ? " · reused" : ""}` : "N/A"}
                        </div>
                      </div>
                    </div>

                    <div className={`font-mono text-[10px] text-center py-1.5 rounded-lg border ${
                      isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                    }`}>
                      <span className={isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}>Model: </span>
                      <span className={`font-bold ${isLight ? "text-[#16A34A]" : "text-[#22C55E]"}`}>
                        {activeRegion ? activeRegion.model : (cascadeTriggered ? "DenseNet121 + ResNet50" : "MobileNetV3-Large")}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className={`text-xs font-mono text-center py-4 border border-dashed rounded-lg ${
                    isLight ? "border-[#E2E8F0] text-[#64748B]" : "border-[#263244] text-[#CBD5E1]"
                  }`}>
                    No hotspot data — regions below activation threshold
                  </div>
                )}
              </div>

              {/* Class Probabilities Bars (Real values from backend per spec point 16) */}
              {Object.keys(currentProbs).length > 0 && (
                <div className={`border rounded-xl p-4 space-y-2.5 ${
                  isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
                }`}>
                  <div className={`font-mono text-[10px] uppercase tracking-widest font-bold mb-1 ${
                    isLight ? "text-[#64748B]" : "text-[#CBD5E1]"
                  }`}>
                    Crop-View Class Scores
                  </div>
                  {Object.entries(currentProbs)
                    .sort(([, a], [, b]) => b - a)
                    .map(([cls, prob]) => {
                      const isWinner = cls === topScoredClass;
                      const clsColor = classColors[cls] || (isLight ? "#0284C7" : "#38BDF8");
                      return (
                        <div key={cls} className="space-y-0.5">
                          <div className="flex items-center justify-between font-mono text-[10px]">
                            <span className="flex items-center gap-1.5" style={{ color: isWinner ? clsColor : isLight ? "#475569" : "#CBD5E1" }}>
                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: isWinner ? clsColor : isLight ? "#CBD5E1" : "#475569" }} />
                              {cls}
                            </span>
                            <span className="tabular-nums font-bold" style={{ color: isWinner ? clsColor : isLight ? "#475569" : "#CBD5E1" }}>
                              {(prob * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className={`h-1.5 w-full rounded-full overflow-hidden border ${
                            isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                          }`}>
                            <div
                              className="h-full rounded-full transition-all duration-700"
                              style={{ width: `${prob * 100}%`, backgroundColor: isWinner ? clsColor : isLight ? "#CBD5E1" : "#334155" }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>

          {/* ── Row 2: Visual Timeline ───────────────────────────────────── */}
          {regionsCount > 1 && (
            <div className={`border rounded-xl px-4 py-3 space-y-2 ${
              isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033]/60 border-[#263244]"
            }`}>
              <div className={`font-mono text-[10px] uppercase tracking-widest font-bold ${
                isLight ? "text-[#64748B]" : "text-[#CBD5E1]"
              }`}>
                Inspection Timeline
              </div>
              <div className="flex items-center gap-0.5 overflow-x-auto pb-1">
                {Array.from({ length: regionsCount }).map((_, idx) => {
                  const state = completedRegions.has(idx)
                    ? "completed"
                    : idx === safeIdx ? "current" : "pending";
                  const regionId = hasRealRegions ? realRegions[idx].region_id : hotspots[idx]?.id ?? (idx + 1);
                  return (
                    <React.Fragment key={idx}>
                      <button
                        onClick={() => goTo(idx)}
                        className="flex flex-col items-center gap-1 group"
                        title={`Region #${regionId}`}
                        aria-label={`Go to region ${regionId}`}
                      >
                        <TimelineDot state={state} />
                        <span className={`font-mono text-[8px] whitespace-nowrap ${
                          state === "current" ? isLight ? "text-[#0284C7] font-bold" : "text-[#38BDF8] font-bold" :
                          state === "completed" ? isLight ? "text-[#16A34A]" : "text-[#22C55E]" : isLight ? "text-[#64748B]" : "text-[#CBD5E1]"
                        }`}>
                          #{regionId}
                        </span>
                      </button>
                      {idx < regionsCount - 1 && (
                        <div className={`flex-1 h-0.5 min-w-4 mx-0.5 rounded ${
                          completedRegions.has(idx)
                            ? isLight ? "bg-[#16A34A]" : "bg-[#22C55E]"
                            : isLight ? "bg-[#E2E8F0]" : "bg-[#263244]"
                        }`} />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Row 3: Tour Controls ─────────────────────────────────────── */}
          <div className={`border rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 ${
            isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033]/60 border-[#263244]"
          }`}>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsTourPlaying((p) => !p)}
                disabled={regionsCount === 0 || tourDone}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  isTourPlaying
                    ? isLight
                      ? "bg-sky-100 border-[#0284C7] text-[#0284C7]"
                      : "bg-[#38BDF8]/20 border-[#38BDF8]/50 text-[#38BDF8]"
                    : isLight
                      ? "bg-emerald-50 border-[#16A34A] text-[#16A34A] hover:bg-emerald-100"
                      : "bg-[#22C55E]/15 border-[#22C55E]/30 text-[#22C55E] hover:bg-[#22C55E]/25"
                }`}
                aria-label={isTourPlaying ? "Pause auto tour" : "Start auto tour"}
              >
                {isTourPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {isTourPlaying ? "PAUSE" : "▶ AUTO TOUR"}
              </button>

              <button
                onClick={restartTour}
                disabled={regionsCount === 0}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-mono text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  isLight
                    ? "border-[#E2E8F0] text-[#334155] hover:bg-[#E2E8F0]"
                    : "border-[#263244] text-[#CBD5E1] hover:bg-[#263244]"
                }`}
                aria-label="Restart tour"
              >
                <RotateCcw className="h-3 w-3" /> RESTART
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={goPrev}
                disabled={regionsCount === 0}
                className={`flex items-center gap-1 px-2.5 py-1.5 border rounded-lg font-mono text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  isLight
                    ? "bg-white hover:bg-[#F1F5F9] border-[#E2E8F0] text-[#0F172A]"
                    : "bg-[#0B1120] hover:bg-[#172033] border-[#263244] text-[#F8FAFC]"
                }`}
                aria-label="Previous region"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> PREV
              </button>
              <span className={`font-mono text-[10px] px-2 tabular-nums whitespace-nowrap ${
                isLight ? "text-[#64748B]" : "text-[#CBD5E1]"
              }`}>
                {regionsCount > 0 ? `${safeIdx + 1} OF ${regionsCount}` : "0 REGIONS"}
              </span>
              <button
                onClick={goNext}
                disabled={regionsCount === 0}
                className={`flex items-center gap-1 px-2.5 py-1.5 border rounded-lg font-mono text-[10px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                  isLight
                    ? "bg-white hover:bg-[#F1F5F9] border-[#E2E8F0] text-[#0F172A]"
                    : "bg-[#0B1120] hover:bg-[#172033] border-[#263244] text-[#F8FAFC]"
                }`}
                aria-label="Next region"
              >
                NEXT <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <Clock className={`h-3 w-3 ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`} />
              <span className={`font-mono text-[11px] ${isLight ? "text-[#64748B]" : "text-[#CBD5E1]"}`}>Speed:</span>
              {Object.keys(TOUR_SPEEDS).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setTourSpeed(spd)}
                  className={`px-2 py-0.5 rounded border font-mono text-[9px] font-bold transition-all ${
                    tourSpeed === spd
                      ? isLight
                        ? "bg-[#0284C7] text-white border-[#0284C7]"
                        : "bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/40"
                      : isLight
                        ? "border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]"
                        : "border-[#263244] text-[#CBD5E1] hover:text-[#FFFFFF]"
                  }`}
                >
                  {spd}
                </button>
              ))}
            </div>
          </div>

          {/* ── Row 4: Real Performance Breakdown Trace (Spec Point 21) ────── */}
          {tourData && (
            <div className={`border rounded-xl p-4 space-y-3 font-mono text-[10px] ${
              isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033]/60 border-[#263244]"
            }`}>
              <div className={`uppercase tracking-widest font-bold flex justify-between items-center ${
                isLight ? "text-[#334155]" : "text-[#CBD5E1]"
              }`}>
                <span title="Separate region-tour API request; it performs a fresh primary inference and XAI pass, then inspects each crop.">Region-Tour Request Latency</span>
                <span className={`font-extrabold ${isLight ? "text-[#16A34A]" : "text-[#22C55E]"}`}>{tourData.performance.total_region_inspection_ms}ms total</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className={`p-2.5 rounded-lg border ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div title="Fresh inference performed by the region-tour request; separate from the original scan." className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Tour Primary Inference</div>
                  <div className={`font-bold text-xs ${isLight ? "text-[#16A34A]" : "text-[#22C55E]"}`}>{tourData.performance.primary_inference_ms}ms</div>
                </div>
                <div className={`p-2.5 rounded-lg border ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div title="Grad-CAM generated during the separate region-tour request." className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Tour Primary XAI</div>
                  <div className={`font-bold text-xs ${isLight ? "text-[#7C3AED]" : "text-[#8B5CF6]"}`}>{tourData.performance.primary_xai_ms}ms</div>
                </div>
                <div className={`p-2.5 rounded-lg border ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Regions Inference</div>
                  <div className={`font-bold text-xs ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`}>{tourData.performance.regions_total_inference_ms}ms</div>
                </div>
                <div className={`p-2.5 rounded-lg border ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Regions XAI</div>
                  <div className={`font-bold text-xs ${isLight ? "text-[#D97706]" : "text-[#F59E0B]"}`}>{tourData.performance.regions_total_xai_ms}ms</div>
                </div>
              </div>
            </div>
          )}

          {/* ── Row 5: Final Real Summary Card (Spec Point 20) ───────────── */}
          {(tourDone || completedRegions.size > 0 || tourData) && (
            <div className={`border rounded-xl p-4 space-y-3 animate-in slide-in-from-bottom-2 duration-300 ${
              isLight
                ? "bg-gradient-to-r from-emerald-50 to-slate-50 border-emerald-200"
                : "bg-gradient-to-r from-emerald-900/15 to-[#111827] border-emerald-500/30"
            }`}>
              <div className={`flex items-center gap-2 font-mono text-xs font-bold ${
                isLight ? "text-[#16A34A]" : "text-[#22C55E]"
              }`}>
                <ShieldCheck className="h-4 w-4" />
                13-VIEW CROP ANALYSIS SUMMARY
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px]">
                <div className={`p-2.5 rounded-lg border text-center ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Full-image result</div>
                  <div className={`font-bold text-xs uppercase ${isLight ? "text-[#16A34A]" : "text-[#22C55E]"}`}>{predictedClass} · {Math.round(confidence * 100)}%</div>
                </div>
                <div className={`p-2.5 rounded-lg border text-center ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Views Evaluated</div>
                  <div className={`font-bold text-sm tabular-nums ${isLight ? "text-[#D97706]" : "text-[#F59E0B]"}`}>{tourData?.summary.regions_inspected ?? completedRegions.size} / {regionsCount}</div>
                </div>
                <div className={`p-2.5 rounded-lg border text-center ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div title="Mean of each view's top softmax score; not the full-image confidence." className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Mean top-class score</div>
                  <div className={`font-bold text-sm tabular-nums ${isLight ? "text-[#0284C7]" : "text-[#38BDF8]"}`}>
                    {tourData ? `${Math.round(tourData.summary.average_region_confidence * 100)}%` : `${confidencePct}%`}
                  </div>
                </div>
                <div className={`p-2.5 rounded-lg border text-center ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div className={isLight ? "text-[#64748B] mb-0.5" : "text-[#CBD5E1] mb-0.5"}>Highest Activation</div>
                  <div className={`font-bold text-xs tabular-nums ${isLight ? "text-[#7C3AED]" : "text-[#8B5CF6]"}`}>
                    {tourData ? tourData.summary.highest_region_activation.toFixed(3) : (xaiStats?.raw_peak_activation?.toFixed(3) ?? "N/A")}
                  </div>
                </div>
              </div>
              {tourData?.summary.class_support_mean_probability && (
                <div className={`rounded-lg border p-3 ${
                  isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
                }`}>
                  <div className={`mb-1 font-mono text-[10px] font-bold uppercase tracking-wider ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}>
                    3×3 grid-view class scores
                  </div>
                  <p className={`mb-3 rounded-lg border-l-2 px-3 py-2 text-[11px] leading-relaxed ${isLight ? "border-sky-500 bg-sky-50 text-slate-700" : "border-sky-400 bg-sky-950/40 text-slate-200"}`}>
                    <strong className={isLight ? "text-sky-800" : "text-sky-300"}>How to read this:</strong> Mean softmax score over the nine grid crops only. These are crop-classifier outputs, <strong className={isLight ? "text-amber-800" : "text-amber-300"}>not object detections, accuracy, or overall confidence.</strong> <strong className={isLight ? "text-emerald-800" : "text-emerald-300"}>The full-image result remains the final prediction.</strong>
                  </p>
                  <div className="mb-3">
                    <div className={`mb-2 font-mono text-[10px] uppercase tracking-wider ${isLight ? "text-[#475569]" : "text-[#CBD5E1]"}`}>3×3 view map · select a tile to inspect</div>
                    <div className="grid grid-cols-3 gap-2">
                      {[...realRegions].filter((region) => region.view_type === "grid" || (region.region_id >= 2 && region.region_id <= 10)).sort((a, b) => a.region_id - b.region_id).map((region) => {
                        const className = region.view_top_class ?? Object.entries(region.class_probabilities).sort(([, a], [, b]) => b - a)[0]?.[0] ?? "Unknown";
                        const score = region.view_top_probability ?? region.class_probabilities[className] ?? region.confidence;
                        const tier = region.view_confidence_tier ?? (score >= 0.85 ? "high" : score >= 0.65 ? "possible" : "no_confident_class");
                        const tierName = tier === "high" ? "High" : tier === "possible" ? "Possible" : "No confident class";
                        const tileStyle = tier === "high"
                          ? isLight ? "border-emerald-200 bg-emerald-50/80" : "border-emerald-500/30 bg-emerald-500/10"
                          : tier === "possible"
                            ? isLight ? "border-amber-200 bg-amber-50/80" : "border-amber-500/30 bg-amber-500/10"
                            : isLight ? "border-slate-200 bg-slate-100" : "border-slate-700 bg-slate-800/70";
                        const selected = safeIdx === realRegions.findIndex((item) => item.region_id === region.region_id);
                        return (
                          <button key={region.region_id} type="button" onClick={() => goTo(realRegions.findIndex((item) => item.region_id === region.region_id))}
                            className={`min-w-0 rounded-lg border p-2 text-left transition hover:-translate-y-0.5 hover:shadow ${tileStyle} ${selected ? "ring-2 ring-sky-400 ring-offset-1" : ""}`}
                            aria-label={`Inspect ${region.region_label}: ${className} ${(score * 100).toFixed(1)} percent, ${tierName}`}>
                            <span className={`block truncate font-mono text-[10px] ${isLight ? "text-slate-600" : "text-slate-200"}`}>{region.region_label}</span>
                            <span className={`mt-1 block truncate text-[10px] font-bold ${isLight ? "text-slate-800" : "text-slate-100"}`}>{className}</span>
                            <span className={`block font-mono text-[10px] font-bold tabular-nums ${isLight ? "text-slate-700" : "text-slate-200"}`}>{(score * 100).toFixed(1)}%</span>
                            <span className={`mt-1 block truncate font-mono text-[9px] font-semibold ${tier === "high" ? isLight ? "text-emerald-700" : "text-emerald-300" : tier === "possible" ? isLight ? "text-amber-800" : "text-amber-200" : isLight ? "text-slate-600" : "text-slate-200"}`}>{tierName}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[9px]">
                      <span className={`rounded-full border px-2 py-1 font-semibold ${isLight ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"}`}>High ≥85%</span>
                      <span className={`rounded-full border px-2 py-1 font-semibold ${isLight ? "border-amber-200 bg-amber-50 text-amber-800" : "border-amber-500/30 bg-amber-500/10 text-amber-300"}`}>Possible 65–84.9%</span>
                      <span className={`rounded-full border px-2 py-1 font-semibold ${isLight ? "border-slate-300 bg-slate-100 text-slate-700" : "border-slate-600 bg-slate-800 text-slate-200"}`}>No confident class &lt;65%</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(tourData.summary.grid_class_mean_probability ?? tourData.summary.class_support_mean_probability)
                      .sort(([, a], [, b]) => b - a)
                      .map(([className, meanProbability]) => {
                        const pct = Math.max(0, Math.min(100, meanProbability * 100));
                        const highCount = tourData.summary.high_probability_grid_counts?.[className] ?? 0;
                        const possibleCount = tourData.summary.possible_probability_grid_counts?.[className] ?? 0;
                        const lowCount = tourData.summary.low_probability_grid_counts?.[className] ?? 0;
                        const color = classColors[className] ?? (isLight ? "#64748B" : "#94A3B8");
                        return (
                          <div key={className} className="grid grid-cols-[76px_minmax(0,1fr)] items-center gap-x-2 gap-y-1 font-mono text-[10px] sm:grid-cols-[76px_minmax(0,1fr)_auto]">
                            <span className={isLight ? "text-[#334155]" : "text-[#CBD5E1]"}>{className}</span>
                            <div className={`h-2 min-w-0 overflow-hidden rounded-full ${isLight ? "bg-slate-100" : "bg-slate-800"}`}>
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                            </div>
                            <span className={`col-span-2 text-left tabular-nums sm:col-span-1 sm:text-right ${isLight ? "text-[#475569]" : "text-[#CBD5E1]"}`}>
                              {pct.toFixed(1)}% mean · high {highCount} · possible {possibleCount} · low {lowCount}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                  {(() => {
                    const className = predictedClass;
                    const count = tourData.summary.grid_region_count ?? 9;
                    const high = tourData.summary.high_probability_grid_counts?.[className] ?? 0;
                    const possible = tourData.summary.possible_probability_grid_counts?.[className] ?? 0;
                    const low = tourData.summary.low_probability_grid_counts?.[className] ?? Math.max(0, count - high - possible);
                    const strongest = tourData.summary.highest_primary_class_grid_view;
                    return className !== "Uncertain" ? (
                      <div className={`mt-3 rounded-lg border px-3 py-2 font-mono text-[10px] ${isLight ? "border-slate-200 bg-slate-50 text-slate-700" : "border-slate-700 bg-slate-900/70 text-slate-300"}`}>
                        <strong>{className} grid-view scores:</strong> high {high}/{count} (≥{Math.round((tourData.summary.high_confidence_threshold ?? 0.85) * 100)}%), possible {possible}/{count}, low {low}/{count} (&lt;{Math.round(tourData.summary.confidence_threshold * 100)}%).
                        {strongest && <span> Highest {className} score: {(strongest.probability * 100).toFixed(1)}% at {strongest.region_label}.</span>}
                      </div>
                    ) : null;
                  })()}
                </div>
              )}
            </div>
          )}

          {/* ── Scientific Disclaimer (Spec Point 29) ────────────────────── */}
          <div className={`flex items-start gap-3 border-l-4 rounded-xl px-4 py-4 ${
            isLight ? "bg-indigo-50 border-indigo-500 border-y border-r border-y-indigo-200 border-r-indigo-200" : "bg-indigo-950/40 border-indigo-400 border-y border-r border-y-indigo-500/30 border-r-indigo-500/30"
          }`}>
            <Info className={`h-5 w-5 mt-0.5 flex-shrink-0 ${isLight ? "text-indigo-700" : "text-indigo-300"}`} />
            <div className={`space-y-2 text-[11px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
              <h3 className={`font-mono text-xs font-extrabold uppercase tracking-wide ${isLight ? "text-indigo-800" : "text-indigo-200"}`}>XAI Scientific Disclaimer · Read before interpreting crops</h3>
              <p>Grad-CAM highlights image regions associated with the predicted class through gradient-weighted activation maps. This is a <strong className={isLight ? "text-indigo-800" : "text-indigo-200"}>gradient-based spatial association</strong>, <strong className={isLight ? "text-rose-700" : "text-rose-300"}>not causal proof</strong> of the model's reasoning.</p>
              <p>Each crop is a predefined view scored by the classifier. <strong className={isLight ? "text-amber-800" : "text-amber-300"}>High / Possible / Low describe softmax scores only; they do not prove that an object is present in that area.</strong></p>
              <p className={`rounded-md px-2.5 py-2 font-semibold ${isLight ? "bg-emerald-100 text-emerald-900" : "bg-emerald-500/10 text-emerald-200"}`}>The crop scores do not change the original full-image prediction.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
