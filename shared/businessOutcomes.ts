export type BusinessOutcomeId =
  | "business-benefits"
  | "business-return"
  | "business-goals"
  | "business-customer-impact";

export interface BusinessOutcomeCalculation {
  formula: string;
  substitution?: string;
  inputs: Array<{ label: string; value: string }>;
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
}

export interface BusinessOutcomesResponse {
  configId: string;
  cards: BusinessOutcomeCard[];
  asOf: string;
}