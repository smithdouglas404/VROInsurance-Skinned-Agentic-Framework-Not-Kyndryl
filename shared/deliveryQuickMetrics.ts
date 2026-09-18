import type { Project } from "./schema";
import { getProjectStatus } from "./projectStatus";

export type DeliveryProject = Pick<Project,
  "id" | "configId" | "name" | "status" | "budgetSpent" | "budgetTotal"
>;

function recordedNumber(value: string | null): number | null {
  if (value == null || value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function getDeliveryQuickMetrics(projects: DeliveryProject[], configId: string) {
  const open = projects.filter(project =>
    project.configId === configId
    && !["completed", "cancelled"].includes(getProjectStatus(project.status).key));
  const onTrack = open.filter(project => getProjectStatus(project.status).tone === "green");
  const atRisk = open.filter(project => getProjectStatus(project.status).tone === "amber");
  const critical = open.filter(project => getProjectStatus(project.status).tone === "red");
  const other = open.filter(project => getProjectStatus(project.status).tone === "neutral");
  const budgets = open.flatMap(project => {
    const spent = recordedNumber(project.budgetSpent);
    const total = recordedNumber(project.budgetTotal);
    return spent !== null && total !== null && total > 0
      ? [{ project, percent: spent / total * 100 }]
      : [];
  }).sort((a, b) => b.percent - a.percent || a.project.name.localeCompare(b.project.name));

  return {
    open, onTrack, atRisk, critical, other, budgets,
    // Average ratios, not unlike currency amounts or ambiguously scaled budgets.
    averageBudgetUsed: budgets.length
      ? budgets.reduce((sum, entry) => sum + entry.percent, 0) / budgets.length
      : null,
    overBudget: budgets.filter(entry => entry.percent > 100).length,
  };
}