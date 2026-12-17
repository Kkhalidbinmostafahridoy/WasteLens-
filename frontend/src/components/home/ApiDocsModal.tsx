import React from "react";
import { getSwaggerDocsUrl } from "./researchLinks";

interface ApiDocsModalProps {
  onClose: () => void;
}

export function ApiDocsModal({ onClose }: ApiDocsModalProps) {
  const swaggerUrl = getSwaggerDocsUrl();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="api-reference-title" className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-[0_24px_100px_rgba(0,0,0,0.55)] overflow-hidden font-sans text-left">
        <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-slate-800 flex items-center justify-between gap-4 bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950/60">
          <div>
            <div className="font-mono text-[10px] text-emerald-300 font-extrabold uppercase tracking-[0.18em] mb-1">
              STATIC API SPECIFICATION &amp; AUDIT REFERENCE
            </div>
            <h2 id="api-reference-title" className="text-base sm:text-xl font-display font-bold text-white flex items-center gap-2">
              WasteLens REST API Technical Reference
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={swaggerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-200 font-mono text-[10px] font-bold hover:bg-emerald-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              LIVE SWAGGER UI ↗
            </a>
            <button
              onClick={onClose}
              className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 font-mono text-[11px] font-bold transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              ✕ CLOSE
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-7 overflow-y-auto space-y-7 text-sm text-slate-200 leading-relaxed font-mono">
          <div>
            <h3 className="font-mono text-xs font-extrabold text-white uppercase tracking-wider border-b border-slate-700 pb-2 mb-3">
              Core Endpoints Summary
            </h3>
            <div className="border border-slate-700 rounded-xl overflow-hidden bg-slate-950 shadow-sm">
              <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="bg-slate-900 text-slate-400 text-[10px] uppercase tracking-widest border-b border-slate-800">
                  <tr className="transition-colors hover:bg-slate-800/50">
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-3">Endpoint</th>
                    <th className="py-2.5 px-3 font-sans">Description</th>
                    <th className="py-2.5 px-3 font-sans">Auth Required</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  <tr className="transition-colors hover:bg-slate-800/50">
                    <td className="py-2 px-3 text-emerald-400 font-bold">GET</td>
                    <td className="py-2 px-3 text-slate-200">/health</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">System health check &amp; service status</td>
                    <td className="py-2 px-3 text-slate-500 font-sans">No</td>
                  </tr>
                  <tr className="transition-colors hover:bg-slate-800/50">
                    <td className="py-2 px-3 text-blue-400 font-bold">POST</td>
                    <td className="py-2 px-3 text-slate-200">/predict</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">Confidence-gated prediction; optional Grad-CAM and consent-based image storage</td>
                    <td className="py-2 px-3 text-slate-500 font-sans">No</td>
                  </tr>
                  <tr className="transition-colors hover:bg-slate-800/50">
                    <td className="py-2 px-3 text-emerald-400 font-bold">GET</td>
                    <td className="py-2 px-3 text-slate-200">/history</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">Recent prediction history (database plus in-memory fallback)</td>
                    <td className="py-2 px-3 text-slate-500 font-sans">No</td>
                  </tr>
                  <tr className="transition-colors hover:bg-slate-800/50">
                    <td className="py-2 px-3 text-emerald-400 font-bold">GET</td>
                    <td className="py-2 px-3 text-slate-200">/admin/stats</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">Telemetry, SLA audit &amp; domain analytics</td>
                    <td className="py-2 px-3 text-slate-500 font-sans">Yes (admin session or X-Admin-Key)</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-emerald-400 font-bold">GET</td>
                    <td className="py-2 px-3 text-slate-200">/analytics/summary</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">Public aggregated operational analytics</td>
                    <td className="py-2 px-3 text-slate-500 font-sans">No (read-only aggregates)</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-blue-400 font-bold">POST</td>
                    <td className="py-2 px-3 text-slate-200">/predict/region-tour</td>
                    <td className="py-2 px-3 text-slate-400 font-sans">13 fixed crop-view classifications with Grad-CAM</td>
                    <td className="py-2 px-3 text-slate-500 font-sans">No</td>
                  </tr>
                </tbody>
              </table>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-mono text-xs font-extrabold text-emerald-300 uppercase tracking-wider border-b border-slate-700 pb-2">
              Primary Inference Contract: POST /predict
            </h3>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-300 space-y-2">
              <div><strong>Query Params:</strong> <code className="text-slate-200 bg-slate-950 px-1 py-0.5 border border-slate-800">explain=true|false</code> (Grad-CAM; default true), <code className="text-slate-200 bg-slate-950 px-1 py-0.5 border border-slate-800">source_domain=bangladesh|international|unknown</code>, <code className="text-slate-200 bg-slate-950 px-1 py-0.5 border border-slate-800">source=WEBCAM|MOBILE_CAMERA|FILE_UPLOAD|TEST_SAMPLE|API</code>.</div>
              <div><strong>Multipart fields:</strong> required <code className="text-slate-200 bg-slate-950 px-1 py-0.5 border border-slate-800">file</code> image binary; optional <code className="text-slate-200 bg-slate-950 px-1 py-0.5 border border-slate-800">consent=true|false</code> form field (default false; controls Cloudinary upload).</div>
              <div><strong>Health:</strong> <code className="text-slate-200 bg-slate-950 px-1 py-0.5 border border-slate-800">GET /health</code> reports database connectivity separately; a degraded DB does not necessarily mean model inference is unavailable.</div>
            </div>

            <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 text-[11px] text-slate-200 overflow-x-auto space-y-2">
              <div className="font-bold text-sky-300">// Response 200 OK — abbreviated NormalisedPredictionResult</div>
              <pre className="leading-relaxed">{`{
  "predicted_class": "Plastic",
  "confidence": 0.9642,
  "all_class_probabilities": {
    "Plastic": 0.9642,
    "Glass": 0.0182,
    "Paper": 0.0091,
    "Cardboard": 0.0053,
    "Metal": 0.0032
  },
  "cascade_triggered": false,
  "inference_path": "fast",
  "source": "FILE_UPLOAD",
  "audit_contract_version": "2026-08-audit-v1",
  "model_name": "MobileNetV3-Large",
  "model_version": "...",
  "checkpoint_hash": "...",
  "cache_hit": false,
  "models_used": ["MobileNetV3-Large"],
  "inference_time_ms": 23.95,
  "heatmap_base64": "data:image/png;base64,...",
  "xai_stats": { "deletion_auc": null, "random_deletion_auc": null },
  "recommendation": {
    "bin": "♻️ Yellow Bin (Recyclable Plastic)",
    "general_instruction": "Rinse out liquids and flatten before binning.",
    "bangladesh_note": "..."
  },
  "latency_breakdown": {
    "preprocessing_ms": 1.20,
    "model_inference_ms": 23.95,
    "xai_gradcam_ms": 420.10,
    "cloud_upload_ms": 0.0,
    "db_write_ms": 0.0,
    "other_overhead_ms": 0.0,
    "total_e2e_ms": 666.05
  }
}`}</pre>
              <p className="text-amber-300">Illustrative field values only. Latencies, optional XAI fields, upload status, and checkpoint metadata depend on the actual request and runtime.</p>
            </div>
          </div>

          <div className="space-y-2 bg-slate-950 p-4 rounded-sm border border-slate-800">
            <h3 className="font-mono text-[10px] font-bold text-amber-400 uppercase tracking-widest">
              AUDIT &amp; SLA DEFINITION RULES
            </h3>
            <ul className="list-disc pl-4 space-y-1 text-slate-400 text-[11px] font-sans">
              <li><strong className="text-slate-200 font-mono">Fast path:</strong> MobileNetV3-Large returns directly when its confidence is ≥ 0.90. The displayed historical 23.95 ms is a research benchmark, not a guaranteed live latency.</li>
              <li><strong className="text-slate-200 font-mono">Verification path:</strong> Below the gate, MobileNetV3-Large, DenseNet121, and ResNet50 probability vectors are combined using configured weights; DenseNet121 and ResNet50 run in parallel.</li>
              <li><strong className="text-slate-200 font-mono">Uncertain path:</strong> If weighted ensemble confidence is below 0.65, the returned class is Uncertain.</li>
              <li><strong className="text-slate-200 font-mono">Historical metrics:</strong> The N=624 97.92% result and 95.2% route rate belong to the earlier offline majority-vote policy, not the current weighted backend.</li>
              <li><strong className="text-slate-200 font-mono">Region tour:</strong> Runs 13 predefined crop views. Crop scores are classifier outputs, not object detections, bounding boxes, accuracy, or proof of object presence.</li>
            </ul>
          </div>
        </div>

        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between font-mono text-[10px] text-slate-300">
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-bold text-emerald-300">WASTELENS REST API · CONTRACT SUMMARY</span>
          <span>FASTAPI + POSTGRESQL (PRISMA)</span>
        </div>
      </div>
    </div>
  );
}
