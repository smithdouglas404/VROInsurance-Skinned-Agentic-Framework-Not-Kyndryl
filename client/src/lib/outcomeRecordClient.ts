import type {
  OutcomeKind,
  OutcomePeriod,
  OutcomeRecord,
  OutcomeRecordInput,
} from "@shared/businessOutcomeRecords";
import { outcomePeriodKey, outcomeRecordKey } from "@shared/businessOutcomeRecords";
import type { BusinessOutcomeId } from "@shared/businessOutcomes";

export const OUTCOME_KIND_BY_CARD: Partial<Record<BusinessOutcomeId, OutcomeKind>> = {
  "business-benefits": "benefits",
  "business-return": "roi",
  "business-goals": "goal",
  "business-customer-impact": "customer",
};

export const LOCAL_OUTCOME_RECORDS_QUERY = "business-outcome-local-records";
export const OUTCOME_PERIOD_QUERY = "business-outcome-period";

export function parseNullableNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : Number.NaN;
}

export function periodsFromRecords(records: OutcomeRecord[]): OutcomePeriod[] {
  const periods = new Map<string, OutcomePeriod>();
  for (const record of records) {
    const period = { periodStart: record.periodStart, periodEnd: record.periodEnd };
    periods.set(outcomePeriodKey(period), period);
  }
  return [...periods.values()].sort((a, b) =>
    b.periodEnd.localeCompare(a.periodEnd) || b.periodStart.localeCompare(a.periodStart),
  );
}

/** A local row replaces the equivalent saved row without mutating server data. */
export function mergeLocalOutcomeRecords(saved: OutcomeRecord[], local: OutcomeRecord[]): OutcomeRecord[] {
  const overridden = new Set(local.map(outcomeRecordKey));
  return [...saved.filter((record) => !overridden.has(outcomeRecordKey(record))), ...local];
}

export function makeLocalOutcomeRecord(
  configId: string,
  input: OutcomeRecordInput,
  previous?: OutcomeRecord,
): OutcomeRecord {
  const timestamp = new Date().toISOString();
  return {
    ...input,
    id: previous?.id.startsWith("local:") ? previous.id : `local:${outcomeRecordKey(input)}`,
    configId,
    createdBy: "local-demo",
    createdAt: previous?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}