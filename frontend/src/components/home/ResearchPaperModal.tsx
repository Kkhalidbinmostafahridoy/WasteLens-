import React from "react";
import { GITHUB_REPO_URL, RESEARCH_PAPER_TITLE } from "./researchLinks";

interface ResearchPaperModalProps {
  onClose: () => void;
}

export function ResearchPaperModal({ onClose }: ResearchPaperModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="research-summary-title" className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-[0_24px_100px_rgba(0,0,0,0.55)] overflow-hidden font-sans text-left">
        <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-slate-800 flex items-center justify-between gap-4 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950/60">
          <div>
            <div className="font-mono text-[10px] text-emerald-300 font-extrabold uppercase tracking-[0.18em] mb-1">
              THESIS &amp; RESEARCH PAPER EXECUTIVE SUMMARY
            </div>
            <h2 id="research-summary-title" className="text-base sm:text-xl font-display font-bold text-white leading-snug">
              {RESEARCH_PAPER_TITLE}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 font-mono text-[11px] font-bold transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            ✕ CLOSE
          </button>
        </div>

        <div className="p-4 sm:p-7 overflow-y-auto space-y-6 text-sm text-slate-200 leading-relaxed font-sans">
          <div className="space-y-2 bg-gradient-to-br from-slate-950 to-slate-900 p-5 rounded-xl border border-sky-500/25 border-l-4 border-l-sky-400 shadow-sm">
            <h3 className="font-mono text-[11px] font-extrabold text-sky-300 uppercase tracking-widest">
              WHAT THIS SYSTEM DOES
            </h3>
            <p className="text-slate-200 text-sm leading-relaxed">
              WasteLens classifies waste images into five categories — <strong>Cardboard, Glass, Metal, Paper, and Plastic</strong> — using a confidence-gated inference cascade. When explanation is enabled, it can return Grad-CAM visual attention, alongside localized (Bangladesh-context) recycling guidance.
            </p>
          </div>

          <div className="space-y-2 p-5 rounded-xl bg-emerald-950/25 border border-emerald-500/25 border-l-4 border-l-emerald-400">
            <h3 className="font-mono text-[11px] font-extrabold text-emerald-300 uppercase tracking-widest">
              CORE RESEARCH QUESTION
            </h3>
            <p className="text-slate-100 text-sm italic leading-relaxed">
              "Given several candidate CNN architectures for a moderate-difficulty, five-class image classification task, is the choice of 'best' model actually determined by accuracy — or does accuracy saturate to the point where <strong>computational efficiency</strong> becomes the real deciding factor?"
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-mono text-xs font-extrabold text-white uppercase tracking-wider border-b border-slate-700 pb-2">
              Key Architectural Decisions
            </h3>
            <div className="space-y-2.5 text-slate-300 text-sm">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <strong className="text-slate-200">1. Leakage-free evaluation protocol (N = 624):</strong> All evaluation numbers are computed on a corrected, deduplicated set of 624 images (582 Bangladesh-domain + 42 clean international), constructed by removing every test image whose base identity appeared in training due to augmentation duplicates.
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <strong className="text-slate-200">2. Four-model comparative evaluation:</strong> ResNet50, DenseNet121, EfficientNet-B0, and MobileNetV3-Large were evaluated under identical preprocessing. Pairwise McNemar&apos;s tests found <em>no statistically significant accuracy difference between any pair (all p &gt; 0.05)</em>, despite up to 5.6× difference in parameter count and 3.8× difference in CPU latency.
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <strong className="text-slate-200">3. Confidence-gated active inference cascade:</strong> The current backend runs MobileNetV3-Large first. At confidence ≥ 0.90, it returns that prediction; otherwise, DenseNet121 and ResNet50 run with MobileNetV3-Large in the configured weighted ensemble. Historical route-rate and latency measurements were collected under a different calibration setup and are not live-system measurements.
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <strong className="text-slate-200">4. Calibration:</strong> Production temperatures currently default to 1.0 (raw softmax). The five-seed ECE values with run-specific temperature scaling are research results and are not applied to these deployed checkpoint predictions.
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <strong className="text-slate-200">5. Explainability:</strong> The app can return a MobileNetV3-Large Grad-CAM map and per-image deletion AUC plus a random-deletion baseline. These runtime scores are not the notebook’s cross-domain CDFG experiment, and they do not establish causal explanations.
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <strong className="text-slate-200">6. Cross-domain faithfulness (CDFG):</strong> The raw-probability reanalysis found Holm-adjusted Bangladesh–International deletion-faithfulness gaps for DenseNet121 (−0.1554, p=0.0072) and MobileNetV3-Large (+0.1325, p=0.0378); EfficientNet-B0 and ResNet50 did not pass the adjusted test (p=0.0570 each). These are conditional, exploratory results from five existing checkpoints. The international subset has only 42 images, including just two Plastic examples, so do not generalize them as causal findings or detector performance.
              </div>
              <div className="rounded-lg border border-sky-500/25 bg-sky-950/20 p-3">
                <strong className="text-slate-200">Reproducibility archive:</strong> <code className="text-sky-200">models/production/THESIS_MASTER_BACKUP.zip</code> contains 20 seed checkpoints (4 architectures × 5 seeds), the N=624 image-ID list, configuration/manifests, and 20 per-seed CDFG files. The archive records that existing checkpoints were analyzed without retraining or modifying the dataset. It does not include the original image files, so reproducing the analysis still requires access to the source dataset. These seed checkpoints are research artifacts, not the production inference checkpoints.
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-mono text-xs font-extrabold text-white uppercase tracking-wider border-b border-slate-700 pb-2">
              Evaluation Summary (N = 624, Leakage-Free)
            </h3>
            <div className="border border-slate-700 rounded-xl overflow-hidden bg-slate-950 shadow-sm">
              <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-xs font-mono">
                <thead className="bg-slate-900 text-slate-400 text-[10px] uppercase tracking-widest border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Model</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Accuracy</th>
                    <th className="py-2.5 px-3">Macro F1</th>
                    <th className="py-2.5 px-3">CPU Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  <tr className="bg-eco-950/30 text-eco-400 font-bold">
                    <td className="py-2.5 px-3 font-sans">Historical Majority-Vote Cascade</td>
                    <td className="py-2.5 px-3 font-sans">Offline reference</td>
                    <td className="py-2.5 px-3">97.92%</td>
                    <td className="py-2.5 px-3">97.15%</td>
                    <td className="py-2.5 px-3">27.73 ms*</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-slate-200 font-sans">ResNet50</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">5-seed mean</td>
                    <td className="py-2 px-3 text-slate-300">97.34% ± 0.40</td>
                    <td className="py-2 px-3 text-slate-300">96.70% ± 0.56</td>
                    <td className="py-2 px-3 text-slate-400">80.05 ms†</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-slate-200 font-sans">DenseNet121</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">5-seed mean</td>
                    <td className="py-2 px-3 text-slate-300">96.54% ± 0.45</td>
                    <td className="py-2 px-3 text-slate-300">95.37% ± 0.46</td>
                    <td className="py-2 px-3 text-slate-400">90.16 ms†</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-slate-200 font-sans">EfficientNet-B0</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">5-seed research baseline</td>
                    <td className="py-2 px-3 text-slate-300">96.79% ± 0.32</td>
                    <td className="py-2 px-3 text-slate-300">95.74% ± 0.57</td>
                    <td className="py-2 px-3 text-slate-400">32.80 ms†</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-slate-200 font-sans">MobileNetV3-Large</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">5-seed fast-path model</td>
                    <td className="py-2 px-3 text-slate-300">96.67% ± 0.40</td>
                    <td className="py-2 px-3 text-slate-300">95.74% ± 0.56</td>
                    <td className="py-2 px-3 text-slate-400">23.95 ms†</td>
                  </tr>
                </tbody>
              </table>
              </div>
            </div>
            <div className="rounded-md border-l-2 border-amber-400 bg-amber-400/5 px-3 py-2 text-[10px] font-mono text-slate-300 leading-relaxed">
              Architecture accuracy and macro-F1 are mean ± SD across five seeds on the fixed N=624 test set; these are not exact scores for deployed checkpoint files. †CPU latency is a separate single-checkpoint benchmark. The 97.92% cascade accuracy, its 27.73 ms historical latency estimate, and 95.2% route rate come from the earlier offline majority-vote policy, not the current weighted-probability backend. Accuracy results above are distinct from the raw N=1,871 test set.
            </div>
          </div>
        </div>

        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between font-mono text-[10px] text-slate-300">
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-bold text-emerald-300">N=624 · LEAKAGE-FREE EVALUATION SPLIT</span>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-eco-400 hover:underline flex items-center gap-1"
          >
            VIEW REPOSITORY ON GITHUB ↗
          </a>
        </div>
      </div>
    </div>
  );
}
