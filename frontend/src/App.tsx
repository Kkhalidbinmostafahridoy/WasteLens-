import React, { useState, useEffect } from "react";
import { classifyImage, checkHealth, restoreAdminSession, validateAdminSession } from "./api/client";
import { loadAppSettings } from "./config/appSettings";
import { AppLayout } from "./components/layout/AppLayout";
import { OverviewView } from "./components/views/OverviewView";
import { ImageUploadZone } from "./components/camera/ImageUploadZone";
import { PredictionCard } from "./components/prediction/PredictionCard";
import { RecyclingGuidance } from "./components/prediction/RecyclingGuidance";
import { HistoryViewDetailed } from "./components/history/HistoryViewDetailed";
import { AdminOperationsView } from "./components/admin/AdminOperationsView";
import { ModelRegistryModal } from "./components/admin/ModelRegistryModal";
import { ActiveLearningView } from "./components/views/ActiveLearningView";
import { MonitoringView } from "./components/views/MonitoringView";
import { SettingsView } from "./components/views/SettingsView";
import { HelpView } from "./components/views/HelpView";
import { WasteOrbit } from "./components/home/WasteOrbit";
import { NormalisedPredictionResult, PredictionHistoryItem } from "./types/prediction";
import { ScanNotification } from "./types/notifications";
import { getPathLabel } from "./utils/predictionPath";
import { Sparkles, History as HistoryIcon, BarChart3, Cpu, Clock, Recycle } from "lucide-react";

const ADMIN_TABS = new Set([
  "admin-overview",
  "monitoring",
  "model-registry",
  "active-learning",
]);

export default function App() {
  const [introPhase, setIntroPhase] = useState<"entering" | "exiting" | "done">("entering");
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [sourceDomain, setSourceDomain] = useState<string>("unknown");
  const [result, setResult] = useState<NormalisedPredictionResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [isAdmin, setIsAdmin] = useState<boolean>(() => restoreAdminSession());
  const [isOperational, setIsOperational] = useState<boolean>(true);
  const [consent, setConsent] = useState<boolean>(false);
  const [historySearch, setHistorySearch] = useState("");
  const [maxFileSizeMb, setMaxFileSizeMb] = useState(() => loadAppSettings().maxFileSize);
  const [enableGradCam, setEnableGradCam] = useState(() => loadAppSettings().enableGradCam);
  const [recentScans, setRecentScans] = useState<PredictionHistoryItem[]>([]);
  const [scanNotifications, setScanNotifications] = useState<ScanNotification[]>(() => {
    try {
      const stored = window.localStorage.getItem("wastelens-scan-notifications");
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setIntroPhase("exiting"), 7400);
    const finishTimer = window.setTimeout(() => setIntroPhase("done"), 9000);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(finishTimer);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("wastelens-scan-notifications", JSON.stringify(scanNotifications.slice(0, 20)));
    } catch {
      // In-app notifications still work for this session if browser storage is unavailable.
    }
  }, [scanNotifications]);

  useEffect(() => {
    checkHealth()
      .then((data) => {
        setIsOperational(Boolean(data?.status === "healthy" || data?.status === "degraded"));
      })
      .catch(() => {
        setIsOperational(false);
      });
  }, []);

  useEffect(() => {
    validateAdminSession().then(setIsAdmin);
  }, []);

  useEffect(() => {
    function applySettings() {
      const settings = loadAppSettings();
      setMaxFileSizeMb(settings.maxFileSize);
      setEnableGradCam(settings.enableGradCam);
    }
    window.addEventListener("ecovision-settings-changed", applySettings);
    return () => window.removeEventListener("ecovision-settings-changed", applySettings);
  }, []);

  useEffect(() => {
    if (!isAdmin && ADMIN_TABS.has(activeTab)) {
      setActiveTab("overview");
    }
  }, [isAdmin, activeTab]);

  async function handleImageSelected(file: File, source = "FILE_UPLOAD") {
    setImagePreviewUrl(URL.createObjectURL(file));
    setResult(null);
    setError(null);
    setIsLoading(true);
    try {
      const response = await classifyImage(file, sourceDomain, source, consent, enableGradCam);
      const prediction = response as NormalisedPredictionResult;
      setResult(prediction);
      const scannedAt = new Date().toISOString();
      setRecentScans([{
        id: `live-${Date.now()}`,
        created_at: scannedAt,
        predicted_class: prediction.predicted_class,
        confidence: prediction.confidence,
        cascade_triggered: Boolean(prediction.cascade_triggered),
        models_used: prediction.models_used,
        source_domain: sourceDomain,
        source: source as PredictionHistoryItem["source"],
        inference_time_ms: prediction.inference_time_ms,
        inference_path: prediction.inference_path,
        all_class_probabilities: prediction.all_class_probabilities,
      }]);
      const inferencePath: ScanNotification["inferencePath"] =
        prediction.predicted_class === "Uncertain" || prediction.confidence < 0.65
          ? "uncertain"
          : prediction.inference_path === "verification" || prediction.cascade_triggered
            ? "verification"
            : "fast";
      const notification: ScanNotification = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        predictedClass: prediction.predicted_class,
        confidence: prediction.confidence,
        inferencePath,
        createdAt: scannedAt,
        source,
        read: false,
      };
      setScanNotifications((previous) => [notification, ...previous].slice(0, 20));
      setRefreshKey((k) => k + 1);
    } catch (e: any) {
      setError(e.message || "Failed to analyze image");
    } finally {
      setIsLoading(false);
    }
  }

  function handleSearch(query: string) {
    setHistorySearch(query);
    setActiveTab("history");
  }

  return (
    <>
    {introPhase !== "done" && <div className={`fixed inset-0 z-[100] flex min-h-screen items-center justify-center overflow-hidden bg-[#07111f] text-white ${introPhase === "exiting" ? "wastelens-intro-exit" : ""}`} aria-hidden="true">
      <div className="absolute inset-0 wastelens-intro-glow" />
      <div className="absolute inset-0 opacity-[0.12] wastelens-intro-grid" />
      <WasteOrbit />
      <div className={`relative z-10 flex flex-col items-center px-6 text-center ${introPhase === "exiting" ? "wastelens-intro-content-exit" : ""}`}>
        <div className="wastelens-logo-icon relative z-10 mb-7 flex h-20 w-20 items-center justify-center rounded-[1.7rem] border border-emerald-300/25 bg-emerald-400/10 shadow-[0_0_70px_rgba(16,185,129,0.22)]">
          <Recycle className="h-10 w-10 text-emerald-300" strokeWidth={1.8} />
        </div>
        <h1 className="wastelens-logo-title relative z-10 bg-gradient-to-r from-white via-emerald-100 to-teal-300 bg-clip-text text-5xl font-black tracking-[-0.055em] text-transparent sm:text-7xl">
          WasteLens
        </h1>
        <div className="wastelens-logo-byline relative z-10 mt-5 flex items-center gap-3 text-sm font-medium tracking-[0.18em] text-slate-300 sm:text-base">
          <span className="h-px w-8 bg-emerald-400/60" />
          <span>made by <span className="font-bold text-emerald-300">Hridoy</span></span>
          <span className="h-px w-8 bg-emerald-400/60" />
        </div>
        <Sparkles className="mt-8 h-4 w-4 text-emerald-300/80 wastelens-intro-sparkle" />
      </div>
      <div className="absolute bottom-10 h-[2px] w-40 overflow-hidden rounded-full bg-white/10">
        <div className="h-full origin-left rounded-full bg-gradient-to-r from-emerald-400 to-cyan-300 wastelens-intro-progress" />
      </div>
    </div>}
    {introPhase === "done" && <div className="min-h-screen wastelens-main-reveal">
    <AppLayout
      currentTab={activeTab}
      onSelectTab={setActiveTab}
      isOperational={isOperational}
      isAdmin={isAdmin}
      onAdminChange={setIsAdmin}
      onSearch={handleSearch}
      scanNotifications={scanNotifications}
      onNotificationsRead={() => setScanNotifications((items) => items.map((item) => ({ ...item, read: true })))}
      onClearNotifications={() => setScanNotifications([])}
    >
      {activeTab === "overview" && (
        <OverviewView
          onStartPredict={() => setActiveTab("predict")}
          onExploreAnalytics={() => setActiveTab("analytics")}
        />
      )}

      {activeTab === "predict" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800/80">
            <div>
              <h1 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-3">
                <Sparkles className="h-7 w-7 text-emerald-600 dark:text-eco-400" />
                AI Waste Scanner
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 font-medium">
                Upload or capture a waste sample image to run the confidence-gated cascade inference pipeline.
              </p>
            </div>
            <span className="text-xs px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-mono font-semibold self-start sm:self-auto">
              Model: Active Inference Configuration
            </span>
          </div>

          <ImageUploadZone
            onImageSelected={handleImageSelected}
            sourceDomain={sourceDomain}
            onSourceDomainChange={setSourceDomain}
            isLoading={isLoading}
            imagePreviewUrl={imagePreviewUrl}
            consent={consent}
            onConsentChange={setConsent}
            maxFileSizeMb={maxFileSizeMb}
            activePrediction={result ? {
              predicted_class: result.predicted_class,
              confidence: result.confidence,
              inference_path: (result as any).inference_path ?? ((result as any).cascade_triggered ? "verification" : "fast"),
              models_used: (result as any).models_used ?? [],
            } : null}
            apiError={error}
          />

          {isLoading && (
            <div className="p-5 rounded-xl border border-emerald-500/30 dark:border-eco-500/30 bg-emerald-50/50 dark:bg-eco-950/20 space-y-2.5 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                </div>
                <span className="text-xs sm:text-sm font-mono font-bold text-emerald-700 dark:text-eco-400">
                  EXECUTING CONFIDENCE-GATED CASCADE PIPELINE…
                </span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 font-mono pl-6">
                Step 1: MobileNetV3-Large → Step 2: 90% Threshold Check → Step 3: Verification Ensemble (DenseNet121+ResNet50) if required
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl border border-red-500/40 bg-red-50 dark:bg-red-950/20 text-xs sm:text-sm font-mono text-red-600 dark:text-red-400 flex items-center gap-2.5">
              <span className="text-base">⚠️</span> {error}
            </div>
          )}

          {/* Fixed-height recent scans strip: stays in place as history refreshes. */}
          <div className="mt-4 flex h-[56px] min-h-[56px] w-full items-center gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white px-3 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:gap-4 sm:px-4">
            <div className="flex h-full shrink-0 items-center gap-2 border-r border-slate-200 pr-3 dark:border-slate-700 sm:pr-4">
              <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
              <span className="font-mono text-[10px] font-extrabold tracking-wider text-slate-700 dark:text-slate-100 sm:text-xs">RECENT SCANS //</span>
            </div>
            <div className="h-full min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {recentScans.length > 0 ? (
                <div className="flex h-full w-max items-center gap-2 pr-1 sm:gap-3">
                  {recentScans.slice(0, 3).map((s) => {
                    const pathLabel = getPathLabel(s);
                    const pathColor = pathLabel === "FAST"
                      ? "text-emerald-800 dark:text-emerald-300"
                      : pathLabel === "VERIFY"
                        ? "text-amber-800 dark:text-amber-200"
                        : "text-orange-800 dark:text-orange-200";
                    return (
                      <div key={s.id} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800/80 sm:gap-2.5 sm:px-3">
                        <span className="font-bold text-sky-800 dark:text-sky-200">{s.predicted_class}</span>
                        <span className="rounded-md bg-sky-100 px-1.5 py-0.5 font-extrabold tabular-nums text-sky-900 dark:bg-sky-400/15 dark:text-sky-200">{((s.confidence ?? 0) * 100).toFixed(0)}%</span>
                        <span className="text-slate-400 dark:text-slate-500">/</span>
                        <span className={`rounded-md border px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide ${pathColor} ${pathLabel === "FAST" ? "border-emerald-500/25 bg-emerald-500/10" : pathLabel === "VERIFY" ? "border-amber-500/25 bg-amber-500/10" : "border-orange-500/25 bg-orange-500/10"}`}>
                          {pathLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex h-full items-center font-mono text-[11px] text-slate-500 dark:text-slate-300">
                  Recent scan summaries will appear here
                </div>
              )}
            </div>
          </div>

          {/* STATE A: EMPTY SPOTLIGHT PLACEHOLDER */}
          {!result && !isLoading && (
             <div className="opacity-60 transition-opacity duration-700">
                 <div className="border-2 border-slate-300 dark:border-slate-800 border-dashed h-[280px] rounded-xl flex flex-col items-center justify-center gap-3 font-mono text-xs text-slate-500 bg-slate-50/50 dark:bg-slate-900/40">
                     <Sparkles className="w-8 h-8 text-emerald-600/60 dark:text-slate-600" />
                     <span className="font-bold tracking-widest text-slate-700 dark:text-slate-400">[ VERDICT STAGE PLACEHOLDER ]</span>
                     <div className="text-xs text-slate-500 dark:text-slate-500 max-w-[320px] text-center mt-1 leading-relaxed">
                        Upload or capture an image to trigger the evaluation pipeline. The active result will be spotlighted here.
                     </div>
                 </div>
             </div>
          )}

          {/* STATE B: PREDICTION VERDICT & EVIDENCE */}
          {result && !isLoading && (
            <div className="space-y-6 animate-in fade-in zoom-in-95 duration-500 fill-mode-both">
              <PredictionCard 
                result={result} 
                imagePreviewUrl={imagePreviewUrl} 
                enableGradCam={enableGradCam} 
              />
              <RecyclingGuidance
                recommendation={result.recommendation}
                predictedClass={result.predicted_class}
              />
            </div>
          )}

          {/* History Detailed component */}
          <HistoryViewDetailed refreshKey={refreshKey} />
        </div>
      )}

      {activeTab === "history" && (
        <div className="space-y-6">
          <div className="pb-4 border-b border-slate-200 dark:border-slate-800/80">
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-3">
              <HistoryIcon className="h-7 w-7 text-emerald-600 dark:text-eco-400" />
              Prediction Audit History
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 font-medium">
              Historical record of waste predictions persisted via PostgreSQL (wastelens).
            </p>
          </div>
          <HistoryViewDetailed refreshKey={refreshKey} initialSearchQuery={historySearch} />
        </div>
      )}

      {activeTab === "analytics" && (
        <div className="space-y-6">
          <div className="pb-4 border-b border-slate-200 dark:border-slate-800/80">
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-3">
              <BarChart3 className="h-7 w-7 text-emerald-600 dark:text-eco-400" />
              Telemetry &amp; Performance Analytics
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 font-medium">
              Aggregated insights across five-class predictions, latency breakdowns, and source domain distribution.
            </p>
          </div>
          <AdminOperationsView readOnly />
        </div>
      )}

      {activeTab === "admin-overview" && <AdminOperationsView />}
      {activeTab === "monitoring" && <MonitoringView />}

      {activeTab === "model-registry" && (
        <div className="space-y-6">
          <div className="pb-4 border-b border-slate-200 dark:border-slate-800/80">
            <h1 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-3">
              <Cpu className="h-7 w-7 text-purple-600 dark:text-purple-400" />
              Model Registry Management
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 font-medium">
              Production checkpoint inventory &amp; architecture deployment status.
            </p>
          </div>
          <ModelRegistryModal />
        </div>
      )}

      {activeTab === "active-learning" && <ActiveLearningView />}
      {activeTab === "settings" && <SettingsView />}
      {activeTab === "help" && <HelpView />}
    </AppLayout>
    </div>}
    </>
  );
}
