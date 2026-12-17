import React, { useEffect, useRef, useState } from "react";
import { checkHealth, getAdminStats, getAnalyticsStats, getHistory, resetTelemetry } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AdminStats, PredictionHistoryItem } from "@/types/prediction";
import { useTheme } from "@/context/ThemeContext";
import { getPathLabel } from "@/utils/predictionPath";
import { 
  ShieldCheck, Server, RefreshCw, Download, LockKeyhole, Fingerprint, Activity,
  AlertTriangle, CheckCircle2, Clock, Cpu, History, XCircle
} from "lucide-react";

const CLASS_COLORS: Record<string, { hex: string; text: string }> = {
  Cardboard: { hex: "#f59e0b", text: "text-amber-500" },
  Glass:     { hex: "#06b6d4", text: "text-cyan-500" },
  Metal:     { hex: "#3b82f6", text: "text-blue-500" },
  Paper:     { hex: "#a855f7", text: "text-purple-500" },
  Plastic:   { hex: "#22c55e", text: "text-emerald-500" },
  Uncertain: { hex: "#64748b", text: "text-slate-400" },
};

interface AdminOperationsViewProps {
  readOnly?: boolean;
}

export function AdminOperationsView({ readOnly = false }: AdminOperationsViewProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accessNotice, setAccessNotice] = useState<string | null>(null);
  const [dashboardReadOnly, setDashboardReadOnly] = useState(readOnly);
  const [health, setHealth] = useState<any>(null);
  const [healthCheckedAt, setHealthCheckedAt] = useState<string | null>(null);
  const [recentActivity, setRecentActivity] = useState<PredictionHistoryItem[]>([]);
  const [systemEvents, setSystemEvents] = useState<Array<{ id: string; at: string; message: string; tone: "info" | "warning" | "error" }>>([]);
  const [checkpointObservedAt, setCheckpointObservedAt] = useState<Record<string, string>>({});
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [currentTime, setCurrentTime] = useState<string>("");
  const previousSnapshot = useRef<any>(null);

  const { theme } = useTheme();
  const isLight = theme === "light";

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Dhaka" }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  function recordOperationalSnapshot(nextHealth: any) {
    const now = new Date();
    const time = now.toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Dhaka" });
    const checkpoints = Object.fromEntries(
      Object.entries(nextHealth?.checkpoints || {}).map(([name, meta]: [string, any]) => [name, meta?.checkpoint_hash || null])
    );
    const next = {
      api: nextHealth?.status || "unavailable",
      database: typeof nextHealth?.database_connected === "boolean" ? nextHealth.database_connected : null,
      modelsLoaded: typeof nextHealth?.models_loaded === "boolean" ? nextHealth.models_loaded : null,
      checkpoints,
    };
    const prev = previousSnapshot.current;
    const newEvents: Array<{ id: string; at: string; message: string; tone: "info" | "warning" | "error" }> = [];
    const addEvent = (message: string, tone: "info" | "warning" | "error" = "info") => {
      newEvents.push({ id: `${Date.now()}-${newEvents.length}`, at: time, message, tone });
    };

    if (!prev) {
      addEvent("Initial API, database, and checkpoint status snapshot captured.");
    } else {
      if (prev.api !== next.api) {
        addEvent(`API status changed: ${prev.api} → ${next.api}.`, next.api === "healthy" ? "info" : "error");
      }
      if (prev.database !== null && next.database !== null && prev.database !== next.database) {
        addEvent(`PostgreSQL ${next.database ? "connection restored" : "connection lost"}.`, next.database ? "info" : "error");
      }
      if (prev.modelsLoaded !== null && next.modelsLoaded !== null && prev.modelsLoaded !== next.modelsLoaded) {
        addEvent(`Production model load status changed: ${next.modelsLoaded ? "loaded" : "not fully loaded"}.`, next.modelsLoaded ? "info" : "error");
      }
      for (const [name, hash] of Object.entries(checkpoints)) {
        if (prev.checkpoints[name] && hash && prev.checkpoints[name] !== hash) {
          addEvent(`${name} checkpoint fingerprint changed (${String(hash).slice(0, 12)}…). Activation time is not supplied by the API.`, "warning");
        }
      }
    }

    setCheckpointObservedAt((existing) => {
      const updated = { ...existing };
      for (const [name, hash] of Object.entries(checkpoints)) {
        if (hash && !updated[name]) updated[name] = time;
        if (hash && prev?.checkpoints[name] && prev.checkpoints[name] !== hash) updated[name] = time;
      }
      return updated;
    });
    if (newEvents.length) setSystemEvents((existing) => [...newEvents.reverse(), ...existing].slice(0, 10));
    previousSnapshot.current = next;
  }

  async function loadOperationalSnapshot() {
    const [healthResult, historyResult] = await Promise.allSettled([checkHealth(), getHistory(10)]);
    if (healthResult.status === "fulfilled") {
      setHealth(healthResult.value);
      setHealthCheckedAt(new Date().toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Dhaka" }));
      recordOperationalSnapshot(healthResult.value);
    } else {
      setHealth({ status: "unavailable", database_connected: false, models_loaded: false, checkpoints: {} });
      setHealthCheckedAt(new Date().toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Dhaka" }));
      recordOperationalSnapshot({ status: "unavailable", database_connected: null, models_loaded: null, checkpoints: {} });
    }
    if (historyResult.status === "fulfilled" && Array.isArray(historyResult.value)) {
      setRecentActivity(historyResult.value.slice(0, 10));
    }
  }

  async function loadStats(silent = false) {
    if (!silent) setIsRefreshing(true);
    setError(null);
    try {
      const data = dashboardReadOnly ? await getAnalyticsStats() : await getAdminStats();
      setStats(data);
      setAccessNotice(
        dashboardReadOnly && !readOnly 
          ? "Session is unauthenticated. Showing real read-only telemetry; sign in as admin for export and reset controls." 
          : null
      );
    } catch (e: any) {
      if (!readOnly && /admin login|required|unauthorized/i.test(e.message || "")) {
        try {
          const data = await getAnalyticsStats();
          setStats(data);
          setDashboardReadOnly(true);
          setAccessNotice("Admin session unavailable. Showing real read-only telemetry; sign in as admin to enable protected controls.");
        } catch (fallbackError: any) {
          setError(fallbackError.message || "Both admin and public telemetry endpoints failed.");
        }
      } else {
        setError(e.message || "Failed to load telemetry.");
      }
    } finally {
      if (!silent) setIsRefreshing(false);
    }
    void loadOperationalSnapshot();
  }

  useEffect(() => {
    loadStats();
    const poll = window.setInterval(() => loadStats(true), 15000);
    return () => window.clearInterval(poll);
  }, []);

  async function handleResetTelemetry() {
    if (!window.confirm("Clear all prediction telemetry from the database?")) return;
    setIsResetting(true);
    setError(null);
    try {
      await resetTelemetry();
      loadStats();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsResetting(false);
    }
  }

  function handleExportJSON() {
    if (!stats) return;
    const blob = new Blob([JSON.stringify(stats, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wastelens-telemetry-${Date.now()}.json`;
    a.click();
  }

  if (!stats && error) {
    return (
      <div className="space-y-3 p-5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-mono">
        <div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> Admin telemetry request failed: {error}</div>
        <Button variant="secondary" size="sm" onClick={() => loadStats()} className="font-mono text-[10px] h-7 px-2"><RefreshCw className="h-3 w-3 mr-1" /> RETRY</Button>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className={`p-12 text-center text-xs font-mono space-y-2 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
        <div className="animate-spin text-2xl text-sky-500">⚡</div>
        <div>Connecting to System Telemetry Control...</div>
      </div>
    );
  }

  // Calculations
  const classDistEntries = Object.entries(stats.class_distribution || {}).sort(([, a], [, b]) => b - a);
  const totalClassCount = classDistEntries.reduce((acc, [, count]) => acc + count, 0);

  let cumulativePct = 0;
  const donutGradientSegments = classDistEntries.map(([cls, count]) => {
    const start = cumulativePct;
    const pct = totalClassCount > 0 ? (count / totalClassCount) * 100 : 0;
    cumulativePct += pct;
    const colorHex = CLASS_COLORS[cls]?.hex || "#64748b";
    return `${colorHex} ${start}% ${cumulativePct}%`;
  }).join(", ");

  const donutStyle = {
    background: donutGradientSegments ? `conic-gradient(${donutGradientSegments})` : isLight ? "#E2E8F0" : "#263244",
    WebkitMask: "radial-gradient(circle, transparent 58%, #000 59%)",
    mask: "radial-gradient(circle, transparent 58%, #000 59%)",
  };

  const bdCount = stats.domain_breakdown?.Bangladesh || 0;
  const intlCount = stats.domain_breakdown?.International || 0;
  const unkCount = stats.domain_breakdown?.unknown || 0;
  const totalDomainCount = bdCount + intlCount + unkCount;
  const taggedCount = bdCount + intlCount;

  const eligibleCount = stats.audit_eligible_predictions || stats.total_predictions || 0;
  const totalPersisted = stats.persisted_records_total ?? eligibleCount;
  const excludedAuditRecords = Math.max(0, totalPersisted - eligibleCount);
  const eligibleRatioPct = totalPersisted > 0 ? Math.min(100, Math.round((eligibleCount / totalPersisted) * 100)) : 0;
  
  const avgConf = ((stats.average_confidence ?? 0) * 100).toFixed(1);
  const triggerRate = ((stats.cascade_trigger_rate ?? 0) * 100).toFixed(1);
  const latency = stats.average_latency_ms?.toFixed(2) || "0.00";
  const cascadeCount = stats.cascade_predictions ?? Math.min(eligibleCount, Math.round(eligibleCount * (stats.cascade_trigger_rate ?? 0)));
  const fastCount = stats.fast_path_predictions ?? Math.max(0, eligibleCount - cascadeCount);
  const uncertainCount = stats.uncertain_predictions ?? stats.class_distribution?.Uncertain ?? 0;
  const checkpoints = Object.entries(health?.checkpoints || {}) as Array<[string, any]>;
  const primaryCheckpoint = health?.checkpoints?.["MobileNetV3-Large"];
  const latestPrediction = recentActivity[0];
  const apiResponding = Boolean(health && health.status !== "unavailable");
  const activeAlerts: Array<{ title: string; detail: string; tone: "error" | "warning" }> = [];
  if (!health) activeAlerts.push({ title: "Waiting for service health check", detail: "Service state is not yet available; the dashboard has not confirmed that every dependency is healthy.", tone: "warning" });
  if (health?.status === "unavailable") activeAlerts.push({ title: "API health check failed", detail: "The backend health endpoint did not respond. Service status and recent history may be stale.", tone: "error" });
  if (apiResponding && !health.database_connected) activeAlerts.push({ title: "PostgreSQL disconnected", detail: "The API may fall back to in-memory records; new audit data may not survive a backend restart.", tone: "error" });
  if (apiResponding && !health.models_loaded) activeAlerts.push({ title: "Production checkpoints are not fully loaded", detail: "Check the backend model registry before relying on predictions.", tone: "error" });
  if ((stats.fastpath_n ?? 0) >= 5 && (stats.fastpath_p50_ms ?? 0) >= 200) activeAlerts.push({ title: "Fast-path latency target breached", detail: `Fresh-inference p50 is ${stats.fastpath_p50_ms?.toFixed(1)} ms (target < 200 ms).`, tone: "warning" });
  if ((stats.verification_n ?? 0) >= 5 && (stats.verification_p95_ms ?? 0) >= 2000) activeAlerts.push({ title: "Verification latency target breached", detail: `Fresh verification p95 is ${stats.verification_p95_ms?.toFixed(1)} ms (target < 2000 ms).`, tone: "warning" });
  if (excludedAuditRecords > 0) activeAlerts.push({ title: `${excludedAuditRecords} records excluded from the current audit cohort`, detail: "These persisted records lack one or more required runtime provenance fields; they are not counted as audit-eligible.", tone: "warning" });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* ── HEADER ── */}
      <div className={`flex flex-col md:flex-row md:items-end justify-between gap-4 pb-3 border-b ${
        isLight ? "border-[#E2E8F0]" : "border-[#263244]"
      }`}>
        <div>
          <div className={`text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5 mb-1 ${
            isLight ? "text-[#0284C7]" : "text-[#38BDF8]"
          }`}>
            // OPERATIONS &mdash; SYSTEM TELEMETRY
          </div>
          <h1 className={`text-xl sm:text-2xl font-display font-extrabold tracking-tight flex items-center gap-2 ${
            isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
          }`}>
            <ShieldCheck className="h-5 w-5 text-sky-500" /> Admin Overview
          </h1>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-3 font-mono text-xs">
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-semibold ${
              health?.status === "healthy"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
                : apiResponding
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                  : "bg-slate-500/10 border-slate-500/30 text-slate-500"
            }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${health?.status === "healthy" ? "bg-emerald-500 animate-pulse" : apiResponding ? "bg-amber-500" : "bg-slate-500"}`} />
              {health?.status === "healthy" ? "SYSTEM LIVE" : apiResponding ? "API REACHABLE · DEGRADED" : health ? "API UNAVAILABLE" : "CHECKING API"}
            </span>
            <span className={isLight ? "text-[#334155]" : "text-[#CBD5E1]"}>{currentTime || "--:--:--"}</span>
            <span className={isLight ? "text-[#64748B]" : "text-[#94A3B8]"}>UTC+6</span>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => loadStats()} isLoading={isRefreshing} className="font-mono text-[10px] h-7 px-2">
              <RefreshCw className="h-3 w-3 mr-1" /> REFRESH
            </Button>
            {!dashboardReadOnly && (
              <>
                <Button variant="outline" size="sm" onClick={handleExportJSON} className="font-mono text-[10px] h-7 px-2">
                  <Download className="h-3 w-3 mr-1" /> EXPORT
                </Button>
                <Button variant="destructive" size="sm" onClick={handleResetTelemetry} isLoading={isResetting} className="font-mono text-[10px] h-7 px-2">
                  RESET
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {accessNotice && (
        <div className="flex items-start gap-2 rounded border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300 font-mono">
          <LockKeyhole className="h-4 w-4 mt-0.5 flex-shrink-0 text-amber-500" />
          <span>{accessNotice}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-mono text-rose-700 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <div><strong className="block">Telemetry API error</strong><span>{error}</span></div>
        </div>
      )}

      {/* Operational alerts: derived from current health and audited telemetry, not a stored alert log. */}
      <section aria-labelledby="admin-overview-alerts" className={`rounded-xl border p-4 ${
        activeAlerts.some((alert) => alert.tone === "error")
          ? "border-rose-500/40 bg-rose-500/10"
          : activeAlerts.length
            ? "border-amber-500/40 bg-amber-500/10"
            : isLight ? "border-emerald-200 bg-emerald-50" : "border-emerald-500/25 bg-emerald-500/5"
      }`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="admin-overview-alerts" className={`flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider ${
            activeAlerts.some((alert) => alert.tone === "error") ? "text-rose-600 dark:text-rose-300" : activeAlerts.length ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"
          }`}>
            {activeAlerts.length ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            Recent Alerts · current checks
          </h2>
          <span className={`font-mono text-[10px] ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Updated {healthCheckedAt || "—"}</span>
        </div>
        {activeAlerts.length ? (
          <div className="grid gap-2 md:grid-cols-2">
            {activeAlerts.map((alert, index) => (
              <div key={`${alert.title}-${index}`} className={`rounded-lg border p-3 ${alert.tone === "error" ? "border-rose-500/25 bg-rose-500/5" : "border-amber-500/25 bg-amber-500/5"}`}>
                <strong className={`flex items-center gap-2 text-xs ${alert.tone === "error" ? "text-rose-700 dark:text-rose-200" : "text-amber-700 dark:text-amber-200"}`}>
                  {alert.tone === "error" ? <XCircle className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}{alert.title}
                </strong>
                <p className={`mt-1 text-[11px] leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>{alert.detail}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className={`text-xs ${isLight ? "text-emerald-800" : "text-emerald-200"}`}>No active database, model-loading, API, or sampled-latency alerts.</p>
        )}
      </section>

      {/* ── COCKPIT GRID ── */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 rounded-xl border transition-colors ${
        isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
      }`}>
        {/* LEFT COLUMN: SERVICES & AUDIT SEAL */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className={`p-4 rounded-xl border space-y-3 ${
            isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
          }`}>
            <div className={`text-[10px] font-mono font-bold uppercase tracking-wider flex items-center justify-between border-b pb-2 ${
              isLight ? "border-[#E2E8F0] text-[#64748B]" : "border-[#263244] text-[#94A3B8]"
            }`}>
              <span className="flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5 text-sky-500" /> SYSTEM HEALTH
              </span>
            </div>
            
            <div className="space-y-2.5 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className={`h-1.5 w-1.5 rounded-full ${apiResponding ? "bg-emerald-500" : "bg-rose-500"}`} /> FastAPI
                </span>
                <Badge variant={apiResponding ? "success" : "warning"} className="text-[9px] px-1.5 py-0 h-4">
                  {apiResponding ? (health?.status === "healthy" ? "OK" : "DEGRADED") : "ERR"}
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className={`h-1.5 w-1.5 rounded-full ${!apiResponding ? "bg-slate-500" : health?.models_loaded ? "bg-emerald-500" : "bg-amber-500"}`} /> PyTorch ML
                </span>
                <Badge variant={!apiResponding ? "secondary" : health?.models_loaded ? "success" : "warning"} className="text-[9px] px-1.5 py-0 h-4">
                  {!apiResponding ? "UNKNOWN" : health?.models_loaded ? "LOADED" : "WAIT"}
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className={`h-1.5 w-1.5 rounded-full ${health?.database_connected ? "bg-emerald-500" : "bg-amber-500"}`} /> PostgreSQL
                </span>
                <Badge variant={health?.status === "unavailable" ? "warning" : health?.database_connected ? "success" : "warning"} className="text-[9px] px-1.5 py-0 h-4">
                  {health?.status === "unavailable" || !health ? "UNKNOWN" : health?.database_connected ? "SYNC" : "DISC"}
                </Badge>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200/70 pt-2 dark:border-[#263244]">
                <span className="flex items-center gap-2"><Clock className="h-3 w-3 text-sky-500" /> API Uptime</span>
                <span className="font-bold text-slate-500" title="The current /health API does not report process uptime.">NOT EXPOSED</span>
              </div>
              <div className="text-right text-[9px] text-slate-500">Health checked {healthCheckedAt || "—"}</div>
            </div>
          </div>

          <div className={`rounded-xl border p-4 space-y-3 ${isLight ? "bg-white border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"}`}>
            <div className={`flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
              <Fingerprint className="h-3.5 w-3.5 text-sky-500" /> Checkpoint Identity
            </div>
            <div className="space-y-2">
              {checkpoints.length ? checkpoints.map(([name, meta]) => (
                <div key={name} className={`rounded-lg border p-2 ${isLight ? "border-[#E2E8F0] bg-[#F8FAFC]" : "border-[#263244] bg-[#0B1120]"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold">{name}</span>
                    <Badge variant={meta?.is_loaded && meta?.weighted ? "success" : "warning"} className="text-[8px] px-1.5 py-0 h-4">
                      {meta?.is_loaded ? (meta?.weighted ? "LOADED" : "UNWEIGHTED") : "NOT LOADED"}
                    </Badge>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[9px]">
                    <code title={meta?.checkpoint_hash || "No weighted checkpoint hash reported"} className={meta?.checkpoint_hash ? "text-sky-600 dark:text-sky-300" : "text-slate-500"}>
                      {meta?.checkpoint_hash ? `${meta.checkpoint_hash.slice(0, 12)}…` : "hash unavailable"}
                    </code>
                    <span className="text-slate-500">seen {checkpointObservedAt[name] || "—"}</span>
                  </div>
                </div>
              )) : <p className="text-[10px] text-slate-500">Checkpoint inventory unavailable until the health endpoint responds.</p>}
            </div>
            <p className="text-[9px] leading-relaxed text-slate-500">“Seen” is the first time this page observed the hash, not the checkpoint activation time. The backend health contract does not expose activation timestamps or a model version.</p>
          </div>

          <div className={`p-4 rounded-xl border space-y-2 mt-auto ${
            isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
          }`}>
            <div className="flex justify-between items-center font-mono text-[10px] uppercase font-bold tracking-wider">
              <span className="flex items-center gap-1 text-purple-500">
                <Fingerprint className="h-3.5 w-3.5" /> AUDIT CONTRACT
              </span>
              <span className={`font-bold ${health?.audit_contract_version === "2026-08-audit-v1" ? "text-emerald-500" : "text-amber-500"}`}>
                {health?.audit_contract_version === "2026-08-audit-v1" ? "✓ VERIFIED" : "CHECK STATUS"}
              </span>
            </div>
            <div className="font-mono text-xs font-bold text-purple-500">
              {health?.audit_contract_version || "Not reported by API"}
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-2 text-[9px] font-mono dark:border-[#263244]">
              <div><span className="block text-slate-500">PERSISTED</span><strong>{totalPersisted}</strong></div>
              <div><span className="block text-slate-500">ELIGIBLE</span><strong>{eligibleCount}</strong></div>
              <div><span className="block text-slate-500">EXCLUDED</span><strong className={excludedAuditRecords ? "text-amber-500" : "text-emerald-500"}>{excludedAuditRecords}</strong></div>
            </div>
            <div className="text-[9px] text-slate-500">Eligible coverage: {eligibleRatioPct}% · excluded rows may be legacy/incomplete, not deleted data.</div>
          </div>
        </div>

        {/* RIGHT COLUMN: DATA & CHARTS */}
        <div className="lg:col-span-9 flex flex-col gap-5">
          {/* KPI Connected Strip */}
          <div className={`grid grid-cols-2 md:grid-cols-4 gap-3 p-3 rounded-xl border ${
            isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
          }`}>
            <div className="space-y-1">
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Audit Records</div>
              <div className="font-mono text-lg font-bold">{eligibleCount} / {totalPersisted}</div>
            </div>

            <div className="space-y-1">
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Avg Confidence</div>
              <div className="font-mono text-lg font-bold text-sky-500">{avgConf}%</div>
            </div>

            <div className="space-y-1">
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Trigger Rate</div>
              <div className="font-mono text-lg font-bold text-purple-500">{triggerRate}%</div>
            </div>

            <div className="space-y-1">
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>Avg Latency</div>
              <div className="font-mono text-lg font-bold text-amber-500">{latency} ms</div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className={`rounded-xl border p-4 ${isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"}`} aria-labelledby="prediction-monitoring-title">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="prediction-monitoring-title" className={`flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}><Activity className="h-4 w-4 text-sky-500" /> Prediction Monitoring</h2>
                <span className="font-mono text-[9px] text-slate-500">Audit cohort N={eligibleCount}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: "Total", value: eligibleCount, color: "text-sky-500" },
                  { label: "Fast", value: fastCount, color: "text-emerald-500" },
                  { label: "Cascade (incl. uncertain)", value: cascadeCount, color: "text-purple-500" },
                  { label: "Uncertain (subset)", value: uncertainCount, color: "text-amber-500" },
                ].map((metric) => (
                  <div key={metric.label} className={`rounded-lg border p-3 ${isLight ? "border-[#E2E8F0] bg-[#F8FAFC]" : "border-[#263244] bg-[#0B1120]"}`}>
                    <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500">{metric.label}</div>
                    <div className={`mt-1 font-mono text-xl font-bold ${metric.color}`}>{metric.value.toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[9px] leading-relaxed text-slate-500">Cascade includes verification and uncertain outcomes; Uncertain is shown separately as a subset. Route counts use recorded path, with class/confidence fallback for legacy rows. Counts include audit-eligible cache hits.</p>
            </section>

            <section className={`rounded-xl border p-4 ${isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"}`} aria-labelledby="model-performance-title">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="model-performance-title" className={`flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}><Cpu className="h-4 w-4 text-sky-500" /> Model Performance</h2>
                <Badge variant={primaryCheckpoint?.is_loaded ? "success" : "warning"} className="text-[8px]">{primaryCheckpoint?.is_loaded ? "PRIMARY LOADED" : "PRIMARY UNVERIFIED"}</Badge>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className={`rounded-lg p-3 ${isLight ? "bg-[#F8FAFC]" : "bg-[#0B1120]"}`}><div className="text-[9px] uppercase text-slate-500">Active Primary</div><div className="mt-1 text-xs font-bold">MobileNetV3-Large</div></div>
                <div className={`rounded-lg p-3 ${isLight ? "bg-[#F8FAFC]" : "bg-[#0B1120]"}`}><div className="text-[9px] uppercase text-slate-500">Mean Confidence</div><div className="mt-1 font-mono text-xs font-bold text-sky-500">{avgConf}%</div></div>
                <div className={`rounded-lg p-3 ${isLight ? "bg-[#F8FAFC]" : "bg-[#0B1120]"}`}><div className="text-[9px] uppercase text-slate-500">Mean Model Latency</div><div className="mt-1 font-mono text-xs font-bold text-amber-500">{latency} ms</div></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-[9px] font-mono dark:border-[#263244]">
                <span className="text-slate-500">Latest prediction model version</span>
                <code className="text-sky-600 dark:text-sky-300">{(latestPrediction as any)?.model_version || "No prediction version recorded"}</code>
              </div>
              <p className="mt-2 text-[9px] text-slate-500">Latency is pure model forward-pass time; Grad-CAM, storage, and end-to-end time are separate.</p>
            </section>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Category Donut & Ranked Bars */}
            <div className={`p-4 rounded-xl border flex flex-col space-y-4 ${
              isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
            }`}>
              <div className={`font-mono text-[10px] uppercase font-bold tracking-wider ${
                isLight ? "text-[#64748B]" : "text-[#94A3B8]"
              }`}>
                Class Distribution (N = {totalClassCount})
              </div>

              <div className="flex items-center gap-6">
                <div className="relative h-24 w-24 flex-shrink-0 flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full" style={donutStyle} />
                  <span className="text-lg font-bold font-mono z-10">{totalClassCount}</span>
                </div>

                <div className="flex-1 space-y-2 font-mono text-xs">
                  {classDistEntries.map(([cls, count]) => {
                    const pct = totalClassCount > 0 ? Math.round((count / totalClassCount) * 100) : 0;
                    const colorMeta = CLASS_COLORS[cls] || { hex: "#64748b", text: "text-slate-400" };
                    return (
                      <div key={cls} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className={`font-bold ${colorMeta.text}`}>{cls.toUpperCase()}</span>
                          <span>{count} ({pct}%)</span>
                        </div>
                        <div className={`h-1.5 w-full rounded-full overflow-hidden ${isLight ? "bg-[#E2E8F0]" : "bg-[#0B1120]"}`}>
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: colorMeta.hex }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Domain Breakdown */}
            <div className={`p-4 rounded-xl border flex flex-col justify-between space-y-4 ${
              isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
            }`}>
              <div className={`font-mono text-[10px] uppercase font-bold tracking-wider ${
                isLight ? "text-[#64748B]" : "text-[#94A3B8]"
              }`}>
                Domain Monitoring · Tag Distribution (N = {totalDomainCount})
              </div>

              <div className="space-y-3 font-mono text-xs">
                <div className="flex justify-between items-center">
                  <span>🇧🇩 Bangladesh Domain:</span>
                  <span className="font-bold text-emerald-500">{bdCount}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>🌐 International Domain:</span>
                  <span className="font-bold text-blue-500">{intlCount}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>❓ Untagged / Unknown:</span>
                  <span className="font-bold text-slate-400">{unkCount}</span>
                </div>
              </div>

              <div className={`pt-3 border-t text-[10px] font-mono ${
                isLight ? "border-[#E2E8F0] text-[#64748B]" : "border-[#263244] text-[#94A3B8]"
              }`}>
                Tagged Ratio: {totalDomainCount > 0 ? Math.round((taggedCount / totalDomainCount) * 100) : 0}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <section className={`rounded-xl border p-4 ${isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"}`} aria-labelledby="admin-recent-activity-title">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="admin-recent-activity-title" className={`flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}><History className="h-4 w-4 text-sky-500" /> Recent Activity</h2>
                <span className="font-mono text-[9px] text-slate-500">Latest {recentActivity.length} of 10</span>
              </div>
              {recentActivity.length ? (
                <div className="space-y-2">
                  {recentActivity.map((item) => {
                    const path = getPathLabel(item);
                    const pathStyle = path === "FAST" ? "text-emerald-600 dark:text-emerald-300" : path === "UNCERTAIN" ? "text-amber-600 dark:text-amber-300" : "text-purple-600 dark:text-purple-300";
                    return (
                      <div key={item.id} className={`grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-lg border p-2.5 ${isLight ? "border-[#E2E8F0] bg-[#F8FAFC]" : "border-[#263244] bg-[#0B1120]"}`}>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold">{item.predicted_class}</div>
                          <div className="mt-0.5 truncate text-[9px] text-slate-500">{item.source || "API"} · {item.source_domain || "unknown domain"} · ID {String(item.id).slice(0, 10)}</div>
                        </div>
                        <div className="text-right font-mono text-[10px]">
                          <div className="font-bold">{((item.confidence ?? 0) * 100).toFixed(1)}%</div>
                          <div className={`${pathStyle} font-bold`}>{path}</div>
                        </div>
                        <div className="col-span-2 border-t border-slate-200/70 pt-1 text-[9px] text-slate-500 dark:border-[#263244]">
                          {item.created_at ? new Date(item.created_at).toLocaleString() : "Time unavailable"} · {item.inference_time_ms != null ? `${item.inference_time_ms.toFixed(1)} ms model inference` : "latency unavailable"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-[#263244]">No recent prediction history is available.</p>}
            </section>

            <section className={`rounded-xl border p-4 ${isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"}`} aria-labelledby="admin-system-events-title">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="admin-system-events-title" className={`flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}><Clock className="h-4 w-4 text-sky-500" /> System Events</h2>
                <span className="font-mono text-[9px] text-slate-500">Session-observed · latest {systemEvents.length}</span>
              </div>
              {systemEvents.length ? (
                <div className="space-y-2">
                  {systemEvents.map((event) => (
                    <div key={event.id} className={`flex items-start gap-2 rounded-lg border p-2.5 ${isLight ? "border-[#E2E8F0] bg-[#F8FAFC]" : "border-[#263244] bg-[#0B1120]"}`}>
                      <span className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${event.tone === "error" ? "bg-rose-500" : event.tone === "warning" ? "bg-amber-500" : "bg-sky-500"}`} />
                      <div className="min-w-0 flex-1">
                        <p className={`text-[10px] leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>{event.message}</p>
                        <time className="mt-1 block font-mono text-[9px] text-slate-500">{event.at}</time>
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-[#263244]">Waiting for the first health snapshot.</p>}
              <p className="mt-2 text-[9px] leading-relaxed text-slate-500">Events are observed by this page while it is open. The backend does not expose a historical restart or checkpoint activation event log.</p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
