import { ALLIANZ_WORK_PACKAGES } from "./allianzPortfolioCatalog";
import type { ReportOkrContribution } from "../shared/reportOkrContributions";

export const ALLIANZ_REPORT_CONFIG_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
export const ALLIANZ_REPORT_OKR_SOURCE = "Allianz Group Annual Report 2025 — report-linked OKR";
export const ALLIANZ_REPORT_URL = "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results-reports/annual-report/ar-2025/en-allianz-group-annual-report-2025.pdf";
const KEY_FIGURES_URL = "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results/2025-fy/fy-2025-keyfigures-allianz.pdf";
const FY2025_EARNINGS_RELEASE_URL = "https://www.allianz.com/en/mediacenter/news/media-releases/financials/260226-4q-2025-earnings-release.html";

const ALLIANZ_PC_UNDERWRITING_INPUTS = {
  fiscalYear: "2025",
  operatingInsuranceRevenueEuros: 78_164_000_000,
  claimsAndBenefitsEuros: 53_386_000_000,
  operatingAcquisitionAndAdminEuros: 18_645_000_000,
  sourceLabel: "Allianz Group Annual Report 2025 · Property-Casualty Insurance Operations",
  sourceUrl: ALLIANZ_REPORT_URL,
} as const;
const ALLIANZ_APM_URL = "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results-reports/annual-report/ar-2025/en-alternative-performance-measures-2025.pdf";
const ALLIANZ_CORE_ROE_INPUTS = {
  fiscalYear: "2025",
  adjustedCoreNetIncomeEuros: 10_953_000_000,
  adjustedEquityBeginningEuros: 60_604_000_000,
  adjustedEquityEndingEuros: 60_633_000_000,
  sourceLabel: "Allianz Alternative Performance Measures 2025 · Core return on equity",
  sourceUrl: ALLIANZ_APM_URL,
} as const;

export function buildAllianzCoreRoeBridge() {
  const averageAdjustedEquityEuros =
    (ALLIANZ_CORE_ROE_INPUTS.adjustedEquityBeginningEuros + ALLIANZ_CORE_ROE_INPUTS.adjustedEquityEndingEuros) / 2;
  return {
    ...ALLIANZ_CORE_ROE_INPUTS,
    averageAdjustedEquityEuros,
    coreRoePercent: ALLIANZ_CORE_ROE_INPUTS.adjustedCoreNetIncomeEuros / averageAdjustedEquityEuros * 100,
  };
}

export function buildAllianzPcUnderwritingBridge() {
  const { operatingInsuranceRevenueEuros, claimsAndBenefitsEuros, operatingAcquisitionAndAdminEuros } =
    ALLIANZ_PC_UNDERWRITING_INPUTS;
  const netUnderwritingResultEuros =
    operatingInsuranceRevenueEuros - claimsAndBenefitsEuros - operatingAcquisitionAndAdminEuros;
  return {
    ...ALLIANZ_PC_UNDERWRITING_INPUTS,
    netUnderwritingResultEuros,
    combinedRatioPercent:
      (claimsAndBenefitsEuros + operatingAcquisitionAndAdminEuros) / operatingInsuranceRevenueEuros * 100,
  };
}

type Metric = {
  key: string; description: string; metric: string;
  current: number | null; target: number | null; baseline?: number;
  unit: string; direction?: "lower" | "higher"; basis: string; sourceUrl?: string; sourceLabel?: string;
};
type Objective = {
  key: string; objective: string; fiscalYear: string; division?: string; metrics: Metric[];
};

// These are application OKR groupings of published measures. Prior-year
// comparison levels are explicitly named as benchmarks, not company guidance.
export const allianzReportObjectives: Objective[] = [
  {
    key: "profitable-growth", objective: "Profitable growth — improve earnings and returns", fiscalYear: "2025",
    metrics: [
      { key: "operating-profit", metric: "Operating profit", description: "Grow operating profit above the FY2024 benchmark of €16B — FY2025 result",
        current: 17.4, target: 16, baseline: 16, unit: "EUR bn", basis: "FY2025 operating profit €17.4B; rounded FY2024 comparison €16B. The comparator is the application benchmark, not a new company forecast.", sourceUrl: KEY_FIGURES_URL },
      { key: "core-income", metric: "Shareholders' core net income", description: "Grow shareholders’ core net income above the FY2024 benchmark of €10B — FY2025 result",
        current: 11.1, target: 10, baseline: 10, unit: "EUR bn", basis: "FY2025 shareholders' core net income €11.1B; rounded FY2024 comparison €10B.", sourceUrl: KEY_FIGURES_URL },
      { key: "core-roe", metric: "Core return on equity", description: "Improve core return on equity against the FY2024 benchmark of 16.9% — FY2025 result",
        current: 18.1, target: 16.9, baseline: 16.9, unit: "%", basis: "FY2025 core return on equity 18.1%; FY2024 comparator 16.9%.", sourceUrl: KEY_FIGURES_URL },
      { key: "core-eps", metric: "Core earnings per share", description: "Grow core earnings per share above the FY2024 benchmark of €25.42 — FY2025 result",
        current: 28.61, target: 25.42, baseline: 25.42, unit: "EUR", basis: "FY2025 core EPS €28.61; FY2024 comparator €25.42.", sourceUrl: KEY_FIGURES_URL },
      { key: "pc-business-volume", metric: "Property-Casualty total business volume", description: "FY2025 €86.7B, up 8.2% internal growth from FY2024 €82.9B. Total business volume, not net earned premiums.",
        current: 86.7, target: null, baseline: 82.9, unit: "EUR bn",
        basis: "Allianz 12M 2025 earnings release: Property-Casualty total business volume €86.7B (FY2024 €82.9B), internal growth 8.2%. This is total business volume, not net earned premiums.",
        sourceUrl: FY2025_EARNINGS_RELEASE_URL, sourceLabel: "Allianz 12M 2025 earnings release" },
      { key: "life-health-pvnbp", metric: "Life/Health present value of new business premiums", description: "Grow Life/Health PVNBP from the FY2024 benchmark of €81.8B — FY2025 result",
        current: 84.682, target: 81.8, baseline: 81.8, unit: "EUR bn",
        basis: "Allianz 12M 2025 earnings release: PVNBP €84.682B, up 3.5% from €81.8B in FY2024. PVNBP is the present value of new business premiums.",
        sourceUrl: FY2025_EARNINGS_RELEASE_URL, sourceLabel: "Allianz 12M 2025 earnings release" },
      { key: "life-health-new-business-margin", metric: "Life/Health new business margin", description: "Maintain Life/Health new business margin at or above Allianz's 5% ambition — FY2025 result",
        current: 5.7, target: 5, baseline: 5.7, unit: "%",
        basis: "Allianz 12M 2025 earnings release: FY2025 new business margin 5.7%. The release describes the 4Q margin of 5.8% as above Allianz's ambition of at least 5%.",
        sourceUrl: FY2025_EARNINGS_RELEASE_URL, sourceLabel: "Allianz 12M 2025 earnings release" },
      { key: "life-health-operating-profit", metric: "Life/Health operating profit", description: "Grow Life/Health operating profit above the FY2024 benchmark — FY2025 result",
        current: 5.601, target: null, baseline: 5.505, unit: "EUR bn",
        basis: "Allianz 12M 2025 earnings release: Life/Health operating profit €5.601B, up 1.7% from €5.505B in FY2024 and above the full-year outlook midpoint; no numeric midpoint is imputed.",
        sourceUrl: FY2025_EARNINGS_RELEASE_URL, sourceLabel: "Allianz 12M 2025 earnings release" },
      { key: "life-health-value-of-new-business", metric: "Life/Health value of new business", description: "Track Life/Health value of new business — FY2025 result",
        current: 4.829, target: null, unit: "EUR bn",
        basis: "Allianz 12M 2025 earnings release: value of new business €4.829B; the report's stated 2.9% increase is on its reported comparison basis.",
        sourceUrl: FY2025_EARNINGS_RELEASE_URL, sourceLabel: "Allianz 12M 2025 earnings release" },
    ],
  },
  {
    key: "customer-loyalty", objective: "Customer loyalty — strengthen customer advocacy", fiscalYear: "2025",
    metrics: [
      { key: "loyalty-leaders", metric: "dNPS Loyalty Leader share", description: "Achieve at least 50% Loyalty Leader share across measured retail segments — FY2025 target",
        current: 70, target: 50, baseline: 57, unit: "%", basis: "Annual Report 2025, Customer Loyalty remuneration target: 50%; achievement: 70%. S4-5 reports 2024 Loyalty Leader share of 57%." },
      { key: "nps-outperformance", metric: "Segments outperforming local markets on NPS", description: "Track business segments outperforming local markets on NPS — FY2025 result",
        current: 79, target: null, unit: "%", basis: "Annual Report 2025, Letter to Investors and Executive Summary: 79% of business segments outperformed local markets on NPS." },
    ],
  },
  {
    key: "underwriting", objective: "Property-Casualty performance — grow profit and improve underwriting", fiscalYear: "2025", division: "DIV-PC",
    metrics: [
      { key: "combined-ratio", metric: "Combined ratio", description: "Reduce the combined ratio below the FY2024 benchmark of 93.4% — FY2025 result",
        current: 92.2, target: 93.4, baseline: 93.4, unit: "%", direction: "lower", basis: "P/C FY2025 combined ratio 92.2%; FY2024 comparator 93.4%.", sourceUrl: KEY_FIGURES_URL },
      { key: "loss-ratio", metric: "Loss ratio", description: "Reduce the loss ratio below the FY2024 benchmark of 69.3% — FY2025 result",
        current: 68.3, target: 69.3, baseline: 69.3, unit: "%", direction: "lower", basis: "Annual Report 2025, Property-Casualty Insurance Operations: FY2025 loss ratio 68.3%; FY2024 comparator 69.3%." },
      { key: "expense-ratio", metric: "Expense ratio", description: "Reduce the expense ratio below the FY2024 benchmark of 24.2% — FY2025 result",
        current: 23.9, target: 24.2, baseline: 24.2, unit: "%", direction: "lower", basis: "Annual Report 2025, Property-Casualty Insurance Operations: FY2025 expense ratio 23.9%; FY2024 comparator 24.2%." },
      { key: "pc-operating-profit", metric: "Property-Casualty operating profit", description: "Grow Property-Casualty operating profit above the FY2025 outlook midpoint of €8B — FY2025 result",
        current: 8.992, target: 8, baseline: 7.9, unit: "EUR bn", basis: "Allianz 12M 2025 earnings release: Property-Casualty operating profit €8.992B, above the €8.0B full-year outlook midpoint and up from €7.9B in FY2024.", sourceUrl: FY2025_EARNINGS_RELEASE_URL, sourceLabel: "Allianz 12M 2025 earnings release" },
    ],
  },
  {
    key: "asset-management", objective: "Asset-management efficiency — deliver profit and client growth", fiscalYear: "2025", division: "DIV-AM",
    metrics: [
      { key: "operating-profit", metric: "Asset Management operating profit", description: "Deliver Asset Management operating profit of €3.3B — FY2025 target",
        current: 3.345, target: 3.3, baseline: 3.239, unit: "EUR bn", basis: "Annual Report 2025, FY2025 operating-profit target €3.3B; FY2025 actual €3.345B; FY2024 actual €3.239B." },
      { key: "cost-income", metric: "Asset Management cost-income ratio", description: "Improve the cost-income ratio against the FY2024 benchmark of 61.1% — FY2025 result",
        current: 60.7, target: 61.1, baseline: 61.1, unit: "%", direction: "lower", basis: "FY2025 Asset Management cost-income ratio 60.7%; FY2024 comparator 61.1%.", sourceUrl: KEY_FIGURES_URL },
      { key: "net-inflows", metric: "Third-party net inflows", description: "Track third-party net inflows into investment solutions — FY2025 result",
        current: 139.3, target: null, unit: "EUR bn", basis: "Annual Report 2025, Letter to Investors and Executive Summary: third-party net inflows €139.3B." },
    ],
  },
  {
    key: "capital-resilience", objective: "Capital resilience — maintain strong solvency", fiscalYear: "2025",
    metrics: [
      { key: "solvency", metric: "Solvency II ratio", description: "Maintain the Solvency II ratio at or above 180% — FY2025 result",
        current: 218, target: 180, unit: "%", basis: "FY2025 Solvency II ratio 218%; group capital-management target at least 180%.", sourceUrl: "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results/2025-fy/fy-2025-analyst-presentation-allianz.pdf" },
    ],
  },
  {
    key: "growth-outlook-2026", objective: "Profitable growth — deliver the FY2026 operating-profit outlook", fiscalYear: "2026",
    metrics: [
      { key: "operating-profit", metric: "FY2026 operating profit", description: "Deliver FY2026 operating profit of €17.4B ± €1B; FY2025 reference result €17.4B",
        current: null, target: 17.4, baseline: 17.4, unit: "EUR bn", basis: "Annual Report 2025, Outlook: FY2026 operating-profit target €17.4B ± €1B (€16.4B–€18.4B). FY2025 is a baseline, not a FY2026 measurement." },
    ],
  },
];

export function metricAttainment(metric: Pick<Metric, "current" | "target" | "direction">): number | null {
  if (metric.current == null || metric.target == null || metric.target <= 0) return null;
  const ratio = metric.direction === "lower"
    ? (metric.current === 0 ? 1 : metric.target / metric.current)
    : metric.current / metric.target;
  return Math.round(Math.max(0, Math.min(100, ratio * 100)));
}

export function buildAllianzReportOkrRows() {
  const configId = ALLIANZ_REPORT_CONFIG_ID;
  return allianzReportObjectives.map(spec => {
    const id = `${configId}-annual-report-okr-${spec.key}`;
    const results = spec.metrics.map(metric => ({
      id: `${id}-${metric.key}`, okrId: id, configId,
      description: metric.description, metricName: metric.metric,
      currentValue: metric.current == null ? null : String(metric.current),
      targetValue: metric.target == null ? null : String(metric.target),
      baselineValue: metric.baseline == null ? null : String(metric.baseline),
      unit: metric.unit, progress: String(metricAttainment(metric) ?? 0),
      trend: metric.current != null && metric.baseline != null && metric.current !== metric.baseline
        ? metric.direction === "lower" ? "down" : "up" : "stable",
      dataSource: `${metric.sourceLabel ?? ALLIANZ_REPORT_OKR_SOURCE}. ${metric.basis}`,
      dataSourceUrl: metric.sourceUrl ?? ALLIANZ_REPORT_URL,
      lastMeasuredDate: metric.current == null ? null : "2025-12-31",
    }));
    const measured = spec.metrics.map(metricAttainment).filter((value): value is number => value !== null);
    const progress = measured.length ? Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length) : 0;
    return {
      objective: {
        id, configId, objective: spec.objective,
        businessUnitId: spec.division ? `${configId}-${spec.division}` : null,
        strategicPriority: "high", owner: null, fiscalYear: spec.fiscalYear,
        overallProgress: String(progress), status: spec.fiscalYear === "2025" && progress === 100 ? "completed" : "active",
        dataSource: `${ALLIANZ_REPORT_OKR_SOURCE}. Application objective grouping; individual key results retain published measurement periods and explicit comparator benchmarks.`,
        dataSourceUrl: ALLIANZ_REPORT_URL, dataSourceDate: "2026-03-13",
      },
      results,
    };
  });
}

// Explicit contribution assignments over existing catalog identities. They do not
// allocate reported earnings to projects or infer a realized financial benefit.
const ALLIANZ_PC_PROJECT_SLUGS = ["renewal-underwriting-referral", "climate-policy-endorsements", "claims-document-triage",
  "catastrophe-claims-routing", "motor-repair-reconciliation", "climate-prevention-alerts", "low-carbon-cover-screening"] as const;
export const ALLIANZ_REPORT_CONTRIBUTORS: Record<string, readonly string[]> = {
  "profitable-growth": ["direct-policy-self-service", "renewal-underwriting-referral", "claims-document-triage",
    "motor-repair-reconciliation", "protection-gap-suitability", "life-adviser-handoff",
    "annuity-premium-reconciliation", "contribution-collection-visibility", "business-master-platform-assurance"],
  "customer-loyalty": ["direct-policy-self-service", "partner-protection-handoff", "catastrophe-claims-routing",
    "climate-prevention-alerts", "life-adviser-handoff", "beneficiary-retirement-servicing",
    "customer-data-consent", "life-claims-beneficiary-evidence", "health-claims-review-routing"],
  "underwriting": ALLIANZ_PC_PROJECT_SLUGS,
  "asset-management": ["sustainable-mandate-onboarding", "investment-emissions-lineage"],
  "capital-resilience": ["third-party-exit-testing", "human-led-ai-controls", "business-master-platform-assurance"],
  "growth-outlook-2026": ["direct-policy-self-service", "renewal-underwriting-referral", "claims-document-triage",
    "motor-repair-reconciliation", "protection-gap-suitability", "life-adviser-handoff",
    "annuity-premium-reconciliation", "contribution-collection-visibility", "business-master-platform-assurance"],
};
// A result scoped to one operating entity must not inherit every initiative under
// its broader Group objective (for example, P&C volume must not link to Life work).
export const ALLIANZ_REPORT_METRIC_CONTRIBUTORS: Record<string, readonly string[]> = {
  "profitable-growth:pc-business-volume": ALLIANZ_PC_PROJECT_SLUGS,
  "profitable-growth:life-health-pvnbp": ["life-adviser-handoff", "annuity-premium-reconciliation", "protection-gap-suitability"],
  "profitable-growth:life-health-new-business-margin": ["life-adviser-handoff", "protection-gap-suitability", "beneficiary-retirement-servicing"],
  "profitable-growth:life-health-operating-profit": ["contribution-collection-visibility", "life-claims-beneficiary-evidence", "health-claims-review-routing"],
  "profitable-growth:life-health-value-of-new-business": ["life-adviser-handoff", "annuity-premium-reconciliation", "protection-gap-suitability"],
};

type ContributionProject = { id: string; configId: string | null; name: string; status: string | null; divisionId: string | null; valueStreamId: string | null };
type ContributionStream = { id: string; configId: string | null; name: string };
type ContributionObjective = { id: string; configId: string | null; objective: string; fiscalYear: string | null;
  keyResults: { id: string; configId: string | null; okrId: string; description: string; currentValue: string | null;
    targetValue: string | null; unit: string | null; lastMeasuredDate: string | null; dataSourceUrl: string | null }[] };

export function buildAllianzReportContributions(configId: string, projects: ContributionProject[],
  streams: ContributionStream[], objectives: ContributionObjective[]): ReportOkrContribution[] {
  if (configId !== ALLIANZ_REPORT_CONFIG_ID) return [];
  const ownedProjects = new Map(projects.filter(p => p.configId === configId).map(p => [p.id, p]));
  const ownedStreams = new Map(streams.filter(s => s.configId === configId).map(s => [s.id, s]));
  const links: ReportOkrContribution[] = [];
  for (const objective of objectives.filter(o => o.configId === configId)) {
    const spec = allianzReportObjectives.find(s => objective.id === `${configId}-annual-report-okr-${s.key}` ||
      objective.id.startsWith(`${configId}-report-disclosure-${s.key}-`));
    if (!spec) continue;
    for (const kr of objective.keyResults) {
      if (kr.configId !== configId || kr.okrId !== objective.id) continue;
      const metric = spec.metrics.find(m => kr.id === `${objective.id}-${m.key}`);
      if (!metric) continue;
      const slugs = ALLIANZ_REPORT_METRIC_CONTRIBUTORS[`${spec.key}:${metric.key}`] || ALLIANZ_REPORT_CONTRIBUTORS[spec.key] || [];
      for (const slug of new Set(slugs)) {
        const work = ALLIANZ_WORK_PACKAGES.find(p => p.slug === slug);
        const project = ownedProjects.get(`${configId}-modeled-work-${slug}`);
        if (!work || !project) continue;
        const stream = project.valueStreamId ? ownedStreams.get(project.valueStreamId) : undefined;
        links.push({ objectiveId: objective.id, objective: objective.objective, keyResultId: kr.id, keyResult: kr.description,
          fiscalYear: objective.fiscalYear, currentValue: kr.currentValue, targetValue: kr.targetValue, unit: kr.unit,
          lastMeasuredDate: kr.lastMeasuredDate, sourceUrl: kr.dataSourceUrl,
          projectId: project.id, projectName: project.name, projectStatus: project.status, divisionId: project.divisionId,
          valueStream: stream ? { id: stream.id, name: stream.name } : null,
          contribution: work.measure });
      }
    }
  }
  return links;
}
