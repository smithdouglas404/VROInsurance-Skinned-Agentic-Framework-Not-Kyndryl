export interface ReportedSustainabilityMetric {
  id: string;
  name: string;
  displayValue: string;
  period: string;
  scope: string;
  category: "Community" | "Environment" | "Responsible Investment";
  sourceUrl: string;
  sourceQuote: string;
  qualifiers: string[];
}

export interface ReportedSustainability {
  companyName: string;
  reportingBasis: string;
  scopeNotice: string;
  freshnessNotice: string;
  metrics: ReportedSustainabilityMetric[];
  unavailable: string[];
}