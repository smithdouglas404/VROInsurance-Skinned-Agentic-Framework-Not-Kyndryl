import { eq } from "drizzle-orm";
import { summarizeProjectStatuses } from "../shared/projectStatus";
import {
  executiveInsights,
  whiteLabelConfigs,
} from "../shared/schema";
import { PACIFICO_CONFIG_ID, PACIFICO_REPORTS } from "../shared/pacificoProspectiveCaseCatalog";
import { db } from "./db";
import { storage } from "./storage";

const report2025 = {
  label: "Pacífico Integrated Annual Report 2025",
  title: "Memoria Integrada 2025",
  url: PACIFICO_REPORTS.integrated2025,
  period: "FY2025",
  freshness: "2025 annual report",
  provenance: "reviewed annual report" as const,
};
const report2024 = {
  label: "Pacífico Integrated Annual Report 2024",
  title: "Memoria Integrada 2024",
  url: PACIFICO_REPORTS.integrated2024,
  period: "FY2024",
  freshness: "2024 annual report",
  provenance: "reviewed annual report" as const,
};
const investment2025 = {
  label: "Pacífico Responsible Investment Report 2025",
  title: "Informe de Inversiones Responsables 2025",
  url: PACIFICO_REPORTS.responsibleInvestment2025,
  period: "FY2025",
  freshness: "2025 responsible-investment report",
  provenance: "reviewed annual report" as const,
};

export async function refreshPacificoExecutiveBrief() {
  if (process.env.REPLIT_DEPLOYMENT === "1" || process.env.NODE_ENV === "production") {
    throw new Error("Pacífico executive brief refresh is development-only.");
  }

  const [config] = await db.select().from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, PACIFICO_CONFIG_ID));
  if (!config || !/pac[ií]fico/i.test(config.companyName) || config.currency !== "PEN") {
    throw new Error("The explicit Pacífico Seguros tenant with PEN currency was not found.");
  }

  const [projects, allCases] = await Promise.all([
    storage.getProjects(PACIFICO_CONFIG_ID),
    storage.getBusinessCases(PACIFICO_CONFIG_ID),
  ]);
  const proposalPrefix = `${PACIFICO_CONFIG_ID}-prospective-`;
  const prospectiveCases = allCases.filter((item) =>
    item.id.startsWith(proposalPrefix) && item.status === "draft",
  );
  if (prospectiveCases.length !== 9) {
    throw new Error(`Expected nine Pacífico draft business cases; found ${prospectiveCases.length}.`);
  }

  const status = summarizeProjectStatuses(projects);
  const onTrack = status.byStatus["on-track"] ?? 0;
  const atRisk = status.byStatus["at-risk"] ?? 0;
  const critical = status.byStatus.critical ?? 0;
  const planning = status.byStatus.planning ?? 0;
  const segmentCounts = prospectiveCases.reduce<Record<string, number>>((counts, item) => {
    const segment = item.divisionName || "Unassigned";
    counts[segment] = (counts[segment] ?? 0) + 1;
    return counts;
  }, {});
  const portfolioHealth = critical > 0 ? "red" : atRisk > 0 ? "amber" : "green";
  const headline =
    "Pacífico reported S/ 5,425M in net premiums and S/ 876.2M in net income for FY2025; the workspace now includes nine draft proposals across its three insurance segments.";
  const healthSummary =
    `The FY2025 annual report identifies growth, customer experience, and technology-enabled efficiency as strategic priorities. ` +
    `The current portfolio rollup contains ${status.total} project records: ${onTrack} on track, ${atRisk} at risk, ${critical} critical, and ${planning} in planning; delivery health is ${status.healthScore ?? "not available"}% across ${status.assessed} assessed records. ` +
    `The nine new business cases are prospective drafts (${Object.entries(segmentCounts).map(([name, count]) => `${count} ${name}`).join(", ")}), not approved or in-flight commitments.`;

  const keyRisks = [
    {
      evidenceId: "pacifico-proposed-motor-repair-controls",
      classification: "proposed risk",
      title: "Proposed risk: motor repair and settlement exceptions",
      impact: "The 2025 report describes faster minor-claim notification and one-click payment. Extending the journey into workshop estimates adds coverage, estimate-quality, and settlement exceptions that need controls before a pilot.",
      mitigation: "Keep human review for coverage exceptions, validate workshop service levels, and measure the proposed repair-stage workflow separately from the reported notification and payment improvements.",
      severity: "medium",
      linkedEntity: "Motor Repair Network Estimate and Settlement",
      linkedProjectId: `${proposalPrefix}motor-repair-settlement`,
      sources: [report2025],
    },
    {
      evidenceId: "pacifico-proposed-eps-network-capacity",
      classification: "proposed risk",
      title: "Proposed risk: EPS access and provider capacity",
      impact: "The 2025 report records 5.2% EPS premium growth and 42.3% market share. Provider access, current capacity data, and clinical governance need validation before any proposed navigation or care-coordination work.",
      mitigation: "Confirm provider-level data freshness, clinical ownership, privacy controls, and pilot capacity before a funding or launch decision.",
      severity: "medium",
      linkedEntity: "EPS Provider Quality and Capacity Coordination",
      linkedProjectId: `${proposalPrefix}eps-provider-quality-coordination`,
      sources: [report2025],
    },
    {
      evidenceId: "pacifico-proposed-life-suitability",
      classification: "proposed risk",
      title: "Proposed risk: life-product suitability and persistency",
      impact: "The 2025 report identifies growth in individual life, Vida Crédito, and Renta Particular. Proposed digital journeys need suitability, clear disclosures, and persistency measures so conversion does not substitute for customer outcomes.",
      mitigation: "Require product-specific conduct review and compare suitable applications and persistency against an approved baseline.",
      severity: "medium",
      linkedEntity: "Vida Individual Suitability and Digital Onboarding",
      linkedProjectId: `${proposalPrefix}vida-individual-suitability-onboarding`,
      sources: [report2025],
    },
  ];

  const opportunities = [
    {
      evidenceId: "pacifico-proposed-claims-continuity",
      classification: "proposed opportunity",
      title: "Proposed opportunity: continue the motor-claims journey into repair",
      potentialValue: "The report describes faster claim notification and payment; the proposed case tests whether repair tracking can improve the next customer hand-off. No additional financial value is reported.",
      action: "Validate workshop participation, exception rates, and repair-to-settlement measures before estimating benefits.",
      linkedEntity: "Motor Repair Network Estimate and Settlement",
      linkedProjectId: `${proposalPrefix}motor-repair-settlement`,
      sources: [report2025],
    },
    {
      evidenceId: "pacifico-proposed-life-experience",
      classification: "proposed opportunity",
      title: "Proposed opportunity: build on Life product growth",
      potentialValue: "The report identifies individual life, Vida Crédito, and Renta Particular growth; the three draft Life proposals focus on suitability, continuity, and post-sale service. No proposal is an approved revenue forecast.",
      action: "Review the three cases together, confirm product-specific owners, and validate persistency and contribution assumptions.",
      linkedEntity: "Ramos de Vida prospective cases",
      linkedProjectId: `${proposalPrefix}renta-particular-retirement-service`,
      sources: [report2025],
    },
    {
      evidenceId: "pacifico-proposed-eps-navigation",
      classification: "proposed opportunity",
      title: "Proposed opportunity: improve EPS member and provider navigation",
      potentialValue: "The report records 5.2% EPS premium growth and 42.3% market share. The proposed cases examine onboarding, care coordination, and provider capacity; benefits remain unvalidated.",
      action: "Define a limited employer/provider cohort and agree clinical, privacy, access, and outcome measures before funding review.",
      linkedEntity: "EPS Corporate Member Onboarding and Benefits Navigation",
      linkedProjectId: `${proposalPrefix}eps-member-onboarding-navigation`,
      sources: [report2025],
    },
  ];

  const recommendations = [
    {
      evidenceId: "pacifico-executive-case-review",
      action: "Review the nine draft cases as a prospective pipeline, not as current delivery work.",
      rationale: "The cases are split across Ramos Generales, Ramos de Vida, and Salud. Their financial models, schedules, and readiness scores are planning assumptions; no sponsor or executive approval is recorded.",
      priority: "high",
    },
    {
      evidenceId: "pacifico-executive-baselines",
      action: "Assign case owners and validate each case's operating baseline before funding review.",
      rationale: "The annual report provides strategic and segment context, but it does not provide the case-specific baselines or benefits needed to validate the proposed ROI and NPV.",
      priority: "high",
    },
    {
      evidenceId: "pacifico-executive-eps-controls",
      action: "Require EPS clinical, privacy, and provider-capacity review before piloting care-navigation cases.",
      rationale: "EPS premiums grew 5.2% and market share reached 42.3% in the 2025 report; the cases need current network data and clinical ownership before delivery.",
      priority: "high",
      sources: [report2025],
    },
    {
      evidenceId: "pacifico-executive-reporting-periods",
      action: "Keep FY2025 reported results separate from modeled project benefits and targets.",
      rationale: "Reported company performance and prospective case assumptions use different evidence bases and should not be presented as the same measure.",
      priority: "medium",
      sources: [report2025, report2024, investment2025],
    },
  ];

  const kpiHighlights = [
    {
      name: "Net premiums · FY2025",
      status: "reported",
      delta: "S/ 5,425M reported; no target comparison shown.",
      sources: [report2025],
    },
    {
      name: "Net income · FY2025",
      status: "reported",
      delta: "S/ 876.2M reported; no target comparison shown.",
      sources: [report2025],
    },
    {
      name: "EPS premiums · FY2025",
      status: "reported",
      delta: "Premiums grew 5.2%; EPS market share was 42.3%.",
      sources: [report2025],
    },
    {
      name: "Consolidated market share · FY2025",
      status: "reported",
      delta: "22.6% reported; no target comparison shown.",
      sources: [report2025],
    },
    {
      name: "Life segment net income · FY2025",
      status: "reported",
      delta: "S/ 552.6M reported; no target comparison shown.",
      sources: [report2025],
    },
    {
      name: "General insurance net income · FY2025",
      status: "reported",
      delta: "More than S/ 143M reported; no target comparison shown.",
      sources: [report2025],
    },
  ];

  await db.insert(executiveInsights).values({
    configId: PACIFICO_CONFIG_ID,
    headline,
    portfolioHealth,
    healthSummary,
    keyRisks: JSON.stringify(keyRisks),
    opportunities: JSON.stringify(opportunities),
    recommendations: JSON.stringify(recommendations),
    kpiHighlights: JSON.stringify(kpiHighlights),
    generatedAt: new Date(),
  });

  return {
    tenant: config.companyName,
    portfolioHealth,
    projects: status.total,
    assessedProjects: status.assessed,
    draftCases: prospectiveCases.length,
    executiveSections: {
      risks: keyRisks.length,
      opportunities: opportunities.length,
      recommendations: recommendations.length,
      reportedKpis: kpiHighlights.length,
    },
    updated: true,
  };
}
