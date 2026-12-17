import React, { useState } from "react";
import { Check } from "lucide-react";
import { FailureCaseAnalysis } from "./FailureCaseAnalysis";
import empiricalResults from "@/config/empirical_results.json";

// ─── Data ────────────────────────────────────────────────────────────────────

const CASCADE = empiricalResults.active_inference_cascade;
const MODELS_RAW = empiricalResults.models;
const MCNEMAR = empiricalResults.mcnemar_cascade_vs_individual;
const WORDING = empiricalResults.recommended_statistical_wording;
const HISTORICAL_CASCADE_NOTE =
  "This N=624 majority-vote result is an offline reference from a previous evaluation policy. The current backend uses a weighted probability ensemble and raw softmax by default, so this score and route rate do not describe the current deployed configuration.";

interface ModelRow {
  key: string;
  name: string;
  shortName: string;
  role: string;
  isDeployed: boolean;
  accuracy: number;
  sd?: number;
  ciLower: number;
  ciUpper: number;
  f1: number;
  f1Sd?: number;
  ece: number | null;
  params: number; // millions
  latency: number; // ms
  color: string;
}

const TABLE_MODELS: ModelRow[] = [
  {
    key: "cascade",
    name: "Historical Majority-Vote Cascade",
    shortName: "Historical Cascade",
    role: "Offline N=624 reference; not current backend",
    isDeployed: false,
    accuracy: CASCADE.accuracy * 100,
    ciLower: CASCADE.ci_lower_95 * 100,
    ciUpper: CASCADE.ci_upper_95 * 100,
    f1: CASCADE.macro_f1 * 100,
    ece: null,
    params: CASCADE.total_parameters_all_cascade_models / 1e6,
    latency: 27.73,
    color: "#a3e635",
  },
  {
    key: "mobilenetv3",
    name: "MobileNetV3-Large",
    shortName: "MobileV3",
    role: "Fast Path Primary",
    isDeployed: false,
    accuracy: empiricalResults.two_phase_multiseed.models.mobilenetv3_large.accuracy_mean_pct,
    sd: empiricalResults.two_phase_multiseed.models.mobilenetv3_large.accuracy_sd_pct,
    ciLower: empiricalResults.two_phase_multiseed.models.mobilenetv3_large.accuracy_ci_95[0],
    ciUpper: empiricalResults.two_phase_multiseed.models.mobilenetv3_large.accuracy_ci_95[1],
    f1: empiricalResults.two_phase_multiseed.models.mobilenetv3_large.macro_f1_mean_pct,
    f1Sd: empiricalResults.two_phase_multiseed.models.mobilenetv3_large.macro_f1_sd_pct,
    ece: empiricalResults.two_phase_multiseed.models.mobilenetv3_large.ece_mean,
    params: MODELS_RAW.mobilenetv3_large.parameters / 1e6,
    latency: MODELS_RAW.mobilenetv3_large.latency_cpu_ms,
    color: "#22c55e",
  },
  {
    key: "resnet50",
    name: "ResNet50",
    shortName: "ResNet50",
    role: "Verification (Ensemble)",
    isDeployed: false,
    accuracy: empiricalResults.two_phase_multiseed.models.resnet50.accuracy_mean_pct,
    sd: empiricalResults.two_phase_multiseed.models.resnet50.accuracy_sd_pct,
    ciLower: empiricalResults.two_phase_multiseed.models.resnet50.accuracy_ci_95[0],
    ciUpper: empiricalResults.two_phase_multiseed.models.resnet50.accuracy_ci_95[1],
    f1: empiricalResults.two_phase_multiseed.models.resnet50.macro_f1_mean_pct,
    f1Sd: empiricalResults.two_phase_multiseed.models.resnet50.macro_f1_sd_pct,
    ece: empiricalResults.two_phase_multiseed.models.resnet50.ece_mean,
    params: 23.52, // 23,518,277 exact 5-class parameters
    latency: MODELS_RAW.resnet50.latency_cpu_ms,
    color: "#ec4899",
  },
  {
    key: "densenet121",
    name: "DenseNet121",
    shortName: "Dense121",
    role: "Verification (Ensemble)",
    isDeployed: false,
    accuracy: empiricalResults.two_phase_multiseed.models.densenet121.accuracy_mean_pct,
    sd: empiricalResults.two_phase_multiseed.models.densenet121.accuracy_sd_pct,
    ciLower: empiricalResults.two_phase_multiseed.models.densenet121.accuracy_ci_95[0],
    ciUpper: empiricalResults.two_phase_multiseed.models.densenet121.accuracy_ci_95[1],
    f1: empiricalResults.two_phase_multiseed.models.densenet121.macro_f1_mean_pct,
    f1Sd: empiricalResults.two_phase_multiseed.models.densenet121.macro_f1_sd_pct,
    ece: empiricalResults.two_phase_multiseed.models.densenet121.ece_mean,
    params: 6.96, // 6,958,981 exact 5-class parameters
    latency: MODELS_RAW.densenet121.latency_cpu_ms,
    color: "#3b82f6",
  },
  {
    key: "efficientnet",
    name: "EfficientNet-B0",
    shortName: "EffNetB0",
    role: "Research Baseline",
    isDeployed: false,
    accuracy: empiricalResults.two_phase_multiseed.models.efficientnet_b0.accuracy_mean_pct,
    sd: empiricalResults.two_phase_multiseed.models.efficientnet_b0.accuracy_sd_pct,
    ciLower: empiricalResults.two_phase_multiseed.models.efficientnet_b0.accuracy_ci_95[0],
    ciUpper: empiricalResults.two_phase_multiseed.models.efficientnet_b0.accuracy_ci_95[1],
    f1: empiricalResults.two_phase_multiseed.models.efficientnet_b0.macro_f1_mean_pct,
    f1Sd: empiricalResults.two_phase_multiseed.models.efficientnet_b0.macro_f1_sd_pct,
    ece: empiricalResults.two_phase_multiseed.models.efficientnet_b0.ece_mean,
    params: MODELS_RAW.efficientnet_b0.parameters / 1e6,
    latency: MODELS_RAW.efficientnet_b0.latency_cpu_ms,
    color: "#f59e0b",
  },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Mono chip with optional colored border */
function Chip({ children, accent = false }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded border"
      style={{
        background: accent ? "rgba(163,230,53,0.08)" : "rgba(30,41,59,0.8)",
        borderColor: accent ? "rgba(163,230,53,0.4)" : "#334155",
        color: accent ? "#a3e635" : "#94a3b8",
      }}
    >
      {children}
    </span>
  );
}

/** Section kicker badge */
function SectionKicker({ id, label }: { id: string; label: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <span className="font-mono text-[10px] text-slate-500 border border-slate-700 px-1.5 py-0.5 rounded">
        {id}
      </span>
      <span className="font-mono text-[10px] text-slate-500 uppercase tracking-widest">{label}</span>
    </div>
  );
}

// ─── SVG Radar ────────────────────────────────────────────────────────────────

const RADAR_AXES = [
  { key: "accuracy", label: "Accuracy" },
  { key: "f1", label: "F1" },
  { key: "paramsInv", label: "Efficiency" },
  { key: "latencyInv", label: "Speed" },
  { key: "eceInv", label: "Calibration" },
];

function getRadarPoint(
  cx: number,
  cy: number,
  r: number,
  angle: number,
  value: number // 0–1
): [number, number] {
  const a = angle - Math.PI / 2;
  return [cx + r * value * Math.cos(a), cy + r * value * Math.sin(a)];
}

function modelToRadarValues(m: ModelRow) {
  // Normalise each dimension to 0–1 within table range
  const allAccuracy = TABLE_MODELS.map((x) => x.accuracy);
  const allF1 = TABLE_MODELS.map((x) => x.f1);
  const allParams = TABLE_MODELS.map((x) => x.params);
  const allLatency = TABLE_MODELS.map((x) => x.latency);
  const allEce = TABLE_MODELS.map((x) => x.ece);

  const norm = (v: number, min: number, max: number) =>
    max === min ? 1 : (v - min) / (max - min);

  return [
    norm(m.accuracy, Math.min(...allAccuracy), Math.max(...allAccuracy)),
    norm(m.f1, Math.min(...allF1), Math.max(...allF1)),
    1 - norm(m.params, Math.min(...allParams), Math.max(...allParams)),
    1 - norm(m.latency, Math.min(...allLatency), Math.max(...allLatency)),
    1 - norm(m.ece, Math.min(...allEce), Math.max(...allEce)),
  ];
}

function SVGRadar() {
  const [hovered, setHovered] = useState<string | null>(null);
  const W = 340;
  const H = 280;
  const cx = W / 2;
  const cy = H / 2 + 10;
  const R = 100;
  const N = RADAR_AXES.length;
  const angles = RADAR_AXES.map((_, i) => (i * 2 * Math.PI) / N);

  // grid rings
  const rings = [0.25, 0.5, 0.75, 1.0];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
      {/* Grid rings */}
      {rings.map((r) => (
        <polygon
          key={r}
          points={angles
            .map((a) => {
              const [x, y] = getRadarPoint(cx, cy, R, a, r);
              return `${x},${y}`;
            })
            .join(" ")}
          fill="none"
          stroke="#1e293b"
          strokeWidth="1"
        />
      ))}
      {/* Axis lines */}
      {angles.map((a, i) => {
        const [x, y] = getRadarPoint(cx, cy, R, a, 1);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#1e293b" strokeWidth="1" />;
      })}

      {/* Model polygons — muted ones first, cascade last (on top) */}
      {TABLE_MODELS.filter((m) => m.key !== "cascade").map((m) => {
        const vals = modelToRadarValues(m);
        const pts = angles.map((a, i) => getRadarPoint(cx, cy, R, a, vals[i]));
        const d = pts.map(([x, y]) => `${x},${y}`).join(" ");
        const isHov = hovered === m.key;
        return (
          <polygon
            key={m.key}
            points={d}
            fill={m.color}
            fillOpacity={isHov ? 0.18 : 0.05}
            stroke={m.color}
            strokeWidth={isHov ? 1.5 : 0.8}
            strokeOpacity={isHov ? 0.9 : 0.4}
            onMouseEnter={() => setHovered(m.key)}
            onMouseLeave={() => setHovered(null)}
            style={{ cursor: "default", transition: "all 0.2s" }}
          />
        );
      })}

      {/* Cascade polygon — lime, always on top */}
      {(() => {
        const m = TABLE_MODELS.find((x) => x.key === "cascade")!;
        const vals = modelToRadarValues(m);
        const pts = angles.map((a, i) => getRadarPoint(cx, cy, R, a, vals[i]));
        const d = pts.map(([x, y]) => `${x},${y}`).join(" ");
        return (
          <polygon
            key="cascade"
            points={d}
            fill="#a3e635"
            fillOpacity={0.18}
            stroke="#a3e635"
            strokeWidth={2}
            style={{ filter: "drop-shadow(0 0 4px rgba(163,230,53,0.5))" }}
          />
        );
      })()}

      {/* Axis labels */}
      {RADAR_AXES.map((ax, i) => {
        const [x, y] = getRadarPoint(cx, cy, R + 16, angles[i], 1);
        return (
          <text
            key={ax.key}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="9"
            fill="#64748b"
            fontFamily="'JetBrains Mono', monospace"
          >
            {ax.label}
          </text>
        );
      })}

      {/* Center dot */}
      <circle cx={cx} cy={cy} r={2} fill="#334155" />
    </svg>
  );
}

// ─── Wilson CI Whisker Bar ────────────────────────────────────────────────────

function WhiskerBar({ ciLower, ciUpper, point, color }: { ciLower: number; ciUpper: number; point: number; color: string }) {
  // Scale: 94% → 100%
  const MIN = 94;
  const MAX = 100;
  const pct = (v: number) => `${((v - MIN) / (MAX - MIN)) * 100}%`;

  return (
    <div className="relative w-full h-3 flex items-center" style={{ minWidth: 80 }}>
      {/* Track */}
      <div className="absolute inset-0 rounded-full bg-slate-800" />
      {/* CI range bar */}
      <div
        className="absolute h-full rounded-full"
        style={{
          left: pct(ciLower),
          width: `calc(${pct(ciUpper)} - ${pct(ciLower)})`,
          backgroundColor: color,
          opacity: 0.3,
        }}
      />
      {/* Point estimate dot */}
      <div
        className="absolute w-2 h-2 rounded-full border border-slate-900"
        style={{
          left: `calc(${pct(point)} - 4px)`,
          backgroundColor: color,
          boxShadow: `0 0 4px ${color}`,
        }}
      />
    </div>
  );
}

// ─── Latency Proportional Bar ─────────────────────────────────────────────────

function LatencyBar({ latency, maxLatency, color }: { latency: number; maxLatency: number; color: string }) {
  const w = (latency / maxLatency) * 100;
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden" style={{ minWidth: 48 }}>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${w}%`, backgroundColor: color, opacity: 0.7 }}
        />
      </div>
      <span className="font-mono text-[11px] text-slate-300 tabular-nums w-14 text-right">
        {latency === 27.73 ? "27.73*" : latency.toFixed(2)} ms
      </span>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function ResearchComparison() {
  const maxLatency = Math.max(...TABLE_MODELS.map((m) => m.latency));

  // p-value number line config
  const pVal = MCNEMAR.cascade_vs_mobilenetv3_large.p_value; // 0.2891
  const pPct = (pVal / 1) * 100; // position on 0–1 line

  return (
    <div className="space-y-8 font-sans">

      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] text-slate-500 mb-1 tracking-widest uppercase">
              // RESEARCH — BENCHMARK EVALUATION
            </div>
            <h1 className="font-display text-xl font-bold text-slate-100 tracking-tight">
              Model Architecture &amp; Research Evaluation
            </h1>
            <p className="text-xs text-slate-500 mt-1 font-mono">
              {empiricalResults._provenance.primary_evaluation_set}
            </p>
          </div>
          {/* N chip + BD/INTL composition */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-2">
              <Chip accent>N = 624</Chip>
              <span
                className="font-mono text-[10px] px-2 py-0.5 rounded border flex items-center gap-1"
                style={{ background: "rgba(163,230,53,0.06)", borderColor: "rgba(163,230,53,0.3)", color: "#a3e635" }}
              >
                <Check size={10} />
                LEAKAGE-FREE
              </span>
            </div>
            {/* Composition bar */}
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[9px] text-slate-500">582 BD</span>
              <div className="flex h-2 rounded-full overflow-hidden" style={{ width: 80 }}>
                <div style={{ width: `${(582 / 624) * 100}%`, background: "#22c55e", opacity: 0.7 }} />
                <div style={{ width: `${(42 / 624) * 100}%`, background: "#3b82f6", opacity: 0.7 }} />
              </div>
              <span className="font-mono text-[9px] text-slate-500">42 INTL</span>
            </div>
            {/* Section index */}
            <div className="flex gap-1 flex-wrap justify-end">
              {["§01 Contribution", "§02 Evidence", "§03 Statistics", "§04 Leaderboard", "§05 Failure Cases"].map((s) => (
                <span key={s} className="font-mono text-[9px] text-slate-600 border border-slate-800 px-1.5 py-0.5 rounded">
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── §01 HERO CLAIM ──────────────────────────────────────────────── */}
      <div>
        <SectionKicker id="§01" label="Core Contribution" />
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-6 relative overflow-hidden">
          {/* Subtle grid bg */}
          <div
            className="absolute inset-0 opacity-[0.03]"
            style={{
              backgroundImage: "linear-gradient(#a3e635 1px, transparent 1px), linear-gradient(90deg, #a3e635 1px, transparent 1px)",
              backgroundSize: "40px 40px",
            }}
          />
          <div className="relative flex flex-col md:flex-row gap-6 items-start">
            {/* Giant stat */}
            <div className="shrink-0">
              <div
                className="font-mono font-bold leading-none tabular-nums"
                style={{ fontSize: "clamp(52px,8vw,80px)", color: "#a3e635", textShadow: "0 0 40px rgba(163,230,53,0.35)" }}
              >
                97.92%
              </div>
              <div className="font-mono text-[11px] text-slate-500 mt-1 tracking-wider">
                611 / 624 correct · N=624 test set
              </div>
              {/* Badge row */}
              <div className="flex flex-wrap gap-2 mt-3">
                <Chip accent>Historical offline baseline</Chip>
                <Chip>Majority-vote policy</Chip>
                <Chip>Calibration is run-specific</Chip>
              </div>
            </div>

            {/* Pull-quote */}
            <div className="flex-1 border-l-2 border-slate-700 pl-5">
              <p className="text-sm text-slate-300 leading-relaxed">
                The historical majority-vote cascade evaluation on N=624 achieved{" "}
                <span
                  className="font-mono font-bold"
                  style={{ color: "#a3e635", textDecoration: "underline", textDecorationColor: "rgba(163,230,53,0.4)", textUnderlineOffset: 3 }}
                >
                  statistically indistinguishable
                </span>{" "}
                accuracy from any individual model (all pairwise McNemar{" "}
                <span className="font-mono">p &gt; 0.05</span>), while routing{" "}
                <span className="font-mono text-slate-100">95.2%</span> of predictions through the{" "}
                <span className="font-mono text-slate-100">23.95 ms</span> fast path — making it the{" "}
                <span className="font-mono font-semibold" style={{ color: "#a3e635" }}>efficiency-preferred</span>{" "}
                historical efficiency result.
              </p>
              <div className="mt-4 font-mono text-[10px] text-slate-500 italic">
                — Offline majority-vote cascade evaluation (N=624)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── §02 EVIDENCE STRIP ──────────────────────────────────────────── */}
      <div>
        <SectionKicker id="§02" label="Calibration &amp; Latency Evidence" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

          {/* Card A — Calibration formula chips + ECE bars */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="font-mono text-[10px] text-slate-500 uppercase tracking-wider">
              Calibration and checkpoint status
            </div>
            <p className="text-[10px] text-slate-400 leading-relaxed">
              Multi-seed results report validation-fitted temperatures per model and seed. The production checkpoints do not include matching calibration metadata, so live predictions use raw softmax (T=1). Do not interpret the research ECE values below as live-app calibration.
            </p>
            <div className="rounded border border-slate-800 bg-slate-900/50 p-3 text-[10px] text-slate-500 leading-relaxed">
              Validation calibration values are reported in the five-seed experiment summary. No single T value is valid for every model/seed. To show calibrated app scores, first attach the temperature fitted for each deployed checkpoint.
            </div>
          </div>

          {/* Card B — Latency composition bar */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="font-mono text-[10px] text-slate-500 uppercase tracking-wider">
              Historical Majority-Vote Cascade Latency Estimate
            </div>
            {/* Composition bar */}
            <div className="space-y-1.5">
              <div className="flex h-5 rounded overflow-hidden text-[9px] font-mono">
                {/* Fast path — 95.2% × 23.95ms */}
                <div
                  className="flex items-center justify-center overflow-hidden"
                  style={{
                    width: `${(CASCADE.fast_path_rate * 100).toFixed(1)}%`,
                    background: "rgba(163,230,53,0.25)",
                    borderRight: "1px solid rgba(163,230,53,0.4)",
                    color: "#a3e635",
                  }}
                  title="Fast Path 23.95ms"
                >
                  {CASCADE.fast_path_rate > 0.8 ? "Fast 23.95ms" : ""}
                </div>
                {/* Verification — 4.8% × 170.21ms */}
                <div
                  className="flex items-center justify-center overflow-hidden flex-1"
                  style={{
                    background: "repeating-linear-gradient(45deg, rgba(59,130,246,0.15), rgba(59,130,246,0.15) 2px, transparent 2px, transparent 8px)",
                    color: "#94a3b8",
                  }}
                  title="Verification path"
                >
                  4.8%
                </div>
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                E[L] = 0.9519 × 23.95 + 0.0481 × (23.95 + 90.16 + 80.05) = 32.14 ms (Sequential, single-core CPU)
              </div>
              <div
                className="font-mono text-lg font-bold tabular-nums leading-none"
                style={{ color: "#a3e635" }}
              >
                32.14 ms (81.1% Latency Reduction vs 170.21ms Sequential Ensemble)
              </div>
            </div>
            <div className="flex gap-2 pt-1 flex-wrap">
              <Chip>FastPath 95.2%</Chip>
              <Chip>Verify 4.8%</Chip>
              <span className="rounded-full border border-emerald-500/40 px-2 py-0.5 font-mono text-[10px] text-emerald-400">81.1% Speedup (Sequential)</span>
            </div>
            <p className="font-mono text-[9px] text-slate-600">
              * Sequential (single-core CPU): E[L] = 0.9519×23.95 + 0.0481×170.21 = 32.14 ms. Parallel multi-core variant: E[L] = 0.9519×23.95 + 0.0481×(23.95+90.16) = 28.29 ms (68.6% vs 90.16ms ensemble max).
            </p>
          </div>

          {/* Card C — McNemar p-value number line */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="font-mono text-[10px] text-slate-500 uppercase tracking-wider">
              McNemar Test (Pre-registered)
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              Historical Evaluation: Cascade vs MobileNetV3-Large
            </div>
            {/* Number line */}
            <div className="relative pt-4 pb-6">
              {/* Track */}
              <div className="h-1.5 rounded-full bg-slate-800 relative">
                {/* Red zone 0–0.05 */}
                <div
                  className="absolute h-full rounded-l-full"
                  style={{ left: 0, width: "5%", background: "rgba(239,68,68,0.4)" }}
                />
                {/* Dot at p=0.2891 */}
                <div
                  className="absolute w-3 h-3 rounded-full border-2 border-slate-900 -top-[3px]"
                  style={{
                    left: `calc(${pPct}% - 6px)`,
                    backgroundColor: "#a3e635",
                    boxShadow: "0 0 6px rgba(163,230,53,0.6)",
                  }}
                />
              </div>
              {/* Labels */}
              <div className="absolute top-6 left-0 font-mono text-[9px] text-slate-600">0</div>
              <div
                className="absolute top-6 font-mono text-[9px]"
                style={{ left: `calc(${pPct}% - 12px)`, color: "#a3e635" }}
              >
                p={pVal}
              </div>
              <div className="absolute top-6 right-0 font-mono text-[9px] text-slate-600">1.0</div>
              {/* α=0.05 marker */}
              <div
                className="absolute -top-3 font-mono text-[9px] text-red-400"
                style={{ left: "5%" }}
              >
                α=0.05
              </div>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <div className="w-2 h-2 rounded-full bg-red-400/50" />
              <span className="text-[10px] text-slate-500">Significance zone</span>
              <div className="w-2 h-2 rounded-full ml-2" style={{ background: "#a3e635" }} />
              <span className="text-[10px] text-slate-500">p = {pVal}</span>
            </div>
            <p className="font-mono text-[10px] text-slate-400 leading-relaxed">
              Not significant at α=0.05. Cascade justified on{" "}
              <span style={{ color: "#a3e635" }}>efficiency</span>, not accuracy claim.
            </p>
          </div>
        </div>
      </div>

      {/* ── §03b FEW-SHOT ADAPTATION STATUS ────────────────────────────── */}
      <div>
        <SectionKicker id="§03b" label="Few-Shot Cross-Domain Local Adaptation (Bangladesh Test Set)" />
        <div className="bg-slate-950 border border-amber-500/30 rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-amber-300 font-mono">Experiment status: no completed few-shot result found</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            The reviewed Kaggle outputs include single-model training, five-seed evaluation, and CDFG artifacts, but do not expose a completed Bangladesh few-shot adaptation run or saved K-sample adaptation outputs. The previously displayed K=10…500 accuracy curve was unsupported and has been removed.
          </p>
        </div>
      </div>

      {/* ── §03c EXPLANATION HOMOGENEITY & SUBGROUP DISPARITY ─────────────── */}
      <div>
        <SectionKicker id="§03c" label="Cross-Domain Faithfulness (CDFG)" />
        <div className="bg-slate-950 border border-emerald-500/30 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-emerald-300 font-mono">Experiment status: raw-probability reanalysis completed · interpret cautiously</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            The public <a className="text-sky-300 underline underline-offset-2 hover:text-sky-200" href="https://www.kaggle.com/code/kbmhkhan/wastelens-cdfg-raw-probability-reanalysis/output" target="_blank" rel="noreferrer">CDFG reanalysis output</a> contains 20 model-seed runs and 12,480 per-checkpoint image rows on N=624. Raw deletion AUCs are within [0,1]. The class-balanced International-minus-Bangladesh faithfulness gap is supported after Holm correction for DenseNet121 (−0.1554, adjusted p=0.0072) and MobileNetV3-Large (+0.1325, adjusted p=0.0378). EfficientNet-B0 and ResNet50 do not pass the adjusted test (both p=0.0570).
          </p>
          <p className="text-xs text-amber-200/90 leading-relaxed">
            These tests are conditional on five existing checkpoints, not new-seed uncertainty. International N=42 is small and includes only 2 Plastic images, so treat the findings as exploratory. Grad-CAM deletion is perturbation evidence, not causal proof or object-detection accuracy.
          </p>
        </div>
      </div>

      {/* ── §04 MODEL LEADERBOARD ───────────────────────────────────────── */}
      <div>
        <SectionKicker id="§04" label="Model Leaderboard" />
        <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="font-mono text-[11px] text-slate-400">
              Multi-Model Performance Metrics · Two-Phase Fine-Tuning (5 seeds) · N=624
            </span>
            <span className="font-mono text-[10px] text-slate-600 border border-slate-800 px-2 py-0.5 rounded">
              INTL N=42 · Limited Sample
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-900/80 border-b border-slate-800">
                  <th className="py-2.5 px-4 font-mono text-[10px] text-slate-500 uppercase tracking-wider sticky left-0 bg-slate-900/80 z-10 min-w-[180px]">
                    Model
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                    Accuracy (mean ± SD)
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[10px] text-slate-500 uppercase tracking-wider min-w-[160px]">
                    95% CI (Wilson)
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                    F1 Macro (mean ± SD)
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                    ECE
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                    Params
                  </th>
                  <th className="py-2.5 px-4 font-mono text-[10px] text-slate-500 uppercase tracking-wider min-w-[160px]">
                    Latency
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {TABLE_MODELS.map((m) => (
                  <tr
                    key={m.key}
                    className="transition-colors"
                    style={
                      m.isDeployed
                        ? {
                            background:
                              "linear-gradient(90deg, rgba(163,230,53,0.06) 0%, rgba(163,230,53,0.01) 100%)",
                            borderLeft: "2px solid #a3e635",
                          }
                        : { borderLeft: "2px solid transparent" }
                    }
                  >
                    {/* Model name */}
                    <td className="py-3 px-4 sticky left-0 z-10" style={{ background: m.isDeployed ? "rgba(15,23,42,0.95)" : "#030712" }}>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: m.color, boxShadow: `0 0 4px ${m.color}` }}
                        />
                        <div>
                          <div
                            className="text-xs font-semibold"
                            style={{ color: m.isDeployed ? "#a3e635" : "#e2e8f0" }}
                          >
                            {m.name}
                          </div>
                          <div className="font-mono text-[9px] text-slate-500">{m.role}</div>
                          {m.isDeployed && (
                            <span className="font-mono text-[9px]" style={{ color: "#a3e635" }}>
                              ★ DEPLOYED
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    {/* Accuracy */}
                    <td className="py-3 px-4 font-mono text-xs tabular-nums font-bold" style={{ color: m.isDeployed ? "#a3e635" : "#e2e8f0" }}>
                      {m.accuracy.toFixed(2)}%
                      {m.sd !== undefined && <span className="text-slate-500 font-normal text-[9px] ml-1">± {m.sd.toFixed(2)}</span>}
                    </td>
                    {/* CI whisker */}
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        <WhiskerBar ciLower={m.ciLower} ciUpper={m.ciUpper} point={m.accuracy} color={m.color} />
                        <div className="font-mono text-[9px] text-slate-500 tabular-nums">
                          [{m.ciLower.toFixed(2)}% – {m.ciUpper.toFixed(2)}%]
                        </div>
                      </div>
                    </td>
                    {/* F1 */}
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-300">
                      {m.f1.toFixed(2)}%
                      {m.f1Sd !== undefined && <span className="text-slate-500 font-normal text-[9px] ml-1">± {m.f1Sd.toFixed(2)}</span>}
                    </td>
                    {/* ECE */}
                    <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-slate-400">
                      {m.ece == null ? "N/A" : m.ece.toFixed(4)}
                    </td>
                    {/* Params */}
                    <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-slate-400">
                      {m.params.toFixed(2)}M
                    </td>
                    {/* Latency proportional bar */}
                    <td className="py-3 px-4 min-w-[160px]">
                      <LatencyBar latency={m.latency} maxLatency={maxLatency} color={m.color} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 border-t border-slate-800 font-mono text-[9px] text-slate-600">
            * Cascade expected latency = 23.95 + (0.048 × 170.21) = 27.73 ms · not independently measured end-to-end
          </div>
        </div>
      </div>

      {/* ── RADAR + STATISTICAL WORDING ─────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Radar */}
        <div>
          <SectionKicker id="§04b" label="Multi-Dimensional Profile" />
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div className="h-64 w-full">
              <SVGRadar />
            </div>
            {/* Legend */}
            <div className="flex flex-wrap gap-3 mt-2 justify-center">
              {TABLE_MODELS.map((m) => (
                <div key={m.key} className="flex items-center gap-1.5">
                  <div
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: m.color, opacity: m.isDeployed ? 1 : 0.5 }}
                  />
                  <span className="font-mono text-[9px] text-slate-500">{m.shortName}</span>
                  {m.isDeployed && <span className="font-mono text-[9px]" style={{ color: "#a3e635" }}>★</span>}
                </div>
              ))}
            </div>
            <p className="font-mono text-[9px] text-slate-600 text-center mt-2">
              Axes normalised within dataset range. Efficiency = 1/params, Speed = 1/latency, Calibration = 1/ECE.
            </p>
          </div>
        </div>

        {/* §03 Statistical wording */}
        <div>
          <SectionKicker id="§03" label="Statistical Tests &amp; Wording" />
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4 h-full">
            {/* Point estimate */}
            <div className="border-l-2 border-slate-700 pl-3">
              <div className="font-mono text-[9px] text-slate-600 uppercase tracking-wider mb-1">
                Best Point Estimate
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {WORDING.best_point_estimate}
              </p>
            </div>
            {/* Cascade claim */}
            <div className="border-l-2 pl-3" style={{ borderColor: "rgba(163,230,53,0.4)" }}>
              <div className="font-mono text-[9px] uppercase tracking-wider mb-1" style={{ color: "rgba(163,230,53,0.6)" }}>
                Cascade Defense Claim
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {HISTORICAL_CASCADE_NOTE}
              </p>
            </div>
            {/* Pairwise table */}
            <div>
              <div className="font-mono text-[9px] text-slate-600 uppercase tracking-wider mb-2">
                Pairwise McNemar p-values (N=624)
              </div>
              <div className="space-y-1">
                {Object.entries(empiricalResults.mcnemar_cascade_vs_individual).filter(([k]) => k !== "note").map(([k, v]: [string, any]) => (
                  <div key={k} className="flex justify-between items-center">
                    <span className="font-mono text-[10px] text-slate-500">
                      {k.replace(/_/g, " ").replace("cascade vs", "Cascade vs")}
                    </span>
                    <Chip>p = {v.p_value.toFixed(4)}</Chip>
                  </div>
                ))}
              </div>
              <p className="font-mono text-[9px] text-slate-600 mt-2">
                All p &gt; 0.05 → no statistically significant difference at α=0.05
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── §05 FAILURE CASE ANALYSIS ────────────────────────────────────── */}
      <FailureCaseAnalysis />

    </div>
  );
}
