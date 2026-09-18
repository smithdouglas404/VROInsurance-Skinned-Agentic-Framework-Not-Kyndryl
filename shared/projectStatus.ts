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
  amber: "at-risk", red: "critical", done: "completed", complete: "completed",
  planned: "planning", "not-started": "planning", pending: "planning",
  paused: "on-hold", canceled: "cancelled",
};

/** Display the recorded delivery status, never infer it from project priority. */
export function getProjectStatus(status: unknown): ProjectStatusPresentation {
  const normalized = typeof status === "string" ? status.trim().toLowerCase().replace(/[\s_]+/g, "-") : "";
  return statuses[aliases[normalized] ?? normalized]
    ?? { key: "unknown", label: "Not Assessed", tone: "neutral" };
}