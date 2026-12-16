import { and, eq } from "drizzle-orm";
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
  PACIFICO_GO_NO_GO_PROFILES,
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
  const gateProfile = PACIFICO_GO_NO_GO_PROFILES[spec.slug];
  if (!gateProfile || gateProfile.length !== 5 || gateProfile.reduce((sum, gate) => sum + gate.weight, 0) !== 100) {
    throw new Error(`Missing or invalid Go/No-Go profile for ${spec.slug}.`);
  }
  const signalScores = {
    strategicFit: spec.strategicFit,
    financial: Math.max(20, Math.min(88, Math.round(55 + financials.npvM / spec.investmentM * 110))),
    controlReadiness: spec.controlReadiness,
    deliveryReadiness: spec.deliveryReadiness,
    measurementReadiness: spec.measurementReadiness,
  };
  const criteria = gateProfile.map((gate) => {
    const score = signalScores[gate.signal];
    const evidence = gate.signal === "strategicFit"
      ? gate.evidence || spec.reportBasis
      : gate.signal === "financial"
        ? `Five-year planning scenario: S/ ${spec.investmentM.toFixed(1)}M initial investment; ROI ${financials.roiPct.toFixed(1)}%; NPV S/ ${financials.npvM.toFixed(2)}M; IRR ${financials.irrPct?.toFixed(1) ?? "not calculable"}%; payback ${financials.paybackMonths == null ? "beyond five years" : `${financials.paybackMonths.toFixed(1)} months`}. Assumptions are not an approved forecast.`
        : gate.evidence || `${spec.measure}; the baseline, target, owner, and evidence source remain to be validated.`;
    return {
      criterion: gate.criterion,
      weight: gate.weight,
      score,
      evidence,
      status: score >= 72 ? "met" : score >= 45 ? "partial" : "not-met",
    };
  });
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
      stakeholderFeedback: ({
        general: [
          ["Business sponsor", "Confirm the commercial cohort and broker or claims owner."],
          ["Underwriting / claims lead", "Validate appetite, exception handling, and operating capacity."],
          ["Finance / actuarial reviewer", "Validate contribution assumptions and measurement baselines."],
          ["Risk and compliance reviewer", "Confirm applicable customer, data, and insurance controls."],
        ],
        life: [
          ["Life product sponsor", "Confirm customer need, product scope, and channel ownership."],
          ["Actuarial / finance reviewer", "Validate assumptions, persistency measures, and value attribution."],
          ["Conduct and compliance reviewer", "Review advice boundaries, suitability, and disclosures."],
          ["Operations owner", "Confirm servicing, policy changes, and exception capacity."],
        ],
        health: [
          ["EPS business sponsor", "Confirm the employer, member, and provider pilot scope."],
          ["Clinical governance reviewer", "Validate clinical ownership, safety, and escalation rules."],
          ["Finance reviewer", "Validate the cost model, comparison cohort, and outcome attribution."],
          ["Privacy and compliance reviewer", "Review consent, health-data access, and provider obligations."],
        ],
      }[spec.division]).map(([role, comment]) => ({
        name: `${role} — unassigned`,
        role,
        vote: "pending",
        comment: `Prospective case; ${comment}`,
      })),
      pipelineSchedule,
      aiRecommendations: [
        {
          title: spec.features[0],
          category: "governance",
          priority: "high",
          impact: `Defines a pilot for ${spec.name}; no delivery commitment is implied.`,
          recommendation: `Assign an accountable ${DIVISION_NAMES[spec.division]} sponsor, define the target cohort, and approve the acceptance conditions for ${spec.features[0].toLowerCase()}.`,
        },
        {
          title: `Measure ${spec.measure}`,
          category: "financial",
          priority: "high",
          impact: `This measure is specific to the proposed ${spec.category.toLowerCase()} case; its baseline is not yet recorded.`,
          recommendation: `Have Finance and the ${DIVISION_NAMES[spec.division]} operating owner validate the baseline, target, data source, and contribution assumptions for ${spec.measure.toLowerCase()}.`,
        },
        {
          title: `Resolve: ${spec.firstRisk}`,
          category: "risk",
          priority: "medium",
          impact: `${spec.secondRisk}.`,
          recommendation: `${spec.firstRiskMitigation} ${spec.secondRiskMitigation}`,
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

/**
 * Refreshes only our original draft cases while their first-generation
 * identical gate template is still present. This protects any owner-edited case.
 */
export async function refreshPacificoProspectiveAssessments() {
  if (process.env.REPLIT_DEPLOYMENT === "1" || process.env.NODE_ENV === "production") {
    throw new Error("Pacífico business-case refresh is development-only.");
  }

  const previousGateNames = [
    "Evidence-backed strategic fit",
    "Indicative five-year economics",
    "Control and regulatory design",
    "Delivery feasibility",
    "Outcome measurement readiness",
  ];
  return db.transaction(async (tx) => {
    const [config] = await tx.select().from(whiteLabelConfigs)
      .where(eq(whiteLabelConfigs.id, PACIFICO_CONFIG_ID)).for("update");
    if (!config || !/pac[ií]fico/i.test(config.companyName) || config.currency !== "PEN") {
      throw new Error("The explicit Pacífico Seguros tenant with PEN currency was not found.");
    }
    const existingCases = await tx.select().from(businessCases).where(eq(businessCases.configId, PACIFICO_CONFIG_ID));
    let updated = 0;
    let preserved = 0;
    for (const spec of PACIFICO_PROSPECTIVE_CASES) {
      const divisionId = `${PACIFICO_CONFIG_ID}-${DIVISION_SUFFIXES[spec.division]}`;
      const values = caseValues(spec, divisionId);
      const current = existingCases.find((row) => row.id === values.caseId);
      if (!current) {
        throw new Error(`Expected Pacífico draft case "${spec.name}" before refreshing its assessment.`);
      }
      const currentCriteria = Array.isArray(current.goNoGoCriteria) ? current.goNoGoCriteria : [];
      const names = currentCriteria.map((criterion: any) => criterion?.criterion);
      const currentRecommendations = Array.isArray(current.aiRecommendations) ? current.aiRecommendations : [];
      const isUntouchedFirstGeneration =
        current.name === spec.name &&
        current.status === "draft" &&
        current.source?.includes("The source supports the strategic rationale only") &&
        current.linkedProjects?.length === 1 &&
        current.linkedProjects[0] === spec.name &&
        JSON.stringify(names) === JSON.stringify(previousGateNames) &&
        currentRecommendations[0]?.title === "Confirm the business owner and target population";
      if (!isUntouchedFirstGeneration) {
        preserved++;
        continue;
      }
      await tx.update(businessCases).set({
        goNoGoCriteria: values.businessCase.goNoGoCriteria,
        goNoGoScore: values.businessCase.goNoGoScore,
        score: values.businessCase.score,
        aiScore: values.businessCase.aiScore,
        aiRecommendations: values.businessCase.aiRecommendations,
        stakeholderFeedback: values.businessCase.stakeholderFeedback,
      }).where(and(
        eq(businessCases.id, values.caseId),
        eq(businessCases.configId, PACIFICO_CONFIG_ID),
      ));
      updated++;
    }
    return {
      tenant: config.companyName,
      casesUpdated: updated,
      ownerEditedCasesPreserved: preserved,
      scope: "Only the nine identified Pacífico draft cases were considered; unrelated records were not touched.",
    };
  });
}
