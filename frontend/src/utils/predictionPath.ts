export type PathLabel = "FAST" | "VERIFY" | "UNCERTAIN";

export interface PathCategorizable {
  predicted_class?: string;
  prediction_path?: string;
  inference_path?: string;
  cascade_triggered?: boolean;
  confidence?: number;
}

export function isUncertainItem(item: PathCategorizable): boolean {
  const predictedClass = (item.predicted_class || "").toLowerCase();
  const path = (item.prediction_path || item.inference_path || "").toLowerCase();
  return (
    predictedClass === "uncertain" ||
    path === "uncertain" ||
    (item.confidence ?? 0) < 0.65
  );
}

/** Exclusive verification bucket. Uncertain outcomes are counted separately. */
export function isCascadeItem(item: PathCategorizable): boolean {
  if (isUncertainItem(item)) return false;

  const path = (item.prediction_path || item.inference_path || "").toLowerCase();
  if (path === "fast") return false;
  if (path === "verification" || path === "verification-disagreement") return true;
  return Boolean(item.cascade_triggered);
}

export function isFastItem(item: PathCategorizable): boolean {
  return !isCascadeItem(item) && !isUncertainItem(item);
}

export function getPathLabel(item: PathCategorizable): PathLabel {
  if (isUncertainItem(item)) return "UNCERTAIN";
  if (isCascadeItem(item)) return "VERIFY";
  return "FAST";
}

export function getPathLabelClass(label: PathLabel): string {
  if (label === "VERIFY") return "text-rust-400 font-semibold";
  if (label === "UNCERTAIN") return "text-amber-400 font-semibold";
  return "text-eco-400 font-semibold";
}
