import React, { useState } from "react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { XAIStats } from "@/types/prediction";
import { Eye, Layers, Image as ImageIcon, Sparkles, Target, ShieldCheck, Sliders } from "lucide-react";

interface GradCAMViewerProps {
  originalImageB64?: string | null;
  heatmapB64?: string | null;
  predictedClass: string;
  explanationText?: string | null;
  xaiStats?: XAIStats | null;
}

export function GradCAMViewer({
  originalImageB64,
  heatmapB64,
  predictedClass,
  explanationText,
  xaiStats,
}: GradCAMViewerProps) {
  const [viewMode, setViewMode] = useState<"heatmap" | "original" | "split">("heatmap");
  const [sliderPos, setSliderPos] = useState<number>(50);

  return (
    <Card glow className="bg-slate-900/90 border-slate-800 space-y-4">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0 pb-1">
        <div>
          <CardTitle className="text-sm font-bold text-slate-200 flex items-center gap-2">
            <Eye className="h-4 w-4 text-eco-400" />
            Quantitative Explainable AI (Grad-CAM XAI)
          </CardTitle>
          <CardDescription>
            Dynamic activation gradients and per-image deletion scores from MobileNetV3-Large; cross-domain faithfulness is not computed here.
          </CardDescription>
        </div>

        {/* View Mode Segmented Controls */}
        {heatmapB64 && (
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => setViewMode("heatmap")}
              className={`px-2.5 py-1 rounded text-xs font-semibold font-mono transition-all ${
                viewMode === "heatmap"
                  ? "bg-eco-500/20 text-eco-400 border border-eco-500/30"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Layers className="h-3 w-3 inline mr-1" /> Heatmap
            </button>
            {originalImageB64 && (
              <button
                onClick={() => setViewMode("split")}
                className={`px-2.5 py-1 rounded text-xs font-semibold font-mono transition-all ${
                  viewMode === "split"
                    ? "bg-eco-500/20 text-eco-400 border border-eco-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sliders className="h-3 w-3 inline mr-1" /> Compare
              </button>
            )}
            <button
              onClick={() => setViewMode("original")}
              className={`px-2.5 py-1 rounded text-xs font-semibold font-mono transition-all ${
                viewMode === "original"
                  ? "bg-eco-500/20 text-eco-400 border border-eco-500/30"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <ImageIcon className="h-3 w-3 inline mr-1" /> Original
            </button>
          </div>
        )}
      </CardHeader>

      {/* Main Image View Box with Interactive Comparison Slider */}
      <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-950 flex items-center justify-center min-h-[220px]">
        {heatmapB64 ? (
          <div className="relative w-full aspect-video max-h-[300px] flex items-center justify-center overflow-hidden select-none">
            {viewMode === "heatmap" && (
              <img
                src={heatmapB64}
                alt={`Grad-CAM heatmap overlay for ${predictedClass}`}
                className="w-full h-full object-contain transition-opacity duration-300"
              />
            )}

            {viewMode === "original" && originalImageB64 && (
              <img
                src={originalImageB64}
                alt={`Original upload for ${predictedClass}`}
                className="w-full h-full object-contain transition-opacity duration-300"
              />
            )}

            {/* Interactive Split Comparison Overlay */}
            {viewMode === "split" && originalImageB64 && (
              <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                {/* Background: Original Image */}
                <img
                  src={originalImageB64}
                  alt="Original base sample"
                  className="absolute inset-0 w-full h-full object-contain"
                />
                {/* Overlay: Heatmap clipped by slider pos */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: `${sliderPos}%` }}
                >
                  <img
                    src={heatmapB64}
                    alt="Heatmap overlay"
                    className="absolute inset-0 w-full h-full object-contain max-w-none"
                    style={{ width: "100%", height: "100%" }}
                  />
                </div>

                {/* Vertical Divider Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-eco-400 shadow-[0_0_10px_#22c55e] z-10 pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                />

                {/* Interactive Slider Input */}
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={sliderPos}
                  onChange={(e) => setSliderPos(Number(e.target.value))}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
                />
                <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-[10px] font-mono text-slate-300 z-10 pointer-events-none">
                  Drag left/right to compare
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-slate-400 space-y-2">
            <div className="text-2xl">🧠</div>
            <div className="font-semibold text-slate-300">Quantitative Grad-CAM unavailable</div>
            <div>
              No heatmap was generated for this run. Metrics are omitted rather than replaced with placeholder numbers.
            </div>
          </div>
        )}
      </div>

      {/* Dynamic Image-Specific Explanation Banner */}
      <div className="p-3.5 bg-slate-950/80 border border-slate-800/80 rounded-xl space-y-3">
        <p className="text-xs text-slate-200 leading-relaxed font-medium">
          💡 {explanationText || `Grad-CAM visualizes class activation mapping for category '${predictedClass}'.`}
        </p>

        {/* Quantitative XAI Stats Badges in JetBrains Mono Chips */}
        {xaiStats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="text-slate-400 font-sans flex items-center gap-1 text-[11px]">
                <Target className="h-3 w-3 text-purple-400" /> Focus Region
              </div>
              <div className={`font-bold uppercase tracking-wide mt-1 text-xs ${xaiStats.region ? "text-purple-300" : "text-slate-500 italic"}`}>
                {xaiStats.region ?? "N/A"}
              </div>
            </div>

            <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="text-slate-400 font-sans flex items-center gap-1 text-[11px]">
                <Sparkles className="h-3 w-3 text-eco-400" /> Frame Coverage
              </div>
              <div className={`font-bold mt-1 text-xs ${xaiStats.coverage_percent != null ? "text-eco-400" : "text-slate-500 italic"}`}>
                {xaiStats.coverage_percent != null ? `${xaiStats.coverage_percent}%` : "N/A"}
              </div>
            </div>

            <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="text-slate-400 font-sans flex items-center gap-1 text-[11px]">
                <Layers className="h-3 w-3 text-amber-400" /> Peak Activation
              </div>
              <div className={`font-bold mt-1 text-xs ${xaiStats.raw_peak_activation != null ? "text-amber-300" : "text-slate-500 italic"}`}>
                {xaiStats.raw_peak_activation ?? "N/A"}
              </div>
            </div>

            <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800 col-span-2 sm:col-span-1">
              <div className="text-slate-400 font-sans flex items-center gap-1 text-[11px]">
                <ShieldCheck className="h-3 w-3 text-emerald-400" /> Faithfulness AUC
              </div>
              <div className="font-bold text-emerald-300 mt-1 text-xs">
                {xaiStats.deletion_auc == null ? (
                  "N/A"
                ) : (
                  <span>
                    {Number(xaiStats.deletion_auc).toFixed(4)}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
