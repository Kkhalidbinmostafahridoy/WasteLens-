import React, { useState, useEffect, useRef } from "react";
import resultsData from "@/config/empirical_results.json";
import { ResearchResourceHub } from "@/components/home/ResearchResourceHub";
import { useTheme } from "@/context/ThemeContext";
import { HelpCircle, BookOpen, Layers, Eye, BarChart3, ShieldCheck } from "lucide-react";

const FAQ_ITEMS = [
  {
    id: "faq-1",
    q: "What is the 90% Confidence Gate?",
    a: "The confidence gate is a threshold applied to the MobileNetV3-Large primary model's softmax output. If the highest class probability equals or exceeds 90%, the system returns the result immediately via the Fast Path. If it falls below 90%, the Verification Path is triggered, invoking the DenseNet121 + ResNet50 weighted ensemble.",
  },
  {
    id: "faq-2",
    q: "What is pHash deduplication?",
    a: "Perceptual hashing (pHash) generates a compact fingerprint for each uploaded image based on visual similarity. If an incoming image's pHash matches a recently cached result within a configurable Hamming distance, the system returns the cached prediction without re-running inference — significantly reducing latency.",
  },
  {
    id: "faq-3",
    q: "Why do most API predictions show as 'UNK' (Unknown Domain)?",
    a: "This is intentional privacy-by-design. By default, direct API uploads (and the web UI unless GPS/domain is selected) do not infer geolocation or attach a 'Bangladesh' or 'International' domain tag, preventing implicit geofencing bias in the dataset.",
  },
  {
    id: "faq-4",
    q: "How does Grad-CAM work in this platform?",
    a: "Gradient-weighted Class Activation Mapping (Grad-CAM) computes the gradients of the predicted class score with respect to the final feature maps of the model. These gradients are used to weight the spatial feature maps, producing a heatmap overlay highlighting image regions most influential in the classification decision.",
  },
  {
    id: "faq-5",
    q: "What is the Region Inspector / Point-by-Point AI Tour?",
    a: "The Region Inspector evaluates 13 predefined image views: the full image, nine grid crops, and three context crops. Each crop receives a classifier prediction and Grad-CAM explanation. These views are not object detections: the system does not currently produce or validate bounding boxes or segmentation masks, and crop confidence is not a measure of object presence or accuracy. The original full-image prediction remains the final result.",
  },
];

const TAXONOMY = [
  { id: "cardboard", name: "Cardboard", color: "#C98B4B", desc: "Corrugated boxes, packaging cartons, shipping materials." },
  { id: "glass", name: "Glass", color: "#3ED6C8", desc: "Beverage bottles, jars, glass containers." },
  { id: "metal", name: "Metal", color: "#A0A8B5", desc: "Aluminium cans, tin food containers, ferrous scrap." },
  { id: "paper", name: "Paper", color: "#F5C542", desc: "Office paper, newspapers, magazines, printed documents." },
  { id: "plastic", name: "Plastic", color: "#4C9AFF", desc: "PET bottles, HDPE jugs, rigid plastic containers." },
];

export function HelpView() {
  const { theme } = useTheme();
  const isLight = theme === "light";

  return (
    <div className="max-w-6xl mx-auto pb-16 space-y-10">
      {/* ── HEADER ── */}
      <div className={`pb-6 border-b ${isLight ? "border-[#E2E8F0]" : "border-[#263244]"}`}>
        <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${
          isLight ? "text-[#0284C7]" : "text-[#38BDF8]"
        }`}>
          // SYSTEM &mdash; DOCUMENTATION &amp; FIELD MANUAL
        </div>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <h1 className={`text-2xl sm:text-4xl font-display font-extrabold tracking-tight flex items-center gap-3 ${
            isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
          }`}>
            <HelpCircle className="h-8 w-8 text-sky-500" /> Technical Documentation &amp; User Guide
          </h1>
          <ResearchResourceHub variant="compact" />
        </div>
      </div>

      {/* ── SECTION 1: FIVE-CLASS TAXONOMY ── */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold font-display flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-emerald-500" /> Five-Class Waste Taxonomy
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {TAXONOMY.map(cat => (
            <div
              key={cat.id}
              className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 transition-colors ${
                isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: cat.color }} />
                <span className="font-mono font-bold text-xs uppercase" style={{ color: cat.color }}>
                  {cat.name}
                </span>
              </div>
              <p className={`text-xs leading-relaxed ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                {cat.desc}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* ── SECTION 2: ADAPTIVE CASCADE PIPELINE ── */}
      <div className={`p-6 rounded-xl border space-y-4 ${
        isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
      }`}>
        <h2 className="text-xl font-bold font-display flex items-center gap-2">
          <Layers className="h-5 w-5 text-purple-500" /> Adaptive Cascade Inference Pipeline
        </h2>
        <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}>
          WasteLens uses a two-tier confidence-gated cascade architecture designed to deliver high inference accuracy while keeping end-to-end CPU latency to a minimum:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs pt-2">
          <div className={`p-4 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
            <div className="font-bold text-sky-500 mb-1">1. Fast-Path Stage</div>
            <div>MobileNetV3-Large (4.21M params) evaluates the image. If confidence &ge; 90%, prediction returns immediately in ~23.9ms CPU.</div>
          </div>
          <div className={`p-4 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
            <div className="font-bold text-purple-500 mb-1">2. Verification Stage</div>
            <div>If MobileNet confidence &lt; 90%, the DenseNet121 + ResNet50 ensemble is invoked in parallel for weighted verification.</div>
          </div>
          <div className={`p-4 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
            <div className="font-bold text-amber-500 mb-1">3. Uncertain Path</div>
            <div>If ensemble confidence remains &lt; 65%, prediction returns as "Uncertain" to abstain from false positive categorization.</div>
          </div>
        </div>
      </div>

      {/* ── SECTION 3: GRAD-CAM & XAI DISCLAIMER ── */}
      <div className={`p-6 rounded-xl border space-y-3 ${
        isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
      }`}>
        <h2 className="text-xl font-bold font-display flex items-center gap-2">
          <Eye className="h-5 w-5 text-amber-500" /> Explainable AI (Grad-CAM) &amp; Scientific Disclaimer
        </h2>
        <p className={`text-xs sm:text-sm leading-relaxed ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}>
          Grad-CAM computes spatial feature importance maps by weighting final convolutional layer activation maps using backpropagated gradients for the predicted class.
        </p>
        <div className={`p-4 rounded-lg border font-mono text-xs ${
          isLight ? "bg-amber-50/60 border-amber-200 text-amber-900" : "bg-amber-500/10 border-amber-500/30 text-amber-200"
        }`}>
          <strong>SCIENTIFIC DISCLAIMER:</strong> Grad-CAM heatmaps highlight spatial region correlations and feature associations utilized by the neural network during inference. Heatmap activations represent gradient-based model associations and should not be interpreted as causal proof of waste material composition.
        </div>
      </div>

      {/* ── SECTION 4: FREQUENTLY ASKED QUESTIONS ── */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold font-display flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-sky-500" /> Frequently Asked Questions
        </h2>
        <div className="space-y-3">
          {FAQ_ITEMS.map((item) => (
            <div
              key={item.id}
              className={`p-5 rounded-xl border space-y-2 transition-colors ${
                isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
              }`}
            >
              <div className="font-bold text-sm text-sky-600 dark:text-sky-400 font-display">
                {item.q}
              </div>
              <p className={`text-xs leading-relaxed font-sans ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}>
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
