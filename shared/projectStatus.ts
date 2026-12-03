export type ProjectStatusTone = "green" | "amber" | "red" | "neutral";

export interface ProjectStatusPresentation {
  key: string;
  label: string;
  tone: ProjectStatusTone;
}

const statuses: Record<string, ProjectStatusPresentation> = {
  "on-track": { key: "on-track", label: "On Track", tone: "green" },
  "at-risk": { key: "at-risk", label: "At Risk", tone: "amber" },
  critical: { key: "critical", label: "Critical", tone: "red" },
  delayed: { key: "delayed", label: "Delayed", tone: "amber" },
  blocked: { key: "blocked", label: "Blocked", tone: "red" },
  completed: { key: "completed", label: "Completed", tone: "green" },
  planning: { key: "planning", label: "Planning", tone: "neutral" },
  "on-hold": { key: "on-hold", label: "On Hold", tone: "neutral" },
  cancelled: { key: "cancelled", label: "Cancelled", tone: "neutral" },
};

const aliases: Record<string, string> = {
  active: "on-track", green: "on-track", "in-progress": "on-track",
  amber: "at-risk", yellow: "at-risk", red: "critical", done: "completed", complete: "completed",
  planned: "planning", "not-started": "planning", pending: "planning", behind: "delayed",
  paused: "on-hold", canceled: "cancelled",
};

export const EDITABLE_PROJECT_STATUSES = [
  "planning", "on-track", "at-risk", "critical", "delayed", "blocked",
  "on-hold", "completed", "cancelled",
] as const;
export type EditableProjectStatus = typeof EDITABLE_PROJECT_STATUSES[number];

/** Return a canonical delivery status only when it is safe to persist. */
export function normalizeEditableProjectStatus(value: unknown): EditableProjectStatus | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  const key = aliases[normalized] ?? normalized;
  return (EDITABLE_PROJECT_STATUSES as readonly string[]).includes(key)
    ? key as EditableProjectStatus
    : null;
}

/** Display the recorded delivery status, never infer it from project priority. */
export function getProjectStatus(status: unknown): ProjectStatusPresentation {
  const normalized = typeof status === "string" ? status.trim().toLowerCase().replace(/[\s_]+/g, "-") : "";
  return statuses[aliases[normalized] ?? normalized]
    ?? { key: "unknown", label: "Not Assessed", tone: "neutral" };
}

/** Add a display-only risk label when an otherwise active project has weak measured delivery indicators. */
export function displayStatusFromDeliveryIndicators(
  status: unknown,
  predictability: unknown,
  flowEfficiency: unknown,
): string {
  const recorded = getProjectStatus(status);
  if (recorded.key !== "on-track") return recorded.key;
  const percentage = (value: unknown) => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value !== "string") return null;
    const parsed = Number.parseFloat(value.replace("%", "").trim());
    return Number.isFinite(parsed) ? parsed : null;
  };
  const predictabilityPct = percentage(predictability);
  const flowEfficiencyPct = percentage(flowEfficiency);
  if ((predictabilityPct !== null && predictabilityPct < 70)
    || (flowEfficiencyPct !== null && flowEfficiencyPct < 40)) return "at-risk";
  return recorded.key;
}

/** Keep demo value-health labels aligned with lifecycle stage and modeled progress. */
export function modeledValueStatus(
  lifecycleStatus: unknown,
  progress: number,
): "on-track" | "accelerating" | "at-risk" | "behind" | null {
  const normalized = typeof lifecycleStatus === "string"
    ? lifecycleStatus.trim().toLowerCase().replace(/[\s_]+/g, "-")
    : "";
  if (/^(plan|planning|funnel|backlog|not-started)/.test(normalized)) return null;
  if (/^(complete|completed|done|cancelled|canceled)/.test(normalized)) return null;
  if (/^(delay|delayed|behind)/.test(normalized)) return "behind";
  if (/risk|block|critical/.test(normalized)) return "at-risk";
  if (!Number.isFinite(progress)) return null;
  if (progress >= 0.72) return "accelerating";
  if (progress >= 0.5) return "on-track";
  return "behind";
}

/** Health is green / assessed (green + amber + red), not a delivery forecast. */
export function summarizeProjectStatuses(projects: { status?: unknown }[]) {
  const counts = { total: projects.length, green: 0, amber: 0, red: 0, neutral: 0, planning: 0, unknown: 0, other: 0, assessed: 0 };
  const byStatus: Record<string, number> = {};
  for (const project of projects) {
    const status = getProjectStatus(project.status);
    counts[status.tone]++;
    byStatus[status.key] = (byStatus[status.key] ?? 0) + 1;
    if (status.key === "planning") counts.planning++;
    else if (status.key === "unknown") counts.unknown++;
    else if (status.tone === "neutral") counts.other++;
  }
  counts.assessed = counts.green + counts.amber + counts.red;
  return { ...counts, byStatus, healthDenominator: counts.assessed,
    healthScore: counts.assessed ? Math.round(counts.green / counts.assessed * 100) : null,
    healthDefinition: "Green / assessed delivery statuses (green + amber + red); planning and other neutral/unassessed statuses excluded.",
  };
}