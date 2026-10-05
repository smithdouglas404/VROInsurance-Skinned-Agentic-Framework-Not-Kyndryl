import { eq } from "drizzle-orm";
import { db } from "./db";
import { whiteLabelConfigs, type Project } from "../shared/schema";
import { normalizeProjectBudget } from "../shared/projectBudget";
import { calculateAllianzScenario, type AllianzFinancialScenario } from "../shared/allianzFinancialScenario";
type ModelProject = Pick<Project, "id" | "name" | "configId" | "budgetTotal"> & Partial<Project>;
// Explicit review scenarios, not company disclosures, cost quotes or approved
// business cases. Never derive assumed benefits backwards from a desired ROI.
type Assumption = [investmentMillions: number, operatingMillions: number, volume: number,
  euroPerUnit: number, realization: number, benefit: string, unit: string];
const work: Record<string, Assumption> = {
  "direct-policy-self-service": [4.2, .65, 600000, 8, .8, "Paid assisted policy-change contacts avoided", "resolved contacts"],
  "renewal-underwriting-referral": [3.6, .7, 160000, 24, .65, "Paid renewal referral rework removed", "renewal referrals"],
  "climate-policy-endorsements": [2.8, .55, 40000, 45, .7, "External endorsement review duplication removed", "endorsement reviews"],
  "partner-protection-handoff": [3.1, .55, 450000, 6, .75, "Paid partner servicing exceptions avoided", "partner exceptions"],
  "claims-document-triage": [5.5, 1.2, 800000, 12, .6, "Paid claims-document handling removed", "document packs"],
  "catastrophe-claims-routing": [4.8, .85, 120000, 32, .55, "Surge overtime and duplicate dispatch avoided", "surge claims"],
  "motor-repair-reconciliation": [3.4, .65, 500000, 9, .7, "Paid invoice reconciliation effort removed", "repair invoices"],
  "climate-prevention-alerts": [3.7, .8, 150000, 18, .4, "Avoided paid prevention outreach", "eligible outreach contacts"],
  "low-carbon-cover-screening": [2.4, .5, 6000, 250, .6, "Duplicate external screening spend removed", "commercial opportunities"],
  "third-party-exit-testing": [3.6, .9, 10000, 90, .7, "Duplicate external supplier assessment hours removed", "review hours"],
  "protection-gap-suitability": [4.4, .9, 180000, 22, .55, "Paid suitability evidence rework avoided", "application reviews"],
  "life-adviser-handoff": [3.2, .65, 220000, 14, .7, "Paid missing-document follow-up removed", "applications"],
  "annuity-premium-reconciliation": [2.6, .5, 350000, 8, .75, "Paid premium exception handling removed", "premium exceptions"],
  "contribution-collection-visibility": [2.3, .55, 250000, 11, .6, "Paid arrears follow-up effort removed", "collection exceptions"],
  "beneficiary-retirement-servicing": [3.5, .7, 280000, 16, .65, "Paid repeated beneficiary-document handling removed", "service requests"],
  "customer-data-consent": [6.8, 1.4, 1500000, 3, .65, "Paid identity and consent remediation removed", "records remediated"],
  "sustainable-mandate-onboarding": [3.8, .8, 18000, 210, .7, "External mandate onboarding duplication removed", "mandates"],
  "investment-emissions-lineage": [4.6, 1.3, 42000, 95, .6, "Duplicate issuer-data reconciliation spend removed", "issuer records"],
  "human-led-ai-controls": [4.9, 1.1, 22000, 85, .65, "Duplicate external AI control review removed", "review hours"],
  "business-master-platform-assurance": [3.9, .75, 15000, 100, .7, "Repeated external assurance testing removed", "test hours"],
  "life-claims-beneficiary-evidence": [3.3, .65, 160000, 20, .65, "Paid repeat beneficiary evidence collection removed", "life claims"],
  "health-claims-review-routing": [4.1, .95, 240000, 19, .6, "Paid complex-claim routing and rework removed", "complex claims"],
};
const anchors: Record<string, Assumption> = {
  "PROJ-AI-TRANS": [30, 9, 2000000, 35, .5, "Paid external insurance operations hours displaced", "eligible operation hours"],
  "PROJ-DORA-IMPL": [24, 6, 33000, 90, .7, "Duplicate external controls testing spend removed", "control-test hours"],
  "PROJ-CLIMATE-ADAPT": [18, 4, 900000, 12, .5, "Paid climate exposure and prevention administration removed", "exposure reviews"],
  "PROJ-INDIA-JV": [42, 7, 3, 8000000, .5, "Incremental partner contribution after claims and distribution costs", "partner contribution pools"],
};
// Explicit eligible-workload scenarios by market scope, not random hash factors
// or public-market totals. These assumptions are visible in every model.
const workload: Record<string, number> = {
  "DIV-PC-APAC": 1100000, "DIV-PC-GSC": 1800000, "DIV-PC-WSE": 1500000, "DIV-PC-GL": 2400000,
  "DIV-LH-APAC": 800000, "DIV-LH-GSC": 1200000, "DIV-LH-WSE": 950000, "DIV-LH-GL": 1600000,
  "DIV-LH-USA": 1400000, "DIV-AM": 60000, "DIV-CO": 500000,
};
export function allianzScenario(project: ModelProject, configId: string): AllianzFinancialScenario | null {
  if (project.configId !== configId || !project.id.startsWith(`${configId}-`)) return null;
  const suffix = project.id.slice(configId.length + 1);
  let inputs = work[suffix.replace(/^modeled-work-/, "")] ?? anchors[suffix];
  let rationale = project.description?.split("\n")[0] ?? project.name;
  let investmentBasis = "Explicit unapproved investment review allowance. Validate staffing effort, vendor quotes, integration, controls and adoption costs before funding; this is not a bottom-up quote or approved budget.";
  let ramp = [.2, .5, .75, .9, 1];
  if (!inputs && /-segproj-\d+$/.test(suffix) && /Modeled portfolio initiative/i.test(project.description ?? "")) {
    const division = Object.keys(workload).find(key => project.divisionId?.endsWith(key));
    if (!division) return null;
    const volume = workload[division];
    const budget = normalizeProjectBudget(project);
    if (budget.currency !== "EUR" || budget.total === null || budget.total <= 0) return null;
    investmentBasis = `Existing recorded modeled budget: ${project.budgetTotal} ${project.budgetUnit}. Preserved without adjustment; not confirmed actual funding.`;
    const invested = budget.total / 1e6;
    if (/Cloud Modernization/.test(project.name)) {
      inputs = [invested, invested * .055, Math.ceil(volume / 50000), 850000, .65, "Retirable hosting and platform contract spend", "contract-equivalent workloads"];
      ramp = [.1, .35, .65, .85, 1];
    } else if (/Cybersecurity/.test(project.name)) {
      inputs = [invested, invested * .075, volume / 20, 32, .6, "External control testing and incident administration removed", "control-review hours"];
      ramp = [.35, .65, .85, 1, 1];
    } else if (/Data & Analytics/.test(project.name)) {
      inputs = [invested, invested * .065, volume / 5, 42, .55, "Paid reporting reconciliation effort removed", "reconciliation hours"];
    } else if (/Customer Experience/.test(project.name)) {
      inputs = [invested, invested * .045, volume, 12, .65, "Paid repeat service contacts avoided", "resolved service contacts"];
    } else if (/ESG & Compliance/.test(project.name)) {
      inputs = [invested, invested * .06, volume / 25, 75, .7, "Duplicate external regulatory reporting work removed", "review hours"];
    } else if (/Process Automation/.test(project.name)) {
      inputs = [invested, invested * .05, volume, 18, .7, "Paid back-office exception processing removed", "eligible exceptions"];
    } else if (/AI-Powered Operations/.test(project.name)) {
      inputs = [invested, invested * .09, volume / 2, 35, .5, "Paid assisted operations effort displaced", "eligible operation hours"];
    } else if (/Digital Transformation/.test(project.name)) {
      inputs = [invested, invested * .055, volume, 22, .6, "Paid core workflow and channel handoff rework removed", "eligible workflow cases"];
      ramp = [.1, .3, .65, .85, 1];
    }
    rationale = `${project.name}: eligible workload is an explicit market-scope planning assumption, not reported volume.`;
  }
  if (!inputs) return null;
  if (suffix === "PROJ-INDIA-JV") ramp = [0, .15, .45, .7, .9];
  if (suffix === "PROJ-DORA-IMPL" || suffix === "modeled-work-third-party-exit-testing") ramp = [.35, .65, .85, 1, 1];
  const [investmentM, operatingM, volume, euroPerUnit, realization, label, unit] = inputs;
  return calculateAllianzScenario({
    projectId: project.id, title: project.name, currency: "EUR",
    investmentEuros: investmentM * 1e6, annualOperatingEuros: operatingM * 1e6,
    basis: investmentBasis, discountRate: .08, ramp,
    drivers: [{
      label, volume, unit, euroPerUnit, realization, annualEuros: 0,
      validation: "Validate eligible workload, avoidable paid unit cost and cash-conversion factor with finance and the process owner; these inputs are unapproved planning assumptions.",
    }],
    risks: [
      `Only ${(realization * 100).toFixed(0)}% of eligible workload value is assumed cash-convertible; staff time does not become cash without removed external spend, overtime or contracted capacity.`,
      "Pilot adoption and acceptance dependencies may delay the annual rollout ramp.",
      "Benefit pools can overlap with platform and journey projects. Individual cases are not an additive portfolio benefit forecast.",
    ],
    exclusions: [
      "No realized benefits, measured ROI, sponsor approval or approved required-return hurdle is claimed.",
      "Tax, financing, regulatory/insurance capital, acquisition consideration and terminal value are excluded.",
      "Avoided fines, insurance premium revenue, investment alpha and hypothetical catastrophe losses are not monetized.",
      "Downside: 25% less benefit and 15% more total cost; upside: 15% more benefit with unchanged costs. Sensitivities are not probability forecasts.",
    ],
    sourceRationale: `${rationale} Rationale is inherited from the stored project and still needs source validation. Financial inputs are explicit review scenarios, not report-derived amounts.`,
  });
}
export async function loadAllianzScenarios(configId: string, projects: ModelProject[]) {
  const [config] = await db.select({ companyName: whiteLabelConfigs.companyName }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (config?.companyName.trim().toLowerCase() !== "allianz") return [];
  return projects.flatMap(p => { const model = allianzScenario(p, configId); return model ? [model] : []; });
}