export interface FocusBillingRow {
  provider?: string;
  dataBasis?: "planning" | "source";
  resource: string;
  resourceId?: string;
  billingPeriod: { start: string; end: string };
  currency: string;
  cost: number;
}

export interface FocusBillingExport {
  provider: string;
  sourceExportName: string;
  rows: FocusBillingRow[];
}

export interface FocusBillingProjectMapping {
  rowIndex: number;
  projectId: string;
}

export interface FocusBillingImportApproval {
  approved: true;
  rationale: string;
}

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const currencyCode = /^[A-Z]{3}$/;

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !isoDate.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateFocusBillingExport(input: unknown): FocusBillingExport {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Billing export must be a JSON object.");
  const exportData = input as Record<string, unknown>;
  if (typeof exportData.provider !== "string" || !exportData.provider.trim())
    throw new Error("A billing provider is required.");
  if (typeof exportData.sourceExportName !== "string" || !exportData.sourceExportName.trim())
    throw new Error("A source export name is required for provenance.");
  if (!Array.isArray(exportData.rows) || exportData.rows.length === 0 || exportData.rows.length > 500)
    throw new Error("Billing export must contain between 1 and 500 rows.");

  const rows = exportData.rows.map((candidate, index): FocusBillingRow => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
      throw new Error(`Billing row ${index + 1} must be an object.`);
    const row = candidate as Record<string, unknown>;
    if (row.provider !== undefined && (typeof row.provider !== "string" || !row.provider.trim()))
      throw new Error(`Billing row ${index + 1} must have a valid provider.`);
    if (row.dataBasis !== undefined && !["planning", "source"].includes(String(row.dataBasis)))
      throw new Error(`Billing row ${index + 1} data basis must be planning or source.`);
    if (typeof row.resource !== "string" || !row.resource.trim())
      throw new Error(`Billing row ${index + 1} is missing its resource.`);
    if (row.resourceId !== undefined && (typeof row.resourceId !== "string" || !row.resourceId.trim()))
      throw new Error(`Billing row ${index + 1} has an invalid resource ID.`);
    if (!row.billingPeriod || typeof row.billingPeriod !== "object" || Array.isArray(row.billingPeriod))
      throw new Error(`Billing row ${index + 1} is missing its billing period.`);
    const period = row.billingPeriod as Record<string, unknown>;
    if (!isCalendarDate(period.start) || !isCalendarDate(period.end) || period.start > period.end)
      throw new Error(`Billing row ${index + 1} has an invalid billing period.`);
    if (typeof row.currency !== "string" || !currencyCode.test(row.currency))
      throw new Error(`Billing row ${index + 1} must use a three-letter uppercase currency code.`);
    if (typeof row.cost !== "number" || !Number.isFinite(row.cost) || row.cost < 0)
      throw new Error(`Billing row ${index + 1} must have a finite, non-negative cost.`);
    return {
      ...(typeof row.provider === "string" ? { provider: row.provider.trim() } : {}),
      ...(row.dataBasis ? { dataBasis: row.dataBasis as "planning" | "source" } : {}),
      resource: row.resource.trim(),
      ...(typeof row.resourceId === "string" ? { resourceId: row.resourceId.trim() } : {}),
      billingPeriod: { start: period.start, end: period.end },
      currency: row.currency,
      cost: row.cost,
    };
  });

  return {
    provider: exportData.provider.trim(),
    sourceExportName: exportData.sourceExportName.trim(),
    rows,
  };
}

export function focusBillingIdentity(row: {
  provider: string; resource: string; resourceId?: string | null;
  periodStart: string; periodEnd: string; currency: string; projectId: string;
  sourceRow?: unknown;
}) {
  const raw = row.sourceRow as { dataBasis?: string } | null;
  return JSON.stringify([row.provider, row.resourceId || row.resource, row.periodStart,
    row.periodEnd, row.currency, row.projectId, raw?.dataBasis || "source"]);
}

/** Latest approved cost input per resource/period/project; retain old rows as history. */
export function currentFocusBillingRecords<T extends Parameters<typeof focusBillingIdentity>[0] & { importedAt: Date | string }>(rows: T[]): T[] {
  const current = new Map<string, T>();
  for (const row of rows) {
    const key = focusBillingIdentity(row);
    const prior = current.get(key);
    if (!prior || new Date(row.importedAt).getTime() >= new Date(prior.importedAt).getTime()) current.set(key, row);
  }
  return [...current.values()];
}

export function validateFocusBillingMappings(
  rowCount: number,
  mappings: unknown,
  approval: unknown,
): FocusBillingProjectMapping[] {
  if (!Array.isArray(mappings) || mappings.length !== rowCount)
    throw new Error("Map every billing row to a project before importing.");
  const normalized = mappings.map((candidate, index) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
      throw new Error(`Project mapping for billing row ${index + 1} is required.`);
    const mapping = candidate as Record<string, unknown>;
    if (mapping.rowIndex !== index || typeof mapping.projectId !== "string" || !mapping.projectId.trim())
      throw new Error(`Project mapping for billing row ${index + 1} is invalid.`);
    return { rowIndex: index, projectId: mapping.projectId.trim() };
  });
  if (!approval || typeof approval !== "object" ||
      (approval as Record<string, unknown>).approved !== true ||
      typeof (approval as Record<string, unknown>).rationale !== "string" ||
      !(approval as Record<string, string>).rationale.trim())
    throw new Error("An explicit owner approval and rationale are required before importing mapped costs.");
  return normalized;
}

export function previewFocusBillingExport(exportData: FocusBillingExport) {
  const byCurrency = new Map<string, number>();
  const totalsByBasis: Record<string, Record<string, number>> = { planning: {}, source: {} };
  exportData.rows.forEach(row => {
    byCurrency.set(row.currency, (byCurrency.get(row.currency) ?? 0) + row.cost);
    const basis = totalsByBasis[row.dataBasis || "source"];
    basis[row.currency] = (basis[row.currency] || 0) + row.cost;
  });
  return {
    provider: exportData.provider,
    sourceExportName: exportData.sourceExportName,
    rowCount: exportData.rows.length,
    totalsByCurrency: Object.fromEntries(byCurrency),
    totalsByBasis,
    rows: exportData.rows,
  };
}
