export interface GroundedStrategicObjective {
  objective: string;
  owner?: string | null;
  metric?: string | null;
  keyResult?: string | null;
}

export interface CompanyPlanningOkr {
  objective: string;
  owner: string;
  priority: string;
  fiscalYear: string;
  dataSource: string;
  keyResults: Array<{
    description: string;
    metricName: string;
    currentValue: string;
    targetValue: string;
    unit: string;
    dataSource: string;
  }>;
}

const PLANNING_MEASURES = [
  {
    name: "Source-backed milestones with an accountable owner",
    description: "Share of agreed milestones linked to a source, owner, and target date.",
  },
  {
    name: "Quarterly outcome checkpoints completed",
    description: "Share of planned quarterly checkpoints with recorded evidence and follow-up.",
  },
  {
    name: "Strategic progress reviews completed",
    description: "Share of planned reviews that record progress, risks, and next actions.",
  },
] as const;

/**
 * Turn a small, explicit set of report-stated objectives into draft planning
 * OKRs. Their 0-to-100 measures are proposed controls, never reported results.
 */
export function buildGroundedPlanningCompanyOkrs(
  objectives: GroundedStrategicObjective[],
  fiscalYear: string,
  minimum = 5,
): CompanyPlanningOkr[] {
  const usable = objectives.filter(item => item.objective?.trim());
  const count = Math.min(minimum, usable.length);
  const planYear = fiscalYear.trim() || `FY${new Date().getFullYear()} planning`;

  return usable.slice(0, count).map((item) => {
    const sourceObjective = item.objective.trim();
    const evidence = item.keyResult?.trim() || item.metric?.trim();
    const dataSource =
      "Draft planning OKR based on a report-stated objective. Key-result baseline and target are modeled planning controls, not Allianz-reported results or approved targets.";

    return {
      objective: `Proposed planning objective: ${sourceObjective}${evidence ? ` — source context: ${evidence}` : ""}`,
      owner: item.owner?.trim() || "Owner to confirm; not identified in source",
      priority: "high",
      fiscalYear: planYear,
      dataSource,
      keyResults: PLANNING_MEASURES.map(measure => ({
        description: `${measure.description} Objective: ${sourceObjective}.`,
        metricName: measure.name,
        currentValue: "0",
        targetValue: "100",
        unit: "%",
        dataSource,
      })),
    };
  });
}