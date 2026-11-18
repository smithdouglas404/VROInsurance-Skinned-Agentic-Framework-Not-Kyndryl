import { getProjectStatus, summarizeProjectStatuses } from "../shared/projectStatus";
import type { ExecutiveInsight } from "./executiveInsights";
import { BUPA_GROUP_ID } from "../shared/bupaGroupReport";

const BUPA_GLOBAL = "3fcab2c4-5700-4058-a7ab-1cb1fe6b828f";

export function needsBupaDemoOverview(configId: string, headline: string): boolean {
  return [BUPA_GLOBAL, BUPA_GROUP_ID].includes(configId) &&
    headline === "Modeled planning review — leadership validation required";
}

export function buildBupaGroupOverview(projects: Array<{ id: string; name: string; status: string | null }>, generatedAt: string): ExecutiveInsight {
  const overview = buildBupaDemoOverview(projects, generatedAt);
  return { ...overview, headline: "Bupa Group · £18.154B revenue · 68M customers",
    healthSummary: `FY2025 reported revenue £18.154B, underlying profit £1.009B and Solvency II coverage 187%. ${overview.healthSummary}`,
    kpiHighlights: [
      { name: "FY2025 Group revenue", delta: "£18.154B", status: "on-track" },
      { name: "FY2025 underlying profit", delta: "£1.009B", status: "on-track" },
      { name: "Customers worldwide", delta: "68M", status: "on-track" },
      { name: "Solvency II capital coverage", delta: "187%", status: "on-track" },
    ],
  };
}

/** A read-only demo projection, not a replacement for historical saved insight text. */
export function buildBupaDemoOverview(
  projects: Array<{ id: string; name: string; status: string | null }>,
  generatedAt: string,
): ExecutiveInsight {
  const counts = summarizeProjectStatuses(projects);
  const attention = projects.filter(p => ["amber", "red"].includes(getProjectStatus(p.status).tone));
  attention.sort((a, b) =>
    Number(getProjectStatus(b.status).tone === "red") - Number(getProjectStatus(a.status).tone === "red"));
  const name = (value: string) => value.replace(/^Proposed\s*[—–:-]\s*/i, "");
  return {
    headline: `Bupa portfolio — projects: ${projects.length} · amber: ${counts.amber} · red: ${counts.red}`,
    portfolioHealth: counts.red ? "red" : counts.amber || !counts.assessed ? "amber" : "green",
    healthSummary: `Project delivery: ${counts.green} green, ${counts.amber} amber, ${counts.red} red and ${counts.neutral} unassessed or inactive.`,
    keyRisks: attention.slice(0, 5).map(project => ({
      title: `${name(project.name)} — ${getProjectStatus(project.status).label}`,
      impact: `The saved project delivery status is ${getProjectStatus(project.status).label.toLowerCase()}.`,
      mitigation: "Review the linked project’s milestones, dependencies and recorded risks.",
      severity: getProjectStatus(project.status).tone === "red" ? "high" as const : "medium" as const,
      linkedEntity: name(project.name),
      linkedProjectId: project.id,
    })),
    opportunities: projects.filter(p => getProjectStatus(p.status).tone === "green").slice(0, 3).map(project => ({
      title: `Review value realization: ${name(project.name)}`,
      potentialValue: "Validate benefits against the linked business case and KPIs; delivery status alone does not establish realized value.",
      action: "Review the project’s benefits and KPI evidence.",
      linkedEntity: name(project.name),
      linkedProjectId: project.id,
    })),
    recommendations: attention.slice(0, 4).map(project => ({
      action: `Review the delivery plan for ${name(project.name)}`,
      rationale: `Recorded status: ${getProjectStatus(project.status).label}. Confirm the next milestone and outstanding dependencies.`,
      priority: getProjectStatus(project.status).tone === "red" ? "urgent" as const : "high" as const,
    })),
    kpiHighlights: [
      { name: "Saved projects", delta: String(counts.total), status: "on-track" },
      { name: "Green delivery status", delta: String(counts.green), status: "on-track" },
      { name: "Amber delivery status", delta: String(counts.amber), status: counts.amber ? "at-risk" : "on-track" },
      { name: "Red delivery status", delta: String(counts.red), status: counts.red ? "off-track" : "on-track" },
      { name: "Unassessed or inactive", delta: String(counts.neutral), status: counts.neutral ? "at-risk" : "on-track" },
    ],
    generatedAt,
  };
}
