import React, { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { AlertTriangle, Eye, Sparkles, Layers, Info } from "lucide-react";

interface FailureCaseItem {
  id: string;
  caseNo: string;
  title: string;
  groundTruth: string;
  predictedClass: string;
  confidence: number;
  shiftCategory: "Label Ambiguity" | "Texture-Only Crop" | "Grayscale / Color Loss" | "Optical Ambiguity" | "Brand Text Overlay";
  description: string;
  gradCamInsight: string;
  imageIcon: string;
  accentColor: string;
  hasLabelError?: boolean;
}

const FAILURE_CASES: FailureCaseItem[] = [
  {
    id: "case-1",
    caseNo: "CASE-01",
    title: "Image 5 (5_g.webp) — Mislabeled Ground Truth Flat-Lay",
    groundTruth: "Glass",
    predictedClass: "Plastic",
    confidence: 91.4,
    shiftCategory: "Label Ambiguity",
    hasLabelError: true,
    description: "Yellow flat-lay containing plastic bottles, bubble wrap, and trays labelled as Glass in metadata.",
    gradCamInsight: "Grad-CAM highlights reflections and bottle-like contours. This curated example is flagged for label-review discussion; it is not evidence that the model is universally correct.",
    imageIcon: "🟡",
    accentColor: "#f59e0b",
  },
  {
    id: "case-2",
    caseNo: "CASE-02",
    title: "Images 1, 2, 3 — Texture-Only Close-up Crops",
    groundTruth: "Cardboard",
    predictedClass: "Paper",
    confidence: 68.2,
    shiftCategory: "Texture-Only Crop",
    description: "Ultra close-up texture swatches lacking macro object shape context (boxes or sheets).",
    gradCamInsight: "Grad-CAM activates on micro-fiber textures without boundary contours. Lacking geometric shape cues, model classifies material based on cellulose micro-patterns.",
    imageIcon: "📄",
    accentColor: "#f59e0b",
  },
  {
    id: "case-3",
    caseNo: "CASE-03",
    title: "Image 8 — Grayscale / Color-Cue Loss",
    groundTruth: "Glass",
    predictedClass: "Plastic",
    confidence: 74.5,
    shiftCategory: "Grayscale / Color Loss",
    description: "Black-and-white monochrome image of a glass container.",
    gradCamInsight: "Grad-CAM heatmap highlights specular highlight boundaries. Removal of chrominance cues strips transparency color signals, causing reliance on edge reflections.",
    imageIcon: "🟢",
    accentColor: "#06b6d4",
  },
  {
    id: "case-4",
    caseNo: "CASE-04",
    title: "Image 6 — Optical Reflection Ambiguity (Beach Bottle)",
    groundTruth: "Plastic",
    predictedClass: "Glass",
    confidence: 82.1,
    shiftCategory: "Optical Ambiguity",
    description: "Wet translucent green plastic bottle on sand with heavy sunlight reflections.",
    gradCamInsight: "Grad-CAM concentrates heavily on glossy highlights and refraction edges. Translucent plastic and glass share identical optical reflection properties.",
    imageIcon: "🟢",
    accentColor: "#22c55e",
  },
  {
    id: "case-5",
    caseNo: "CASE-05",
    title: "Images 10 & 16 — Brand Logo & Packaging Text Overlays",
    groundTruth: "Paper / Cardboard",
    predictedClass: "Cardboard",
    confidence: 88.7,
    shiftCategory: "Brand Text Overlay",
    description: "Stock studio packaging photos featuring prominent typography and brand logos ('smatterstudio').",
    gradCamInsight: "Grad-CAM shows high gradient density around high-contrast printed letters and crisp studio lighting gradients, shifting focus away from raw material substrate.",
    imageIcon: "📦",
    accentColor: "#a855f7",
  },
];

export function FailureCaseAnalysis() {
  const [selectedCase, setSelectedCase] = useState<FailureCaseItem>(FAILURE_CASES[0]);

  return (
    <div className="space-y-6 pt-4 border-t border-slate-800/80">
      {/* Section Kicker */}
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-mono font-bold text-eco-400 uppercase tracking-widest flex items-center gap-1.5">
          <span>§05 QUALITATIVE FAILURE CASE ANALYSIS</span>
        </div>
      </div>

      {/* Header Banner & Rotated Thesis Demo Stamp */}
      <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 backdrop-blur-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative overflow-hidden">
        <div>
          <h2 className="text-xl font-display font-extrabold text-slate-100 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-400" />
            Distribution Shifts &amp; Failure Mode Case Files
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            Curated qualitative analysis of out-of-distribution shifts, texture ambiguities, and dataset metadata label errors documented during evaluation.
          </p>
        </div>

        {/* Rotated Thesis Demo Stamp */}
        <div className="flex-shrink-0">
          <div className="border-2 border-eco-400 text-eco-400 font-mono text-[11px] font-bold uppercase tracking-widest px-3 py-1.5 rounded bg-eco-950/30 transform -rotate-3 shadow-[0_0_12px_rgba(34,197,94,0.2)]">
            STATIC THESIS DEMO
          </div>
        </div>
      </div>

      {/* Case Selector Specimen Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3 font-mono">
        {FAILURE_CASES.map((item) => {
          const isSelected = selectedCase.id === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setSelectedCase(item)}
              className={`p-3 rounded-xl text-left border transition-all flex flex-col justify-between space-y-2 ${
                isSelected
                  ? "bg-slate-800/90 border-eco-500 shadow-lg shadow-eco-500/10 ring-1 ring-eco-500/40"
                  : "bg-slate-900/60 border-slate-800 hover:bg-slate-800/50 hover:border-slate-700"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold">
                  <span className="text-eco-400">{item.caseNo}</span>
                  <span className="truncate max-w-[80px] text-slate-400 font-normal">{item.shiftCategory}</span>
                </div>
                <div className="text-xs font-bold text-slate-200 line-clamp-2 font-sans">{item.title}</div>
              </div>
              <div className="mt-2 pt-2 border-t border-slate-800 flex justify-between text-[10px]">
                <span className="text-slate-400">Pred: <strong className="text-slate-200">{item.predictedClass}</strong></span>
                <span className="text-amber-400 font-bold">{item.confidence}%</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Detailed Specimen Inspection Case Card */}
      <Card glow className="bg-slate-900/90 border-slate-800 p-6 space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-eco-500/10 text-eco-400 border border-eco-500/30">
                {selectedCase.caseNo}
              </span>
              <h3 className="text-lg font-display font-bold text-slate-100">{selectedCase.title}</h3>
            </div>
            <p className="text-xs text-slate-400">{selectedCase.description}</p>
          </div>

          <Badge variant="warning" className="font-mono text-xs">
            Shift Category: {selectedCase.shiftCategory}
          </Badge>
        </div>

        {/* VS Layout: Ground Truth vs AI Prediction */}
        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
          
          {/* Ground Truth Column */}
          <div className="md:col-span-5 bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2 text-center sm:text-left">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center justify-between">
              <span>GROUND TRUTH LABEL</span>
              {selectedCase.hasLabelError && (
                <span className="px-2 py-0.5 rounded bg-red-950/60 text-red-400 border border-red-800/50 text-[9px]">
                  LABEL ERROR
                </span>
              )}
            </div>
            <div className="text-xl font-bold font-display text-slate-200">
              {selectedCase.groundTruth}
            </div>
            <p className="text-[11px] text-slate-400 leading-tight">
              Annotation recorded in the source benchmark dataset metadata.
            </p>
          </div>

          {/* Center VS Badge */}
          <div className="md:col-span-1 flex items-center justify-center">
            <div className="h-10 w-10 rounded-full bg-slate-950 border border-slate-800 text-eco-400 font-mono font-bold text-xs flex items-center justify-center shadow-inner">
              VS
            </div>
          </div>

          {/* AI Prediction Column */}
          <div className="md:col-span-5 bg-purple-950/20 p-4 rounded-xl border border-purple-800/40 space-y-2 text-center sm:text-left">
            <div className="text-[10px] font-mono uppercase tracking-wider text-purple-300 font-bold flex items-center justify-between">
              <span>AI CASCADE PREDICTION</span>
              <span className="text-amber-400 font-mono font-bold text-xs">{selectedCase.confidence}% CONFIDENCE</span>
            </div>
            <div className="text-xl font-bold font-display text-purple-300">
              {selectedCase.predictedClass}
            </div>
            <p className="text-[11px] text-purple-200/70 leading-tight">
              Predicted target category produced by the active inference pipeline.
            </p>
          </div>
        </div>

        {/* Paper Excerpt Quote-Style Grad-CAM Insight Block */}
        <div className="p-4 bg-slate-950 rounded-xl border-l-4 border-l-eco-400 border border-slate-800 space-y-2">
          <div className="text-xs font-mono font-bold text-eco-400 flex items-center gap-1.5">
            <Eye className="h-4 w-4" /> Grad-CAM Visual Activation Analysis (Paper Excerpt)
          </div>
          <p className="text-xs text-slate-300 leading-relaxed font-sans italic">
            "{selectedCase.gradCamInsight}"
          </p>
        </div>

        {/* Footnote Bar */}
        <div className="pt-3 border-t border-slate-800 text-[10px] font-mono text-slate-400 flex items-center gap-2">
          <Info className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
          <span>
            Academic Rigor Note: Documenting Out-of-Domain (OOD) generalization boundaries demonstrates scientific transparency. Real-world field waste models rely heavily on geometric shape and chrominance context.
          </span>
        </div>
      </Card>
    </div>
  );
}
