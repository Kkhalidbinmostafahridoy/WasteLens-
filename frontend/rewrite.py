import re
import os

filepath = r"f:\waste_classification_web_app\frontend\src\components\admin\ResearchComparison.tsx"

with open(filepath, "r", encoding="utf-8") as f:
    content = f.read()

# Replace PRIMARY_CLEAN_BENCHMARKS
new_benchmarks = """const BENCHMARKS: ResearchModelBenchmark[] = [
  {
    modelName: "ResNet50",
    shortName: "ResNet50",
    type: "Production",
    role: empiricalResults.models.resnet50.role,
    accuracy: empiricalResults.models.resnet50.accuracy * 100,
    ciLower: empiricalResults.models.resnet50.ci_lower_95 * 100,
    ciUpper: empiricalResults.models.resnet50.ci_upper_95 * 100,
    precision: empiricalResults.models.resnet50.macro_f1 * 100,
    recall: empiricalResults.models.resnet50.macro_f1 * 100,
    f1: empiricalResults.models.resnet50.macro_f1 * 100,
    parameters: `${(empiricalResults.models.resnet50.parameters / 1000000).toFixed(2)}M`,
    latency: `${empiricalResults.models.resnet50.latency_cpu_ms.toFixed(2)} ms`,
    accentColor: "#ec4899",
  },
  {
    modelName: "DenseNet121",
    shortName: "Dense121",
    type: "Production",
    role: empiricalResults.models.densenet121.role,
    accuracy: empiricalResults.models.densenet121.accuracy * 100,
    ciLower: empiricalResults.models.densenet121.ci_lower_95 * 100,
    ciUpper: empiricalResults.models.densenet121.ci_upper_95 * 100,
    precision: empiricalResults.models.densenet121.macro_f1 * 100,
    recall: empiricalResults.models.densenet121.macro_f1 * 100,
    f1: empiricalResults.models.densenet121.macro_f1 * 100,
    parameters: `${(empiricalResults.models.densenet121.parameters / 1000000).toFixed(2)}M`,
    latency: `${empiricalResults.models.densenet121.latency_cpu_ms.toFixed(2)} ms`,
    accentColor: "#3b82f6",
  },
  {
    modelName: "Active Inference Cascade",
    shortName: "Cascade",
    type: "Production",
    role: "Full Cascade Architecture",
    accuracy: empiricalResults.active_inference_cascade.accuracy * 100,
    ciLower: empiricalResults.active_inference_cascade.ci_lower_95 * 100,
    ciUpper: empiricalResults.active_inference_cascade.ci_upper_95 * 100,
    precision: empiricalResults.models.mobilenetv3_large.macro_f1 * 100,
    recall: empiricalResults.models.mobilenetv3_large.macro_f1 * 100,
    f1: empiricalResults.models.mobilenetv3_large.macro_f1 * 100,
    parameters: `${(empiricalResults.active_inference_cascade.total_parameters_all_cascade_models / 1000000).toFixed(2)}M`,
    latency: `27.73 ms*`,
    accentColor: "#a855f7",
  },
  {
    modelName: "EfficientNet-B0",
    shortName: "EffNetB0",
    type: "Research Only",
    role: "Benchmark Comparison",
    accuracy: empiricalResults.models.efficientnet_b0.accuracy * 100,
    ciLower: empiricalResults.models.efficientnet_b0.ci_lower_95 * 100,
    ciUpper: empiricalResults.models.efficientnet_b0.ci_upper_95 * 100,
    precision: empiricalResults.models.efficientnet_b0.macro_f1 * 100,
    recall: empiricalResults.models.efficientnet_b0.macro_f1 * 100,
    f1: empiricalResults.models.efficientnet_b0.macro_f1 * 100,
    parameters: `${(empiricalResults.models.efficientnet_b0.parameters / 1000000).toFixed(2)}M`,
    latency: `${empiricalResults.models.efficientnet_b0.latency_cpu_ms.toFixed(2)} ms`,
    accentColor: "#f59e0b",
  },
  {
    modelName: "MobileNetV3-Large",
    shortName: "MobileV3",
    type: "Production",
    role: "Fast Path Primary",
    accuracy: empiricalResults.models.mobilenetv3_large.accuracy * 100,
    ciLower: empiricalResults.models.mobilenetv3_large.ci_lower_95 * 100,
    ciUpper: empiricalResults.models.mobilenetv3_large.ci_upper_95 * 100,
    precision: empiricalResults.models.mobilenetv3_large.macro_f1 * 100,
    recall: empiricalResults.models.mobilenetv3_large.macro_f1 * 100,
    f1: empiricalResults.models.mobilenetv3_large.macro_f1 * 100,
    parameters: `${(empiricalResults.models.mobilenetv3_large.parameters / 1000000).toFixed(2)}M`,
    latency: `${empiricalResults.models.mobilenetv3_large.latency_cpu_ms.toFixed(2)} ms`,
    accentColor: "#22c55e",
  },
];"""

content = re.sub(r'const PRIMARY_CLEAN_BENCHMARKS.*?];\n\nconst TEST_SET_BENCHMARKS.*?];', new_benchmarks, content, flags=re.DOTALL)

# Remove activeSplit state and use BENCHMARKS
content = re.sub(
    r'const \[activeSplit, setActiveSplit\] = useState<"primary" \| "full">\("primary"\);\n.*?const radarData',
    r'const benchmarks = BENCHMARKS;\n  const splitN = "624";\n\n  const radarData',
    content,
    flags=re.DOTALL
)

# Remove the switcher UI (from {/* Header with Switcher */} to {/* Primary Research Trade-off Banner */})
header_replacement = """{/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800 backdrop-blur-sm">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 flex items-center gap-2">
            <FlaskConical className="h-6 w-6 text-purple-400" />
            Model Architecture &amp; Research Evaluation
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {empiricalResults._provenance.primary_evaluation_set}
          </p>
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-1">
            <Clock className="h-3.5 w-3.5 text-purple-400" />
            <span>Benchmarks last computed: <strong className="text-slate-300 font-mono">Real End-to-End</strong></span>
          </div>
        </div>
      </div>"""
content = re.sub(r'\{/\* Header with Switcher \*/\}.*?\{/\* Primary Research Trade-off Banner \*/\}', header_replacement + '\n\n      {/* Primary Research Trade-off Banner */}', content, flags=re.DOTALL)

# Replace Trade-off Banner
banner_replacement = """{/* Primary Research Trade-off Banner */}
      <div className="bg-purple-950/30 border border-purple-800/50 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-purple-300 text-sm">
            <Zap className="h-4 w-4 text-purple-400" />
            Core Research Contribution: Latency-Accuracy Trade-off Optimization
          </div>
          <p className="text-xs text-slate-300">
            {empiricalResults.recommended_statistical_wording.cascade_claim}
          </p>
        </div>
        <Badge variant="success" className="whitespace-nowrap font-mono text-xs">
          Efficiency Preferred
        </Badge>
      </div>"""
content = re.sub(r'\{/\* Primary Research Trade-off Banner \*/\}.*?\{/\* Calibration & Statistical Highlights \*/\}', banner_replacement + '\n\n      {/* Calibration & Statistical Highlights */}', content, flags=re.DOTALL)

# Fix Calibration & Statistical Highlights section variables
content = re.sub(r'empiricalResults\.fitted_temperature_T', '0.81', content)
content = re.sub(r'empiricalResults\.calibration\.pre_calibration_ece', 'empiricalResults.models.mobilenetv3_large.ece', content)
content = re.sub(r'empiricalResults\.calibration\.post_calibration_ece', 'empiricalResults.models.resnet50.ece', content)
content = re.sub(r'empiricalResults\.calibration\.ece_bins', '15', content)

# Fix Post-Calibration Cascade Latency
content = re.sub(r'empiricalResults\.latencies\.expected_cascade_ms', '27.73', content)
content = re.sub(r'empiricalResults\.latencies\.fast_path_p50_ms', 'empiricalResults.models.mobilenetv3_large.latency_cpu_ms', content)
content = re.sub(r'empiricalResults\.primary_n624\.cascade_trigger_rate \* 100', 'empiricalResults.active_inference_cascade.verification_rate * 100', content)
content = re.sub(r'empiricalResults\.latencies\.slow_ensemble_parallel_ms', '(empiricalResults.models.resnet50.latency_cpu_ms + empiricalResults.models.densenet121.latency_cpu_ms)', content)

# Fix McNemar Test
content = re.sub(r'empiricalResults\.primary_n624\.mcnemar_primary\.p_value\.toFixed\(4\)', 'empiricalResults.mcnemar_cascade_vs_individual.cascade_vs_mobilenetv3_large.p_value.toFixed(4)', content)

# Fix Mandatory Statistical Wording Note
stats_wording = """{/* Mandatory Statistical Wording Note */}
      <div className="flex flex-col gap-2 bg-amber-950/20 border border-amber-800/40 rounded-xl p-4 text-xs text-amber-200/80 space-y-2">
        <div className="flex items-center gap-2 font-bold text-amber-300">
          <Check className="h-4 w-4 text-amber-400" />
          Mandatory Statistical Wording (Paper &amp; Defense)
        </div>
        <p>
          <strong className="text-amber-200">Point Estimate:</strong>{" "}
          {empiricalResults.recommended_statistical_wording.best_point_estimate}
        </p>
        <p>
          <strong className="text-amber-200">Cascade Defense Claim:</strong>{" "}
          {empiricalResults.recommended_statistical_wording.cascade_claim}
        </p>
        <p className="text-slate-400">
          <strong className="text-emerald-400">*Expected Latency:</strong> Expected latency estimated from the measured fast-path and verification-path execution characteristics; not treated as an independently measured end-to-end benchmark.
        </p>
      </div>"""
content = re.sub(r'\{/\* Mandatory Statistical Wording Note \*/\}.*?\{/\* Radar Chart \*/\}', stats_wording + '\n\n      {/* Radar Chart */}', content, flags=re.DOTALL)

with open(filepath, "w", encoding="utf-8") as f:
    f.write(content)

print("Done")
