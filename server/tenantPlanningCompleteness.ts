import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import {
  agentActivityLog,
  agentMemory,
  agentTaskQueue,
  alerts,
  businessCases,
  divisionKpis,
  divisionOkrs,
  divisionRisks,
  divisions,
  executiveInsights,
  keyResults,
  milestones,
  okrs,
  projectMetrics,
  projects,
  resources,
  risks,
  services,
  whiteLabelConfigs,
} from "@shared/schema";

const MODELED_SOURCE =
  "Modeled planning scaffold; not company-reported or approved. Owner confirmation required.";
const NOT_DISCLOSED_SOURCE =
  "Not disclosed in reviewed sources; owner confirmation required. This is not a reported value.";

const DEFAULT_QUESTIONS = [
  {
    id: "planning-priorities",
    question: "Which transformation priorities and project scopes are approved by company leadership?",
    context: "The portfolio includes planning records that need an accountable owner to validate.",
    category: "strategic",
  },
  {
    id: "planning-source-status",
    question: "Which project dates, budgets, and delivery statuses are source-reported rather than modeled?",
    context: "Modeled planning fields must not be treated as company-reported facts.",
    category: "project",
  },
  {
    id: "governance-baseline",
    question: "Which governance frameworks, board controls, and compliance owners should be recorded?",
    context: "No company-specific governance evidence was available to this planning scaffold.",
    category: "governance",
  },
  {
    id: "change-baseline",
    question: "Which training, readiness, and adoption measures have approved company baselines?",
    context: "Employee readiness and adoption rates are not inferred.",
    category: "ocm",
  },
  {
    id: "operational-sources",
    question: "Which service catalog and operational telemetry sources should replace modeled observability data?",
    context: "Generated service health is simulated planning data, not live telemetry.",
    category: "operations",
  },
];

const DIVISION_KPI_TEMPLATES = [
  "Customer outcome KPI baseline — owner to confirm",
  "Operational efficiency KPI baseline — owner to confirm",
  "Risk and control KPI baseline — owner to confirm",
];

const PLANNING_OBJECTIVES = [
  "Draft planning objective: make portfolio delivery evidence reviewable",
  "Draft planning objective: strengthen project planning and risk coverage",
  "Draft planning objective: connect operational services to delivery work",
  "Draft planning objective: establish governance and change baselines",
  "Draft planning objective: prepare source-validated business cases",
];

type JsonObject = Record<string, any>;
type Counts = Record<string, number>;

function parseObject(raw: string | null | undefined, field: string): JsonObject {
  if (!raw?.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch {
    throw new Error(`Cannot complete tenant planning data: ${field} is not valid JSON.`);
  }
  throw new Error(`Cannot complete tenant planning data: ${field} must be a JSON object.`);
}

function isBlank(value: unknown): boolean {
  return value == null ||
    (typeof value === "string" && ["", "[]", "{}", "null"].includes(value.trim().toLowerCase()));
}

function isNumeric(value: unknown): boolean {
  return typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim());
}

function hasConcreteRows(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  return value.some((row) =>
    !/not assessed|not disclosed|not reported|owner to confirm|not set|unknown/i.test(JSON.stringify(row)),
  );
}

function coverageKeyResult(
  id: string,
  okrId: string,
  metricName: string,
  current: number,
  target: number,
  unit: string,
  date: string,
) {
  const safeTarget = Math.max(1, target);
  const safeCurrent = Math.max(0, Math.min(safeTarget, current));
  return {
    id,
    okrId,
    description: `${safeCurrent} of ${safeTarget} ${unit} currently have this planning record; confirm the measure and target with the owner.`,
    metricName,
    baselineValue: "0",
    currentValue: String(safeCurrent),
    targetValue: String(safeTarget),
    unit,
    progress: String(Math.round((safeCurrent / safeTarget) * 100)),
    trend: "stable",
    dataSource: MODELED_SOURCE,
    lastMeasuredDate: date,
  };
}

/**
 * Tenant-neutral completion for operational planning modules. It fills absent
 * structures with explicit review prompts and modeled planning records only;
 * company facts, approvals, and financial returns are never inferred here.
 */
export async function ensureTenantPlanningCompleteness(configId: string): Promise<Counts> {
  if (!configId.trim()) throw new Error("Planning completeness requires a configId");

  return db.transaction(async (tx) => {
    const [config] = await tx.select().from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, configId)).for("update");
    if (!config) throw new Error(`Unknown tenant config ${configId}`);

    const research = parseObject(config.aiResearchData, "ai_research_data");
    const storedQuestions = (() => {
      if (!config.aiQuestions?.trim()) return [];
      try {
        const parsed = JSON.parse(config.aiQuestions);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        // Preserve older free-text answers rather than replacing them.
        return [];
      }
    })();
    let researchChanged = false;

    const originalGovernance = research.governanceData && typeof research.governanceData === "object" &&
      !Array.isArray(research.governanceData) ? research.governanceData as JsonObject : null;
    const originalOcm = research.ocmData && typeof research.ocmData === "object" &&
      !Array.isArray(research.ocmData) ? research.ocmData as JsonObject : null;
    const hasGovernanceEvidence = Boolean(originalGovernance && (
      (originalGovernance.boardSize != null && String(originalGovernance.boardSize).trim() !== "" &&
        Number.isFinite(Number(originalGovernance.boardSize))) ||
      hasConcreteRows(originalGovernance.committees) ||
      hasConcreteRows(originalGovernance.complianceFrameworks) ||
      (typeof originalGovernance.externalAuditor === "string" &&
        !/not disclosed|not assessed|owner to confirm/i.test(originalGovernance.externalAuditor))
    ));
    const hasOcmEvidence = Boolean(originalOcm && (
      hasConcreteRows(originalOcm.trainingPrograms) ||
      hasConcreteRows(originalOcm.adoptionMetrics) ||
      hasConcreteRows(originalOcm.stakeholderGroups) ||
      hasConcreteRows(originalOcm.communicationPlan) ||
      (typeof originalOcm.changeReadiness === "string" &&
        !/not assessed|not disclosed|owner to confirm/i.test(originalOcm.changeReadiness)) ||
      (typeof originalOcm.employeeEngagement === "string" &&
        !/not assessed|not disclosed|owner to confirm/i.test(originalOcm.employeeEngagement))
    ));
    const needsGovernanceReview = !hasGovernanceEvidence;
    const needsOcmReview = !hasOcmEvidence;

    const governance = research.governanceData && typeof research.governanceData === "object" &&
      !Array.isArray(research.governanceData) ? { ...research.governanceData } : {};
    const governanceDefaults: JsonObject = {
      status: "owner-confirmation-required",
      boardSize: null,
      independentDirectors: null,
      committees: [],
      complianceFrameworks: [],
      externalAuditor: "Not disclosed — owner confirmation required",
      auditOpinion: "Not disclosed — owner confirmation required",
      riskFramework: "Not disclosed — owner confirmation required",
      complianceItems: [{
        name: "Governance evidence review",
        status: "not-assessed",
        description: "Modeled planning control: confirm the applicable governance and compliance evidence with the company owner.",
        agentOwner: "governance",
      }],
      disclosureNote: "Company-specific board, audit, and compliance facts are not inferred by this planning scaffold.",
      source: MODELED_SOURCE,
    };
    for (const [key, value] of Object.entries(governanceDefaults)) {
      if (!(key in governance)) {
        governance[key] = value;
        researchChanged = true;
      }
    }
    if (!research.governanceData || typeof research.governanceData !== "object" || Array.isArray(research.governanceData)) {
      researchChanged = true;
    }
    research.governanceData = governance;

    const ocm = research.ocmData && typeof research.ocmData === "object" && !Array.isArray(research.ocmData)
      ? { ...research.ocmData } : {};
    const ocmDefaults: JsonObject = {
      status: "owner-confirmation-required",
      changeReadiness: "Not assessed — owner confirmation required",
      employeeEngagement: "Not disclosed — owner confirmation required",
      trainingPrograms: [{
        name: "Training program inventory",
        scale: "Not assessed — owner confirmation required",
        status: "not-assessed",
      }],
      adoptionMetrics: [{
        name: "Adoption measurement baseline",
        currentValue: "Not assessed — owner confirmation required",
        targetValue: "Owner to define",
        unit: "Not set",
      }],
      stakeholderGroups: [{
        name: "Affected employee groups",
        impact: "Not assessed",
        readiness: "Not assessed",
        strategy: "Map stakeholders with business owners before rollout.",
      }],
      communicationPlan: [{
        audience: "Affected employees",
        channel: "Owner to define",
        frequency: "Owner to define",
        owner: "Owner to confirm",
      }],
      disclosureNote: "Employee readiness, engagement, training completion, and adoption rates are not inferred.",
      source: MODELED_SOURCE,
    };
    for (const [key, value] of Object.entries(ocmDefaults)) {
      if (!(key in ocm)) {
        ocm[key] = value;
        researchChanged = true;
      }
    }
    if (!research.ocmData || typeof research.ocmData !== "object" || Array.isArray(research.ocmData)) {
      researchChanged = true;
    }
    research.ocmData = ocm;

    let questions = Array.isArray(research.questions) ? research.questions : [];
    let generatedQuestions = false;
    if (questions.length === 0 && storedQuestions.length > 0) questions = storedQuestions;
    if (questions.length === 0) {
      questions = DEFAULT_QUESTIONS;
      generatedQuestions = true;
      researchChanged = true;
    }
    if (!Array.isArray(research.questions) || research.questions.length === 0) {
      research.questions = questions;
      researchChanged = true;
    }

    const counts: Counts = {
      planningQuestionsAdded: 0,
      governanceProfilesCompleted: 0,
      ocmProfilesCompleted: 0,
      divisionKpisCompleted: 0,
      divisionOkrsCompleted: 0,
      divisionRisksCompleted: 0,
      companyOkrsAdded: 0,
      companyOkrsCompleted: 0,
      companyKeyResultsAdded: 0,
      planningBusinessCasesAdded: 0,
      executiveInsightsAdded: 0,
      governanceAlertsAdded: 0,
      ocmAlertsAdded: 0,
      agentMemoriesAdded: 0,
      agentTasksAdded: 0,
      agentActivityLogsAdded: 0,
    };
    if (generatedQuestions) counts.planningQuestionsAdded = questions.length;
    if (needsGovernanceReview) counts.governanceProfilesCompleted = 1;
    if (needsOcmReview) counts.ocmProfilesCompleted = 1;

    const aiQuestionsCanBeReplaced = (() => {
      if (!config.aiQuestions?.trim()) return true;
      try {
        const parsed = JSON.parse(config.aiQuestions);
        return Array.isArray(parsed) && parsed.length === 0;
      } catch {
        return false;
      }
    })();
    if (researchChanged || aiQuestionsCanBeReplaced) {
      await tx.update(whiteLabelConfigs).set({
        ...(researchChanged ? { aiResearchData: JSON.stringify(research) } : {}),
        ...(aiQuestionsCanBeReplaced ? { aiQuestions: JSON.stringify(questions) } : {}),
        updatedAt: new Date(),
      }).where(eq(whiteLabelConfigs.id, configId));
    }

    const [divisionRows, projectRows, metricRows, milestoneRows, riskRows, resourceRows, serviceRows] =
      await Promise.all([
        tx.select().from(divisions).where(eq(divisions.configId, configId)),
        tx.select().from(projects).where(eq(projects.configId, configId)),
        tx.select().from(projectMetrics).where(eq(projectMetrics.configId, configId)),
        tx.select().from(milestones).where(eq(milestones.configId, configId)),
        tx.select().from(risks).where(eq(risks.configId, configId)),
        tx.select().from(resources).where(eq(resources.configId, configId)),
        tx.select().from(services).where(eq(services.configId, configId)),
      ]);
    const totalProjects = Math.max(projectRows.length, 1);
    const metricProjectIds = new Set(metricRows.map((row) => row.projectId));
    const milestoneProjectIds = new Set(milestoneRows.map((row) => row.projectId));
    const riskProjectIds = new Set(riskRows.map((row) => row.projectId).filter((id): id is string => Boolean(id)));
    const resourceProjectIds = new Set(resourceRows.map((row) => row.projectId));
    const serviceProjectIds = new Set(serviceRows.map((row) => row.projectId).filter((id): id is string => Boolean(id)));

    const kpiPlaceholders = {
      value2023: "Not disclosed — owner confirmation required",
      value2024: "Not disclosed — owner confirmation required",
      target2025: "Not set — owner confirmation required",
      unit: "Not reported",
      trend: "not-assessed",
      status: "owner-confirmation-required",
      source: NOT_DISCLOSED_SOURCE,
    };
    for (const division of divisionRows) {
      const existingKpis = await tx.select().from(divisionKpis)
        .where(and(eq(divisionKpis.configId, configId), eq(divisionKpis.divisionId, division.id)));
      let divisionKpiCount = existingKpis.length;
      for (const row of existingKpis) {
        const patch: JsonObject = {};
        for (const [key, value] of Object.entries(kpiPlaceholders)) {
          if (isBlank((row as JsonObject)[key])) patch[key] = value;
        }
        if (Object.keys(patch).length) {
          await tx.update(divisionKpis).set(patch)
            .where(and(eq(divisionKpis.id, row.id), eq(divisionKpis.configId, configId)));
          counts.divisionKpisCompleted++;
        }
      }
      const names = new Set(existingKpis.map((row) => row.name));
      for (const name of DIVISION_KPI_TEMPLATES) {
        if (names.has(name) || divisionKpiCount >= 3) continue;
        const id = `${configId}-planning-kpi-${division.id}-${name.split(" ")[0].toLowerCase()}`;
        const inserted = await tx.insert(divisionKpis).values({
          id,
          configId,
          divisionId: division.id,
          name,
          ...kpiPlaceholders,
        }).onConflictDoNothing().returning({ id: divisionKpis.id });
        counts.divisionKpisCompleted += inserted.length;
        divisionKpiCount += inserted.length;
        names.add(name);
      }

      const existingDivisionOkrs = await tx.select().from(divisionOkrs)
        .where(and(eq(divisionOkrs.configId, configId), eq(divisionOkrs.divisionId, division.id)));
      const fallbackDivisionObjective = "Draft planning objective: validate division priorities and operating baselines";
      const fallbackDivisionKeyResults = JSON.stringify([
        { description: "Confirm division KPI baselines and targets with the owner.", status: "owner-confirmation-required" },
        { description: "Identify source-backed measures for the division portfolio.", status: "owner-confirmation-required" },
        { description: "Confirm accountable owners for delivery and risk records.", status: "owner-confirmation-required" },
      ]);
      if (existingDivisionOkrs.length === 0) {
        const inserted = await tx.insert(divisionOkrs).values({
          id: `${configId}-planning-division-okr-${division.id}`,
          configId,
          divisionId: division.id,
          objective: fallbackDivisionObjective,
          owner: "Division owner to confirm",
          keyResults: fallbackDivisionKeyResults,
        }).onConflictDoNothing().returning({ id: divisionOkrs.id });
        counts.divisionOkrsCompleted += inserted.length;
      } else {
        for (const row of existingDivisionOkrs) {
          const patch: JsonObject = {};
          if (isBlank(row.objective)) patch.objective = fallbackDivisionObjective;
          if (isBlank(row.owner)) patch.owner = "Division owner to confirm";
          if (isBlank(row.keyResults)) patch.keyResults = fallbackDivisionKeyResults;
          if (Object.keys(patch).length) {
            await tx.update(divisionOkrs).set(patch)
              .where(and(eq(divisionOkrs.id, row.id), eq(divisionOkrs.configId, configId)));
            counts.divisionOkrsCompleted++;
          }
        }
      }

      const existingRisks = await tx.select().from(divisionRisks)
        .where(and(eq(divisionRisks.configId, configId), eq(divisionRisks.divisionId, division.id)));
      if (existingRisks.length === 0) {
        const inserted = await tx.insert(divisionRisks).values({
          id: `${configId}-planning-division-risk-${division.id}`,
          configId,
          divisionId: division.id,
          type: "evidence-gap",
          level: "not-assessed",
          description: "No company-specific division risk was supplied; validate the risk register with the business owner.",
          mitigation: "Owner to confirm the risk, likelihood, impact, accountable lead, and mitigation before treating it as assessed.",
        }).onConflictDoNothing().returning({ id: divisionRisks.id });
        counts.divisionRisksCompleted += inserted.length;
      } else {
        for (const row of existingRisks) {
          const patch: JsonObject = {};
          if (isBlank(row.type)) patch.type = "evidence-gap";
          if (isBlank(row.level)) patch.level = "not-assessed";
          if (isBlank(row.description)) {
            patch.description = "No company-specific division risk was supplied; validate the risk register with the business owner.";
          }
          if (isBlank(row.mitigation)) {
            patch.mitigation = "Owner to confirm the risk, likelihood, impact, accountable lead, and mitigation before treating it as assessed.";
          }
          if (Object.keys(patch).length) {
            await tx.update(divisionRisks).set(patch)
              .where(and(eq(divisionRisks.id, row.id), eq(divisionRisks.configId, configId)));
            counts.divisionRisksCompleted++;
          }
        }
      }
    }

    const existingOkrs = await tx.select().from(okrs).where(eq(okrs.configId, configId));
    const existingKeyResults = await tx.select().from(keyResults).where(eq(keyResults.configId, configId));
    const keyResultsByOkr = new Map<string, typeof existingKeyResults>();
    for (const keyResult of existingKeyResults) {
      const group = keyResultsByOkr.get(keyResult.okrId) ?? [];
      group.push(keyResult);
      keyResultsByOkr.set(keyResult.okrId, group);
    }
    const today = new Date().toISOString().slice(0, 10);
    const fiscalYear = `FY${new Date().getFullYear()} planning draft`;
    const coverageMetrics = [
      ["Tenant-scoped projects with delivery metrics", metricProjectIds.size, "projects"],
      ["Tenant-scoped projects with milestones", milestoneProjectIds.size, "projects"],
      ["Tenant-scoped projects with risk records", riskProjectIds.size, "projects"],
      ["Tenant-scoped projects with resource records", resourceProjectIds.size, "projects"],
      ["Tenant-scoped projects with linked services", serviceProjectIds.size, "projects"],
    ] as const;

    for (const existing of existingOkrs) {
      const objectivePatch: JsonObject = {};
      if (isBlank(existing.objective)) {
        objectivePatch.objective = "Draft planning objective: confirm company priorities with the accountable owner";
      }
      if (isBlank(existing.owner)) objectivePatch.owner = "Owner to confirm";
      if (isBlank(existing.dataSource)) objectivePatch.dataSource = MODELED_SOURCE;
      if (Object.keys(objectivePatch).length) {
        await tx.update(okrs).set(objectivePatch).where(and(eq(okrs.id, existing.id), eq(okrs.configId, configId)));
        counts.companyOkrsCompleted++;
      }
      const currentResults = keyResultsByOkr.get(existing.id) ?? [];
      const numericCount = currentResults.filter((row) =>
        isNumeric(row.currentValue) && isNumeric(row.targetValue) && isNumeric(row.baselineValue) && !isBlank(row.unit),
      ).length;
      for (let index = numericCount; index < 3; index++) {
        const [metricName, current, unit] = coverageMetrics[index % coverageMetrics.length];
        const result = coverageKeyResult(
          `${configId}-planning-${existing.id}-kr-${index + 1}`,
          existing.id,
          metricName,
          Math.min(current, totalProjects),
          totalProjects,
          unit,
          today,
        );
        const inserted = await tx.insert(keyResults).values({ ...result, configId })
          .onConflictDoNothing().returning({ id: keyResults.id });
        counts.companyKeyResultsAdded += inserted.length;
      }
    }

    for (let index = existingOkrs.length; index < Math.min(5, PLANNING_OBJECTIVES.length); index++) {
      const objective = PLANNING_OBJECTIVES[index];
      const okrId = `${configId}-planning-okr-${index + 1}`;
      const insertedOkr = await tx.insert(okrs).values({
        id: okrId,
        objective,
        owner: "Owner to confirm",
        strategicPriority: "medium",
        overallProgress: "0",
        status: "draft",
        dataSource: MODELED_SOURCE,
        fiscalYear,
        configId,
      }).onConflictDoNothing().returning({ id: okrs.id });
      counts.companyOkrsAdded += insertedOkr.length;
      for (let krIndex = 0; krIndex < 3; krIndex++) {
        const [metricName, current, unit] = coverageMetrics[(index + krIndex) % coverageMetrics.length];
        const result = coverageKeyResult(
          `${okrId}-kr-${krIndex + 1}`,
          okrId,
          metricName,
          Math.min(current, totalProjects),
          totalProjects,
          unit,
          today,
        );
        const insertedKr = await tx.insert(keyResults).values({ ...result, configId })
          .onConflictDoNothing().returning({ id: keyResults.id });
        counts.companyKeyResultsAdded += insertedKr.length;
      }
    }

    const existingCases = await tx.select().from(businessCases).where(eq(businessCases.configId, configId));
    const linkedProjects = new Set(existingCases.flatMap((row) => row.linkedProjects ?? []));
    const caseTarget = Math.min(6, projectRows.length);
    let caseCount = existingCases.length;
    for (const project of projectRows) {
      if (caseCount >= caseTarget) break;
      if (linkedProjects.has(project.id) || linkedProjects.has(project.name)) continue;
      const unavailable = "Not valued — source-backed cost and benefit inputs are not available for this draft.";
      const inserted = await tx.insert(businessCases).values({
        id: `${configId}-planning-case-${project.id}`,
        configId,
        name: project.name,
        description: `${project.description || "Project scope requires owner review."}\n\nDraft planning case only; not confirmed or approved. Validate scope, sponsor, costs, benefits, and evidence before a funding decision.`,
        category: "Modeled planning",
        divisionId: project.divisionId,
        divisionName: divisionRows.find((row) => row.id === project.divisionId)?.name ?? null,
        status: "draft",
        riskLevel: "not-assessed",
        investment: "Not set — owner confirmation required",
        expectedRoi: unavailable,
        npv: unavailable,
        irr: unavailable,
        paybackPeriod: unavailable,
        aiScore: "Not scored — evidence and sponsor review required",
        goNoGoScore: "Not assessed — draft only",
        healthFlags: ["Modeled planning draft", "No company-approved financial return asserted"],
        competitiveContext: "Not assessed — validate against company-approved market evidence.",
        regulatoryImpact: "Not assessed — confirm applicable entity and jurisdiction before approval.",
        nextMilestone: "Confirm scope, owner, source evidence, and financial inputs.",
        source: MODELED_SOURCE,
        sponsor: "Owner to confirm",
        governanceStage: "Draft — owner and finance review required",
        linkedProjects: [project.name],
      }).onConflictDoNothing().returning({ id: businessCases.id });
      counts.planningBusinessCasesAdded += inserted.length;
      if (inserted.length) {
        linkedProjects.add(project.name);
        linkedProjects.add(project.id);
        caseCount++;
      }
    }

    const currentInsights = await tx.select({ id: executiveInsights.id }).from(executiveInsights)
      .where(eq(executiveInsights.configId, configId)).limit(1);
    if (currentInsights.length === 0 && projectRows.length > 0) {
      const riskCount = projectRows.filter((project) => {
        const status = (project.status ?? "").toLowerCase();
        return status.includes("risk") || status.includes("delay");
      }).length;
      const health = riskCount === 0 ? "green" : riskCount / projectRows.length >= 0.5 ? "red" : "amber";
      const [inserted] = await tx.insert(executiveInsights).values({
        id: `${configId}-modeled-executive-insight`,
        configId,
        headline: "Modeled planning review — leadership validation required",
        portfolioHealth: health,
        healthSummary: `${projectRows.length} tenant project records are available for planning review. Status bands reflect seeded planning records only; this is not live telemetry, a reported business result, or an executive statement.`,
        keyRisks: JSON.stringify(riskRows.slice(0, 5).map((row) => ({
          projectId: row.projectId,
          risk: row.name,
          note: "Planning record; validate with the project owner.",
        }))),
        opportunities: JSON.stringify([
          "Validate project scope, ownership, and source labels with the business owners.",
          "Replace modeled delivery and observability signals with approved operational data.",
        ]),
        recommendations: JSON.stringify([
          "Confirm portfolio priorities and accountable sponsors before treating any draft as approved.",
          "Add source-backed financial inputs before evaluating returns.",
        ]),
        kpiHighlights: JSON.stringify([
          { label: "Tenant project records", value: projectRows.length, source: MODELED_SOURCE },
          { label: "Project records with delivery metrics", value: metricProjectIds.size, source: MODELED_SOURCE },
        ]),
      }).onConflictDoNothing().returning({ id: executiveInsights.id });
      counts.executiveInsightsAdded = inserted ? 1 : 0;
    }

    const alertDefs = [
      ...(needsGovernanceReview ? [{
        id: `${configId}-planning-governance-review`,
        title: "Governance evidence needs owner confirmation",
        message: "No company-specific governance facts are inferred. Confirm board, compliance, and risk-framework evidence before using this planning profile.",
        category: "risk",
        type: "governance-snapshot",
      }] : []),
      ...(needsOcmReview ? [{
        id: `${configId}-planning-ocm-review`,
        title: "Change and adoption baselines need owner confirmation",
        message: "Employee readiness, engagement, training completion, and adoption rates are not inferred. Add approved baselines before reporting outcomes.",
        category: "quality",
        type: "ocm-snapshot",
      }] : []),
    ];
    const existingAlerts = await tx.select({ id: alerts.id, metadata: alerts.metadata }).from(alerts)
      .where(eq(alerts.configId, configId));
    const alertIds = new Set(existingAlerts.map((row) => row.id));
    const hasLeadershipInsight = existingAlerts.some((row) => {
      try {
        return JSON.parse(row.metadata || "{}")?.type === "leadership-insight";
      } catch {
        return false;
      }
    });
    if (!hasLeadershipInsight) {
      alertDefs.push({
        id: `${configId}-planning-leadership-review`,
        title: "Leadership priorities need source validation",
        message: "No source-verified executive statement was available. Confirm strategic priorities with company leadership before presenting them as leadership insight.",
        category: "agent",
        type: "leadership-insight-gap",
      });
    }
    for (const item of alertDefs) {
      if (alertIds.has(item.id)) continue;
      const inserted = await tx.insert(alerts).values({
        id: item.id,
        configId,
        title: item.title,
        message: item.message,
        severity: "info",
        category: item.category,
        status: "active",
        source: "modeled-planning",
        metadata: JSON.stringify({
          type: item.type,
          source: MODELED_SOURCE,
          configId,
        }),
      }).onConflictDoNothing().returning({ id: alerts.id });
      if (item.type === "governance-snapshot") counts.governanceAlertsAdded += inserted.length;
      if (item.type === "ocm-snapshot") counts.ocmAlertsAdded += inserted.length;
    }

    const memoryRows = await tx.select().from(agentMemory).where(sql`
      ${agentMemory.configId} = ${configId}
      OR ${agentMemory.metadata}::text LIKE ${`%"configId":"${configId}"%`}
    `);
    const memoryAgentIds = new Set(memoryRows.map((row) => row.agentId));
    for (const agentId of ["governance", "ocm", "okr", "finops"]) {
      if (memoryAgentIds.has(agentId)) continue;
      const inserted = await tx.insert(agentMemory).values({
        id: `${configId}-planning-memory-${agentId}`,
        configId,
        agentId,
        memoryType: "onboarding-guidance",
        targetType: "company",
        targetName: config.companyName,
        content: "Distinguish source-reported company facts from modeled planning records. Do not infer financial returns, approvals, employee measures, or executive statements.",
        confidence: "1.00",
        metadata: JSON.stringify({ source: "tenant-planning-completeness", configId, modeled: true }),
      }).onConflictDoNothing().returning({ id: agentMemory.id });
      counts.agentMemoriesAdded += inserted.length;
    }

    const taskRows = await tx.select({ assignedAgent: agentTaskQueue.assignedAgent })
      .from(agentTaskQueue).where(eq(agentTaskQueue.configId, configId));
    const taskAgentIds = new Set(taskRows.map((row) => row.assignedAgent));
    for (const agentId of ["finops", "planning", "governance", "ocm", "tmo", "okr"]) {
      if (taskAgentIds.has(agentId)) continue;
      const inserted = await tx.insert(agentTaskQueue).values({
        id: `${configId}-planning-task-${agentId}`,
        configId,
        assignedAgent: agentId,
        taskType: "onboarding_review",
        priority: "medium",
        status: "completed",
        targetType: "company",
        targetId: configId,
        targetName: config.companyName,
        description: "Source-validation checklist added during tenant repair; no external action was taken.",
        reasoning: "Review modeled planning records with the owner before operational use.",
        delegatedBy: "tenant-planning-completeness",
      }).onConflictDoNothing().returning({ id: agentTaskQueue.id });
      counts.agentTasksAdded += inserted.length;
    }

    const activityRows = await tx.select({ id: agentActivityLog.id }).from(agentActivityLog)
      .where(eq(agentActivityLog.configId, configId)).limit(1);
    if (activityRows.length === 0) {
      const inserted = await tx.insert(agentActivityLog).values({
        id: `${configId}-planning-agent-activity`,
        configId,
        eventType: "detection",
        primaryAgentId: "system",
        primaryAgentName: "System Orchestrator",
        summary: "Tenant planning completeness was repaired. Source-validation guidance was recorded; no agent action was executed.",
        details: JSON.stringify({ configId, source: "tenant-planning-completeness", modeled: true }),
      }).onConflictDoNothing().returning({ id: agentActivityLog.id });
      counts.agentActivityLogsAdded = inserted.length;
    }

    return counts;
  });
}
