import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { 
  Sparkles, ArrowRight, Zap, ShieldCheck, Eye, Recycle, 
  Cpu, Layers, CheckCircle2, Activity, ArrowUpRight, Scale, 
  Flame, FileText, BarChart3, ChevronRight, Check, Target, Compass
} from "lucide-react";
import empiricalResults from "@/config/empirical_results.json";
import { ResearchResourceHub } from "./ResearchResourceHub";
import { useTheme } from "@/context/ThemeContext";

interface LandingHeroProps {
  onStartPredict: () => void;
  onExploreDashboard: () => void;
}

const FIVE_CLASSES = [
  { 
    id: "cardboard",
    name: "Cardboard", 
    icon: "📦", 
    color: "text-amber-500 dark:text-amber-400", 
    borderColor: "border-amber-500/30",
    bgColor: "bg-amber-500/10",
    desc: "Boxes, packaging & corrugated paper",
    instruction: "Flatten boxes & remove adhesive tape or staples.",
    bangladeshNote: "Sell directly to local karkhana (scrap collectors) or deposit in blue bins.",
    recycleImpact: "Saves 24% energy vs virgin paper pulp production."
  },
  { 
    id: "glass",
    name: "Glass", 
    icon: "🟢", 
    color: "text-cyan-600 dark:text-cyan-400", 
    borderColor: "border-cyan-500/30",
    bgColor: "bg-cyan-500/10",
    desc: "Bottles, jars & food containers",
    instruction: "Rinse thoroughly and remove caps. Do not mix broken glass.",
    bangladeshNote: "High reuse rate by local beverage distributors and glass collectors.",
    recycleImpact: "100% infinitely recyclable without quality loss."
  },
  { 
    id: "metal",
    name: "Metal", 
    icon: "🔵", 
    color: "text-blue-600 dark:text-blue-400", 
    borderColor: "border-blue-500/30",
    bgColor: "bg-blue-500/10",
    desc: "Aluminum cans, tin foil & food tins",
    instruction: "Rinse food residue and crush cans to minimize volume.",
    bangladeshNote: "High commercial value at local scrap markets (bhangari shops).",
    recycleImpact: "Recycling aluminum saves 95% of the energy required for bauxite extraction."
  },
  { 
    id: "paper",
    name: "Paper", 
    icon: "📄", 
    color: "text-purple-600 dark:text-purple-400", 
    borderColor: "border-purple-500/30",
    bgColor: "bg-purple-500/10",
    desc: "Newspapers, office paper & mail",
    instruction: "Keep dry and unlaminated. Exclude wax-coated cups.",
    bangladeshNote: "Dhaka and Chittagong paper mills accept clean paper bundles.",
    recycleImpact: "Every ton of recycled paper saves 17 trees and 7,000 gallons of water."
  },
  { 
    id: "plastic",
    name: "Plastic", 
    icon: "🟡", 
    color: "text-emerald-600 dark:text-eco-400", 
    borderColor: "border-emerald-500/30 dark:border-eco-500/30",
    bgColor: "bg-emerald-500/10 dark:bg-eco-500/10",
    desc: "PET bottles, HDPE jugs & rigid containers",
    instruction: "Rinse containers, compress, and verify resin identification code (1 or 2).",
    bangladeshNote: "PET bottles (Code 1) are actively collected for export & recycling pellets.",
    recycleImpact: "Reduces landfill accumulation and prevents marine microplastic pollution."
  },
];

const ARCHITECTURE_STEPS = [
  {
    step: "01",
    title: "Input & Preprocessing",
    icon: Cpu,
    color: "text-blue-500 dark:text-blue-400",
    badge: "Fast Path Stage",
    description: "Image is normalized and checked against the LRU pHash cache for instant <5ms duplicate lookup.",
  },
  {
    step: "02",
    title: "MobileNetV3 Primary Path",
    icon: Zap,
    color: "text-emerald-600 dark:text-eco-400",
    badge: "Confidence Gate (τ = 0.90)",
    description: `Lightweight MobileNetV3-Large (4.21M params, ${(empiricalResults.models.mobilenetv3_large.latency_cpu_ms).toFixed(1)}ms CPU) evaluates the image.`,
  },
  {
    step: "03",
    title: "Verification Ensemble",
    icon: ShieldCheck,
    color: "text-amber-600 dark:text-rust-400",
    badge: "Triggered if τ < 0.90",
    description: "DenseNet121 + ResNet50 execute in parallel; their probability vectors are combined with MobileNetV3-Large using the configured weighted ensemble.",
  },
  {
    step: "04",
    title: "Explainability & Action",
    icon: Eye,
    color: "text-purple-600 dark:text-purple-400",
    badge: "Grad-CAM + Localized Guide",
    description: "Visual heatmap confirms feature focus alongside specific Bangladesh recycling guidance.",
  }
];

export function LandingHero({ onStartPredict, onExploreDashboard }: LandingHeroProps) {
  const [selectedClass, setSelectedClass] = useState<string>("cardboard");
  const { theme } = useTheme();
  const isLight = theme === "light";

  const activeCategory = FIVE_CLASSES.find(c => c.id === selectedClass) || FIVE_CLASSES[0];

  const cascadeAcc = (empiricalResults.active_inference_cascade.accuracy * 100).toFixed(2);
  const fastPathRate = (empiricalResults.active_inference_cascade.fast_path_rate * 100).toFixed(1);
  const mobileLatency = empiricalResults.models.mobilenetv3_large.latency_cpu_ms.toFixed(1);
  const eceVal = empiricalResults.two_phase_multiseed.models.resnet50.ece_tscaled_mean.toFixed(4);

  return (
    <div className="space-y-12 py-2">
      {/* Hero Header Section */}
      <div className="relative text-center space-y-6 max-w-5xl mx-auto pt-6 pb-6">
        {/* Floating Top Badge */}
        <div className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-full border text-xs shadow-sm transition-colors ${
          isLight 
            ? "bg-emerald-50/80 border-emerald-200 text-emerald-900" 
            : "bg-slate-900 border-eco-500/30 text-slate-200"
        }`}>
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="font-mono font-bold text-emerald-600 dark:text-eco-400 tracking-tight text-xs sm:text-sm">{cascadeAcc}% Historical Offline Reference</span>
          <span className="text-slate-300 dark:text-slate-600">/</span>
          <span className="text-slate-600 dark:text-slate-400 font-medium">Confidence-Gated Active Cascade Architecture</span>
        </div>

        {/* Main Headline */}
        <h1 className="text-4xl sm:text-6xl md:text-7xl font-display font-extrabold tracking-tight leading-tight text-slate-900 dark:text-slate-100">
          Understand Waste. <br />
          <span className="bg-gradient-to-r from-emerald-600 to-teal-500 dark:from-eco-400 dark:to-emerald-400 bg-clip-text text-transparent">
            Classify Smarter.
          </span>{" "}
          Recycle Better.
        </h1>

        {/* Subtitle */}
        <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-3xl mx-auto leading-relaxed">
          <strong className="text-slate-900 dark:text-slate-100 font-bold">WasteLens</strong> delivers high-accuracy, low-latency waste classification by pairing a fast 
          MobileNetV3-Large primary path with an on-demand DenseNet121 + ResNet50 verification ensemble and Grad-CAM explainability.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
          <Button 
            variant="primary" 
            size="lg" 
            onClick={onStartPredict}
            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-eco-500 dark:hover:bg-eco-600 text-white font-bold shadow-lg shadow-emerald-500/20 transition-all transform hover:-translate-y-0.5 px-8 py-4 text-base"
          >
            Launch AI Scanner <ArrowRight className="h-5 w-5 ml-2 opacity-90" />
          </Button>
          <Button 
            variant="outline" 
            size="lg" 
            onClick={onExploreDashboard}
            className={`rounded-xl font-bold px-8 py-4 text-base transition-all ${
              isLight 
                ? "border-slate-300 bg-white hover:bg-slate-50 text-slate-800 shadow-sm" 
                : "border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200"
            }`}
          >
            <BarChart3 className="h-5 w-5 mr-2 text-purple-500 dark:text-purple-400" /> Research Dashboard
          </Button>
        </div>
      </div>

      <ResearchResourceHub variant="featured" />

      {/* Offline research snapshot, not live telemetry */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="col-span-2 md:col-span-4 text-[10px] font-mono text-slate-500">
          Offline N=624 evaluation snapshot. These historical metrics do not describe current live routing or latency.
        </div>
        <div className={`border rounded-xl p-6 flex flex-col justify-between shadow-sm transition-colors ${
          isLight ? "bg-white border-slate-200/80" : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold mb-3">
            <span>Offline Cascade Accuracy</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-eco-400" />
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-mono font-extrabold text-slate-900 dark:text-slate-100">{cascadeAcc}%</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">N=624 Leakage-Free Split</div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-emerald-600 dark:text-eco-400 font-mono font-semibold">
            Wilson CI [96.47% - 98.78%]
          </div>
        </div>

        <div className={`border rounded-xl p-6 flex flex-col justify-between shadow-sm transition-colors ${
          isLight ? "bg-white border-slate-200/80" : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold mb-3">
            <span>Fast-Path Speed</span>
            <Zap className="h-4 w-4 text-emerald-600 dark:text-eco-400" />
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-mono font-extrabold text-emerald-600 dark:text-eco-400">{mobileLatency} ms</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">MobileNetV3 CPU Latency</div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 font-mono">
            CUDA Acceleration: 6.95 ms
          </div>
        </div>

        <div className={`border rounded-xl p-6 flex flex-col justify-between shadow-sm transition-colors ${
          isLight ? "bg-white border-slate-200/80" : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold mb-3">
            <span>Historical Cascade Routing</span>
            <Layers className="h-4 w-4 text-blue-500 dark:text-blue-400" />
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-mono font-extrabold text-blue-600 dark:text-blue-400">{fastPathRate}%</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">Fast-Path Efficiency Rate</div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-blue-600 dark:text-blue-400 font-mono">
            594 / 624 queries fast-routed
          </div>
        </div>

        <div className={`border rounded-xl p-6 flex flex-col justify-between shadow-sm transition-colors ${
          isLight ? "bg-white border-slate-200/80" : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold mb-3">
            <span>Research ECE · 5 seeds</span>
            <Scale className="h-4 w-4 text-amber-500 dark:text-amber-400" />
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-mono font-extrabold text-amber-600 dark:text-amber-400">ECE {eceVal}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">ResNet50 5-seed mean after run-specific scaling; app uses raw probabilities</div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-amber-600 dark:text-amber-400 font-mono">
            M=15 Bins Calibration Error
          </div>
        </div>
      </div>

      {/* Interactive 5 Waste Categories Deep Dive */}
      <div className="space-y-6 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Recycle className="h-6 w-6 text-emerald-600 dark:text-eco-400" /> Supported Waste Categories
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Trained on 5 primary solid waste classes with localized recycling guidance for Bangladesh & Global specifications.
            </p>
          </div>
          <Badge variant="neutral" className="w-fit font-mono font-semibold text-xs py-1 px-3">5 Standalone Classes</Badge>
        </div>

        {/* Category Pills Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {FIVE_CLASSES.map((cls) => {
            const isSelected = cls.id === selectedClass;
            return (
              <button
                key={cls.id}
                onClick={() => setSelectedClass(cls.id)}
                className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between space-y-2.5 ${
                  isSelected 
                    ? `${cls.bgColor} ${cls.borderColor} ring-2 ring-emerald-500/20 shadow-md` 
                    : isLight
                      ? "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                      : "bg-slate-900 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-3xl">{cls.icon}</span>
                  {isSelected && <Check className="h-4 w-4 text-emerald-600 dark:text-eco-400" />}
                </div>
                <div>
                  <div className={`text-sm font-bold ${cls.color}`}>{cls.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5 font-medium">{cls.desc}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Category Specs Card */}
        <div className={`border rounded-xl p-6 space-y-5 shadow-sm transition-colors ${
          isLight ? "bg-white border-slate-200" : "bg-slate-900 border-slate-800"
        }`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/60 pb-5">
            <div className="flex items-center gap-4">
              <div className={`h-14 w-14 rounded-2xl ${activeCategory.bgColor} ${activeCategory.borderColor} border flex items-center justify-center text-3xl shadow-inner shrink-0`}>
                {activeCategory.icon}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  {activeCategory.name} Category Specifications
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{activeCategory.desc}</p>
              </div>
            </div>

            <Badge variant="success" className="w-fit text-xs py-1.5 px-3">
              {activeCategory.recycleImpact}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className={`space-y-2 p-4 rounded-xl border ${
              isLight ? "bg-slate-50 border-slate-200" : "bg-slate-950/60 border-slate-800"
            }`}>
              <div className="font-bold text-slate-900 dark:text-slate-200 flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-600 dark:text-eco-400" /> General Handling & Sorting
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeCategory.instruction}
              </p>
            </div>

            <div className={`space-y-2 p-4 rounded-xl border ${
              isLight ? "bg-amber-50/50 border-amber-200/60" : "bg-slate-950/60 border-slate-800"
            }`}>
              <div className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" /> Bangladesh Localized Context
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {activeCategory.bangladeshNote}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Adaptive Cascade Pipeline Architecture Walkthrough */}
      <div className="space-y-5 pt-6 border-t border-slate-200 dark:border-slate-800/60">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <Layers className="h-6 w-6 text-blue-500 dark:text-blue-400" /> Adaptive Cascade Inference Pipeline
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            How WasteLens optimizes the latency-accuracy trade-off across 4 pipeline stages.
          </p>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-4 gap-0 border rounded-xl overflow-hidden shadow-sm ${
          isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900"
        }`}>
          {ARCHITECTURE_STEPS.map((stepItem, idx) => {
            const IconComp = stepItem.icon;
            return (
              <div
                key={stepItem.step}
                className={`p-6 flex flex-col gap-4 ${
                  isLight ? "bg-white" : "bg-slate-900"
                } ${idx < 3 ? `border-b md:border-b-0 md:border-r ${isLight ? "border-slate-200" : "border-slate-800"}` : ""}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-slate-400 dark:text-slate-500 tabular-nums">{stepItem.step}</span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-semibold ${
                    idx === 1 
                      ? "text-emerald-700 dark:text-eco-400 border-emerald-300 dark:border-eco-500/30 bg-emerald-50 dark:bg-eco-950/50"
                      : idx === 2 
                        ? "text-amber-700 dark:text-rust-400 border-amber-300 dark:border-rust-400/30 bg-amber-50 dark:bg-slate-950/50"
                        : "text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900"
                  }`}>{stepItem.badge}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className={`h-9 w-9 rounded-lg flex items-center justify-center border shrink-0 ${
                    idx === 1 
                      ? "bg-emerald-50 dark:bg-eco-950/80 border-emerald-200 dark:border-eco-500/20"
                      : "bg-slate-100 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                  }`}>
                    <IconComp className={`h-4 w-4 ${stepItem.color}`} />
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{stepItem.title}</div>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{stepItem.description}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Research Benchmarks Summary Table */}
      <div className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
              <BarChart3 className="h-6 w-6 text-purple-600 dark:text-purple-400" /> Empirical Model Performance
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              N=624 leakage-free split · Two-phase fine-tuning · 5 independent seeds · mean ± SD reported.
            </p>
          </div>
          <Button 
            variant="secondary" 
            size="sm" 
            onClick={onExploreDashboard} 
            className="text-xs font-semibold rounded-lg self-start sm:self-auto"
          >
            Full Benchmarks <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </div>

        <div className={`border rounded-xl overflow-hidden shadow-sm ${
          isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900"
        }`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className={`${
                isLight ? "bg-slate-50 text-slate-500 border-slate-200" : "bg-slate-950/80 text-slate-400 border-slate-800"
              } border-b text-[11px] uppercase tracking-widest font-semibold`}>
                <tr>
                  <th className="py-3.5 px-4">Architecture</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Accuracy (mean ± SD)</th>
                  <th className="py-3.5 px-4">Macro F1 (mean ± SD)</th>
                  <th className="py-3.5 px-4">CPU Latency</th>
                  <th className="py-3.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono ${
                isLight ? "divide-slate-100 text-slate-800" : "divide-slate-800/60 text-slate-200"
              }`}>
                <tr className={isLight ? "bg-emerald-50/40" : "bg-eco-950/20"}>
                  <td className="py-4 px-4 font-sans font-bold text-emerald-700 dark:text-eco-400">
                    <span className="flex items-center gap-2">
                      Historical Cascade Baseline
                    </span>
                  </td>
                  <td className="py-4 px-4 font-sans text-slate-500 dark:text-slate-400">Offline N=624 reference</td>
                  <td className="py-4 px-4 text-emerald-600 dark:text-eco-400 font-extrabold text-base">{cascadeAcc}%</td>
                  <td className="py-4 px-4 font-semibold text-slate-700 dark:text-slate-300">{(empiricalResults.active_inference_cascade.macro_f1 * 100).toFixed(2)}%</td>
                  <td className="py-4 px-4 text-emerald-600 dark:text-eco-400 font-semibold">27.73 ms*</td>
                  <td className="py-4 px-4 font-sans"><Badge variant="neutral" className="rounded-md text-[10px] py-1">REFERENCE</Badge></td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-sans font-semibold text-slate-900 dark:text-slate-200">ResNet50</td>
                  <td className="py-3.5 px-4 font-sans text-slate-500 dark:text-slate-400">Verification Model</td>
                  <td className="py-3.5 px-4 text-slate-900 dark:text-slate-100 font-semibold">
                    {empiricalResults.two_phase_multiseed.models.resnet50.accuracy_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 dark:text-slate-500 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.resnet50.accuracy_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                    {empiricalResults.two_phase_multiseed.models.resnet50.macro_f1_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 dark:text-slate-500 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.resnet50.macro_f1_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">{empiricalResults.models.resnet50.latency_cpu_ms.toFixed(2)} ms</td>
                  <td className="py-3.5 px-4 font-sans"><Badge variant="neutral" className="rounded-md text-[10px]">ACTIVE</Badge></td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-sans font-semibold text-slate-900 dark:text-slate-200">DenseNet121</td>
                  <td className="py-3.5 px-4 font-sans text-slate-500 dark:text-slate-400">Verification Model</td>
                  <td className="py-3.5 px-4 text-slate-900 dark:text-slate-100 font-semibold">
                    {empiricalResults.two_phase_multiseed.models.densenet121.accuracy_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 dark:text-slate-500 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.densenet121.accuracy_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                    {empiricalResults.two_phase_multiseed.models.densenet121.macro_f1_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 dark:text-slate-500 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.densenet121.macro_f1_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">{empiricalResults.models.densenet121.latency_cpu_ms.toFixed(2)} ms</td>
                  <td className="py-3.5 px-4 font-sans"><Badge variant="neutral" className="rounded-md text-[10px]">ACTIVE</Badge></td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-sans font-semibold text-slate-900 dark:text-slate-200">MobileNetV3-Large</td>
                  <td className="py-3.5 px-4 font-sans text-slate-500 dark:text-slate-400">Fast Path Primary</td>
                  <td className="py-3.5 px-4 text-slate-900 dark:text-slate-100 font-semibold">
                    {empiricalResults.two_phase_multiseed.models.mobilenetv3_large.accuracy_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 dark:text-slate-500 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.mobilenetv3_large.accuracy_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                    {empiricalResults.two_phase_multiseed.models.mobilenetv3_large.macro_f1_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 dark:text-slate-500 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.mobilenetv3_large.macro_f1_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">{empiricalResults.models.mobilenetv3_large.latency_cpu_ms.toFixed(2)} ms</td>
                  <td className="py-3.5 px-4 font-sans"><Badge variant="neutral" className="rounded-md text-[10px]">ACTIVE</Badge></td>
                </tr>
                <tr className="opacity-70">
                  <td className="py-3.5 px-4 font-sans text-slate-500 italic">EfficientNet-B0</td>
                  <td className="py-3.5 px-4 font-sans text-slate-400">Research Baseline</td>
                  <td className="py-3.5 px-4 text-slate-500">
                    {empiricalResults.two_phase_multiseed.models.efficientnet_b0.accuracy_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.efficientnet_b0.accuracy_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-500">
                    {empiricalResults.two_phase_multiseed.models.efficientnet_b0.macro_f1_mean_pct.toFixed(2)}%
                    <span className="text-slate-400 text-xs ml-1.5 font-normal">± {empiricalResults.two_phase_multiseed.models.efficientnet_b0.macro_f1_sd_pct.toFixed(2)}</span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-500">{empiricalResults.models.efficientnet_b0.latency_cpu_ms.toFixed(2)} ms</td>
                  <td className="py-3.5 px-4 font-sans"><Badge variant="info" className="rounded-md text-[10px] border-dashed">RESEARCH ONLY</Badge></td>
                </tr>
              </tbody>
            </table>
            <div className={`px-4 py-3 border-t text-xs font-mono ${
              isLight ? "bg-slate-50 border-slate-200 text-slate-500" : "bg-slate-950/60 border-slate-800 text-slate-500"
            }`}>
              Historical cascade scores use a prior evaluation policy; they are not measurements of the current weighted-ensemble backend. † Architecture scores are mean ± SD across 5 seeds on N=624, not exact metrics for the deployed checkpoint files.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
