import React, { useEffect, useState } from "react";
import { getAnalyticsStats, checkHealth, getHistory } from "@/api/client";
import { AdminStats, PredictionHistoryItem } from "@/types/prediction";
import { LandingHero } from "@/components/home/LandingHero";
import { useTheme } from "@/context/ThemeContext";
import { getPathLabel } from "@/utils/predictionPath";
import { 
  Zap, Layers, AlertCircle, Clock, CheckCircle2, Server, Activity, 
  ArrowRight, Sparkles, BarChart3, Database, ShieldCheck
} from "lucide-react";

interface OverviewViewProps {
  onStartPredict: () => void;
  onExploreAnalytics: () => void;
}

export function OverviewView({ onStartPredict, onExploreAnalytics }: OverviewViewProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [health, setHealth] = useState<any>(null);
  const [recentScans, setRecentScans] = useState<PredictionHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const { theme } = useTheme();
  const isLight = theme === "light";

  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      setError(null);
      try {
        const [statsData, healthData, historyData] = await Promise.all([
          getAnalyticsStats().catch(() => null),
          checkHealth().catch(() => null),
          getHistory(5).catch(() => []),
        ]);
        setStats(statsData);
        setHealth(healthData);
        setRecentScans((historyData as PredictionHistoryItem[]) || []);
      } catch (e: any) {
        setError(e.message || "Failed to load overview metrics");
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  const totalScans = stats?.total_predictions ?? stats?.persisted_records_total ?? 0;
  const fastCount = stats?.fastpath_n ?? (stats as any)?.fast_path_count ?? 0;
  const verifyCount = stats?.verification_n ?? (stats as any)?.verification_path_count ?? 0;
  const uncertainCount = (stats as any)?.uncertain_path_count ?? Math.max(0, totalScans - fastCount - verifyCount);

  const avgInference = stats?.average_latency_ms ? stats.average_latency_ms.toFixed(1) : "0.0";
  const avgE2E = (stats as any)?.average_e2e_latency_ms ? (stats as any).average_e2e_latency_ms.toFixed(1) : stats?.p95_latency_ms?.toFixed(1) ?? "0.0";
  const avgXAI = (stats as any)?.average_xai_latency_ms ? (stats as any).average_xai_latency_ms.toFixed(1) : null;

  const apiResponding = Boolean(health);
  const isHealthy = health?.status === "healthy";
  const dbConnected = Boolean(health?.database_connected);
  const modelsLoaded = Boolean(health?.models_loaded);

  return (
    <div className="overview-page space-y-10">
      {/* Landing Hero Section */}
      <LandingHero onStartPredict={onStartPredict} onExploreDashboard={onExploreAnalytics} />

      {/* Real Backend System Status & KPI Strip */}
      <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-display font-extrabold tracking-tight flex items-center gap-2">
              <Activity className="h-5 w-5 text-sky-500" /> Real-Time Telemetry &amp; System Health
            </h2>
            <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"} mt-0.5`}>
              Live operational metrics served directly from PostgreSQL (wastelens) &amp; FastAPI backend.
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${
              isHealthy 
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400" 
                : "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
            }`}>
              <span className={`h-2 w-2 rounded-full ${isHealthy ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
              {isHealthy ? "SYSTEM OPERATIONAL" : apiResponding ? "API REACHABLE · DEPENDENCY DEGRADED" : "AWAITING BACKEND DATA"}
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-mono text-red-400">
            ⚠️ {error}
          </div>
        )}

        {/* Real KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Card 1: Total Scans */}
          <div className={`p-5 rounded-xl border transition-all ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div className={`text-[10px] font-mono font-bold uppercase tracking-wider mb-2 flex items-center justify-between ${
              isLight ? "text-[#64748B]" : "text-[#94A3B8]"
            }`}>
              <span>Total Scans</span>
              <Database className="h-4 w-4 text-sky-500" />
            </div>
            <div className={`text-3xl font-mono font-extrabold ${isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"}`}>
              {isLoading ? "—" : totalScans.toLocaleString()}
            </div>
            <div className={`text-xs mt-2 font-mono ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              {dbConnected ? "PostgreSQL Persisted" : "Awaiting DB Sync"}
            </div>
          </div>

          {/* Card 2: Fast Path Count */}
          <div className={`p-5 rounded-xl border transition-all ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div className={`text-[10px] font-mono font-bold uppercase tracking-wider mb-2 flex items-center justify-between ${
              isLight ? "text-[#64748B]" : "text-[#94A3B8]"
            }`}>
              <span>Fast Path (&ge;90%)</span>
              <Zap className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-3xl font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
              {isLoading ? "—" : fastCount.toLocaleString()}
            </div>
            <div className={`text-xs mt-2 font-mono ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              MobileNetV3-Large Solo
            </div>
          </div>

          {/* Card 3: Verification Count */}
          <div className={`p-5 rounded-xl border transition-all ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div className={`text-[10px] font-mono font-bold uppercase tracking-wider mb-2 flex items-center justify-between ${
              isLight ? "text-[#64748B]" : "text-[#94A3B8]"
            }`}>
              <span>Cascade Verification</span>
              <Layers className="h-4 w-4 text-purple-500" />
            </div>
            <div className="text-3xl font-mono font-extrabold text-purple-600 dark:text-purple-400">
              {isLoading ? "—" : verifyCount.toLocaleString()}
            </div>
            <div className={`text-xs mt-2 font-mono ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              DenseNet + ResNet Ensemble
            </div>
          </div>

          {/* Card 4: Avg Inference Latency */}
          <div className={`p-5 rounded-xl border transition-all ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div className={`text-[10px] font-mono font-bold uppercase tracking-wider mb-2 flex items-center justify-between ${
              isLight ? "text-[#64748B]" : "text-[#94A3B8]"
            }`}>
              <span>Avg Inference Latency</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <div className="text-3xl font-mono font-extrabold text-amber-600 dark:text-amber-400">
              {isLoading ? "—" : `${avgInference} ms`}
            </div>
            <div className={`text-xs mt-2 font-mono ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              Pure CPU Forward Pass
            </div>
          </div>
        </div>
      </div>

      {/* Recent Predictions & Active Model Status Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols: Recent Scans */}
        <div className={`lg:col-span-7 p-6 rounded-xl border ${
          isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
        }`}>
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-500" /> Recent Prediction Activity
            </h3>
            <button
              onClick={onStartPredict}
              className="text-xs font-mono text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
            >
              Scan New Image <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {recentScans.length === 0 ? (
            <div className={`p-8 text-center font-mono text-xs ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              {isLoading ? "Loading recent prediction telemetry..." : "No prediction history available."}
            </div>
          ) : (
            <div className="space-y-3">
              {recentScans.map((item) => {
                const confPct = ((item.confidence ?? 0) * 100).toFixed(0);
                const pathLabel = getPathLabel(item);
                const isFast = pathLabel === "FAST";
                const isUncertain = pathLabel === "UNCERTAIN";
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-lg border flex items-center justify-between transition-colors ${
                      isLight
                        ? "bg-[#F1F5F9]/60 border-[#E2E8F0] hover:bg-[#F1F5F9]"
                        : "bg-[#172033]/60 border-[#263244] hover:bg-[#172033]"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full ${
                        isFast ? "bg-emerald-500 shadow-[0_0_6px_#22c55e]" : isUncertain ? "bg-amber-500 shadow-[0_0_6px_#f59e0b]" : "bg-purple-500 shadow-[0_0_6px_#8b5cf6]"
                      }`} />
                      <div>
                        <div className="font-bold text-xs">{item.predicted_class}</div>
                        <div className={`text-[10px] font-mono ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                          {item.created_at ? new Date(item.created_at).toLocaleTimeString() : "Recent"} &bull; {item.source_domain || "unknown domain"}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs">
                      <span className="font-bold">{confPct}%</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                        isFast
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                          : "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20"
                      }`}>
                        {pathLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 5 cols: Active Model Checkpoint Metadata */}
        <div className={`lg:col-span-5 p-6 rounded-xl border flex flex-col justify-between ${
          isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
        }`}>
          <div>
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display font-bold text-base flex items-center gap-2">
                <Server className="h-4 w-4 text-purple-500" /> Deployed Checkpoint Status
              </h3>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                {modelsLoaded ? "VERIFIED" : "STANDBY"}
              </span>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className={`p-3 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
                <div className={`text-[10px] uppercase tracking-wider mb-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Fast-Path Model</div>
                <div className="font-bold text-sky-500">MobileNetV3-Large (4.21M params)</div>
                <div className="text-[10px] text-slate-500 mt-1">Weight: 0.3336 &bull; Gate: &lt; 0.90</div>
              </div>

              <div className={`p-3 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
                <div className={`text-[10px] uppercase tracking-wider mb-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Verification Ensemble</div>
                <div className="font-bold text-purple-500">DenseNet121 + ResNet50</div>
                <div className="text-[10px] text-slate-500 mt-1">Dense Weight: 0.3331 &bull; ResNet Weight: 0.3333</div>
              </div>

              <div className={`p-3 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
                <div className={`text-[10px] uppercase tracking-wider mb-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Audit Contract Version</div>
                <div className="font-bold text-emerald-500">{health?.audit_contract_version || "2026-08-audit-v1"}</div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-center">
            <button
              onClick={onExploreAnalytics}
              className="w-full py-2.5 rounded-lg border font-mono text-xs font-bold transition-colors bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30 hover:bg-sky-500/20"
            >
              Open Full MLOps Telemetry &rarr;
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
