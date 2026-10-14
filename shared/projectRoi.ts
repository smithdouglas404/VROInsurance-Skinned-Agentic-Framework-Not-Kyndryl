/** Read percentages only; never interpret money or a multi-metric narrative as ROI. */
export function parseRoiPercent(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*%?$/.test(text)) return null;
  const number = Number(text.replace(/%$/, "").trim());
  return Number.isFinite(number) ? number : null;
}

export function formatRoiPercent(value: number | null): string {
  return value === null ? "Awaiting entry" : `${Number(value.toFixed(2))}%`;
}

export function averageExpectedRoi(values: unknown[]) {
  const percentages = values.map(parseRoiPercent).filter((value): value is number => value !== null);
  return {
    value: percentages.length ? percentages.reduce((sum, value) => sum + value, 0) / percentages.length : null,
    count: percentages.length,
  };
}

export function buildProjectRoi(
  project: { id: string; expectedRoi?: unknown },
  financials?: { projectId?: string; irr?: unknown; paybackMonths?: unknown } | null,
) {
  const ownFinancials = financials?.projectId === project.id ? financials : null;
  const rawPayback = ownFinancials?.paybackMonths;
  const parsedPayback = rawPayback != null && String(rawPayback).trim() !== ""
    ? Number(rawPayback) : NaN;
  const expectedPercent = parseRoiPercent(project.expectedRoi);
  return {
    expectedPercent,
    expectedStatement: expectedPercent === null && typeof project.expectedRoi === "string"
      ? project.expectedRoi.trim() : null,
    irrPercent: parseRoiPercent(ownFinancials?.irr),
    paybackMonths: Number.isFinite(parsedPayback) && parsedPayback > 0 ? parsedPayback : null,
  };
}