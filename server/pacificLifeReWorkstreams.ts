import { and, eq } from "drizzle-orm";
import {
  arts,
  dependencies,
  divisionOkrs,
  divisions,
  portfolios,
  projects,
  risks,
  strategicThemes,
  teams,
  valueStreams,
  whiteLabelConfigs,
} from "@shared/schema";
import { db } from "./db";

export const PACIFIC_LIFE_RE_CONFIG_ID = "915234c6-c6d5-475c-99b1-59d117a28e42";
export const PACIFIC_LIFE_RE_COMPANY = "Pacific Life";

const ANNUAL_REPORT_URL =
  "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Annual_Report.pdf";
const BLOCK_DEAL_URL =
  "https://www.pacificlifere.com/news/Pacific-Life-Re-Announces-Third-Block-Reinsurance-Deal-with-Tokio-Marine-and-Nichido-Life/_3_.html";
const FLOW_DEAL_URL =
  "https://www.pacificlifere.com/news/Pacific-Life-Re-Completes-its-Third-Asset-Intensive-Flow-Reinsurance-Transaction-in-Japan/_3_.html";
const PLANNING_DISCLOSURE =
  "PROPOSED WORKSTREAM: delivery budget, schedule, ownership, progress, health, ROI, milestones, and completion measures are modeled planning, not Pacific Life-reported facts.";

type Provenance = {
  id: string;
  title: string;
  publicationDate: string;
  url: string;
  printedPage?: number;
  exactQuote: string;
  availabilityNote?: string;
};

export const PACIFIC_LIFE_RE_SOURCE_REGISTRY: readonly Provenance[] = [
  {
    id: "AR2025-P12",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 12,
    exactQuote:
      "UnderwriteMe AI Engine developed and tested, securing first client for an AI-driven underwriting assessment capability with further pilots in progress",
  },
  {
    id: "AR2025-P12-INDIA",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 12,
    exactQuote:
      "Continued growth in Protection, including serving the India market by signing first treaties with three of the top five insurers",
  },
  {
    id: "AR2025-P12-JAPAN",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 12,
    exactQuote:
      "Strong diversification of sales for Savings & Retirement with several deals in Japan and the Netherlands, including the largest funded reinsurance deal ever for Pacific Life at $1.4 billion in Japan",
  },
  {
    id: "AR2025-P3-NETHERLANDS",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 3,
    exactQuote: "executed several longevity transactions in the Netherlands",
  },
  {
    id: "AR2025-P12-CAPITAL",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 12,
    exactQuote: "Expansion of Capital Solutions, with deals across three continents",
  },
  {
    id: "AR2025-P8-CYBER",
    title: "Pacific Life 2025 Annual Report",
    publicationDate: "2025",
    url: ANNUAL_REPORT_URL,
    printedPage: 8,
    exactQuote: "Strengthening cybersecurity to protect customer trust and reinforce business resilience",
  },
  {
    id: "PLRE-2026-06-09-BLOCK",
    title: "Pacific Life Re Announces Third Block Reinsurance Deal with Tokio Marine & Nichido Life",
    publicationDate: "2026-06-09",
    url: BLOCK_DEAL_URL,
    exactQuote:
      "this deal covers in-force whole of life policies and will help Anshin Life reduce its portfolio’s long-term interest rate risk, while continuing to support and protect policyholders. The deal will also contribute to the advancement of the insurance company’s asset-liability management capabilities.",
    availabilityNote:
      "Publisher page verified by a normal GET; its Imperva edge may reject some browser or network clients.",
  },
  {
    id: "PLRE-2026-08-19-FLOW",
    title: "Pacific Life Re Completes its Third Asset-Intensive Flow Reinsurance Transaction in Japan",
    publicationDate: "2026-08-19",
    url: FLOW_DEAL_URL,
    exactQuote:
      "today announces the successful completion of its third asset-intensive flow reinsurance transaction in Japan",
    availabilityNote:
      "Publisher page verified by a normal GET; its Imperva edge may reject some browser or network clients.",
  },
] as const;

type WorkstreamDefinition = {
  suffix: string;
  name: string;
  context: string;
  proposal: string;
  sourceIds: string[];
  okr: "growth" | "transactions";
  team: "ai" | "india" | "solutions";
  theme: string;
};

const WORKSTREAMS: readonly WorkstreamDefinition[] = [
  {
    suffix: "re-japan-alm",
    name: "Japan Funded Reinsurance & ALM Assurance",
    context:
      "Reported history: Pacific Life reported several Japan deals in 2025. Official announcements dated June 9, 2026 and August 19, 2026 subsequently confirmed a third Anshin Life block deal and completion of a third asset-intensive flow transaction in Japan. Transaction notionals are context, never project budget.",
    proposal:
      "Model a finite post-transaction assurance workstream for repeatable flow operations, asset-liability management controls, administration, and management information.",
    sourceIds: ["AR2025-P12-JAPAN", "PLRE-2026-06-09-BLOCK", "PLRE-2026-08-19-FLOW"],
    okr: "transactions",
    team: "solutions",
    theme: "Global Reinsurance Solutions",
  },
  {
    suffix: "re-netherlands-longevity",
    name: "Netherlands Longevity Risk Data Operations",
    context: "Reported history: Pacific Life stated that it executed several longevity transactions in the Netherlands.",
    proposal:
      "Model post-close longevity data-quality, exposure-monitoring, administration, and reporting controls; this is not an assertion of a known data issue.",
    sourceIds: ["AR2025-P3-NETHERLANDS"],
    okr: "transactions",
    team: "solutions",
    theme: "Global Reinsurance Solutions",
  },
  {
    suffix: "re-capital-controls",
    name: "Global Capital Solutions Control Framework",
    context: "Reported history: Pacific Life reported Capital Solutions deals across three continents.",
    proposal:
      "Model cross-region deal intake, decision-right, handoff, control-evidence, and portfolio-reporting practices; this is not a reported control deficiency.",
    sourceIds: ["AR2025-P12-CAPITAL"],
    okr: "growth",
    team: "solutions",
    theme: "Global Reinsurance Solutions",
  },
  {
    suffix: "re-ai-governance",
    name: "AI Underwriting Model Governance & Privacy",
    context:
      "Reported history: the UnderwriteMe AI Engine was developed and tested, secured a first client, and had further pilots in progress.",
    proposal:
      "Model governance for pilot acceptance, human underwriting review, model oversight, privacy, security, and production-readiness; this is not a reported incident or deficiency.",
    sourceIds: ["AR2025-P12"],
    okr: "growth",
    team: "ai",
    theme: "Responsible Reinsurance Technology",
  },
  {
    suffix: "re-operational-resilience",
    name: "Reinsurance Operational Resilience & Cyber Controls",
    context:
      "Reported context: Pacific Life identified strengthening cybersecurity to protect customer trust and reinforce business resilience as an enterprise priority in its 2025 Annual Report, printed page 8.",
    proposal:
      "Model resilience and cybersecurity control application for Re underwriting, claims, treaty, and asset-intensive operations; this is not an assertion of a known company incident.",
    sourceIds: ["AR2025-P8-CYBER", "PLRE-2026-08-19-FLOW"],
    okr: "transactions",
    team: "solutions",
    theme: "Responsible Reinsurance Technology",
  },
] as const;

export const PACIFIC_LIFE_RE_PROJECT_PLAN = [
  {
    suffix: "PROJ-RE-001",
    name: "UnderwriteMe AI Engine",
    kind: "reported initiative with modeled follow-on delivery",
    sourceIds: ["AR2025-P12"],
  },
  {
    suffix: "PROJ-RE-002",
    name: "India Market Protection Expansion",
    kind: "reported achievement with modeled follow-on integration",
    sourceIds: ["AR2025-P12-INDIA"],
  },
  {
    suffix: "DIV-RE-segproj-2",
    name: "Reinsurance Customer Self-Service & Retention",
    kind: "proposed discovery only; not a reported initiative",
    sourceIds: [],
  },
  ...WORKSTREAMS.map(({ suffix, name, sourceIds }) => ({
    suffix,
    name,
    kind: "proposed workstream informed by reported facts",
    sourceIds,
  })),
] as const;

export function isPacificLifeReTarget(configId: string, companyName: string): boolean {
  return configId === PACIFIC_LIFE_RE_CONFIG_ID && companyName === PACIFIC_LIFE_RE_COMPANY;
}

const sourceById = new Map(PACIFIC_LIFE_RE_SOURCE_REGISTRY.map((source) => [source.id, source]));

function provenanceFor(sourceIds: readonly string[]) {
  return sourceIds.map((id) => sourceById.get(id)).filter((source): source is Provenance => Boolean(source));
}

export function buildPacificLifeReGroundedPlan(existing: Record<string, any> = {}) {
  return {
    ...existing,
    pacificLifeReWorkstreams: {
      classification:
        "Reported business context is separate from proposed/modelled delivery. A transaction notional is never a project budget.",
      sources: PACIFIC_LIFE_RE_SOURCE_REGISTRY,
      projects: PACIFIC_LIFE_RE_PROJECT_PLAN.map((project) => ({
        id: `${PACIFIC_LIFE_RE_CONFIG_ID}-${project.suffix}`,
        name: project.name,
        classification: project.kind,
        provenance: provenanceFor(project.sourceIds),
        deliveryFields:
          "Any budget, schedule, owner, progress, ROI, health, milestone, feature, story, task, or resource data is modeled planning and not company-reported.",
      })),
    },
  };
}

const asObject = (value: string | null | undefined): Record<string, any> => {
  try {
    const parsed = value ? JSON.parse(value) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const projectDescription = (definition: WorkstreamDefinition) => {
  const sources = provenanceFor(definition.sourceIds)
    .map((source) => `${source.title} (${source.publicationDate}) ${source.url}${source.printedPage ? ` printed p. ${source.printedPage}` : ""}: “${source.exactQuote}”`)
    .join(" | ");
  return `${definition.context} PROPOSED: ${definition.proposal} ${PLANNING_DISCLOSURE} Provenance: ${sources}`;
};

export async function ensurePacificLifeReWorkstreams(
  configId: string,
): Promise<Record<string, number>> {
  const counts = {
    config: 0,
    hierarchy: 0,
    projectsUpdated: 0,
    projectsInserted: 0,
    projectsSkippedAtCapacity: 0,
    okrsUpdated: 0,
    themesUpserted: 0,
    dependenciesUpserted: 0,
    risksUpserted: 0,
  };
  if (configId !== PACIFIC_LIFE_RE_CONFIG_ID) return counts;

  return db.transaction(async (tx) => {
    const [config] = await tx.select().from(whiteLabelConfigs).where(and(
      eq(whiteLabelConfigs.id, configId),
      eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_RE_COMPANY),
    )).for("update").limit(1);
    if (!config || !isPacificLifeReTarget(config.id, config.companyName)) return counts;

    const [division] = await tx.select().from(divisions).where(and(
      eq(divisions.configId, configId),
      eq(divisions.name, "Reinsurance"),
    )).limit(1);
    if (!division?.portfolioId) return counts;

    const [portfolio] = await tx.select().from(portfolios).where(and(
      eq(portfolios.id, division.portfolioId),
      eq(portfolios.configId, configId),
    )).limit(1);
    if (!portfolio) return counts;

    const valueStreamId = `${configId}-vs-DIV-RE`;
    const artId = `${configId}-art-DIV-RE`;
    const aiTeamId = `${configId}-team-DIV-RE-0-1`;
    const indiaTeamId = `${configId}-team-DIV-RE-0-2`;
    const solutionsTeamId = `${configId}-team-DIV-RE-solutions`;

    await tx.update(valueStreams).set({
      portfolioId: portfolio.id,
      name: "Reinsurance Solutions",
      description:
        "Modeled SAFe value-stream container for Pacific Life Re work; not a company-reported operating-model name.",
      customerSegment: "Global life insurance and reinsurance companies",
      valueProposition: "Modeled planning alignment to reported Reinsurance products and client partnerships.",
      owner: null,
      updatedAt: new Date(),
    }).where(and(eq(valueStreams.id, valueStreamId), eq(valueStreams.configId, configId)));
    await tx.update(arts).set({
      valueStreamId,
      portfolioId: portfolio.id,
      name: "Reinsurance ART",
      description: "Modeled delivery construct; not a company-reported organization.",
      releaseTrainEngineer: null,
      productManager: null,
      systemArchitect: null,
      updatedAt: new Date(),
    }).where(and(eq(arts.id, artId), eq(arts.configId, configId)));
    await tx.insert(teams).values({
      id: solutionsTeamId,
      artId,
      name: "Reinsurance Solutions Planning Team",
      description: "Modeled delivery team with no inferred named personnel.",
      type: "shared-services",
      scrumMaster: null,
      productOwner: null,
      techLead: null,
      configId,
    }).onConflictDoUpdate({
      target: teams.id,
      set: {
        artId,
        name: "Reinsurance Solutions Planning Team",
        description: "Modeled delivery team with no inferred named personnel.",
        scrumMaster: null,
        productOwner: null,
        techLead: null,
        updatedAt: new Date(),
      },
    });
    counts.hierarchy = 3;

    const divisionOkrRows = await tx.select().from(divisionOkrs).where(and(
      eq(divisionOkrs.divisionId, division.id),
      eq(divisionOkrs.configId, configId),
    ));
    const growthOkr = divisionOkrRows.find((okr) =>
      /protection|capital solutions/i.test(okr.objective));
    const transactionOkr = divisionOkrRows.find((okr) =>
      okr.id !== growthOkr?.id && /transaction|savings|funded|longevity/i.test(okr.objective));
    const okrDefinitions = [
      growthOkr && {
        row: growthOkr,
        objective: "MODELED PLANNING: Advance protection reinsurance and capital solutions globally",
        keyResults: [
          { result: "Plan follow-on integration after the reported India first treaties", classification: "modeled planning" },
          { result: "Plan controls supporting reported Capital Solutions expansion", classification: "modeled planning" },
          { result: "Govern further UnderwriteMe pilots reported as in progress", classification: "modeled planning" },
        ],
      },
      transactionOkr && {
        row: transactionOkr,
        objective: "MODELED PLANNING: Integrate reported savings, funded reinsurance, and longevity transactions",
        keyResults: [
          { result: "Plan assurance for reported Japan block and flow transaction operations", classification: "modeled planning" },
          { result: "Plan post-close operations for reported Netherlands longevity transactions", classification: "modeled planning" },
        ],
      },
    ].filter(Boolean) as Array<{ row: typeof divisionOkrs.$inferSelect; objective: string; keyResults: any[] }>;
    for (const definition of okrDefinitions) {
      await tx.update(divisionOkrs).set({
        objective: definition.objective,
        keyResults: JSON.stringify(definition.keyResults),
        owner: null,
        dueDate: null,
      }).where(and(eq(divisionOkrs.id, definition.row.id), eq(divisionOkrs.configId, configId)));
      counts.okrsUpdated++;
    }
    const growthOkrId = growthOkr?.id;
    const transactionOkrId = transactionOkr?.id;

    for (const [suffix, name, linkedOkrId] of [
      ["re-global-solutions", "Global Reinsurance Solutions", transactionOkrId],
      ["re-responsible-technology", "Responsible Reinsurance Technology", growthOkrId],
    ] as const) {
      const id = `${configId}-theme-${suffix}`;
      await tx.insert(strategicThemes).values({
        id,
        portfolioId: portfolio.id,
        name,
        description: `${PLANNING_DISCLOSURE} Informed by the embedded Pacific Life Re source registry.`,
        timeHorizon: null,
        budgetAllocation: null,
        status: "planned",
        linkedOkrIds: JSON.stringify(linkedOkrId ? [linkedOkrId] : []),
        configId,
      }).onConflictDoUpdate({
        target: strategicThemes.id,
        set: {
          portfolioId: portfolio.id,
          name,
          description: `${PLANNING_DISCLOSURE} Informed by the embedded Pacific Life Re source registry.`,
          timeHorizon: null,
          budgetAllocation: null,
          status: "planned",
          linkedOkrIds: JSON.stringify(linkedOkrId ? [linkedOkrId] : []),
          updatedAt: new Date(),
        },
      });
      counts.themesUpserted++;
    }

    const existingProjects = await tx.select({ id: projects.id }).from(projects).where(and(
      eq(projects.configId, configId),
      eq(projects.divisionId, division.id),
    ));
    let projectCount = existingProjects.length;
    const commonLinks = {
      divisionId: division.id,
      portfolioId: portfolio.id,
      valueStreamId,
      artId,
      artName: "Reinsurance ART",
    };

    const existingCorrections = [
      {
        id: `${configId}-PROJ-RE-001`,
        name: "UnderwriteMe AI Engine",
        teamId: aiTeamId,
        portfolioTheme: "Responsible Reinsurance Technology",
        okrObjective: okrDefinitions.find((item) => item.row.id === growthOkrId)?.objective ?? null,
        okrKeyResult: "Govern further UnderwriteMe pilots reported as in progress",
        description:
          "REPORTED: UnderwriteMe AI Engine was developed and tested, secured its first client, and had further pilots in progress (Pacific Life 2025 Annual Report, printed p. 12). PROPOSED FOLLOW-ON: pilot governance and production readiness. " +
          PLANNING_DISCLOSURE,
      },
      {
        id: `${configId}-PROJ-RE-002`,
        name: "India Market Protection Expansion",
        teamId: indiaTeamId,
        portfolioTheme: "Global Reinsurance Solutions",
        okrObjective: okrDefinitions.find((item) => item.row.id === growthOkrId)?.objective ?? null,
        okrKeyResult: "Plan follow-on integration after the reported India first treaties",
        description:
          "REPORTED ACHIEVEMENT: Pacific Life was already serving India after signing first treaties with three of the top five insurers (Pacific Life 2025 Annual Report, printed p. 12). PROPOSED FOLLOW-ON: treaty integration, administration, controls, client servicing, and further-growth planning; the first treaties are not pending. " +
          PLANNING_DISCLOSURE,
      },
      {
        id: `${configId}-DIV-RE-segproj-2`,
        name: "Reinsurance Customer Self-Service & Retention",
        teamId: solutionsTeamId,
        portfolioTheme: "Global Reinsurance Solutions",
        okrObjective: null,
        okrKeyResult: null,
        description:
          "PROPOSED DISCOVERY ONLY — NOT A REPORTED PACIFIC LIFE INITIATIVE: investigate actual Re client-servicing and retention needs before selecting any self-service solution. " +
          PLANNING_DISCLOSURE,
      },
    ];
    for (const correction of existingCorrections) {
      const updated = await tx.update(projects).set({
        ...commonLinks,
        ...correction,
        keyOutcomes: JSON.stringify({
          classification: correction.description.startsWith("PROPOSED") ? "modeled planning only" : "reported context plus modeled follow-on",
          provenance: correction.id.endsWith("001")
            ? provenanceFor(["AR2025-P12"])
            : correction.id.endsWith("002")
              ? provenanceFor(["AR2025-P12-INDIA"])
              : [],
        }),
        collaborators: null,
      }).where(and(eq(projects.id, correction.id), eq(projects.configId, configId))).returning({ id: projects.id });
      counts.projectsUpdated += updated.length;
    }

    for (const definition of WORKSTREAMS) {
      const id = `${configId}-${definition.suffix}`;
      const [present] = await tx.select({ id: projects.id }).from(projects).where(and(
        eq(projects.id, id),
        eq(projects.configId, configId),
      )).limit(1);
      const okrObjective = definition.okr === "growth"
        ? okrDefinitions.find((item) => item.row.id === growthOkrId)?.objective
        : okrDefinitions.find((item) => item.row.id === transactionOkrId)?.objective;
      const values = {
        name: definition.name,
        description: projectDescription(definition),
        status: "planning",
        ...commonLinks,
        teamId: definition.team === "ai" ? aiTeamId : definition.team === "india" ? indiaTeamId : solutionsTeamId,
        priority: "medium",
        portfolioTheme: definition.theme,
        safeStage: "funnel",
        okrObjective: okrObjective ?? null,
        okrKeyResult: `MODELED PLANNING: ${definition.proposal}`,
        okrProgress: null,
        startDate: null,
        endDate: null,
        expectedRoi: null,
        roiValue: null,
        budgetSpent: null,
        budgetTotal: null,
        nextMilestone: "Modeled planning; not company-reported",
        valueStatus: "modeled-planning",
        keyOutcomes: JSON.stringify({
          classification: "proposed workstream informed by reported facts",
          reportedContext: definition.context,
          provenance: provenanceFor(definition.sourceIds),
        }),
        collaborators: null,
        riskMitigation:
          "MODELED PLANNING controls only; no known company incident or deficiency is asserted.",
        scopeDelivered: null,
        scopeTotal: null,
        deliverablesDone: null,
        deliverablesTotal: null,
        configId,
      };
      if (present) {
        await tx.update(projects).set(values).where(and(eq(projects.id, id), eq(projects.configId, configId)));
        counts.projectsUpdated++;
      } else if (projectCount < 8) {
        await tx.insert(projects).values({ id, ...values });
        counts.projectsInserted++;
        projectCount++;
      } else {
        counts.projectsSkippedAtCapacity++;
      }
    }

    const insertedProjectIds = new Set(
      (await tx.select({ id: projects.id }).from(projects).where(and(
        eq(projects.configId, configId),
        eq(projects.divisionId, division.id),
      ))).map((row) => row.id),
    );
    const dependencyDefinitions = [
      {
        suffix: "ai-governance-underwriteme",
        projectId: `${configId}-re-ai-governance`,
        targetProjectId: `${configId}-PROJ-RE-001`,
        name: "Modeled governance relationship to UnderwriteMe pilots",
        description: "MODELED PLANNING dependency; reflects a logical operating relationship, not a reported delivery dependency.",
      },
      {
        suffix: "japan-capital-controls",
        projectId: `${configId}-re-japan-alm`,
        targetProjectId: `${configId}-re-capital-controls`,
        name: "Modeled alignment with cross-region Capital Solutions controls",
        description: "MODELED PLANNING relationship; not a reported blocker or incident.",
      },
    ];
    for (const definition of dependencyDefinitions) {
      if (!insertedProjectIds.has(definition.projectId) || !insertedProjectIds.has(definition.targetProjectId)) continue;
      const id = `${configId}-dep-re-${definition.suffix}`;
      await tx.insert(dependencies).values({
        id,
        projectId: definition.projectId,
        targetProjectId: definition.targetProjectId,
        name: definition.name,
        dependencyType: "related",
        status: "planning",
        description: definition.description,
        impactIfDelayed: "Not assessed; modeled planning only.",
        configId,
      }).onConflictDoUpdate({
        target: dependencies.id,
        set: {
          projectId: definition.projectId,
          targetProjectId: definition.targetProjectId,
          name: definition.name,
          dependencyType: "related",
          status: "planning",
          description: definition.description,
          impactIfDelayed: "Not assessed; modeled planning only.",
        },
      });
      counts.dependenciesUpserted++;
    }

    const riskDefinitions = [
      {
        suffix: "ai-governance",
        projectId: `${configId}-re-ai-governance`,
        name: "Proposed model-governance and privacy control design",
        mitigation: "MODELED PLANNING: define human review, privacy, security, monitoring, and pilot acceptance controls.",
      },
      {
        suffix: "operational-resilience",
        projectId: `${configId}-re-operational-resilience`,
        name: "Proposed operational-resilience control design",
        mitigation: "MODELED PLANNING: assess recovery, cyber, access, monitoring, and control-evidence needs.",
      },
      {
        suffix: "japan-alm",
        projectId: `${configId}-re-japan-alm`,
        name: "Proposed ALM assurance scope",
        mitigation: "MODELED PLANNING: define administration, ALM, data, and reporting assurance; no control issue is asserted.",
      },
    ];
    for (const definition of riskDefinitions) {
      if (!insertedProjectIds.has(definition.projectId)) continue;
      const id = `${configId}-risk-re-${definition.suffix}`;
      await tx.insert(risks).values({
        id,
        projectId: definition.projectId,
        name: definition.name,
        probability: "not-assessed",
        impact: "not-assessed",
        status: "planning",
        mitigation: definition.mitigation,
        owner: null,
        configId,
      }).onConflictDoUpdate({
        target: risks.id,
        set: {
          projectId: definition.projectId,
          name: definition.name,
          probability: "not-assessed",
          impact: "not-assessed",
          status: "planning",
          mitigation: definition.mitigation,
          owner: null,
        },
      });
      counts.risksUpserted++;
    }

    const groundedFacts = buildPacificLifeReGroundedPlan(asObject(config.groundedFacts));
    await tx.update(whiteLabelConfigs).set({
      groundedFacts: JSON.stringify(groundedFacts),
      updatedAt: new Date(),
    }).where(and(
      eq(whiteLabelConfigs.id, configId),
      eq(whiteLabelConfigs.companyName, PACIFIC_LIFE_RE_COMPANY),
    ));
    counts.config = 1;
    return counts;
  });
}