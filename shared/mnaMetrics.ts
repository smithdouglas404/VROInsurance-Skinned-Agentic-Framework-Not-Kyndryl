export interface MnaOpportunityValue {
  targetRunRate: string | number | null;
  forecastRunRate: string | number | null;
  oneTimeCost: string | number | null;
  status: string;
}

export interface MnaValueEntry {
  amount: string | number | null;
  entryType: string;
  verificationStatus: string;
}

export interface MnaRiskValue {
  valueAtRisk: string | number | null;
  status: string;
}

export interface MnaDealMetricsInput {
  synergyTarget: string | number | null;
  opportunities: MnaOpportunityValue[];
  valueEntries: MnaValueEntry[];
  risks: MnaRiskValue[];
}

export interface MnaDealMetrics {
  targetRunRate: number | null;
  forecastRunRate: number;
  approvedRealizedSavings: number;
  approvedIntegrationCosts: number;
  approvedDissynergies: number;
  netRealizedValue: number;
  openValueAtRisk: number;
  opportunityCount: number;
  overdueRiskCount: number;
}

function toAmount(value: string | number | null | undefined): number {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Derive M&A portfolio totals from persisted records. Only finance-approved
 * value entries contribute to realized value; modeled and pending values never
 * appear as realized savings.
 */
export function calculateMnaDealMetrics(input: MnaDealMetricsInput): MnaDealMetrics {
  const included = input.opportunities.filter((opportunity) => opportunity.status !== "rejected");
  const approvedEntries = input.valueEntries.filter((entry) => entry.verificationStatus === "approved");
  const realizedSavings = approvedEntries
    .filter((entry) => entry.entryType === "realized_savings")
    .reduce((sum, entry) => sum + toAmount(entry.amount), 0);
  const integrationCosts = approvedEntries
    .filter((entry) => entry.entryType === "integration_cost")
    .reduce((sum, entry) => sum + toAmount(entry.amount), 0);
  const dissynergies = approvedEntries
    .filter((entry) => entry.entryType === "dissynergy")
    .reduce((sum, entry) => sum + toAmount(entry.amount), 0);

  return {
    targetRunRate: input.synergyTarget == null ? null : cents(toAmount(input.synergyTarget)),
    forecastRunRate: cents(included.reduce((sum, row) => sum + toAmount(row.forecastRunRate), 0)),
    approvedRealizedSavings: cents(realizedSavings),
    approvedIntegrationCosts: cents(integrationCosts),
    approvedDissynergies: cents(dissynergies),
    netRealizedValue: cents(realizedSavings - integrationCosts - dissynergies),
    openValueAtRisk: cents(input.risks
      .filter((risk) => risk.status !== "closed" && risk.status !== "accepted")
      .reduce((sum, risk) => sum + toAmount(risk.valueAtRisk), 0)),
    opportunityCount: included.length,
    overdueRiskCount: input.risks.filter((risk) => risk.status === "open").length,
  };
}

export function normalizeMnaVendorName(name: string): string {
  const legalSuffixes = /\b(incorporated|inc|limited|ltd|llc|plc|corp|corporation|company|co)\b/g;
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[&]/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(legalSuffixes, " ")
    .replace(/\s+/g, " ")
    .trim();
}
