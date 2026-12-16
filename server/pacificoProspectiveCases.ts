import { eq } from "drizzle-orm";
import {
  businessCases,
  dependencies,
  divisions,
  features,
  milestones,
  projectFinancials,
  projects,
  resources,
  risks,
  stories,
  whiteLabelConfigs,
} from "../shared/schema";
import {
  calculatePacificoCaseFinancials,
  PACIFICO_CONFIG_ID,
  PACIFICO_PROSPECTIVE_CASES,
  PACIFICO_REPORTS,
  type PacificoDivisionKey,
  type PacificoProspectiveCaseSpec,
} from "../shared/pacificoProspectiveCaseCatalog";
import { db } from "./db";

const DIVISION_SUFFIXES: Record<PacificoDivisionKey, string> = {
  general: "ramos-generales",
  life: "ramos-de-vida",
  health: "reinsurance",
};

const DIVISION_NAMES: Record<PacificoDivisionKey, string> = {
  general: "Ramos Generales",
  life: "Ramos de Vida",
  health: "Salud",
};

function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

function caseValues(spec: PacificoProspectiveCaseSpec, divisionId: string) {
  const projectId = `${PACIFICO_CONFIG_ID}-prospective-${spec.slug}`;
  const caseId = `${projectId}-case`;
  const financials = calculatePacificoCaseFinancials(spec);
  const startDate = new Date(Date.UTC(2027, spec.startMonth - 1, 1));
  const endDate = addMonths(startDate, spec.durationMonths);
  const reportLink = spec.reportUrl === PACIFICO_REPORTS.integrated2024
    ? PACIFICO_REPORTS.integrated2024
    : spec.reportUrl === PACIFICO_REPORTS.responsibleInvestment2025
      ? PACIFICO_REPORTS.responsibleInvestment2025
      : PACIFICO_REPORTS.integrated2025;
  const strategicObjective = spec.division === "health"
    ? "Improve health-member experience and operating efficiency"
    : spec.division === "life"
      ? "Grow protection and retirement products through convenient, suitable journeys"
      : "Grow and diversify general insurance through responsive distribution and claims";
  const criteria = [
    {
      criterion: "Evidence-backed strategic fit",
      weight: 25,
      score: spec.strategicFit,
      evidence: spec.reportBasis,
    },
    {
      criterion: "Indicative five-year economics",
      weight: 25,
      score: Math.max(25, Math.min(88, Math.round(58 + financials.roiPct * 0.22))),
      evidence: `Planning scenario: S/ ${spec.investmentM.toFixed(1)}M initial investment, S/ ${spec.annualGrossBenefitM.toFixed(1)}M mature annual gross benefit, and S/ ${spec.annualOperatingCostM.toFixed(1)}M annual operating cost. Not an approved forecast.`,
    },
    {
      criterion: "Control and regulatory design",
      weight: 20,
      score: spec.controlReadiness,
      evidence: "Initial planning assessment only; Compliance, actuarial, privacy, and control owners must validate the applicable requirements.",
    },
    {
      criterion: "Delivery feasibility",
      weight: 15,
      score: spec.deliveryReadiness,
      evidence: "Proposed scope and duration only; delivery capacity, architecture, and accountable owners are not yet confirmed.",
    },
    {
      criterion: "Outcome measurement readiness",
      weight: 15,
      score: spec.measurementReadiness,
      evidence: `${spec.measure} is a proposed measure. Baseline, target, and data owner require confirmation.`,
    },
  ].map((criterion) => ({
    ...criterion,
    status: criterion.score >= 72 ? "met" : criterion.score >= 45 ? "partial" : "not-met",
  }));
  const score = Math.round(criteria.reduce((sum, criterion) => sum + criterion.score * criterion.weight / 100, 0));
  const meets = criteria.filter((criterion) => criterion.status === "met").length;
  const phases = [
    "Sponsor, scope, and baseline",
    "Product, data, and control design",
    "Pilot and acceptance",
    "Scale decision and benefits tracking",
  ];
  const durations = [0, 2, 5, 8];
  const pipelineSchedule = phases.map((phase, index) => {
    const phaseStart = addMonths(startDate, durations[index]);
    const phaseEnd = addMonths(startDate, Math.min(spec.durationMonths, durations[index] + (index === 0 ? 2 : 3)));
    return {
      phase,
      plannedStart: phaseStart.toISOString().slice(0, 10),
      plannedEnd: phaseEnd.toISOString().slice(0, 10),
      confidence: [66, 58, 48, 42][index],
      dependencies: index === 0
        ? ["Sponsor assignment", "Finance-approved baseline"]
        : [`${phases[index - 1]} decision`],
      resourceConflicts: index === 2 ? ["Pilot capacity and business-owner availability require confirmation"] : [],
      riskFactors: [spec.firstRisk, spec.secondRisk],
    };
  });
  const totalGrossBenefit = financials.years.reduce((sum, year) => sum + year.grossBenefitM, 0);
  const benefitShares = [
    { label: "Premium contribution and retention", share: 0.45 },
    { label: "Claims or service productivity", share: 0.35 },
    { label: "Risk, quality, or experience improvement", share: 0.2 },
  ];
  const investmentShares = [
    { category: "Product, workflow, and integration", share: 0.5 },
    { category: "Data, controls, and reporting", share: 0.3 },
    { category: "Change, training, and pilot readiness", share: 0.2 },
  ];
  const payback = financials.paybackMonths == null
    ? "Beyond five-year planning horizon"
    : `${financials.paybackMonths.toFixed(1)} months`;
  const roiText = `${financials.roiPct.toFixed(1)}%`;
  const npvText = `S/ ${financials.npvM.toFixed(1)}M`;
  const irrText = financials.irrPct == null ? "Not calculable" : `${financials.irrPct.toFixed(1)}%`;
  const monthlyDates = [0, 3, 6, spec.durationMonths].map((month) => addMonths(startDate, month));

  return {
    projectId,
    caseId,
    financials,
    project: {
      id: projectId,
      configId: PACIFICO_CONFIG_ID,
      name: spec.name,
      description: `${spec.purpose}\n\nEvidence basis: ${spec.reportBasis}\nSource: ${reportLink}\nFinancial estimates, schedule, scope and benefits are proposed planning assumptions, not reported results or approved commitments.`,
      divisionId,
      businessUnitId: divisionId,
      status: "planning",
      priority: spec.strategicFit >= 85 ? "high" : "medium",
      startDate,
      endDate,
      safeStage: "funnel",
      budgetTotal: spec.investmentM.toFixed(1),
      budgetUnit: "M",
      budgetSpent: null,
      expectedRoi: roiText,
      predictability: null,
      velocity: null,
      flowEfficiency: null,
      okrObjective: strategicObjective,
      okrKeyResult: `Set an approved baseline and target for ${spec.measure.toLowerCase()}.`,
      scopeTotal: 9,
      scopeUnit: "planned stories",
      scopeDelivered: 0,
      deliverablesDone: 0,
      deliverablesTotal: 3,
      timelineElapsed: 0,
      timelineTotal: spec.durationMonths,
      nextMilestone: "Sponsor, scope, and baseline review",
      strategicAlignment: spec.strategicFit,
      aiInsight: "Prospective initiative. Funding, sponsor, baselines, and delivery actuals have not been approved or recorded.",
      riskMitigation: `${spec.firstRiskMitigation} ${spec.secondRiskMitigation}`,
    },
    businessCase: {
      id: caseId,
      configId: PACIFICO_CONFIG_ID,
      name: spec.name,
      description: spec.purpose,
      category: spec.category,
      divisionId,
      divisionName: DIVISION_NAMES[spec.division],
      status: "draft",
      riskLevel: "not-assessed",
      investment: `S/ ${spec.investmentM.toFixed(1)}M`,
      expectedRoi: roiText,
      npv: npvText,
      irr: irrText,
      paybackPeriod: payback,
      aiScore: String(score),
      goNoGoScore: `${meets}/${criteria.length}`,
      healthFlags: [],
      competitiveContext:
        "Growth hypothesis only: validate incremental conversion, retention, service quality, and contribution margin against Pacífico's own approved baseline; no competitor benchmark is assumed.",
      regulatoryImpact:
        "Planning review required for applicable SBS insurance rules, customer disclosures, privacy and data protection, information security, and actuarial controls. No regulatory or compliance approval is implied.",
      nextMilestone: `Confirm sponsor, scope, baseline, and controls — target ${startDate.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} 2027`,
      source: `${spec.reportBasis} Official report: ${reportLink} The source supports the strategic rationale only; this initiative, its financial estimates, schedule, and targets are proposed assumptions.`,
      sponsor: `${DIVISION_NAMES[spec.division]} sponsor — unassigned`,
      score,
      strategicAlignment: spec.strategicFit,
      governanceStage: "Prospective — draft for assessment",
      benefitCategories: benefitShares.map((item) => ({
        label: `${item.label} (modeled five-year benefit)`,
        value: Math.round(totalGrossBenefit * 1_000_000 * item.share),
        type: "financial",
      })),
      investmentBreakdown: investmentShares.map((item) => {
        const capex = Math.round(spec.investmentM * 1_000_000 * item.share);
        const annualOpex = Math.round(spec.annualOperatingCostM * 1_000_000 * item.share);
        return {
          category: item.category,
          capex,
          opex: annualOpex * 3,
          year1: capex + annualOpex,
          year2: annualOpex,
          year3: annualOpex,
        };
      }),
      goNoGoCriteria: criteria,
      stakeholderFeedback: [
        {
          name: "Business sponsor — unassigned",
          role: "Business owner",
          vote: "pending",
          comment: "Prospective case; assign an owner before formal review.",
        },
        {
          name: "Finance reviewer — unassigned",
          role: "Finance",
          vote: "pending",
          comment: "Validate the modeled assumptions and baseline before any funding decision.",
        },
        {
          name: "Control reviewer — unassigned",
          role: "Risk and compliance",
          vote: "pending",
          comment: "Confirm applicable controls and review scope before pilot approval.",
        },
      ],
      pipelineSchedule,
      aiRecommendations: [
        {
          title: "Confirm the business owner and target population",
          category: "governance",
          priority: "high",
          impact: "Prevents the case from being mistaken for an approved delivery commitment.",
          recommendation: "Assign a segment sponsor and define the initial customer, policy, or provider cohort.",
        },
        {
          title: "Validate the value model against Pacífico baselines",
          category: "financial",
          priority: "high",
          impact: `${spec.measure}; modeled values are estimates and must be independently checked.`,
          recommendation: "Have Finance and the relevant operating team validate volumes, contribution, costs, and measurement method.",
        },
        {
          title: "Complete control and data reviews before a pilot",
          category: "risk",
          priority: "medium",
          impact: "Reduces customer, operational, privacy, and regulatory exposure.",
          recommendation: "Record applicable actuarial, compliance, privacy, security, and operational approvals before release.",
        },
      ],
      linkedProjects: [spec.name],
    },
    projectFinancials: {
      id: `${projectId}-financials`,
      projectId,
      configId: PACIFICO_CONFIG_ID,
      capitalex: (spec.investmentM * 0.75).toFixed(1),
      opex: spec.annualOperatingCostM.toFixed(1),
      contingency: (spec.investmentM * 0.1).toFixed(1),
      npv: financials.npvM.toFixed(1),
      irr: financials.irrPct == null ? null : financials.irrPct.toFixed(1),
      paybackMonths: financials.paybackMonths == null ? null : financials.paybackMonths.toFixed(1),
    },
    features: spec.features.map((name, index) => ({
      id: `${projectId}-feature-${index + 1}`,
      configId: PACIFICO_CONFIG_ID,
      projectId,
      name,
      description: `Proposed planning workstream for ${spec.name}. Validate scope, ownership, and acceptance conditions before delivery.`,
      status: "backlog",
      storyPoints: ["8", "5", "5"][index],
      completedPoints: "0",
      priority: index === 0 ? "high" : "medium",
      targetPi: "2027",
      acceptanceCriteria: "Business owner approves representative scenarios, controls, data quality, and outcome measurement before pilot release.",
    })),
    resources: [
      ["Business product owner", "Insurance product strategy and prioritization"],
      ["Operations lead", "Current-state workflow and exception handling"],
      ["Finance analyst", "Baseline, benefit model, and value tracking"],
      ["Solution architect", "Integration, identity, and platform design"],
      ["Data and analytics lead", "Data quality, measurement, and reporting"],
      ["Risk and compliance reviewer", "Applicable regulatory and control review"],
    ].map(([role, skills], index) => ({
      id: `${projectId}-role-${index + 1}`,
      configId: PACIFICO_CONFIG_ID,
      projectId,
      name: `${role} — proposed`,
      role,
      allocation: ["0.2 FTE", "0.2 FTE", "0.1 FTE", "0.2 FTE", "0.2 FTE", "0.1 FTE"][index],
      team: `${DIVISION_NAMES[spec.division]} — proposed delivery roles`,
      skills,
    })),
    milestones: [
      "Sponsor, scope, and baseline review",
      "Product, data, and control design",
      "Pilot acceptance and measurement readiness",
      "Scale decision and benefits review",
    ].map((name, index) => ({
      id: `${projectId}-milestone-${index + 1}`,
      configId: PACIFICO_CONFIG_ID,
      projectId,
      name,
      targetDate: monthlyDates[index],
      status: "pending",
      deliverables: "Proposed milestone; date and acceptance criteria require sponsor confirmation.",
    })),
    risks: [
      {
        id: `${projectId}-risk-1`,
        configId: PACIFICO_CONFIG_ID,
        projectId,
        name: spec.firstRisk,
        probability: "medium",
        impact: "high",
        status: "open",
        mitigation: spec.firstRiskMitigation,
      },
      {
        id: `${projectId}-risk-2`,
        configId: PACIFICO_CONFIG_ID,
        projectId,
        name: spec.secondRisk,
        probability: "medium",
        impact: "medium",
        status: "open",
        mitigation: spec.secondRiskMitigation,
      },
    ],
    dependencies: spec.dependencies.map((slug, index) => ({
      id: `${projectId}-dependency-${index + 1}`,
      configId: PACIFICO_CONFIG_ID,
      projectId,
      targetProjectId: `${PACIFICO_CONFIG_ID}-prospective-${slug}`,
      name: `Proposed sequencing dependency: ${PACIFICO_PROSPECTIVE_CASES.find((item) => item.slug === slug)?.name ?? slug}`,
      dependencyType: "prerequisite",
      status: "pending",
      description: "Planning dependency only; validate with both proposed initiative owners before sequencing work.",
      impactIfDelayed: "The pilot may need to be resequenced or narrowed.",
    })),
  };
}

/**
 * Adds a development-only Pacífico planning portfolio. It is additive and
 * idempotent: existing projects and business cases are never overwritten.
 */
export async function seedPacificoProspectiveCases() {
  if (process.env.REPLIT_DEPLOYMENT === "1" || process.env.NODE_ENV === "production") {
    throw new Error("Pacífico prospective cases can only be seeded in the development database.");
  }

  return db.transaction(async (tx) => {
    const [config] = await tx.select().from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, PACIFICO_CONFIG_ID)).for("update");
    if (!config || !/pac[ií]fico/i.test(config.companyName) || config.currency !== "PEN") {
      throw new Error("The explicit Pacífico Seguros tenant with PEN currency was not found.");
    }

    const allDivisions = await tx.select().from(divisions).where(eq(divisions.configId, PACIFICO_CONFIG_ID));
    const divisionByKey = new Map<PacificoDivisionKey, typeof allDivisions[number]>();
    for (const key of Object.keys(DIVISION_SUFFIXES) as PacificoDivisionKey[]) {
      const matches = allDivisions.filter((division) => division.id.endsWith(`-${DIVISION_SUFFIXES[key]}`));
      if (matches.length !== 1 || matches[0].name !== DIVISION_NAMES[key]) {
        throw new Error(`Expected one Pacífico ${DIVISION_NAMES[key]} division; no data was written.`);
      }
      divisionByKey.set(key, matches[0]);
    }

    const currentProjects = await tx.select().from(projects).where(eq(projects.configId, PACIFICO_CONFIG_ID));
    const currentCases = await tx.select().from(businessCases).where(eq(businessCases.configId, PACIFICO_CONFIG_ID));
    for (const spec of PACIFICO_PROSPECTIVE_CASES) {
      const expectedId = `${PACIFICO_CONFIG_ID}-prospective-${spec.slug}`;
      const sameName = currentProjects.find((project) => project.name.trim().toLowerCase() === spec.name.toLowerCase());
      if (sameName && sameName.id !== expectedId) {
        throw new Error(`A Pacífico project already uses the proposed name "${spec.name}"; no data was written.`);
      }
    }

    const projectIds = new Set(currentProjects.map((project) => project.id));
    const caseIds = new Set(currentCases.map((businessCase) => businessCase.id));
    let projectsAdded = 0;
    let casesAdded = 0;
    for (const spec of PACIFICO_PROSPECTIVE_CASES) {
      const division = divisionByKey.get(spec.division)!;
      const values = caseValues(spec, division.id);
      if (!projectIds.has(values.projectId)) {
        await tx.insert(projects).values(values.project).onConflictDoNothing();
        await tx.insert(projectFinancials).values(values.projectFinancials).onConflictDoNothing();
        for (const feature of values.features) {
          await tx.insert(features).values(feature).onConflictDoNothing();
          for (const [index, storyName] of [
            "Business rules, evidence, and data",
            "Workflow, controls, and exception handling",
            "Acceptance testing and outcome measurement",
          ].entries()) {
            await tx.insert(stories).values({
              id: `${feature.id}-story-${index + 1}`,
              configId: PACIFICO_CONFIG_ID,
              projectId: values.projectId,
              featureId: feature.id,
              name: `${feature.name}: ${storyName}`,
              description: `Proposed backlog item for ${spec.name}; no delivery work has started.`,
              status: "backlog",
              storyPoints: ["3", "5", "3"][index],
              assignedTeam: `${DIVISION_NAMES[spec.division]} — proposed delivery roles`,
              acceptanceCriteria: "Owner-approved examples, controls, and measurement evidence are recorded before acceptance.",
            }).onConflictDoNothing();
          }
        }
        for (const resource of values.resources) await tx.insert(resources).values(resource).onConflictDoNothing();
        for (const milestone of values.milestones) await tx.insert(milestones).values(milestone).onConflictDoNothing();
        for (const risk of values.risks) await tx.insert(risks).values(risk).onConflictDoNothing();
        for (const dependency of values.dependencies) await tx.insert(dependencies).values(dependency).onConflictDoNothing();
        projectIds.add(values.projectId);
        projectsAdded++;
      }
      if (!caseIds.has(values.caseId)) {
        await tx.insert(businessCases).values(values.businessCase).onConflictDoNothing();
        caseIds.add(values.caseId);
        casesAdded++;
      }
    }
    return {
      tenant: config.companyName,
      divisions: Object.fromEntries([...divisionByKey].map(([key, division]) => [key, division.name])),
      proposals: PACIFICO_PROSPECTIVE_CASES.length,
      projectsAdded,
      businessCasesAdded: casesAdded,
      scope: "Pacífico tenant only; prospective planning records; no existing rows updated or deleted",
    };
  });
}
