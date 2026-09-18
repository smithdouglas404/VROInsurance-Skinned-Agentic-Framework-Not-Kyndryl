import { getProjectStatus, summarizeProjectStatuses } from "../shared/projectStatus";
import { groundNarrativeText } from "./narrativeGrounding";

/** Omit unusable sentences, rather than exposing redaction tokens to readers. */
export function cleanExecutiveText(text: string, evidence: string, fallback: string): string {
  const guarded = groundNarrativeText(text, evidence).text;
  const sentences = guarded.split(/(?<=[.!?])\s+|\n+/);
  return sentences
    .filter(sentence => !/\[figure unavailable in supplied evidence\]/i.test(sentence))
    .join(" ").trim() || fallback;
}

/** A brief, current opening replaces long narratives retained in old caches. */
export function summarizeExecutivePortfolio(companyName: string, projects: Array<{ name?: string; status?: unknown }>) {
  const counts = summarizeProjectStatuses(projects);
  const company = companyName.trim() || "Portfolio";
  const portfolioHealth = counts.red ? "red" : counts.amber ? "amber" : "green";
  const headline = counts.red
    ? `${company}: resolve critical delivery blockers.`
    : counts.amber
      ? `${company}: maintain delivery momentum and address at-risk projects.`
      : counts.green
        ? `${company}: sustain delivery momentum.`
        : `${company}: prepare the next phase of delivery.`;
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
    ? `Prioritize ${priorities.join(" and ")} to protect delivery and strategic outcomes.`
    : counts.planning
      ? "Keep delivery on track and prepare planned initiatives for execution."
      : "Focus leadership attention on delivery milestones and strategic outcomes.";
  return { headline, healthSummary: `${statusLine} ${action}`, portfolioHealth: portfolioHealth as "green" | "amber" | "red" };
}