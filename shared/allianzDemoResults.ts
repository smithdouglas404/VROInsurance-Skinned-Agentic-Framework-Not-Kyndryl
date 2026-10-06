export const ALLIANZ_DEMO_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
export const ALLIANZ_RESULT_SOURCE = "Allianz demo operating dataset";

export function demoSeed(id: string): number {
  return Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
}

export function buildAllianzDivisionResults(id: string, name: string) {
  const seed = demoSeed(id);
  const life = /Life\/Health/i.test(name);
  const asset = /Asset Management/i.test(name);
  const corporate = /Corporate and Other/i.test(name);
  const metrics = asset
    ? [["Client mandate retention", 94 + seed % 30 / 10, 98], ["Digital client reporting adoption", 69 + seed % 18, 90], ["Trade reconciliation accuracy", 97.5 + seed % 15 / 10, 99.5]]
    : corporate
      ? [["Transformation milestones delivered", 61 + seed % 24, 90], ["Finance workflow automation", 58 + seed % 20, 85], ["Control remediation completed", 73 + seed % 19, 95]]
      : life
        ? [["Digital policy onboarding", 62 + seed % 22, 88], ["Straight-through policy servicing", 67 + seed % 19, 90], ["Customer retention", 88 + seed % 50 / 10, 95]]
        : [["Claims straight-through processing", 59 + seed % 24, 85], ["Digital renewal adoption", 64 + seed % 22, 90], ["Customer renewal retention", 87 + seed % 60 / 10, 95]];
  const kpis = metrics.map(([metric, value, target], index) => ({
    id: `${id}-operating-result-${index + 1}`,
    name: String(metric),
    current: Math.round(Number(value) * 10) / 10,
    prior: Math.round((Number(value) - (index === 2 ? 1.8 : 7 + seed % 4)) * 10) / 10,
    target: Number(target),
    unit: "%",
  }));
  return {
    objective: `Improve ${name} customer outcomes and operating efficiency`,
    dueDate: "2026-12-31",
    kpis,
    keyResults: kpis.map(kpi => ({
      result: `Increase ${kpi.name.toLowerCase()} to ${kpi.target}%`,
      progress: kpi.current,
      target: kpi.target,
      unit: "%",
      kpiId: kpi.id,
      source: ALLIANZ_RESULT_SOURCE,
      period: "FY2026",
      progressReported: true,
      measurementBasis: "synthetic",
    })),
  };
}

export function allianzDemoTarget(name: string, current: string | null): number | null {
  const value = Number(String(current ?? "").replace(/,/g, ""));
  if (!current || !Number.isFinite(value)) return null;
  const lower = /ratio|expense|cost|duration|time|loss/i.test(name);
  const target = value < 0 ? value * 0.88 : lower ? value * 0.97 : value * 1.06;
  return Math.round(target * 10) / 10;
}
