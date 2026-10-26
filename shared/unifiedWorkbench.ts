/**
 * Read model for the approved V2 Unified Workbench.
 *
 * The V2 component's markup is fixed by the approved design; this module only shapes
 * tenant records into the values that markup already displays. It never invents
 * approvals, realized value or links that the source records do not contain.
 */

export type WorkbenchRecordRef = { id: string; status: string; note?: string };

export type WorkbenchJourney = {
  id: string;
  title: string;
  segment: string;
  stream: string;
  description: string;
  opportunity?: WorkbenchRecordRef;
  businessCase?: WorkbenchRecordRef;
  project?: WorkbenchRecordRef & { owner?: string; budget?: string; projectType?: string };
  sponsor?: string;
  fundingApproved?: boolean;
  projectAccepted?: boolean;
  category?: string;
  opportunityInputs?: {
    indicativeReturn?: string;
    indicativeInvestment?: string;
    valueStatement?: string;
    attachments?: string[];
  };
  measures?: { label: string; value: string; kind: "delivery" | "value" }[];
  sourceNote?: string;
  approvalTraceAvailable?: boolean;
};

export type WorkbenchStream = {
  name: string;
  proposition: string;
  summary: string;
  health: { label: string; tone: "critical" | "pending" | "positive" | "neutral" };
};

export type WorkbenchKpi = {
  id: string; name: string; category: string; status: string; current: string; target: string;
  interpretation: string; scope: string; period: string; source: string; direction: string;
  projects: string[]; level: string;
};

/** [name, purpose, phase, agent, source, state, version] — the V2 skill card's field order. */
export type WorkbenchSkill = [string, string, string, string, string, string, string];

export type WorkbenchInsight = { journeyId: string; title: string; status: string; stream: string };

export interface UnifiedWorkbenchData {
  source: "design-sample" | "tenant";
  journeys: WorkbenchJourney[];
  streams: WorkbenchStream[];
  stageCounts: { discover: string; plan: string; measure: string };
  kpis: WorkbenchKpi[];
  skills: WorkbenchSkill[];
  appliedSkill: string;
  reviewCount: number;
  insight: WorkbenchInsight | null;
  initialJourneyId: string;
  portfolioCaption: string;
  skillsCaption: string;
}

// ---------------------------------------------------------------------------
// Source row shapes (subset of the stored records the builder reads)

export interface WorkbenchProjectRow {
  id: string; name: string; description?: string | null; status?: string | null; valueStatus?: string | null;
  divisionId?: string | null; valueStreamId?: string | null; projectType?: string | null; portfolioTheme?: string | null;
  budgetTotal?: string | null; budgetUnit?: string | null; okrProgress?: number | null;
  predictability?: string | null; velocity?: string | null; flowEfficiency?: string | null;
}
export interface WorkbenchCaseRow {
  id: string; name: string; description?: string | null; status?: string | null; governanceStage?: string | null;
  category?: string | null; investment?: string | null; divisionId?: string | null; divisionName?: string | null;
  sponsor?: string | null; linkedProjects?: string[] | null;
}
export interface WorkbenchLifecycleRow {
  businessCaseId: string; stage: string; projectId?: string | null; decisionCount: number;
}
export interface WorkbenchStreamRow {
  id: string; name: string; description?: string | null; valueProposition?: string | null; owner?: string | null;
}
export interface WorkbenchKpiRow {
  id: string; name: string; category?: string | null; projectId?: string | null;
  currentValue?: string | null; targetValue?: string | null; unit?: string | null;
  improvementDirection?: "higher" | "lower" | null; reportingPeriod?: string | null; dataSource?: string | null;
}
export interface WorkbenchSkillRow {
  skillId: string; name: string; description: string; version: number; triggers: string[];
}
export interface WorkbenchSourceRecords {
  projects: WorkbenchProjectRow[];
  cases: WorkbenchCaseRow[];
  lifecycles: WorkbenchLifecycleRow[];
  streams: WorkbenchStreamRow[];
  divisions: { id: string; name: string }[];
  kpis: WorkbenchKpiRow[];
  activeSkills: WorkbenchSkillRow[];
}

// ---------------------------------------------------------------------------
// Formatting helpers

const OPPORTUNITY_STAGES = new Set(["opportunity assessment", "approve for assessment"]);
const UNASSIGNED_STREAM = "Value stream not assigned";

function numberFrom(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const match = String(value).replace(/,/g, "").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)));
}

/** Project budgets are stored as an amount plus a scale unit such as "€m". */
export function formatProjectBudget(total?: string | null, unit?: string | null): string | undefined {
  const amount = numberFrom(total);
  if (amount === null) return undefined;
  const scale = (unit ?? "").trim();
  const currency = scale.startsWith("€") ? "€" : scale.startsWith("$") ? "$" : scale.startsWith("£") ? "£" : "";
  const suffix = /m$/i.test(scale) ? "M" : /bn?$/i.test(scale) ? "B" : /k$/i.test(scale) ? "K" : "";
  if (!currency && !suffix) return `${amount.toFixed(1)} ${scale}`.trim();
  return `${currency}${amount.toFixed(1)}${suffix}`;
}

/** Business Case investments are stored as free text: "4400000", "EUR 4500000" or "€ 1.5M". */
export function formatCaseInvestment(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const text = raw.trim();
  if (/^(eur|€)?\s*\d+(\.\d+)?$/i.test(text)) {
    const amount = numberFrom(text)!;
    if (amount >= 1_000_000) return `€${(amount / 1_000_000).toFixed(1)}M`;
    if (amount >= 1_000) return `€${(amount / 1_000).toFixed(1)}K`;
    return `€${amount}`;
  }
  return text.replace(/^€\s+/, "€");
}

function titleCase(value: string): string {
  return value.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Delivery status shown on project records; delivery health never implies approval. */
export function projectStatusLabel(status?: string | null, valueStatus?: string | null): string {
  const s = (status ?? "").trim().toLowerCase().replace(/_/g, " ");
  const v = (valueStatus ?? "").trim().toLowerCase().replace(/_/g, " ");
  if (!s) return "Planning";
  if (s === "critical" || s === "blocked") return "Critical";
  if (s.includes("pending")) return "Pending Approval";
  if (s === "draft") return "Draft";
  if (s === "planning") return "Planning";
  if (s === "completed" || s === "done") return "Completed";
  if (s === "at risk" || s === "at-risk") return "At Risk";
  if (s === "delayed") return "Active · delayed";
  if (s === "active" || s === "on track") {
    if (v === "at risk" || v === "at-risk") return "At Risk";
    if (v === "behind") return "Active · behind";
    return "On Track";
  }
  return titleCase(s);
}

export function caseStatusLabel(status?: string | null, governanceStage?: string | null): string {
  const s = (status ?? "").trim().toLowerCase();
  const stage = (governanceStage ?? "").trim();
  if (s === "approved") return "Approved";
  if (s === "rejected") return "Rejected";
  if (s === "review") return stage ? `In review · ${stage}` : "In review";
  if (s === "draft") return stage ? `Draft · ${stage}` : "Draft";
  return s ? titleCase(s) : "Draft";
}

function opportunityStatusLabel(stage: string): string {
  const s = stage.toLowerCase();
  if (s === "converted") return "Converted to Business Case";
  if (s === "returned") return "Returned · human review";
  if (s === "draft") return "Draft";
  return titleCase(s);
}

function percentText(value?: string | null): string | null {
  const n = numberFrom(value);
  return n === null ? null : `${trimNumber(n)}%`;
}

function projectMeasures(project: WorkbenchProjectRow): WorkbenchJourney["measures"] {
  const measures: NonNullable<WorkbenchJourney["measures"]> = [];
  if (project.okrProgress !== null && project.okrProgress !== undefined) measures.push({ label: "OKR achievement", value: `${project.okrProgress}%`, kind: "delivery" });
  const predictability = percentText(project.predictability);
  if (predictability) measures.push({ label: "Delivery predictability", value: predictability, kind: "delivery" });
  const velocity = numberFrom(project.velocity);
  if (velocity !== null) measures.push({ label: "Portfolio velocity", value: `${trimNumber(velocity)} pts / PI`, kind: "delivery" });
  const flow = percentText(project.flowEfficiency);
  if (flow) measures.push({ label: "Flow efficiency", value: flow, kind: "delivery" });
  return measures;
}

function firstSentence(text: string): string {
  const match = text.match(/^(.+?[.!?])(\s|$)/);
  return (match ? match[1] : text).trim();
}

function streamHealth(statuses: string[]): WorkbenchStream["health"] {
  if (!statuses.length) return { label: "Not rated", tone: "neutral" };
  if (statuses.some((s) => s === "Critical")) return { label: "Critical", tone: "critical" };
  if (statuses.some((s) => /risk|delayed|behind/i.test(s))) return { label: "Needs attention", tone: "pending" };
  if (statuses.every((s) => s === "On Track" || s === "Completed")) return { label: "On track", tone: "positive" };
  return { label: "Not yet rated", tone: "neutral" };
}

function shortSource(source?: string | null): string {
  const text = (source ?? "").trim();
  if (!text) return "Source not supplied";
  const head = text.split(/\s+[—–-]\s+/)[0];
  return head.length > 60 ? `${head.slice(0, 57)}…` : head;
}

function kpiValue(value: number, unit: string): string {
  const u = unit.trim();
  if (u === "%") return `${trimNumber(value)}%`;
  return u ? `${trimNumber(value)} ${u}` : trimNumber(value);
}

function kpiRecord(row: WorkbenchKpiRow, projectName: string | undefined): WorkbenchKpi {
  const current = numberFrom(row.currentValue);
  const target = numberFrom(row.targetValue);
  const unit = row.unit ?? "";
  const lowerIsBetter = row.improvementDirection === "lower";
  let status = "Not assessed";
  let interpretation = "Current or target value not supplied";
  if (current !== null && target !== null) {
    const gap = lowerIsBetter ? current - target : target - current;
    const unitText = unit === "%" ? " percentage points" : unit ? ` ${unit}` : "";
    if (gap <= 0) {
      status = "On track";
      interpretation = "At or better than target";
    } else {
      const relative = target !== 0 ? Math.abs(gap / target) : 1;
      status = relative <= 0.05 ? "Needs attention" : "Off track";
      interpretation = `${trimNumber(gap)}${unitText} ${lowerIsBetter ? "above" : "below"} target`;
    }
  }
  return {
    id: row.id,
    name: row.name,
    category: row.category?.trim() ? titleCase(row.category.trim()) : "Uncategorized",
    status,
    current: current === null ? "Not supplied" : kpiValue(current, unit),
    target: target === null ? "Not set" : kpiValue(target, unit),
    interpretation,
    scope: projectName ? `Project · ${projectName}` : "Enterprise · Allianz Group",
    period: row.reportingPeriod?.trim() || "Period not supplied",
    source: shortSource(row.dataSource),
    direction: lowerIsBetter ? "Lower is better" : "Higher is better",
    projects: projectName ? [projectName] : [],
    level: projectName ? "Project" : "Enterprise",
  };
}

const KPI_STATUS_ORDER: Record<string, number> = { "Off track": 0, "Needs attention": 1, "Not assessed": 2, "On track": 3 };

function skillPhase(skill: WorkbenchSkillRow): string {
  if (skill.skillId.startsWith("opportunity")) return "Discover · Opportunity";
  if (skill.triggers.includes("measurement")) return "Measure · Benefit lifecycle";
  if (skill.triggers.includes("delivery")) return "Execute · Project";
  return "Plan · Business Case";
}

const INSIGHT_SEVERITY: Record<string, number> = { "Critical": 0, "At Risk": 1, "Active · delayed": 2, "Active · behind": 3 };

// ---------------------------------------------------------------------------

export function buildUnifiedWorkbenchData(records: WorkbenchSourceRecords): UnifiedWorkbenchData {
  const divisionNames = new Map(records.divisions.map((d) => [d.id, d.name]));
  const streamById = new Map(records.streams.map((s) => [s.id, s]));
  const projectById = new Map(records.projects.map((p) => [p.id, p]));
  const projectByName = new Map(records.projects.map((p) => [p.name.trim().toLowerCase(), p]));
  const lifecycleByCase = new Map(records.lifecycles.map((l) => [l.businessCaseId, l]));

  // A case links to a project through its saved project IDs (or exact project names on older records),
  // or through its lifecycle's converted project. Nothing is matched by similarity.
  const caseByProject = new Map<string, WorkbenchCaseRow>();
  const linkedCaseIds = new Set<string>();
  for (const bc of records.cases) {
    const targets = new Set<string>();
    for (const ref of bc.linkedProjects ?? []) {
      const project = projectById.get(ref) ?? projectByName.get(ref.trim().toLowerCase());
      if (project) targets.add(project.id);
    }
    const lifecycleProject = lifecycleByCase.get(bc.id)?.projectId;
    if (lifecycleProject && projectById.has(lifecycleProject)) targets.add(lifecycleProject);
    for (const projectId of targets) {
      if (!caseByProject.has(projectId)) caseByProject.set(projectId, bc);
      linkedCaseIds.add(bc.id);
    }
  }

  const opportunityFor = (bc: WorkbenchCaseRow): WorkbenchRecordRef | undefined => {
    const lifecycle = lifecycleByCase.get(bc.id);
    if (lifecycle) return { id: `opp-${bc.id.slice(0, 8)}`, status: opportunityStatusLabel(lifecycle.stage) };
    if (OPPORTUNITY_STAGES.has((bc.governanceStage ?? "").trim().toLowerCase())) return { id: `opp-${bc.id.slice(0, 8)}`, status: "Draft" };
    return undefined;
  };
  const caseRecord = (bc: WorkbenchCaseRow): WorkbenchRecordRef | undefined => {
    if (OPPORTUNITY_STAGES.has((bc.governanceStage ?? "").trim().toLowerCase())) return undefined;
    return { id: `bc-${bc.id.slice(0, 8)}`, status: caseStatusLabel(bc.status, bc.governanceStage) };
  };

  const projectJourneys: WorkbenchJourney[] = records.projects.map((project) => {
    const stream = project.valueStreamId ? streamById.get(project.valueStreamId) : undefined;
    const bc = caseByProject.get(project.id);
    const status = projectStatusLabel(project.status, project.valueStatus);
    const opportunity = bc ? opportunityFor(bc) : undefined;
    const businessCase = bc ? caseRecord(bc) : undefined;
    const lifecycle = bc ? lifecycleByCase.get(bc.id) : undefined;
    return {
      id: project.id,
      title: project.name,
      segment: (project.divisionId && divisionNames.get(project.divisionId)) || "Segment not assigned",
      stream: stream?.name ?? UNASSIGNED_STREAM,
      description: project.description?.trim() || "Source project record; further description not supplied.",
      opportunity,
      businessCase,
      project: {
        id: project.id,
        status,
        owner: stream?.owner || undefined,
        budget: formatProjectBudget(project.budgetTotal, project.budgetUnit),
        projectType: project.projectType === "use-case" ? "Use case" : project.projectType === "traditional" ? "Standard project" : "Not classified",
      },
      sponsor: bc?.sponsor || undefined,
      fundingApproved: bc ? (bc.status ?? "").toLowerCase() === "approved" : undefined,
      projectAccepted: !/^(draft|pending approval|planning)$/i.test(status),
      category: bc?.category?.trim() || project.portfolioTheme?.trim() || undefined,
      opportunityInputs: bc ? { indicativeInvestment: formatCaseInvestment(bc.investment) } : undefined,
      measures: projectMeasures(project),
      approvalTraceAvailable: lifecycle ? lifecycle.decisionCount > 0 : false,
      sourceNote: bc
        ? opportunity
          ? "Opportunity, Business Case and project are linked in the source records."
          : "Project and Business Case are linked; no originating opportunity link is recorded."
        : "Project record without a linked Business Case; none is inferred.",
    };
  });

  const caseJourneys: WorkbenchJourney[] = records.cases
    .filter((bc) => !linkedCaseIds.has(bc.id))
    .map((bc) => {
      const lifecycle = lifecycleByCase.get(bc.id);
      const investment = formatCaseInvestment(bc.investment);
      return {
        id: bc.id,
        title: bc.name,
        segment: bc.divisionName?.trim() || (bc.divisionId && divisionNames.get(bc.divisionId)) || "Segment not assigned",
        stream: "Value stream to be confirmed",
        description: bc.description?.trim() || "Source record; further description not supplied.",
        opportunity: opportunityFor(bc),
        businessCase: caseRecord(bc),
        sponsor: bc.sponsor || undefined,
        fundingApproved: (bc.status ?? "").toLowerCase() === "approved",
        category: bc.category?.trim() || undefined,
        opportunityInputs: { indicativeInvestment: investment },
        approvalTraceAvailable: lifecycle ? lifecycle.decisionCount > 0 : false,
        sourceNote: "No project is linked to this record; none is inferred.",
      };
    });

  const journeys = [...projectJourneys, ...caseJourneys].sort((a, b) => {
    const rank = (j: WorkbenchJourney) => (j.project ? 0 : 1);
    return rank(a) - rank(b) || a.stream.localeCompare(b.stream) || a.title.localeCompare(b.title);
  });

  const streams: WorkbenchStream[] = records.streams
    .map((stream) => {
      const statuses = projectJourneys.filter((j) => j.stream === stream.name).map((j) => j.project!.status);
      const description = stream.description?.trim() || "";
      return {
        name: stream.name,
        // The stored description is the fuller statement; the short value-proposition field is a fallback.
        proposition: description || stream.valueProposition?.trim() || "Value proposition not supplied in this source record set.",
        summary: description ? firstSentence(description) : "Description not supplied.",
        health: streamHealth(statuses),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const projectNames = new Map(records.projects.map((p) => [p.id, p.name]));
  const kpis = records.kpis
    .map((row) => kpiRecord(row, row.projectId ? projectNames.get(row.projectId) : undefined))
    .sort((a, b) => (KPI_STATUS_ORDER[a.status] ?? 9) - (KPI_STATUS_ORDER[b.status] ?? 9) || a.name.localeCompare(b.name));

  const skills: WorkbenchSkill[] = records.activeSkills.map((skill) => [
    skill.name,
    skill.description,
    skillPhase(skill),
    "Value Agent",
    "Allianz Skills Library · saved revision",
    "Active · editable",
    `v${skill.version}.0`,
  ]);
  const assurance = records.activeSkills.find((s) => s.skillId === "benefit-assurance") ?? records.activeSkills[0];

  const worst = projectJourneys
    .filter((j) => j.project && INSIGHT_SEVERITY[j.project.status] !== undefined)
    .sort((a, b) => INSIGHT_SEVERITY[a.project!.status] - INSIGHT_SEVERITY[b.project!.status] || a.title.localeCompare(b.title))[0];

  const reviewCount = records.cases.filter((bc) => {
    const status = (bc.status ?? "").toLowerCase();
    return status === "review" || (status === "draft" && OPPORTUNITY_STAGES.has((bc.governanceStage ?? "").trim().toLowerCase()));
  }).length;

  return {
    source: "tenant",
    journeys,
    streams,
    stageCounts: {
      discover: `${journeys.filter((j) => j.opportunity).length} opportunities`,
      plan: `${journeys.filter((j) => j.businessCase).length} cases`,
      measure: `${kpis.length} KPIs`,
    },
    kpis,
    skills,
    appliedSkill: assurance ? `${assurance.name} · v${assurance.version}.0` : "No active skill",
    reviewCount,
    insight: worst ? { journeyId: worst.id, title: worst.title, status: worst.project!.status, stream: worst.stream } : null,
    initialJourneyId: journeys[0]?.id ?? "",
    portfolioCaption: "Project and KPI records shown here come from the Allianz workspace, including modeled delivery records. No stream-level benefit attribution or Finance-validated value is represented.",
    skillsCaption: "Active skill versions saved in the Allianz Skills Library. Edits on this screen apply to this session only; versioned changes are made in Value Operations.",
  };
}
