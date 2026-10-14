import { getProjectStatus, summarizeProjectStatuses } from "../shared/projectStatus";
import { groundNarrativeText } from "./narrativeGrounding";

/** Replace unusable copy as a whole; never leave broken redactions or fragments. */
export function cleanExecutiveText(text: unknown, evidence: string, fallback: string): string {
  if (typeof text !== "string" || !text.trim()) return fallback;
  const guarded = groundNarrativeText(text, evidence).text;
  return /\[figure unavailable in supplied evidence\]/i.test(guarded) ? fallback : guarded;
}

/** Full-length replacement only for damaged opening copy, not a summary limit. */
export function summarizeExecutivePortfolio(companyName: string, projects: Array<{ name?: string; status?: unknown }>) {
  const counts = summarizeProjectStatuses(projects);
  const company = companyName.trim() || "Portfolio";
  const portfolioHealth = counts.red ? "red" : counts.amber ? "amber" : "green";
  const headline = `${company}'s transformation portfolio brings together delivery execution and strategic investment, ${
    counts.red ? "with critical delivery blockers requiring immediate leadership attention"
      : counts.amber ? "with at-risk projects requiring focused leadership attention"
        : counts.green ? "with continued focus on execution momentum and benefit realization"
          : "with the next phase centered on preparing initiatives for execution"
  } to protect strategic outcomes across the business while sustaining delivery predictability, improving operating efficiency and strengthening the connection between investment priorities, benefit realization and long-term growth.`;
  const parts = [
    [counts.byStatus["on-track"], "on track"],
    [counts.byStatus.completed, "completed"],
    [counts.amber, counts.byStatus.delayed ? "at risk or delayed" : "at risk"],
    [counts.red, "critical or blocked"],
    [counts.planning, "in planning"],
    [counts.byStatus["on-hold"], "on hold"],
    [counts.byStatus.cancelled, "cancelled"],
    [counts.unknown, "awaiting assessment"],
  ].filter(([count]) => Number(count) > 0).map(([count, label]) => `${count} ${label}`);
  const statusLine = parts.length
    ? `${counts.total} ${counts.total === 1 ? "project" : "projects"}: ${parts.join(", ")}.`
    : "Set portfolio priorities and prepare initiatives for delivery.";
  const priorities = projects.filter(project => ["red", "amber"].includes(getProjectStatus(project.status).tone))
    .sort((a, b) => Number(getProjectStatus(b.status).tone === "red") - Number(getProjectStatus(a.status).tone === "red"))
    .slice(0, 2).map(project => project.name?.trim()).filter(Boolean);
  const action = priorities.length
    ? `Leadership attention should center on ${priorities.join(" and ")}, coordinating project owners, dependencies and corrective actions while maintaining momentum across the broader portfolio.`
    : counts.planning
      ? "Leadership attention should center on delivery milestones, execution readiness and the transition of planned initiatives into active delivery."
      : "Leadership attention should center on delivery milestones, project dependencies and the actions needed to sustain progress across the portfolio.";
  const performance = "Delivery predictability, flow efficiency and benefit realization remain central to the transformation agenda; review segment KPIs against strategic targets, address performance gaps and align investment priorities with the outcomes each initiative is expected to deliver.";
  return { headline, healthSummary: `${statusLine} ${action} ${performance}`, portfolioHealth: portfolioHealth as "green" | "amber" | "red" };
}