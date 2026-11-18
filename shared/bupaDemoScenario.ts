/** Owner-authorized synthetic inputs, isolated from reported annual-report facts. */
export const BUPA_DEMO_ID = "3fcab2c4-5700-4058-a7ab-1cb1fe6b828f";
export const BUPA_DEMO_SOURCE = "Bupa synthetic demo portfolio";

export const cleanBupaName = (name: string) =>
  name.replace(/^(?:Modeled scenario)\s*[—–:-]\s*/i, "")
    .replace(/\b(?:Proposed|Not measured)\s*[—–:-]\s*/gi, "")
    .replace(/\s*\(modeled[^)]*\)/gi, "").trim();

export const cleanBupaServiceCopy = (text: string | null) => (text || "")
  .replace(/^Synthetic planning signal;\s*not observed production telemetry\.\s*/i, "")
  .replace(/\s*[—–]\s*modeled service map/gi, "")
  .replace(/Service owner role to confirm/gi, "Service operations lead").trim();

export function bupaProjectScenario(project: {
  budgetTotal: string | null; okrKeyResult: string | null; okrProgress: number | null;
  deliverablesDone: number | null; deliverablesTotal: number | null;
}) {
  const investment = Number(project.budgetTotal) * 1_000_000;
  const roi = Number(project.okrKeyResult?.match(/([\d.]+)% ROI/)?.[1]);
  if (!(investment > 0) || !Number.isFinite(roi)) throw new Error("Bupa project requires a budget and ROI input.");
  const progress = project.deliverablesTotal
    ? Math.round((project.deliverablesDone ?? 0) / project.deliverablesTotal * 100)
    : project.okrProgress ?? 0;
  const annualNetBenefit = investment * (1 + roi / 100) / 3;
  const npvAt = (rate: number) => -investment +
    [1, 2, 3].reduce((sum, year) => sum + annualNetBenefit / (1 + rate) ** year, 0);
  let low = -0.99, high = 2;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (npvAt(mid) > 0) low = mid; else high = mid;
  }
  const capex = Math.round(investment * 0.7);
  const opex = Math.round(investment * 0.2);
  return {
    investment, roi, progress,
    spent: Math.round(investment * progress / 100 / 0.95),
    annualNetBenefit, totalBenefit: investment * (1 + roi / 100),
    npv: Math.round(npvAt(0.1)), irr: (low + high) / 2 * 100,
    paybackMonths: investment / annualNetBenefit * 12,
    capex, opex, contingency: investment - capex - opex,
  };
}

export function bupaServiceMetric(name: string) {
  const label = cleanBupaName(name);
  if (/operating profit|annual net operating benefit/i.test(label)) return null;
  if (/turnaround|lead time|assignment time/i.test(label)) return { name: label, prior: 48, current: 32, target: 24, unit: "hours", lower: true };
  if (/support contact rate/i.test(label)) return { name: label, prior: 28, current: 19, target: 15, unit: "%", lower: true };
  if (/availability/i.test(label)) return { name: label, prior: 99.5, current: 99.85, target: 99.95, unit: "%", lower: false };
  if (/engagement/i.test(label)) return { name: label.replace(/ measurement$/, ""), prior: 48, current: 64, target: 75, unit: "%", lower: false };
  return { name: label.replace(/ tracking$/, ""), prior: 72, current: 86, target: 95, unit: "%", lower: false };
}
