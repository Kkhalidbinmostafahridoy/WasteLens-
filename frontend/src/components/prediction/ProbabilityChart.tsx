import React from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { BarChart3 } from "lucide-react";

interface ProbabilityChartProps {
  probabilities: Record<string, number> | null;
  predictedClass: string;
}

const CLASS_COLORS: Record<string, { hex: string; glow: string; text: string }> = {
  Cardboard: { hex: "#f59e0b", glow: "shadow-[0_0_12px_rgba(245,158,11,0.5)]", text: "text-amber-400" },
  Glass:     { hex: "#06b6d4", glow: "shadow-[0_0_12px_rgba(6,182,212,0.5)]", text: "text-cyan-400" },
  Metal:     { hex: "#3b82f6", glow: "shadow-[0_0_12px_rgba(59,130,246,0.5)]", text: "text-blue-400" },
  Paper:     { hex: "#a855f7", glow: "shadow-[0_0_12px_rgba(168,85,247,0.5)]", text: "text-purple-400" },
  Plastic:   { hex: "#22c55e", glow: "shadow-[0_0_12px_rgba(34,197,94,0.5)]", text: "text-eco-400" },
};

export function ProbabilityChart({ probabilities, predictedClass }: ProbabilityChartProps) {
  if (!probabilities) {
    return (
      <Card className="bg-slate-900/90 border-slate-800">
        <CardHeader>
          <CardTitle className="text-sm font-semibold text-slate-200">
            Class Probability Distribution
          </CardTitle>
        </CardHeader>
        <div className="text-xs font-mono text-slate-500 text-center py-8 border border-dashed border-slate-800 rounded-lg">
          No probability metrics available.
        </div>
      </Card>
    );
  }

  const sortedData = Object.entries(probabilities)
    .sort(([, a], [, b]) => b - a)
    .map(([category, prob]) => {
      const pct = (prob * 100).toFixed(1);
      const isWinner = category === predictedClass;
      const meta = CLASS_COLORS[category] || { hex: "#8b9bbf", glow: "", text: "text-slate-300" };
      return {
        category,
        percentage: Number(pct),
        rawProb: prob,
        isWinner,
        meta,
      };
    });

  // Calculate sum for stacked top bar
  const totalProbSum = sortedData.reduce((acc, curr) => acc + curr.rawProb, 0) || 1;

  return (
    <Card glow className="bg-slate-900/90 border-slate-800 space-y-4">
      <CardHeader>
        <CardTitle className="text-sm font-bold text-slate-200 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-eco-400" /> Five-Class Softmax Distribution
          </span>
          <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Calibrated Softmax</span>
        </CardTitle>
      </CardHeader>

      {/* Top 5-Class Combined Stacked Distribution Bar */}
      <div className="space-y-1.5">
        <div className="h-3 w-full bg-slate-950 rounded-full overflow-hidden flex p-0.5 border border-slate-800/80 shadow-inner">
          {sortedData.map((item, idx) => {
            const widthPct = Math.max(1, (item.rawProb / totalProbSum) * 100);
            return (
              <div
                key={item.category}
                style={{
                  width: `${widthPct}%`,
                  backgroundColor: item.meta.hex,
                  opacity: item.isWinner ? 1 : 0.45,
                }}
                className={`h-full transition-all duration-700 ${idx === 0 ? "rounded-l-full" : ""} ${idx === sortedData.length - 1 ? "rounded-r-full" : ""}`}
                title={`${item.category}: ${item.percentage}%`}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span>0%</span>
          <span>Cumulative Softmax Vector Density</span>
          <span>100%</span>
        </div>
      </div>

      {/* Ranked Probability List with Color Glow Transition */}
      <div className="space-y-3 pt-2">
        {sortedData.map((item) => (
          <div key={item.category} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className={`font-semibold ${item.isWinner ? `${item.meta.text} font-bold` : "text-slate-400"}`}>
                {item.category} {item.isWinner && <span className="text-[10px] ml-1 text-eco-400 font-mono">★ Winner</span>}
              </span>
              <span className={`font-mono font-bold ${item.isWinner ? "text-slate-100 text-sm" : "text-slate-400"}`}>
                {item.percentage}%
              </span>
            </div>

            {/* Individual Progress Bar */}
            <div className="h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800/60 p-0.5">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${item.isWinner ? item.meta.glow : ""}`}
                style={{
                  width: `${item.percentage}%`,
                  backgroundColor: item.isWinner ? item.meta.hex : "rgba(148, 163, 184, 0.3)",
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
