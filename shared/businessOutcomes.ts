export type BusinessOutcomeId =
  | "business-benefits"
  | "business-return"
  | "business-goals"
  | "business-customer-impact";

export interface BusinessOutcomeRow {
  id: string;
  title: string;
  value: string;
  target?: string;
  status?: "on-track" | "at-risk" | "not-set";
  href?: string;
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
}

export interface BusinessOutcomesResponse {
  configId: string;
  cards: BusinessOutcomeCard[];
  asOf: string;
}