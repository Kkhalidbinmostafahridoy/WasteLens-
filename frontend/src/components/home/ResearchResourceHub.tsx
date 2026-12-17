import React, { useState } from "react";
import { ArrowUpRight, BookOpen, ExternalLink, Sparkles, FileText, GraduationCap, Code2 } from "lucide-react";
import { ApiDocsModal } from "./ApiDocsModal";
import { ResearchPaperModal } from "./ResearchPaperModal";
import { GITHUB_REPO_URL, RESEARCH_RESOURCES, ResearchResourceId } from "./researchLinks";
import { useTheme } from "@/context/ThemeContext";

interface ResearchResourceHubProps {
  variant?: "featured" | "compact";
}

export function ResearchResourceHub({ variant = "featured" }: ResearchResourceHubProps) {
  const [showApiModal, setShowApiModal] = useState(false);
  const [showPaperModal, setShowPaperModal] = useState(false);
  const { theme } = useTheme();
  const isLight = theme === "light";

  function handleResourceClick(id: ResearchResourceId) {
    if (id === "api") setShowApiModal(true);
    else if (id === "paper") setShowPaperModal(true);
    else window.open(GITHUB_REPO_URL, "_blank", "noopener,noreferrer");
  }

  if (variant === "compact") {
    return (
      <>
        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
          {RESEARCH_RESOURCES.map((resource) => (
            <button
              key={resource.id}
              onClick={() => handleResourceClick(resource.id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border font-semibold transition-all group tracking-wide ${
                isLight
                  ? "bg-white border-slate-300 text-slate-700 hover:border-emerald-500 hover:text-emerald-700 shadow-sm"
                  : "bg-slate-950 border-slate-800 text-slate-300 hover:border-eco-500/60 hover:text-eco-400"
              }`}
            >
              <span className="text-sm">{resource.icon}</span>
              <span>{resource.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            </button>
          ))}
        </div>

        {showApiModal && <ApiDocsModal onClose={() => setShowApiModal(false)} />}
        {showPaperModal && <ResearchPaperModal onClose={() => setShowPaperModal(false)} />}
      </>
    );
  }

  return (
    <>
      <section className={`relative overflow-hidden rounded-2xl border transition-colors shadow-sm ${
        isLight
          ? "border-slate-200/80 bg-white"
          : "border-slate-800 bg-slate-950/80"
      }`}>
        {/* Glow overlay */}
        <div className={`absolute inset-0 pointer-events-none ${
          isLight
            ? "bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.06),transparent_50%),radial-gradient(ellipse_at_top_right,rgba(168,85,247,0.05),transparent_50%)]"
            : "bg-[radial-gradient(ellipse_at_top_left,rgba(45,156,94,0.08),transparent_50%),radial-gradient(ellipse_at_top_right,rgba(168,85,247,0.06),transparent_50%),radial-gradient(ellipse_at_bottom,rgba(59,130,246,0.05),transparent_50%)]"
        }`} />
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-emerald-500/40 dark:via-eco-500/40 to-transparent" />

        <div className="relative px-6 sm:px-8 py-7 sm:py-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 font-mono text-xs text-emerald-600 dark:text-eco-400 font-bold uppercase tracking-widest">
                <BookOpen className="h-4 w-4" />
                // RESEARCH &amp; DEVELOPER RESOURCES
              </div>
              <h2 className="text-xl sm:text-3xl font-display font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Explore the Evidence Behind WasteLens
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                Choose the API reference for integration details, the thesis summary for evaluation evidence, or the repository for source code and reproducibility resources.
              </p>
            </div>
            <div className={`hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-full border font-mono text-xs font-semibold ${
              isLight
                ? "border-slate-200 bg-slate-50 text-slate-600"
                : "border-slate-800 bg-slate-900/80 text-slate-400"
            }`}>
              <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-eco-400 animate-pulse" />
              N=624 · LEAKAGE-FREE · OPEN SOURCE
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {RESEARCH_RESOURCES.map((resource) => (
              <button
                key={resource.id}
                onClick={() => handleResourceClick(resource.id)}
                className={`group relative text-left p-6 rounded-xl border transition-all duration-300 transform hover:-translate-y-1 ${
                  isLight
                    ? "bg-white border-slate-200 hover:border-emerald-300 shadow-sm hover:shadow-md"
                    : `${resource.border} ${resource.bg} ${resource.glow}`
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-xl border text-2xl font-mono shadow-inner ${
                    isLight
                      ? resource.id === "api"
                        ? "bg-blue-50 border-blue-200 text-blue-600"
                        : resource.id === "paper"
                          ? "bg-purple-50 border-purple-200 text-purple-600"
                          : "bg-emerald-50 border-emerald-200 text-emerald-600"
                      : `border-slate-800 bg-slate-950/80 ${resource.accent}`
                  }`}>
                    {resource.icon}
                  </div>
                  <div className={`flex items-center justify-center h-8 w-8 rounded-full border transition-all ${
                    isLight 
                      ? "border-slate-200 bg-slate-50 group-hover:bg-emerald-50 group-hover:border-emerald-300 group-hover:text-emerald-600" 
                      : "border-slate-800 bg-slate-900 group-hover:border-slate-700"
                  }`}>
                    <ArrowUpRight className={`h-4 w-4 ${
                      isLight ? "text-slate-400 group-hover:text-emerald-600" : `${resource.accent} opacity-60 group-hover:opacity-100`
                    } group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all`} />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`font-mono text-sm font-extrabold tracking-wider ${
                      isLight
                        ? resource.id === "api"
                          ? "text-blue-600"
                          : resource.id === "paper"
                            ? "text-purple-600"
                            : "text-emerald-600"
                        : resource.accent
                    }`}>
                      {resource.label}
                    </span>
                    {resource.id === "github" && (
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-eco-400 transition-colors" />
                    )}
                  </div>
                  <div className="font-mono text-xs text-slate-500 uppercase tracking-widest font-bold">
                    {resource.tagline}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1">
                    {resource.description}
                  </p>
                </div>

                <div className={`mt-5 pt-3.5 border-t font-mono text-xs font-bold tracking-widest uppercase transition-colors flex items-center justify-between ${
                  isLight
                    ? "border-slate-100 text-slate-500 group-hover:text-emerald-600"
                    : "border-slate-800/60 text-slate-500 group-hover:text-slate-300"
                }`}>
                  <span>{resource.id === "api" ? "Open API reference" : resource.id === "paper" ? "Read thesis summary" : "Browse source code"}</span>
                  <span className="text-sm">↗</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {showApiModal && <ApiDocsModal onClose={() => setShowApiModal(false)} />}
      {showPaperModal && <ResearchPaperModal onClose={() => setShowPaperModal(false)} />}
    </>
  );
}

