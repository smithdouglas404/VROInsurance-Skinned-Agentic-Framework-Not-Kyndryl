import type { Division, Project } from "@shared/schema";
import type { SegmentStrategyBrief, SegmentStrategyPriority } from "@shared/segmentStrategyBrief";
import { buildReStrategyBrief } from "./pacificLifeReStrategyBrief";
import {
  PACIFIC_LIFE_2025_CANONICAL_METRICS,
  isPacificLifeReportTarget,
} from "./pacificLifeReportReconciliation";
import { pacificLifeSegmentSource as source } from "./pacificLifeSegmentSources";

type DivisionInput = Pick<Division, "id" | "name" | "configId">;
type ProjectInput = Pick<Project, "id" | "name" | "divisionId" | "configId">;

type PriorityDefinition = Omit<SegmentStrategyPriority, "linkedProjectId" | "linkedProjectName" | "sources"> & {
  sourceIds: string[];
  projectPattern?: RegExp;
};

type SegmentDefinition = {
  purpose: string;
  summary: string;
  proofMetricKeys: string[];
  priorities: PriorityDefinition[];
};

const definitions: Record<string, SegmentDefinition> = {
  "Consumer Markets": {
    purpose: "Provides individual life insurance and annuities for consumers' protection and retirement needs.",
    summary: "Focus the strategy discussion on sustaining life leadership, balancing annuity growth, and converting recurring-premium momentum into durable customer value.",
    proofMetricKeys: ["life-sales", "recurring-life-sales", "annuity-sales", "rila-sales"],
    priorities: [
      {
        id: "life-leadership",
        title: "Defend life-sales leadership",
        reportedFact: "Consumer Markets reported $776M in total life insurance sales and a #1 total life insurance sales rank in 2025.",
        proposedAction: "Assess the product, distribution and service drivers behind the reported position, then prioritize the capabilities with demonstrable contribution to durable growth.",
        discussionQuestion: "Which capabilities most clearly explain the reported life-sales position, and where is that position most vulnerable?",
        sourceIds: ["AR2025-P3-LIFE-SALES"],
        projectPattern: /\b(life insurance|life sales|life distribution)\b/i,
      },
      {
        id: "annuity-mix",
        title: "Manage annuity growth and product mix",
        reportedFact: "Consumer Markets reported $16B in annuity sales, a Top 10 annuity-sales rank and more than $2B in RILA sales in 2025.",
        proposedAction: "Review channel and product economics, customer outcomes and risk capacity before selecting where to expand annuity distribution.",
        discussionQuestion: "What evidence should govern the next shift in annuity product and channel mix?",
        sourceIds: ["AR2025-P10-ANNUITY"],
        projectPattern: /\b(annuity|rila)\b/i,
      },
      {
        id: "recurring-premium",
        title: "Build on recurring-premium momentum",
        reportedFact: "Consumer Markets reported $1.2B in recurring-premium life insurance sales in 2025.",
        proposedAction: "Identify the customer journeys and producer workflows where simpler servicing and retention support could reinforce recurring-premium performance.",
        discussionQuestion: "Where would improved producer or policyholder experience have the strongest evidence-based case?",
        sourceIds: ["AR2025-P10-RECURRING"],
        projectPattern: /\b(policyholder|producer|recurring premium|customer service|straight-through processing)\b/i,
      },
    ],
  },
  Institutional: {
    purpose: "Provides retirement-security solutions, including pension risk transfer and stable-value products, for plans and participants.",
    summary: "Focus the strategy discussion on repeatable PRT execution, stable-value growth, and service capacity for plans and participants.",
    proofMetricKeys: ["prt-sales", "jumbo-prt", "stable-wrap", "institutional-aum-auw"],
    priorities: [
      {
        id: "prt-execution",
        title: "Make jumbo PRT execution repeatable",
        reportedFact: "Institutional reported $3.2B in pension risk transfer sales and entry into the jumbo PRT market with a $1.2B transaction in 2025.",
        proposedAction: "Review origination, pricing, onboarding and post-close capacity needed to pursue future transactions without treating the reported transaction value as a project budget.",
        discussionQuestion: "What must be repeatable before Institutional pursues another jumbo transaction?",
        sourceIds: ["AR2025-P11-PRT"],
        projectPattern: /\b(pension risk transfer|prt|jumbo)\b/i,
      },
      {
        id: "stable-value",
        title: "Scale stable-value new business deliberately",
        reportedFact: "Institutional reported $4.5B of stable value wrap new business in 2025.",
        proposedAction: "Assess demand, capacity, counterparty exposure and servicing requirements before setting the next growth emphasis.",
        discussionQuestion: "Which constraints should determine the pace and mix of stable-value growth?",
        sourceIds: ["AR2025-P11-STABLE"],
        projectPattern: /\b(stable value|wrap)\b/i,
      },
      {
        id: "retirement-platform",
        title: "Strengthen retirement platform scale",
        reportedFact: "Institutional reported $82B of combined AUM and assets under wrap, 1,200 plans served and nearly 500,000 individuals receiving retirement security in 2025.",
        proposedAction: "Prioritize service and data improvements against measurable plan and participant needs; do not treat the combined $82B measure as separately disclosed AUM.",
        discussionQuestion: "Where does platform scale create the strongest service advantage or operational pressure?",
        sourceIds: ["AR2025-P11-SCALE"],
        projectPattern: /\b(retirement platform|participant|plan service)\b/i,
      },
    ],
  },
  "Workforce Benefits": {
    purpose: "Provides employee benefits products and digital enrollment services through employers and brokers.",
    summary: "Focus the strategy discussion on converting rapid sales growth into durable broker relationships and scalable digital enrollment.",
    proofMetricKeys: ["wb-growth", "enrollment", "repeat-broker", "states"],
    priorities: [
      {
        id: "growth-quality",
        title: "Convert sales growth into durable scale",
        reportedFact: "Workforce Benefits reported 10x year-over-year sales growth in 2025.",
        proposedAction: "Test whether onboarding, service and operating capacity can support the reported growth before recommending further acceleration.",
        discussionQuestion: "Which leading indicators would show that rapid growth is becoming durable, serviceable business?",
        sourceIds: ["AR2025-P13-GROWTH"],
        projectPattern: /\b(workforce benefits growth|benefits scale)\b/i,
      },
      {
        id: "digital-enrollment",
        title: "Strengthen digital enrollment operations",
        reportedFact: "Workforce Benefits operated a unified, fully digital nine-product suite and processed 6.5M enrollment records in 2025.",
        proposedAction: "Prioritize reliability, data quality and employer and employee journey improvements using actual service evidence.",
        discussionQuestion: "Which points in the digital enrollment journey most need evidence before investment is expanded?",
        sourceIds: ["AR2025-P13-DIGITAL"],
        projectPattern: /\b(enrollment|digital benefits|benefits platform)\b/i,
      },
      {
        id: "broker-distribution",
        title: "Deepen broker-led distribution",
        reportedFact: "Workforce Benefits reported 85% repeat broker sales and product availability in 49 states in 2025.",
        proposedAction: "Use broker feedback, conversion and service data to identify where product access should be paired with stronger distribution support.",
        discussionQuestion: "What explains repeat broker activity, and where does geographic availability not yet translate into demand?",
        sourceIds: ["AR2025-P13-DISTRIBUTION"],
        projectPattern: /\b(broker|benefits distribution)\b/i,
      },
    ],
  },
  Investments: {
    purpose: "Manages general-account investments supporting Pacific Life's insurance and retirement obligations.",
    summary: "Focus the strategy discussion on disciplined deployment, portfolio quality and the role of housing investments; no segment investment-capital figure or target is inferred.",
    proofMetricKeys: ["invested-assets", "new-investments", "investment-grade", "asset-cagr"],
    priorities: [
      {
        id: "deployment-discipline",
        title: "Sustain disciplined asset deployment",
        reportedFact: "Investments reported $186B in general-account invested assets and a record $40B of new investments in 2025.",
        proposedAction: "Review sourcing, risk-adjusted return, liquidity and liability-fit evidence before determining the next deployment mix; the report does not disclose an Investments segment capital figure.",
        discussionQuestion: "Which portfolio constraints should most influence the next allocation decisions?",
        sourceIds: ["AR2025-P14-ASSETS"],
        projectPattern: /\b(asset allocation|investment deployment|portfolio construction|alternative investment sourcing)\b/i,
      },
      {
        id: "portfolio-quality",
        title: "Protect portfolio quality while scaling",
        reportedFact: "Investments reported that 96% of fixed-income holdings were investment grade and assets had grown at a 12% compound annual rate over the preceding five years.",
        proposedAction: "Evaluate growth opportunities against credit quality, concentration, liquidity and liability-matching evidence rather than adopting an unsupported growth target.",
        discussionQuestion: "What trade-offs would be unacceptable if asset growth continues?",
        sourceIds: ["AR2025-P14-QUALITY"],
        projectPattern: /\b(credit quality|fixed income|investment risk|portfolio monitoring|risk controls|asset data|data.*lineage)\b/i,
      },
      {
        id: "housing-role",
        title: "Clarify the portfolio role of housing",
        reportedFact: "Investments reported $22B in investments supporting U.S. housing markets in 2025.",
        proposedAction: "Assess risk-adjusted performance, diversification, liability fit and measurable housing outcomes before changing exposure.",
        discussionQuestion: "What financial and outcome evidence should determine housing's future portfolio role?",
        sourceIds: ["AR2025-P14-HOUSING"],
        projectPattern: /\b(housing|mortgage|real estate)\b/i,
      },
    ],
  },
};

const metricPageBySegment: Record<string, number> = {
  "Consumer Markets": 10,
  Institutional: 11,
  "Workforce Benefits": 13,
  Investments: 14,
};

const metricPageOverrides: Record<string, number> = {
  // The $776M total appears in the company highlights on printed p. 3; p. 10
  // supplies Consumer Markets' #1 rank and the other segment measures.
  "life-sales": 3,
};

function validProjects(configId: string, division: DivisionInput, projects: ProjectInput[]) {
  return projects.filter((project) =>
    project.configId === configId && project.divisionId === division.id);
}

function attachProject(
  priority: PriorityDefinition,
  projects: ProjectInput[],
): SegmentStrategyPriority {
  const { sourceIds, projectPattern, ...base } = priority;
  const project = projectPattern ? projects.find((candidate) => projectPattern.test(candidate.name)) : undefined;
  return {
    ...base,
    sources: sourceIds.map(source),
    ...(project ? { linkedProjectId: project.id, linkedProjectName: project.name } : {}),
  };
}

/** Builds only reviewed Pacific Life briefs; reported facts and proposed actions remain explicitly separate. */
export function buildSegmentStrategyBrief(
  configId: string,
  companyName: string,
  division: DivisionInput,
  projects: ProjectInput[],
): SegmentStrategyBrief | null {
  if (!isPacificLifeReportTarget(configId, companyName) || division.configId !== configId) return null;
  const scopedProjects = validProjects(configId, division, projects);

  if (division.name === "Reinsurance") {
    const re = buildReStrategyBrief(configId, companyName);
    if (!re) return null;
    const priorities = re.priorities.map((priority) => {
      const project = scopedProjects.find((candidate) => candidate.id === priority.linkedProjectId);
      const { linkedProjectId: _ignored, ...rest } = priority;
      return {
        ...rest,
        ...(project ? { linkedProjectId: project.id, linkedProjectName: project.name } : {}),
      };
    });
    return {
      ...re,
      segmentName: division.name,
      purpose: "Provides protection, longevity and funded reinsurance, supported by underwriting technology, to insurance clients.",
      priorities,
    };
  }

  const definition = definitions[division.name];
  if (!definition) return null;
  const printedPage = metricPageBySegment[division.name];
  const evidencePages = division.name === "Consumer Markets" ? "3 and 10" : String(printedPage);
  return {
    title: `${division.name} | Source-backed strategy`,
    segmentName: division.name,
    purpose: definition.purpose,
    summary: definition.summary,
    disclosure: `Reported facts are FY2025 facts from the Pacific Life 2025 Annual Report, printed pages ${evidencePages}. Proposed actions and discussion questions are recommendations, not Pacific Life commitments, forecasts or targets. Related projects are existing planning workstreams for this segment and may contain modeled delivery assumptions.`,
    proofPoints: definition.proofMetricKeys.map((key) => {
      const fact = PACIFIC_LIFE_2025_CANONICAL_METRICS.find((candidate) => candidate.key === key);
      if (!fact) throw new Error(`Missing reviewed segment strategy metric: ${key}`);
      const factPage = metricPageOverrides[key] ?? printedPage;
      return {
        name: fact.name,
        value: fact.rawValue,
        period: `FY${fact.year}`,
        source: {
          title: `Pacific Life 2025 Annual Report — p. ${factPage}`,
          url: fact.source.split(" ")[0],
          period: "2025",
        },
      };
    }),
    priorities: definition.priorities.map((priority) => attachProject(priority, scopedProjects)),
  };
}