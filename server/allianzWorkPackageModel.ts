import { aiopsHash } from "./allianzAiopsModel";
import { ALLIANZ_WORK_PACKAGES } from "./allianzPortfolioCatalog";

export const WORK_PACKAGE_SCENARIO_NOTICE =
  "Synthetic delivery scenario — status, progress, dates, readiness and measurements are invented demo data, not reported Allianz results or actual approvals.";

// Independent foundations are complete; downstream packages range from discovery
// to implementation, acceptance and delayed rollout. These are stable scenarios.
const profiles: Record<string, readonly [string, number, number]> = {
  "direct-policy-self-service": ["at-risk", 5, 9],
  "renewal-underwriting-referral": ["active", 7, 10],
  "climate-policy-endorsements": ["active", 3, 8],
  "partner-protection-handoff": ["planning", 0, 6],
  "claims-document-triage": ["active", 6, 12],
  "catastrophe-claims-routing": ["at-risk", 4, 10],
  "motor-repair-reconciliation": ["active", 8, 9],
  "climate-prevention-alerts": ["active", 5, 8],
  "low-carbon-cover-screening": ["planning", 0, 7],
  "third-party-exit-testing": ["at-risk", 7, 12],
  "protection-gap-suitability": ["active", 6, 9],
  "life-adviser-handoff": ["active", 4, 8],
  "annuity-premium-reconciliation": ["completed", 8, 8],
  "contribution-collection-visibility": ["delayed", 3, 9],
  "beneficiary-retirement-servicing": ["active", 5, 10],
  "customer-data-consent": ["completed", 12, 12],
  "sustainable-mandate-onboarding": ["delayed", 2, 8],
  "investment-emissions-lineage": ["completed", 10, 10],
  "human-led-ai-controls": ["active", 7, 10],
  "business-master-platform-assurance": ["active", 6, 8],
  "life-claims-beneficiary-evidence": ["at-risk", 4, 9],
  "health-claims-review-routing": ["planning", 0, 8],
};

export function buildAllianzWorkPackageScenario(slug: string, now: Date) {
  const spec = ALLIANZ_WORK_PACKAGES.find(item => item.slug === slug);
  const profile = profiles[slug];
  if (!spec || !profile) throw new Error(`Unknown Allianz synthetic work package: ${slug}`);
  const [status, done, total] = profile;
  const fraction = done / total;
  const progress = Math.round(fraction * 100);
  const planning = status === "planning", completed = status === "completed";
  const impaired = status === "at-risk" || status === "delayed";
  const duration = 180 + aiopsHash(slug) % 91;
  const day = (offset: number) => new Date(now.getTime() + Math.round(offset) * 86400000);
  const startDate = day(planning ? 14 : completed ? -duration - 21 : -duration * fraction);
  const endDate = day(completed ? -21 : planning ? duration + 14 : duration * (1 - fraction) + (impaired ? 30 : 0));
  const milestoneDates = Array.from({ length: 4 }, (_, i) =>
    new Date(startDate.getTime() + (endDate.getTime() - startDate.getTime()) * (i + 1) / 4));
  const milestoneDone = Math.floor(fraction * 4);
  for (let i = 0; i < 4; i++) {
    // Completed reviews precede the snapshot; outstanding reviews are future,
    // except an explicitly delayed package's overdue next review.
    if (i < milestoneDone) milestoneDates[i] = day(-7 * (milestoneDone - i) - (completed ? 21 : 0));
    else milestoneDates[i] = day(status === "delayed" && i === milestoneDone ? -7 : 14 + (i - milestoneDone) * 35);
  }
  // Keep every milestone within the project window.
  const lastMilestone = milestoneDates[3];
  if (lastMilestone > endDate) endDate.setTime(lastMilestone.getTime() + 7 * 86400000);
  const lower = spec.unit !== "%" || /requiring manual|returned|awaiting|turnaround/i.test(spec.measure);
  const baseline = spec.unit === "%" ? (lower ? 35 : 52) + aiopsHash(`${slug}:baseline`) % 16
    : spec.unit === "days" ? 8 + aiopsHash(slug) % 7
    : spec.unit === "hours" ? 36 + aiopsHash(slug) % 30 : 120 + aiopsHash(slug) % 121;
  const target = spec.unit === "%" ? (lower ? 12 : 92) + aiopsHash(`${slug}:target`) % 6
    : spec.unit === "days" ? 3 : spec.unit === "hours" ? 12 : 45 + aiopsHash(slug) % 31;
  return {
    spec, status, done, total, progress, fraction, startDate, endDate, milestoneDates, milestoneDone,
    scopeDelivered: Math.floor(fraction * 9),
    safeStage: planning ? "funnel" : completed ? "done" : "implementing",
    readiness: planning ? 0 : status === "delayed" ? 1 : status === "at-risk" ? 2 : 3,
    serviceStatus: planning || completed || !impaired ? "healthy"
      : slug === "catastrophe-claims-routing" ? "down" : "degraded",
    predictability: planning ? null : String((impaired ? 54 : completed ? 92 : 76) + aiopsHash(slug) % 9),
    velocity: planning || completed ? "0" : String(20 + aiopsHash(`${slug}:velocity`) % 28),
    baseline: String(baseline), target: String(target),
    current: planning ? null : String(Math.round((baseline + (target - baseline) * fraction) * 10) / 10),
    improvementDirection: lower ? "lower" as const : "higher" as const,
  };
}
