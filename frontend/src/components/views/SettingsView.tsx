import React, { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Settings, Sun, Moon, Monitor, Check, RefreshCw } from "lucide-react";
import { checkHealth } from "@/api/client";
import { DEFAULT_APP_SETTINGS, loadAppSettings, saveAppSettings } from "@/config/appSettings";
import { useTheme } from "@/context/ThemeContext";

export function SettingsView() {
  const initial = loadAppSettings();
  const [savedConfig, setSavedConfig] = useState(initial);
  const [apiUrl, setApiUrl] = useState(initial.apiUrl);
  const [confidenceThreshold, setConfidenceThreshold] = useState(initial.confidenceThreshold);
  const [maxFileSize, setMaxFileSize] = useState(initial.maxFileSize);
  const [enableGradCam, setEnableGradCam] = useState(initial.enableGradCam);
  const [enableNotifications, setEnableNotifications] = useState(initial.enableNotifications);
  
  const [saved, setSaved] = useState(false);
  const [activeSection, setActiveSection] = useState<"appearance" | "api" | "inference" | "display">("appearance");
  const [connectionStatus, setConnectionStatus] = useState<"unknown" | "probing" | "ok" | "fail">("unknown");
  const [pongTime, setPongTime] = useState(0);

  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";

  const isDirty = 
    apiUrl !== savedConfig.apiUrl ||
    confidenceThreshold !== savedConfig.confidenceThreshold ||
    maxFileSize !== savedConfig.maxFileSize ||
    enableGradCam !== savedConfig.enableGradCam ||
    enableNotifications !== savedConfig.enableNotifications;

  function persist(next = {
    apiUrl,
    confidenceThreshold,
    maxFileSize,
    enableGradCam,
    enableNotifications,
  }) {
    saveAppSettings(next);
    setSavedConfig(next);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    persist();
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  async function handleTestConnection() {
    setConnectionStatus("probing");
    saveAppSettings({ apiUrl, confidenceThreshold, maxFileSize, enableGradCam, enableNotifications });
    const start = performance.now();
    try {
      await checkHealth();
      const end = performance.now();
      setPongTime(Math.round(end - start));
      setConnectionStatus("ok");
    } catch {
      setConnectionStatus("fail");
    }
  }

  const sections = [
    { id: "appearance" as const, label: "Appearance" },
    { id: "api" as const, label: "API Connection" },
    { id: "inference" as const, label: "Inference Settings" },
    { id: "display" as const, label: "Display & Features" },
  ];

  return (
    <div className="max-w-[720px] mx-auto pb-12 space-y-6">
      {/* ── HEADER ── */}
      <div className={`pb-4 border-b ${isLight ? "border-[#E2E8F0]" : "border-[#263244]"}`}>
        <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-1 ${
          isLight ? "text-[#0284C7]" : "text-[#38BDF8]"
        }`}>
          // SYSTEM &mdash; PLATFORM CONFIGURATION
        </div>
        <h1 className={`text-2xl font-display font-extrabold tracking-tight flex items-center gap-2 ${
          isLight ? "text-[#0F172A]" : "text-[#F8FAFC]"
        }`}>
          <Settings className="h-6 w-6 text-sky-500" /> Settings &amp; Preferences
        </h1>
      </div>

      {/* ── SEGMENTED NAV ── */}
      <div className={`flex p-1 rounded-xl border ${
        isLight ? "bg-[#F1F5F9] border-[#E2E8F0]" : "bg-[#111827] border-[#263244]"
      }`}>
        {sections.map(s => (
          <button 
            key={s.id}
            type="button"
            onClick={() => setActiveSection(s.id)}
            className={`flex-1 text-center py-2 px-3 text-xs font-mono rounded-lg tracking-wider transition-all ${
              activeSection === s.id 
                ? isLight
                  ? "bg-white text-[#0F172A] font-bold shadow-sm"
                  : "bg-[#172033] text-[#F8FAFC] font-bold border border-[#263244]"
                : isLight
                  ? "text-[#64748B] hover:text-[#0F172A]"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* ── APPEARANCE SECTION ── */}
        {activeSection === "appearance" && (
          <div className={`p-6 rounded-xl border space-y-6 animate-in fade-in duration-200 ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div>
              <h3 className="font-bold text-sm">Theme Selection</h3>
              <p className={`text-xs mt-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                Choose your preferred visual theme contrast system across all pages.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {/* Dark Theme Button */}
              <button
                type="button"
                onClick={() => { if (theme !== "dark") toggleTheme(); }}
                className={`p-4 rounded-xl border text-left flex flex-col justify-between h-28 transition-all ${
                  theme === "dark"
                    ? "bg-[#0B1120] border-[#38BDF8] ring-2 ring-[#38BDF8]/30 text-[#F8FAFC]"
                    : "bg-[#0B1120]/60 border-[#263244] text-[#94A3B8] hover:border-[#38BDF8]/50"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Moon className="h-5 w-5 text-[#38BDF8]" />
                  {theme === "dark" && <Check className="h-4 w-4 text-[#38BDF8]" />}
                </div>
                <div>
                  <div className="font-bold text-xs">🌙 Dark Theme</div>
                  <div className="text-[10px] opacity-75">Research AI / High Contrast</div>
                </div>
              </button>

              {/* Light Theme Button */}
              <button
                type="button"
                onClick={() => { if (theme !== "light") toggleTheme(); }}
                className={`p-4 rounded-xl border text-left flex flex-col justify-between h-28 transition-all ${
                  theme === "light"
                    ? "bg-[#F8FAFC] border-[#0284C7] ring-2 ring-[#0284C7]/30 text-[#0F172A]"
                    : "bg-[#F8FAFC]/60 border-[#E2E8F0] text-[#64748B] hover:border-[#0284C7]/50"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Sun className="h-5 w-5 text-[#0284C7]" />
                  {theme === "light" && <Check className="h-4 w-4 text-[#0284C7]" />}
                </div>
                <div>
                  <div className="font-bold text-xs">☀️ Light Theme</div>
                  <div className="text-[10px] opacity-75">Scientific Minimal / High Contrast</div>
                </div>
              </button>

              {/* System Option */}
              <button
                type="button"
                onClick={() => toggleTheme()}
                className={`p-4 rounded-xl border text-left flex flex-col justify-between h-28 transition-all col-span-2 sm:col-span-1 ${
                  isLight
                    ? "bg-slate-100 border-slate-200 text-slate-700"
                    : "bg-slate-900 border-slate-800 text-slate-400"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Monitor className="h-5 w-5 text-purple-500" />
                </div>
                <div>
                  <div className="font-bold text-xs">💻 Toggle Contrast</div>
                  <div className="text-[10px] opacity-75">Instantaneous Mode Switch</div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ── API CONNECTION SECTION ── */}
        {activeSection === "api" && (
          <div className={`p-6 rounded-xl border space-y-6 animate-in fade-in duration-200 ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div>
              <h3 className="font-bold text-sm">Backend Service Endpoint</h3>
              <p className={`text-xs mt-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                Configure the FastAPI inference service base URL.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-mono font-bold">API BASE URL</label>
              <input
                type="text"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                className={`w-full font-mono text-xs p-3 rounded-lg border outline-none transition-colors ${
                  isLight
                    ? "bg-[#F1F5F9] border-[#E2E8F0] text-[#0F172A] focus:border-[#0284C7]"
                    : "bg-[#172033] border-[#263244] text-[#F8FAFC] focus:border-[#38BDF8]"
                }`}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="font-mono text-xs">
                Status: {connectionStatus === "ok" ? (
                  <span className="text-emerald-500 font-bold">✓ OPERATIONAL ({pongTime}ms)</span>
                ) : connectionStatus === "fail" ? (
                  <span className="text-red-500 font-bold">✕ CONNECTION REFUSED</span>
                ) : (
                  <span className={isLight ? "text-[#64748B]" : "text-[#94A3B8]"}>UNPROBED</span>
                )}
              </div>

              <Button
                type="button"
                onClick={handleTestConnection}
                variant="outline"
                size="sm"
                className="font-mono text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Test Connection
              </Button>
            </div>
          </div>
        )}

        {/* ── INFERENCE SETTINGS SECTION ── */}
        {activeSection === "inference" && (
          <div className={`p-6 rounded-xl border space-y-6 animate-in fade-in duration-200 ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div>
              <h3 className="font-bold text-sm">Confidence Gate Threshold</h3>
              <p className={`text-xs mt-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                Primary MobileNetV3-Large gate triggering the DenseNet121 + ResNet50 Verification Ensemble.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-center font-mono text-xs">
                <span>Fast-Path Threshold</span>
                <span className="font-bold text-sky-500 text-sm">{confidenceThreshold}%</span>
              </div>
              <input
                type="range"
                min="50"
                max="99"
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-500"
              />
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex justify-between items-center font-mono text-xs">
                <span>Max Upload File Size</span>
                <span className="font-bold text-sky-500 text-sm">{maxFileSize} MB</span>
              </div>
              <input
                type="range"
                min="1"
                max="25"
                value={maxFileSize}
                onChange={(e) => setMaxFileSize(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-500"
              />
            </div>
          </div>
        )}

        {/* ── DISPLAY & FEATURES SECTION ── */}
        {activeSection === "display" && (
          <div className={`p-6 rounded-xl border space-y-6 animate-in fade-in duration-200 ${
            isLight ? "bg-white border-[#E2E8F0] shadow-sm" : "bg-[#111827] border-[#263244]"
          }`}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">Grad-CAM Explainability</h3>
                <p className={`text-xs mt-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                  Generate gradient-weighted activation map heatmaps on predictions.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enableGradCam}
                onChange={(e) => setEnableGradCam(e.target.checked)}
                className="h-5 w-5 rounded accent-sky-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-bold text-sm">Real-Time Low-Confidence Alerts</h3>
                <p className={`text-xs mt-1 ${isLight ? "text-[#64748B]" : "text-[#94A3B8]"}`}>
                  Display header badge alerts when low confidence predictions occur.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enableNotifications}
                onChange={(e) => setEnableNotifications(e.target.checked)}
                className="h-5 w-5 rounded accent-sky-500 cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* Save Bar */}
        <div className="flex items-center justify-between pt-2">
          <Button
            type="submit"
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold px-6 py-2.5 rounded-xl shadow-md"
          >
            Save Configuration
          </Button>
          {saved && (
            <span className="font-mono text-xs font-bold text-emerald-500 flex items-center gap-1">
              <Check className="h-4 w-4" /> Saved Successfully
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
