// TMO (Transformation Management Office) scorecard — genuine transformation-office
// measures computed from REAL data only (agent-dashboard-data). No fabrication:
// every metric returns `null`/coverage counts when the underlying data is not
// disclosed, so the UI can render "—" instead of a misleading zero.
//
// Domains covered (the classic TMO governance dimensions):
//   • Schedule   → milestone adherence / overdue
//   • Cost       → budget utilisation (only over disclosed budgets)
//   • Benefits   → expected ROI (only over disclosed ROI)
//   • Risk       → open RAID risks by severity
//
// Programme health (RAG of initiatives) intentionally lives in the page via the
// tested `countInitiativesByStatus` invariant, so it is not duplicated here.
import type { AgentProject, AgentMilestone, AgentRisk } from "./agentDataTransformers";
import { normalizeProjectBudget } from "@shared/projectBudget";

export interface TmoMilestoneStats {
  total: number;
  completed: number;
  overdue: number; // past target date and not completed
  dueSoon: number; // within the next 30 days and not completed
  completionPct: number | null; // completed / total (null when there are none)
}

export type RiskSeverity = "critical" | "high" | "medium" | "low";

export interface TmoRiskStats {
  total: number;
  open: number;
  highOpen: number; // open risks at high or critical severity
  bySeverity: Record<RiskSeverity, number>;
}

export interface TmoBudgetStats {
  totalBudget: number | null;
  totalSpent: number | null;
  utilizationPct: number | null; // null when no project discloses a budget
  disclosed: number; // # of projects with a disclosed (> 0) budget
  totalProjects: number;
}

export interface TmoRoiStats {
  avgExpectedPct: number | null; // avg expected ROI %, null when none disclosed
  disclosed: number;
  totalProjects: number;
}

export interface TmoScorecard {
  milestones: TmoMilestoneStats;
  risks: TmoRiskStats;
  budget: TmoBudgetStats;
  roi: TmoRoiStats;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isMilestoneComplete(status?: string): boolean {
  const t = (status || "").toLowerCase();
  return t === "completed" || t === "complete" || t === "done";
}

export function computeMilestoneStats(
  milestones: AgentMilestone[],
  now: Date = new Date(),
): TmoMilestoneStats {
  const soon = new Date(now.getTime() + 30 * DAY_MS);
  let completed = 0;
  let overdue = 0;
  let dueSoon = 0;
  for (const m of milestones) {
    if (isMilestoneComplete(m.status)) {
      completed++;
      continue;
    }
    const d = m.targetDate ? new Date(m.targetDate) : null;
    if (d && !isNaN(d.getTime())) {
      if (d < now) overdue++;
      else if (d <= soon) dueSoon++;
    }
  }
  const total = milestones.length;
  return {
    total,
    completed,
    overdue,
    dueSoon,
    completionPct: total > 0 ? Math.round((completed / total) * 100) : null,
  };
}

function isRiskOpen(status?: string): boolean {
  const t = (status || "").toLowerCase();
  // Treat anything that is not explicitly resolved as still open.
  return !/clos|resolv|mitigat|accept|complete|done/.test(t);
}

export function normalizeRiskSeverity(severity?: string): RiskSeverity {
  const t = (severity || "").toLowerCase();
  if (t.includes("crit")) return "critical";
  if (t.includes("high")) return "high";
  if (t.includes("low")) return "low";
  return "medium";
}

export function computeRiskStats(risks: AgentRisk[]): TmoRiskStats {
  const bySeverity: Record<RiskSeverity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  let open = 0;
  let highOpen = 0;
  for (const r of risks) {
    const sev = normalizeRiskSeverity(r.severity);
    bySeverity[sev]++;
    if (isRiskOpen(r.status)) {
      open++;
      if (sev === "critical" || sev === "high") highOpen++;
    }
  }
  return { total: risks.length, open, highOpen, bySeverity };
}

export function computeBudgetStats(projects: AgentProject[]): TmoBudgetStats {
  const ratios = projects.map(p => normalizeProjectBudget({
    budgetTotal: p.budget?.total, budgetSpent: p.budget?.spent, budgetUnit: p.budget?.unit,
  }).utilizationPct).filter((value): value is number => value !== null);
  return {
    totalBudget: null,
    totalSpent: null,
    utilizationPct: ratios.length ? Math.round(ratios.reduce((sum, value) => sum + value, 0) / ratios.length) : null,
    disclosed: ratios.length,
    totalProjects: projects.length,
  };
}

export function computeRoiStats(projects: AgentProject[]): TmoRoiStats {
  let sum = 0;
  let disclosed = 0;
  for (const p of projects) {
    // Only count values that are unambiguously a percentage (e.g. "24.8%").
    // Strings like "TBD — pending pricing (RFS due Jul 13 2026)" must NOT be
    // mis-parsed as an ROI of 13.
    const match = (p.expectedROI || "").match(/(-?\d[\d.]*)\s*%/);
    if (match) {
      const v = parseFloat(match[1]);
      if (!isNaN(v)) {
        sum += v;
        disclosed++;
      }
    }
  }
  return {
    avgExpectedPct: disclosed > 0 ? Math.round((sum / disclosed) * 10) / 10 : null,
    disclosed,
    totalProjects: projects.length,
  };
}

export function computeTmoScorecard(input: {
  projects: AgentProject[];
  milestones: AgentMilestone[];
  risks: AgentRisk[];
  now?: Date;
}): TmoScorecard {
  return {
    milestones: computeMilestoneStats(input.milestones, input.now),
    risks: computeRiskStats(input.risks),
    budget: computeBudgetStats(input.projects),
    roi: computeRoiStats(input.projects),
  };
}

// White-label research sometimes stores a sentence like "Not found - <company>
// does not publicly disclose …" in a field that is meant to hold a short value
// (e.g. a plan name or period). Rendering that sentence as a title/badge looks
// broken, and parsing it for dates yields bogus results. `sanitizeResearchValue`
// returns the trimmed value, or `undefined` when it is such a placeholder, so
// callers can fall back to a clean label AND avoid feeding it to date parsing.
export function sanitizeResearchValue(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return /^not\s+(found|specified|disclosed|available)/i.test(trimmed) ? undefined : trimmed;
}
