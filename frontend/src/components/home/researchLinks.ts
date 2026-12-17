import { getApiBaseUrl } from "@/config/appSettings";

export const GITHUB_REPO_URL =
  "https://github.com/Kkhalidbinmostafahridoy/Automated-Waste-Classification-Using-Bangladeshi-and-International-Waste-Images";

export const RESEARCH_PAPER_TITLE =
  "An Explainable and Resource-Efficient Deep Learning Framework for Automated Waste Classification Using Bangladeshi and International Waste Images";

export function getSwaggerDocsUrl(): string {
  return `${getApiBaseUrl()}/docs`;
}

export type ResearchResourceId = "api" | "paper" | "github";

export interface ResearchResourceDef {
  id: ResearchResourceId;
  label: string;
  icon: string;
  tagline: string;
  description: string;
  accent: string;
  border: string;
  bg: string;
  glow: string;
}

export const RESEARCH_RESOURCES: ResearchResourceDef[] = [
  {
    id: "api",
    label: "API DOCS",
    icon: "📄",
    tagline: "API Reference & Integration",
    description: "Explore live endpoint documentation, request and response formats, prediction audit fields, and service targets in Swagger UI.",
    accent: "text-blue-400",
    border: "border-blue-500/30 hover:border-blue-400/60",
    bg: "bg-blue-500/5 hover:bg-blue-500/10",
    glow: "group-hover:shadow-[0_0_24px_rgba(59,130,246,0.15)]",
  },
  {
    id: "paper",
    label: "RESEARCH PAPER",
    icon: "🎓",
    tagline: "Thesis & Evaluation Evidence",
    description: "Review the N=624 leakage-free evaluation, model comparisons, cascade methodology, calibration, and paired significance analysis.",
    accent: "text-purple-400",
    border: "border-purple-500/30 hover:border-purple-400/60",
    bg: "bg-purple-500/5 hover:bg-purple-500/10",
    glow: "group-hover:shadow-[0_0_24px_rgba(168,85,247,0.15)]",
  },
  {
    id: "github",
    label: "GITHUB",
    icon: "</>",
    tagline: "Open Source",
    description: "Full codebase, model checkpoints metadata & reproducibility scripts.",
    accent: "text-eco-400",
    border: "border-eco-500/30 hover:border-eco-400/60",
    bg: "bg-eco-500/5 hover:bg-eco-500/10",
    glow: "group-hover:shadow-[0_0_24px_rgba(45,156,94,0.15)]",
  },
];
