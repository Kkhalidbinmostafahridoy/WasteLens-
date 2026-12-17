import React, { useEffect, useState } from "react";
import { getHistory } from "@/api/client";
import { PredictionHistoryItem } from "@/types/prediction";
import { Button } from "@/components/ui/Button";
import { useTheme } from "@/context/ThemeContext";
import { GraduationCap, AlertTriangle, ShieldAlert, CheckCircle2, XCircle, Database, HelpCircle } from "lucide-react";

export function ActiveLearningView() {
  const [uncertainSamples, setUncertainSamples] = useState<PredictionHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const { theme } = useTheme();
  const isLight = theme === "light";

  useEffect(() => {
    async function loadCandidates() {
      setIsLoading(true);
      setError(null);
      try {
        const historyData = await getHistory(100);
        if (Array.isArray(historyData)) {
          // Filter real uncertain / low confidence samples from database
          const candidates = historyData.filter(
            (item: PredictionHistoryItem) =>
              item.inference_path === "uncertain" ||
              item.predicted_class === "Uncertain" ||
              (item.confidence ?? 1) < 0.65
          );
          setUncertainSamples(candidates);
        }
      } catch (e: any) {
        setError(e.message || "Failed to query uncertain predictions from database.");
      } finally {
        setIsLoading(false);
      }
    }
    loadCandidates();
  }, []);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* ── HEADER ── */}
      <div className={`pb-4 border-b ${isLight ? "border-[#E2E8F0]" : "border-[#263244]"}`}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className={`text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5 mb-1 ${
              isLight ? "text-[#0284C7]" : "text-[#38BDF8]"
            }`}>
              // SYSTEM &mdash; HUMAN-IN-THE-LOOP TRIAGE
            </div>
            <h1 className={`text-xl sm:text-3xl font-display font-extrabold tracking-tight flex items-center gap-3 ${
              isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
            }`}>
              <GraduationCap className={`h-7 w-7 ${isLight ? "text-[#7C3AED]" : "text-[#8B5CF6]"}`} /> Active Learning &amp; Candidate Triage
            </h1>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${
              isLight 
                ? "bg-amber-50 border-amber-300 text-amber-800" 
                : "bg-amber-500/10 border-amber-500/30 text-amber-400"
            }`}>
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              RETRAINING QUEUE STATUS
            </span>
          </div>
        </div>
      </div>

      {/* ── UNCONNECTED BACKEND STATUS BANNER ── */}
      <div className={`p-4 rounded-xl border flex items-start gap-3.5 transition-colors ${
        isLight
          ? "bg-amber-50/80 border-amber-200 text-amber-900"
          : "bg-amber-500/10 border-amber-500/30 text-amber-200"
      }`}>
        <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
        <div className="space-y-1 font-mono text-xs">
          <div className="font-bold tracking-wider uppercase text-amber-600 dark:text-amber-400">
            Active Learning backend integration is not currently available.
          </div>
          <p className="text-[#64748B] dark:text-slate-300 leading-relaxed font-sans text-xs">
            Human-in-the-Loop review and automated checkpoint retraining are not integrated. The list below filters the latest 100 history records returned by the API, which may include PostgreSQL records or the in-memory fallback.
          </p>
        </div>
      </div>

      {/* ── CANDIDATE SAMPLES FROM REAL DATABASE ── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className={`font-display font-bold text-base flex items-center gap-2 ${
            isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
          }`}>
            <Database className="h-4 w-4 text-sky-500" /> Recent Low-Confidence Candidates ({uncertainSamples.length})
          </h3>
          <span className={`text-xs font-mono ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
            Threshold: Confidence &lt; 0.65
          </span>
        </div>

        {error && (
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-mono text-red-400">
            ⚠️ {error}
          </div>
        )}

        {isLoading ? (
          <div className={`p-12 text-center font-mono text-xs ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
            Querying the latest 100 prediction-history records...
          </div>
        ) : uncertainSamples.length === 0 ? (
          <div className={`p-12 rounded-xl border text-center font-mono text-xs space-y-2 ${
            isLight ? "bg-white border-[#E2E8F0] text-[#64748B]" : "bg-[#111827] border-[#263244] text-[#94A3B8]"
          }`}>
            <HelpCircle className="h-8 w-8 mx-auto opacity-50 text-sky-500" />
            <div className="font-bold">No candidate samples require human review.</div>
            <div>No low-confidence or uncertain predictions were found in the latest 100 history records. Older records were not checked.</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {uncertainSamples.map((sample) => (
              <div
                key={sample.id}
                className={`p-5 rounded-xl border space-y-4 transition-all ${
                  isLight
                    ? "bg-white border-[#E2E8F0] shadow-sm"
                    : "bg-[#111827] border-[#263244]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-amber-500">
                    ID: {String(sample.id).slice(0, 12)}...
                  </span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded border uppercase font-bold ${
                    isLight
                      ? "bg-amber-100 text-amber-800 border-amber-200"
                      : "bg-amber-500/20 text-amber-300 border-amber-500/30"
                  }`}>
                    Uncertain ({((sample.confidence ?? 0) * 100).toFixed(0)}%)
                  </span>
                </div>

                {sample.image_url && (
                  <div className="w-full aspect-video rounded-lg overflow-hidden bg-slate-900 border border-slate-800 relative">
                    <img src={sample.image_url} alt="Candidate" className="w-full h-full object-cover" />
                  </div>
                )}

                <div className="space-y-1 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className={isLight ? "text-[#64748B]" : "text-[#94A3B8]"}>Predicted Class:</span>
                    <span className="font-bold">{sample.predicted_class}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isLight ? "text-[#64748B]" : "text-[#94A3B8]"}>Domain:</span>
                    <span>{sample.source_domain || "unknown"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isLight ? "text-[#64748B]" : "text-[#94A3B8]"}>Inference Path:</span>
                    <span className="text-amber-500 font-bold">{sample.inference_path || "uncertain"}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                  <Button
                    disabled
                    variant="outline"
                    size="sm"
                    className="flex-1 font-mono text-[10px] opacity-60 cursor-not-allowed"
                  >
                    <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-500" /> Confirm Label
                  </Button>
                  <Button
                    disabled
                    variant="outline"
                    size="sm"
                    className="flex-1 font-mono text-[10px] opacity-60 cursor-not-allowed"
                  >
                    <XCircle className="h-3 w-3 mr-1 text-red-500" /> Re-assign Class
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
