import React, { useState, useEffect } from "react";
import { getAnalyticsStats, checkHealth } from "@/api/client";
import { AdminStats } from "@/types/prediction";
import { useTheme } from "@/context/ThemeContext";
import { Activity, ShieldCheck, Server, Database, Clock, Zap, Layers, Eye } from "lucide-react";

export function MonitoringView() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [health, setHealth] = useState<any>(null);
  const [currentTime, setCurrentTime] = useState<string>("");
  const { theme } = useTheme();
  const isLight = theme === "light";

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString("en-GB", { hour12: false }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadLiveStats = () => {
    getAnalyticsStats()
      .then((data: any) => setStats(data))
      .catch((err) => console.error("Error fetching live telemetry:", err));
    checkHealth()
      .then((data) => setHealth(data))
      .catch(() => setHealth({ status: "unavailable", database_connected: false }));
  };

  useEffect(() => {
    loadLiveStats();
    const interval = setInterval(loadLiveStats, 5000);
    return () => clearInterval(interval);
  }, []);

  // Derived Values
  const totalCount = stats?.total_predictions || 0;
  const p95Latency = stats?.p95_latency_ms || stats?.average_latency_ms || 0;
  const p50Latency = stats?.p50_latency_ms || 0;
  const meanLatency = stats?.average_latency_ms || 0;
  const fastP50 = stats?.fastpath_p50_ms ?? 0;
  const verifyP95 = stats?.verification_p95_ms ?? 0;
  const fastN = stats?.fastpath_n ?? 0;
  const verifyN = stats?.verification_n ?? 0;
  const persistedCount = stats?.persisted_records_total ?? totalCount;

  const triggerRatePct = stats?.cascade_trigger_rate ? (stats.cascade_trigger_rate * 100).toFixed(1) : "0.0";
  const avgConfPct = stats?.average_confidence ? (stats.average_confidence * 100).toFixed(1) : "0.0";
  
  const apiResponding = Boolean(health);
  const apiOk = health?.status === "healthy";
  const dbOk = Boolean(health?.database_connected);

  // Status computation for SLA Checklist
  const getSlaStatus = (val: number, threshold: number, n: number) => {
    if (n < 5) return "INSUFFICIENT DATA";
    if (val < threshold) return "WITHIN SLA";
    return "SLA BREACHED";
  };
  const fastStatus = getSlaStatus(fastP50, 200, fastN);
  const verifyStatus = getSlaStatus(verifyP95, 2000, verifyN);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* ── HEADER & PROVENANCE ── */}
      <div className={`pb-3 border-b space-y-2 ${isLight ? "border-[#E2E8F0]" : "border-[#263244]"}`}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className={`text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5 mb-1 ${
              isLight ? "text-[#0284C7]" : "text-[#38BDF8]"
            }`}>
              // OPERATIONS &mdash; TELEMETRY &amp; SLA MONITORING
            </div>
            <h1 className={`text-xl sm:text-2xl font-display font-extrabold tracking-tight flex items-center gap-2 ${
              isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
            }`}>
              <ShieldCheck className="h-5 w-5 text-sky-500" /> MLOps &amp; Telemetry Control
            </h1>
          </div>
          <div className="flex items-center gap-3 font-mono text-xs">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-semibold ${
              apiResponding ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500" : "bg-amber-500/10 border-amber-500/30 text-amber-500"
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${apiResponding ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
              {apiResponding ? (apiOk ? "API LIVE" : "API DEGRADED") : "API UNAVAILABLE"}
            </span>
            <span className={isLight ? "text-[#334155]" : "text-[#CBD5E1]"}>{currentTime || "--:--:--"}</span>
            <span className={isLight ? "text-[#64748B]" : "text-[#94A3B8]"}>UTC+6</span>
          </div>
        </div>
      </div>

      {/* ── SLA PRE-FLIGHT CHECKLIST ── */}
      <div className={`p-5 rounded-xl border space-y-3 font-mono text-xs transition-colors ${
        isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
      }`}>
        <div className="font-bold uppercase tracking-wider text-sky-500 mb-2">
          Service Level Agreement (SLA) Checklist
        </div>

        {/* API Health */}
        <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
          <span className="flex items-center gap-2">
            <Server className="h-3.5 w-3.5 text-sky-500" /> API Health Status
          </span>
          <span className={`font-bold ${apiOk ? "text-emerald-500" : "text-amber-500"}`}>
            {apiOk ? "OPERATIONAL" : apiResponding ? "REACHABLE · DEPENDENCY DEGRADED" : "UNAVAILABLE"}
          </span>
        </div>

        {/* FastPath SLA */}
        <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
          <span className="flex items-center gap-2">
            <Zap className="h-3.5 w-3.5 text-emerald-500" /> Fast Path p50 (&lt; 200ms)
          </span>
          <span className={`font-bold ${fastStatus === "WITHIN SLA" ? "text-emerald-500" : "text-amber-500"}`}>
            {fastStatus} &bull; {fastP50.toFixed(1)} ms
          </span>
        </div>

        {/* Verification SLA */}
        <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
          <span className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-purple-500" /> Verification p95 (&lt; 2000ms)
          </span>
          <span className={`font-bold ${verifyStatus === "WITHIN SLA" ? "text-emerald-500" : "text-amber-500"}`}>
            {verifyStatus} {verifyN > 0 ? `• ${verifyP95.toFixed(1)} ms` : ""}
          </span>
        </div>

        {/* Database Status */}
        <div className="flex items-center justify-between py-1">
          <span className="flex items-center gap-2">
            <Database className="h-3.5 w-3.5 text-sky-500" /> PostgreSQL Persistence
          </span>
          <span className={`font-bold ${dbOk ? "text-emerald-500" : "text-amber-500"}`}>
            {dbOk ? "CONNECTED" : "DISCONNECTED"}
          </span>
        </div>
      </div>

      {/* ── LATENCY METRICS BREAKDOWN ── */}
      <div className={`p-5 rounded-xl border space-y-4 transition-colors ${
        isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
      }`}>
        <div className="font-bold font-mono text-xs uppercase tracking-wider text-sky-500">
          Latency Metrics Breakdown (Disaggregated)
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
          <div className={`p-4 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
            <div className={`text-[10px] uppercase tracking-wider mb-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              Primary Model Inference
            </div>
            <div className="text-2xl font-bold text-sky-500">{meanLatency.toFixed(1)} ms</div>
            <div className="text-[10px] text-slate-500 mt-1">CPU Forward Pass Only</div>
          </div>

          <div className={`p-4 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
            <div className={`text-[10px] uppercase tracking-wider mb-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              Grad-CAM XAI Generation
            </div>
            <div className="text-2xl font-bold text-purple-500">
              XAI latency is not aggregated by the current telemetry API.
            </div>
            <div className="text-[10px] text-slate-500 mt-1">Feature Map Heatmap</div>
          </div>

          <div className={`p-4 rounded-lg border ${isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
            <div className={`text-[10px] uppercase tracking-wider mb-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              Total End-to-End (E2E)
            </div>
            <div className="text-2xl font-bold text-amber-500">{p95Latency.toFixed(1)} ms</div>
            <div className="text-[10px] text-slate-500 mt-1">Incl. Preprocess + CDN + DB</div>
          </div>
        </div>
      </div>
    </div>
  );
}
