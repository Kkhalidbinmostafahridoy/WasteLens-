import React from "react";

type WasteKind = "plastic" | "glass" | "metal" | "cardboard" | "paper";

const ITEMS: Array<{ kind: WasteKind; label: string; orbitClass: string }> = [
  { kind: "plastic", label: "Plastic", orbitClass: "wastelens-orbit-plastic" },
  { kind: "glass", label: "Glass", orbitClass: "wastelens-orbit-glass" },
  { kind: "metal", label: "Metal", orbitClass: "wastelens-orbit-metal" },
  { kind: "cardboard", label: "Cardboard", orbitClass: "wastelens-orbit-cardboard" },
  { kind: "paper", label: "Paper", orbitClass: "wastelens-orbit-paper" },
];

function WasteIllustration({ kind }: { kind: WasteKind }) {
  const colors: Record<WasteKind, { fill: string; stroke: string; highlight: string }> = {
    plastic: { fill: "#0e7490", stroke: "#67e8f9", highlight: "#cffafe" },
    glass: { fill: "#047857", stroke: "#6ee7b7", highlight: "#d1fae5" },
    metal: { fill: "#475569", stroke: "#cbd5e1", highlight: "#f8fafc" },
    cardboard: { fill: "#92400e", stroke: "#fbbf24", highlight: "#fef3c7" },
    paper: { fill: "#334155", stroke: "#e2e8f0", highlight: "#ffffff" },
  };
  const color = colors[kind];

  return (
    <svg viewBox="0 0 64 72" fill="none" className="h-12 w-12 drop-shadow-[0_5px_12px_rgba(0,0,0,.28)] sm:h-14 sm:w-14" aria-hidden="true">
      {kind === "plastic" && <>
        <path d="M25 7h14v9l5 6v39a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5V22l5-6V7Z" fill={color.fill} fillOpacity=".78" stroke={color.stroke} strokeWidth="2" />
        <path d="M26 7h12v6H26z" fill={color.stroke} fillOpacity=".75" stroke={color.highlight} strokeWidth="1.4" />
        <path d="M24 31h16M24 52h16" stroke={color.highlight} strokeOpacity=".62" strokeWidth="1.5" />
        <path d="M26 22h12" stroke={color.stroke} strokeWidth="2" />
      </>}
      {kind === "glass" && <>
        <path d="M24 8h16v10l5 7v35a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5V25l5-7V8Z" fill={color.fill} fillOpacity=".66" stroke={color.stroke} strokeWidth="2" />
        <path d="M24 8h16v6H24zM22 33h20" stroke={color.highlight} strokeOpacity=".72" strokeWidth="1.7" />
        <path d="M26 23v34" stroke={color.highlight} strokeOpacity=".36" strokeWidth="2" />
      </>}
      {kind === "metal" && <>
        <path d="M18 16c0-3 6-5 14-5s14 2 14 5v42c0 3-6 5-14 5s-14-2-14-5V16Z" fill={color.fill} fillOpacity=".76" stroke={color.stroke} strokeWidth="2" />
        <ellipse cx="32" cy="16" rx="14" ry="5" fill={color.fill} stroke={color.highlight} strokeWidth="1.6" />
        <path d="M18 57c0 3 6 6 14 6s14-3 14-6M23 25v24" stroke={color.highlight} strokeOpacity=".65" strokeWidth="1.7" />
        <path d="M29 15c0-1 1-2 3-2s3 1 3 2" stroke={color.highlight} strokeWidth="1.4" />
      </>}
      {kind === "cardboard" && <>
        <path d="m12 25 20-11 20 11v29L32 65 12 54V25Z" fill={color.fill} fillOpacity=".72" stroke={color.stroke} strokeWidth="2" strokeLinejoin="round" />
        <path d="m12 25 20 12 20-12M32 37v28M22 20l20 12M42 20 22 32" stroke={color.highlight} strokeOpacity=".76" strokeWidth="1.7" strokeLinejoin="round" />
      </>}
      {kind === "paper" && <>
        <path d="M18 8h20l11 11v43H18V8Z" fill={color.fill} fillOpacity=".72" stroke={color.stroke} strokeWidth="2" strokeLinejoin="round" />
        <path d="M38 8v12h11M25 31h17M25 38h17M25 45h13" stroke={color.highlight} strokeOpacity=".82" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M38 8v12h11" stroke={color.stroke} strokeWidth="1.5" />
      </>}
    </svg>
  );
}

export function WasteOrbit() {
  return (
    <div className="wastelens-orbit-stage" aria-hidden="true">
      {ITEMS.map(({ kind, label, orbitClass }) => (
        <div key={kind} className={`wastelens-orbit-node ${orbitClass}`}>
          <div className="wastelens-orbit-depth">
            <WasteIllustration kind={kind} />
            <span className="wastelens-orbit-label">{label}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
