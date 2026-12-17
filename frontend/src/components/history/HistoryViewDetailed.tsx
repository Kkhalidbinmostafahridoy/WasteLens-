import React, { useEffect, useState } from "react";
import { getHistory } from "@/api/client";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PredictionHistoryItem } from "@/types/prediction";
import { isCascadeItem, isFastItem, isUncertainItem } from "@/utils/predictionPath";
import { useTheme } from "@/context/ThemeContext";
import { Eye, X, RefreshCw, History, ShieldCheck, Zap, AlertTriangle } from "lucide-react";

const CLASS_COLORS: Record<string, string> = {
  Glass:     "#3ED6C8",
  Plastic:   "#4C9AFF",
  Paper:     "#F5C542",
  Cardboard: "#C98B4B",
  Metal:     "#A0A8B5",
  Uncertain: "#E5A835",
};

interface HistoryViewDetailedProps {
  refreshKey?: number;
  initialSearchQuery?: string;
}

export function HistoryViewDetailed({ refreshKey, initialSearchQuery = "" }: HistoryViewDetailedProps) {
  const [items, setItems] = useState<PredictionHistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [filterPath, setFilterPath] = useState<"all" | "fast" | "cascade" | "uncertain" | "high">("all");
  const [selectedItem, setSelectedItem] = useState<PredictionHistoryItem | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const { theme } = useTheme();
  const isLight = theme === "light";

  async function fetchHistoryData() {
    setIsRefreshing(true);
    try {
      const data = await getHistory(100);
      setItems((data as PredictionHistoryItem[]) || []);
      setError(null);
    } finally {
      setIsRefreshing(false);
    }
  }

  useEffect(() => {
    fetchHistoryData();
  }, [refreshKey]);

  useEffect(() => {
    setSearchQuery(initialSearchQuery);
  }, [initialSearchQuery]);

  // Filter items
  const filteredItems = items.filter((item) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      (item.predicted_class || "").toLowerCase().includes(q) ||
      (item.id || "").toLowerCase().includes(q) ||
      (item.source_domain || "").toLowerCase().includes(q) ||
      (item.source || "").toLowerCase().includes(q);

    const pct = (item.confidence ?? 0) * 100;

    if (filterPath === "fast") return matchesSearch && isFastItem(item);
    if (filterPath === "cascade") return matchesSearch && isCascadeItem(item);
    if (filterPath === "uncertain") return matchesSearch && isUncertainItem(item);
    if (filterPath === "high") return matchesSearch && pct >= 90 && !isUncertainItem(item);

    return matchesSearch;
  });

  // Group identical consecutive rows (Burst Grouping)
  const groupedItems: { items: PredictionHistoryItem[]; count: number }[] = [];
  let currentGroup: PredictionHistoryItem[] = [];

  filteredItems.forEach((item) => {
    if (currentGroup.length === 0) {
      currentGroup.push(item);
    } else {
      const prev = currentGroup[0];
      const isSameClass = prev.predicted_class === item.predicted_class;
      const isSameConf = ((prev.confidence ?? 0) * 100).toFixed(1) === ((item.confidence ?? 0) * 100).toFixed(1);
      
      if (isSameClass && isSameConf) {
        currentGroup.push(item);
      } else {
        groupedItems.push({ items: currentGroup, count: currentGroup.length });
        currentGroup = [item];
      }
    }
  });
  if (currentGroup.length > 0) {
    groupedItems.push({ items: currentGroup, count: currentGroup.length });
  }

  // Summary Metrics
  const totalCount = items.length;
  const fastCount = items.filter(isFastItem).length;
  const cascadeCount = items.filter(isCascadeItem).length;
  const uncertainCount = items.filter(isUncertainItem).length;
  const fastPct = (totalCount ? (fastCount / totalCount) * 100 : 0).toFixed(1);
  const avgConf = (totalCount ? (items.reduce((acc, i) => acc + (i.confidence ?? 0), 0) / totalCount) * 100 : 0).toFixed(1);
  const highCertaintyCount = items.filter((i) => (i.confidence ?? 0) * 100 >= 90 && !isUncertainItem(i)).length;
  const highCertaintyPct = (totalCount ? (highCertaintyCount / totalCount) * 100 : 0).toFixed(1);

  return (
    <div className="space-y-4">
      <p className={`text-[10px] font-mono ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
        Summary uses the latest {items.length} records loaded (API limit 100); Admin Overview reports the full audit-eligible total.
      </p>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className={`p-4 rounded-xl border flex flex-col gap-2 transition-colors ${
          isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
        }`}>
          <div className={`text-[10px] font-mono font-bold uppercase tracking-widest flex items-center gap-1.5 ${
            isLight ? "text-[#64748B]" : "text-[#94A3B8]"
          }`}>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]" />
            Latest Scans Loaded
          </div>
          <div className={`text-xl font-bold font-mono tabular-nums leading-none ${
            isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
          }`}>
            {items.length.toLocaleString()}
          </div>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-2 transition-colors ${
          isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
        }`}>
          <div className={`text-[10px] font-mono font-bold uppercase tracking-widest ${
            isLight ? "text-[#64748B]" : "text-[#94A3B8]"
          }`}>
            Fast Path Rate
          </div>
          <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums leading-none">
            {fastPct}%
          </div>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-2 transition-colors ${
          isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
        }`}>
          <div className={`text-[10px] font-mono font-bold uppercase tracking-widest ${
            isLight ? "text-[#64748B]" : "text-[#94A3B8]"
          }`}>
            Avg Confidence
          </div>
          <div className="text-xl font-bold font-mono text-purple-600 dark:text-purple-400 tabular-nums leading-none">
            {avgConf}%
          </div>
        </div>

        <div className={`p-4 rounded-xl border flex flex-col gap-2 transition-colors ${
          isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
        }`}>
          <div className={`text-[10px] font-mono font-bold uppercase tracking-widest ${
            isLight ? "text-[#64748B]" : "text-[#94A3B8]"
          }`}>
            High Certainty
          </div>
          <div className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums leading-none">
            {highCertaintyPct}%
          </div>
        </div>
      </div>

      {/* Audit Ledger Container */}
      <div className={`border rounded-xl overflow-hidden shadow-sm flex flex-col relative transition-colors ${
        isLight ? "bg-white border-[#E2E8F0]" : "bg-[#111827] border-[#263244]"
      }`}>
        {/* Filter Bar */}
        <div className={`p-3 border-b flex flex-col sm:flex-row items-center justify-between gap-4 ${
          isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#172033] border-[#263244]"
        }`}>
          {/* Search Input */}
          <div className={`flex items-center gap-2 border rounded px-3 py-1.5 w-full sm:w-80 shadow-inner ${
            isLight ? "bg-white border-[#E2E8F0] text-[#0F172A]" : "bg-[#0B1120] border-[#263244] text-[#F8FAFC]"
          }`}>
            <span className="font-mono text-sky-500 text-sm font-bold">&gt;</span>
            <input
              type="text"
              placeholder="filter by class, domain, id..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-xs font-mono w-full"
            />
            {isRefreshing && <RefreshCw className="h-3 w-3 text-sky-500 animate-spin" />}
          </div>

          {/* Segmented Control */}
          <div className={`flex p-1 rounded-lg border self-stretch sm:self-auto overflow-x-auto ${
            isLight ? "bg-white border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
          }`}>
            <button
              onClick={() => setFilterPath("all")}
              className={`px-3 py-1 text-[10px] font-mono rounded transition-colors whitespace-nowrap ${
                filterPath === "all" ? "bg-sky-500/10 text-sky-500 font-bold" : isLight ? "text-[#64748B]" : "text-[#94A3B8]"
              }`}
            >
              ALL ({items.length})
            </button>
            <button
              onClick={() => setFilterPath("fast")}
              className={`px-3 py-1 text-[10px] font-mono rounded transition-colors whitespace-nowrap ${
                filterPath === "fast" ? "bg-emerald-500/10 text-emerald-500 font-bold" : isLight ? "text-[#64748B]" : "text-[#94A3B8]"
              }`}
            >
              FAST ({fastCount})
            </button>
            <button
              onClick={() => setFilterPath("cascade")}
              className={`px-3 py-1 text-[10px] font-mono rounded transition-colors whitespace-nowrap ${
                filterPath === "cascade" ? "bg-purple-500/10 text-purple-500 font-bold" : isLight ? "text-[#64748B]" : "text-[#94A3B8]"
              }`}
            >
              CASCADE ({cascadeCount})
            </button>
            <button
              onClick={() => setFilterPath("uncertain")}
              className={`px-3 py-1 text-[10px] font-mono rounded transition-colors whitespace-nowrap ${
                filterPath === "uncertain" ? "bg-amber-500/10 text-amber-500 font-bold" : isLight ? "text-[#64748B]" : "text-[#94A3B8]"
              }`}
            >
              UNCERTAIN ({uncertainCount})
            </button>
          </div>
        </div>

        {error && (
          <div className="px-4 py-2 bg-red-500/10 border-b border-red-500/20 text-xs font-mono text-red-400 flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5" /> {error}
          </div>
        )}

        {/* Scrollable Table Area */}
        <div className="overflow-y-auto max-h-[550px]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className={`sticky top-0 z-10 border-b ${
              isLight ? "bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]" : "bg-[#0B1120] border-[#263244] text-[#94A3B8]"
            }`}>
              <tr>
                <th className="py-2.5 px-3 font-mono text-[10px] font-normal w-12 text-center">#</th>
                <th className="py-2.5 px-4 font-mono text-[10px] font-normal w-24">TIME</th>
                <th className="py-2.5 px-4 font-mono text-[10px] font-normal">CLASS</th>
                <th className="py-2.5 px-4 font-mono text-[10px] font-normal w-40">CONFIDENCE</th>
                <th className="py-2.5 px-4 font-mono text-[10px] font-normal">PATH</th>
                <th className="py-2.5 px-4 font-mono text-[10px] font-normal">DOMAIN</th>
                <th className="py-2.5 px-4 font-mono text-[10px] font-normal">SOURCE</th>
              </tr>
            </thead>
            <tbody className={isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"}>
              {groupedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`py-12 text-center font-mono text-xs ${
                    isLight ? "text-[#64748B]" : "text-[#94A3B8]"
                  }`}>
                    No prediction history available.
                  </td>
                </tr>
              ) : (
                groupedItems.map((group, gIdx) => {
                  const item = group.items[0];
                  const originalIdx = items.findIndex(i => i.id === item.id) || gIdx;
                  const serialNo = items.length > 0 ? items.length - originalIdx : gIdx + 1;

                  const pct = Math.round((item.confidence ?? 0) * 100);
                  const rawPct = ((item.confidence ?? 0) * 100).toFixed(1);
                  const dotColor = CLASS_COLORS[item.predicted_class] || "#94a3b8";

                  const isUncertain = pct < 60;
                  const isVerify = pct >= 60 && pct < 90;
                  const isHigh = pct >= 90;

                  const timeFormatted = item.created_at
                    ? new Date(item.created_at).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })
                    : "00:00:00";

                  return (
                    <tr
                      key={item.id || gIdx}
                      onClick={() => setSelectedItem(item)}
                      className={`
                        cursor-pointer transition-colors border-b ${isLight ? "border-[#E2E8F0] hover:bg-[#F1F5F9]" : "border-[#263244]/60 hover:bg-[#172033]"}
                      `}
                      style={{ height: 44 }}
                    >
                      <td className={`py-2 px-3 font-mono text-[10px] text-center tabular-nums ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                        {serialNo}
                      </td>
                      
                      <td className={`py-2 px-4 font-mono text-[11px] tabular-nums whitespace-nowrap ${isLight ? "text-[#334155]" : "text-[#CBD5E1]"}`}>
                        {timeFormatted}
                      </td>

                      <td className="py-2 px-4 font-sans font-medium">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: dotColor }} />
                          {item.predicted_class}
                          {group.count > 1 && (
                            <span className={`ml-1 px-1.5 py-0.5 rounded text-[9px] font-mono border ${
                              isLight ? "bg-[#F1F5F9] border-[#E2E8F0] text-[#64748B]" : "bg-[#172033] border-[#263244] text-[#94A3B8]"
                            }`}>
                              ×{group.count}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2 px-4">
                        <div className="flex items-center gap-2 w-32">
                          <span className="font-mono text-[11px] font-bold tabular-nums w-12 text-right">
                            {rawPct}%
                          </span>
                          <div className={`h-1.5 w-16 rounded-full overflow-hidden ${isLight ? "bg-[#E2E8F0]" : "bg-[#263244]"}`}>
                            <div
                              className={`h-full rounded-full ${isHigh ? "bg-emerald-500" : isVerify ? "bg-amber-500" : "bg-red-500"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-2 px-4">
                        {isCascadeItem(item) ? (
                          <span className="inline-flex items-center text-[10px] font-mono font-bold text-purple-600 dark:text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded border border-purple-500/30">
                            VERIFY
                          </span>
                        ) : isUncertainItem(item) ? (
                          <span className="inline-flex items-center text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30">
                            UNCERTAIN
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/30">
                            FAST
                          </span>
                        )}
                      </td>

                      <td className="py-2 px-4 font-mono text-[10px]">
                        {item.source_domain || "unknown"}
                      </td>

                      <td className="py-2 px-4">
                        <span className={`font-mono text-[9px] border px-1.5 py-0.5 rounded uppercase ${
                          isLight ? "bg-[#F1F5F9] border-[#E2E8F0] text-[#64748B]" : "bg-[#172033] border-[#263244] text-[#94A3B8]"
                        }`}>
                          {item.source || "API"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className={`px-4 py-2 border-t flex items-center justify-between text-xs ${
          isLight ? "bg-[#F8FAFC] border-[#E2E8F0]" : "bg-[#0B1120] border-[#263244]"
        }`}>
          <div className={`font-mono text-[10px] uppercase tracking-widest ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
            Showing latest {items.length} records · API limit 100
          </div>
        </div>
      </div>

      {/* Drawer */}
      {selectedItem && (
        <>
          <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedItem(null)} />
          <div className={`fixed top-0 right-0 h-full z-50 w-full max-w-sm border-l shadow-2xl flex flex-col ${
            isLight ? "bg-white border-[#E2E8F0] text-[#0F172A]" : "bg-[#0B1120] border-[#263244] text-[#F8FAFC]"
          }`}>
            <div className={`flex items-center justify-between px-5 py-4 border-b ${isLight ? "border-[#E2E8F0]" : "border-[#263244]"}`}>
              <span className="font-mono text-xs font-bold uppercase">// AUDIT RECORD DETAILS</span>
              <button onClick={() => setSelectedItem(null)} className="p-1 rounded text-slate-400 hover:text-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 font-mono text-xs">
              {selectedItem.image_url && (
                <div className="w-full aspect-square rounded-lg overflow-hidden border border-slate-800 bg-slate-900">
                  <img src={selectedItem.image_url} alt="Scan" className="w-full h-full object-cover" />
                </div>
              )}
              <div className="space-y-2">
                <div className="flex justify-between"><span>Class:</span><span className="font-bold text-sky-500">{selectedItem.predicted_class}</span></div>
                <div className="flex justify-between"><span>Confidence:</span><span className="font-bold">{((selectedItem.confidence ?? 0) * 100).toFixed(1)}%</span></div>
                <div className="flex justify-between"><span>Path:</span><span className="font-bold">{selectedItem.inference_path || "fast"}</span></div>
                <div className="flex justify-between"><span>Domain:</span><span>{selectedItem.source_domain || "unknown"}</span></div>
                <div className="flex justify-between"><span>Inference Time:</span><span>{selectedItem.inference_time_ms ? `${selectedItem.inference_time_ms} ms` : "—"}</span></div>
                <div className="flex justify-between"><span>Timestamp:</span><span>{new Date(selectedItem.created_at).toLocaleString()}</span></div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
