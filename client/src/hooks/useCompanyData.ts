import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { discloseLegacyKpi } from "@shared/dataProvenance";
import type { RecordProvenance } from "@shared/dataProvenance";

export interface Division {
  id: string;
  name: string;
  ceo: string | null;
  profit2023: number | null;
  profit2024: number | null;
  profit2025: number | null;
  profitProvenance?: RecordProvenance;
  changePercent: number | null;
  description: string | null;
  color: string | null;
  portfolioId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface DivisionKpi {
  id: string;
  divisionId: string;
  name: string;
  value2023: string | null;
  value2024: string | null;
  target2025: string | null;
  unit: string | null;
  trend: string | null;
  status: string | null;
  source: string | null;
  sourceUrl?: string | null;
  reportingPeriod?: string | null;
  measuredScope?: string | null;
  evidenceVerified?: boolean;
  evidenceStatus?: "modeled" | "unverified" | "verified";
  evidenceLabel?: string;
  evidenceNote?: string;
  scopeLabel?: string;
  configId?: string | null;
}

export interface DivisionOkr {
  id: string;
  divisionId: string;
  objective: string;
  keyResults: string | null;
  owner: string | null;
  dueDate: string | null;
}

export interface DivisionRisk {
  id: string;
  divisionId: string;
  type: string;
  level: string | null;
  description: string | null;
  mitigation: string | null;
}

export interface FullDivision {
  division: Division;
  kpis: DivisionKpi[];
  okrs: DivisionOkr[];
  risks: DivisionRisk[];
}

export interface CompanyOverview {
  id: string;
  companyName: string;
  yearsOfHistory: number | null;
  employees: number | null;
  adjustedOperatingProfitValue: number | null;
  adjustedOperatingProfitUnit: string | null;
  adjustedOperatingProfitYear: number | null;
  assetsUnderManagementValue: number | null;
  assetsUnderManagementUnit: string | null;
  proprietaryAssetsValue: number | null;
  proprietaryAssetsUnit: string | null;
  fortune200: boolean | null;
  ceo: string | null;
  cfo: string | null;
  cro: string | null;
  climateDirector: string | null;
  source: string | null;
  sustainalyticsPercentile: number | null;
  sustainalyticsRating: string | null;
  msciRating: string | null;
}

export interface ClimateMetric {
  id: string;
  category: string;
  metricName: string;
  value: number | null;
  unit: string | null;
  description: string | null;
  targetValue: number | null;
  targetYear: number | null;
  baseYear: number | null;
  progress: number | null;
  source: string | null;
}

export interface EnterpriseRiskCategory {
  id: string;
  name: string;
  subtitle: string | null;
  icon: string | null;
  color: string | null;
}

export interface EnterpriseRisk {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  severity: string | null;
  trend: string | null;
}

export interface EnterpriseRiskProfile {
  categories: (EnterpriseRiskCategory & { risks: EnterpriseRisk[] })[];
}

export function useDivisions() {
  return useQuery<Division[]>({
    queryKey: ["/api/divisions"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/divisions");
      return response.json();
    }
  });
}

export function useDivision(id: string) {
  return useQuery<Division>({
    queryKey: ["/api/divisions", id],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/divisions/${id}`);
      return response.json();
    },
    enabled: !!id
  });
}

export function useDivisionKpis(id: string) {
  return useQuery<DivisionKpi[]>({
    queryKey: ["/api/divisions", id, "kpis"],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/divisions/${encodeURIComponent(id)}/kpis`);
      const rows: DivisionKpi[] = await response.json();
      return rows.map(discloseLegacyKpi);
    },
    enabled: !!id,
  });
}

export function useFullDivision(id: string) {
  return useQuery<FullDivision>({
    queryKey: ["/api/divisions", id, "full", "kpi-refresh-v2"],
    queryFn: async () => {
      const response = await apiRequest("GET", `/api/divisions/${id}/full`);
      const data: FullDivision = await response.json();
      return { ...data, kpis: data.kpis.map(discloseLegacyKpi) };
    },
    staleTime: 30_000,
    enabled: !!id
  });
}

export function useCompanyOverview() {
  return useQuery<CompanyOverview>({
    queryKey: ["/api/company/overview"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/company/overview");
      return response.json();
    }
  });
}

export function useClimateMetrics(category?: string) {
  return useQuery<ClimateMetric[]>({
    queryKey: ["/api/climate/metrics", category],
    queryFn: async () => {
      const url = category 
        ? `/api/climate/metrics/${category}` 
        : "/api/climate/metrics";
      const response = await apiRequest("GET", url);
      return response.json();
    }
  });
}

export function useEnterpriseRiskCategories() {
  return useQuery<EnterpriseRiskCategory[]>({
    queryKey: ["/api/enterprise-risks/categories"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/enterprise-risks/categories");
      return response.json();
    }
  });
}

export function useEnterpriseRisks(categoryId?: string) {
  return useQuery<EnterpriseRisk[]>({
    queryKey: ["/api/enterprise-risks", categoryId],
    queryFn: async () => {
      const url = categoryId 
        ? `/api/enterprise-risks?categoryId=${categoryId}` 
        : "/api/enterprise-risks";
      const response = await apiRequest("GET", url);
      return response.json();
    }
  });
}

export function useEnterpriseRiskProfile() {
  return useQuery<EnterpriseRiskProfile>({
    queryKey: ["/api/enterprise-risks/profile"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/enterprise-risks/profile");
      return response.json();
    }
  });
}

export type AlertSeverity = "critical" | "warning" | "info" | "success";
export type AlertType = "prediction" | "anomaly" | "threshold" | "recommendation" | "collaboration";

export interface AIAlert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  metric: string;
  value: string;
  prediction: string;
  recommendation: string;
  targetPersona: string;
  division: string;
  timestamp: Date;
  confidence: number;
  source: string;
  actions: { label: string; type: "primary" | "secondary" }[];
  notifications: { label: string; recipient: string; channel: "email" | "teams" | "sms" }[];
}

export function useAIAlerts() {
  return useQuery<AIAlert[]>({
    queryKey: ["/api/ai-alerts"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/ai-alerts");
      return response.json();
    }
  });
}

export function useSegments() {
  return useQuery<any[]>({
    queryKey: ["/api/segments"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/segments");
      return response.json();
    }
  });
}

export function useBenchmarks(category?: string) {
  return useQuery<any[]>({
    queryKey: ["/api/benchmarks", category],
    queryFn: async () => {
      const url = category
        ? `/api/benchmarks?category=${encodeURIComponent(category)}`
        : "/api/benchmarks";
      const response = await apiRequest("GET", url);
      return response.json();
    }
  });
}

export function useRiskData() {
  return useQuery<any>({
    queryKey: ["/api/risk-data"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/risk-data");
      return response.json();
    }
  });
}

export function useClimateData() {
  return useQuery<any>({
    queryKey: ["/api/climate-data"],
    queryFn: async () => {
      const response = await apiRequest("GET", "/api/climate-data");
      return response.json();
    }
  });
}
