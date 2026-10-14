export type BusinessOutcomeId =
  | "business-benefits"
  | "business-return"
  | "business-planning-scenario"
  | "business-goals"
  | "business-customer-impact";

export interface BusinessOutcomeCalculation {
  formula: string;
  substitution?: string;
  inputs: Array<{ label: string; value: string }>;
}

export interface BusinessOutcomeComparison {
  period: string;
  baseline: string;
  target: string;
  current: string;
  variance: string;
  varianceTone?: "positive" | "negative" | "neutral";
  note?: string;
}

export interface BusinessOutcomeRow {
  id: string;
  title: string;
  value: string;
  target?: string;
  status?: "on-track" | "at-risk" | "not-set";
  href?: string;
  calculation?: BusinessOutcomeCalculation;
  children?: BusinessOutcomeRow[];
  source?: { label: string; href?: string };
  comparison?: BusinessOutcomeComparison;
  valueTone?: "positive" | "negative" | "neutral";
}

export interface BusinessOutcomeCard {
  id: BusinessOutcomeId;
  title: string;
  value: string;
  valueLabel: string;
  breakdown: Array<{
    label: string;
    value: string;
    tone?: "positive" | "warning" | "neutral";
  }>;
  detail: string;
  actionLabel: string;
  rows: BusinessOutcomeRow[];
  calculation?: BusinessOutcomeCalculation;
  comparison?: BusinessOutcomeComparison;
}

export interface BusinessOutcomesResponse {
  configId: string;
  cards: BusinessOutcomeCard[];
  asOf: string;
}