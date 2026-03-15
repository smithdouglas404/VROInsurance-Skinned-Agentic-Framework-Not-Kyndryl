import { createContext, useContext, useEffect, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { setCompanySlugForStorage } from "./widgetRegistry";

function darkenHex(hex: string, amount: number): string {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  const r = Math.max(0, Math.round(parseInt(h.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(h.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(h.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export interface DivisionConfig {
  id: string;
  name: string;
  head: string;
  revenue: string;
  revenueLastYear?: string;
  yoyChange?: string;
  description: string;
  color: string;
  kpis: Array<{
    name: string;
    value2023?: string;
    value2024: string;
    target2025?: string;
    unit: string;
    trend: "up" | "down" | "stable";
    status: "on-track" | "at-risk" | "delayed";
    source?: string;
  }>;
  okrs: Array<{
    objective: string;
    keyResults: string[];
    owner: string;
    dueDate?: string;
    sourceQuote?: string;
  }>;
  risks: Array<{
    type: string;
    level: "high" | "medium" | "low";
    description: string;
    mitigation: string;
  }>;
}

export interface StrategicPlanConfig {
  name: string;
  period: string;
  pillars: Array<{ name: string; description: string; targets: string[] }>;
  financialTargets: Record<string, string>;
}

export interface SustainabilityConfig {
  esgRating?: string;
  carbonTargets?: string[];
  climateMetrics?: Array<{ name: string; value: string; unit: string; target?: string }>;
}

export interface ProjectConfig {
  id: string;
  name: string;
  description: string;
  divisionId: string;
  status: string;
  priority: string;
  budgetTotal: string;
  budgetUnit: string;
  startDate: string;
  endDate: string;
  dependsOn: string[];
  features: Array<{
    name: string;
    description: string;
    storyPoints: string;
    stories: Array<{ name: string; description: string; storyPoints: string }>;
  }>;
}

export interface CompanyConfig {
  id: string;
  companyName: string;
  companySlug: string;
  industry: string;
  ticker?: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  ceo: string;
  cfo: string;
  cro?: string;
  employees: number;
  revenue: string;
  currency: string;
  locale: string;
  headquarters: string;
  fiscalYear: string;
  divisions: DivisionConfig[];
  strategicPlan: StrategicPlanConfig;
  sustainabilityData: SustainabilityConfig;
  projects: ProjectConfig[];
  leadershipInsights?: Array<{
    leader: string;
    role: string;
    quote: string;
    inferredOKR?: string;
    source?: string;
  }>;
  competitors?: string[];
  regulatoryBody?: string;
  tagline?: string;
  heroImageUrl?: string;
  faviconUrl?: string;
  dataSources?: string[];
  strategicPlanPeriod: string;
  isDefault: boolean;
}

const DEFAULT_COMPANY_CONFIG: CompanyConfig = {
  id: "default",
  companyName: "Unipol Assicurazioni",
  companySlug: "unipol",
  industry: "Insurance",
  primaryColor: "#183A56",
  secondaryColor: "#2E7D32",
  accentColor: "#C8102E",
  ceo: "Matteo Laterza",
  cfo: "Luca Zaccherini",
  cro: "Giovanni Ferrara",
  employees: 16000,
  revenue: "€15.6bn",
  currency: "EUR",
  locale: "de-DE",
  headquarters: "Bologna, Italy",
  fiscalYear: "2024-2025",
  divisions: [],
  strategicPlan: {
    name: "Stronger, Faster, Better",
    period: "2025-2027",
    pillars: [
      { name: "Stronger Industrial Profitability", description: "Risk-based portfolio optimization and product engineering excellence", targets: ["92% Non-Life combined ratio by 2027", "Risk-based portfolio optimization"] },
      { name: "Faster Integrated Offering", description: "Data-driven retail platform and phygital health ecosystem", targets: ["75% digital engagement", "€1.4bn health premium"] },
      { name: "Stronger Distribution Network", description: "Omnichannel agency model across 3,700 agents", targets: ["€8.3bn agency Non-Life premium", "90% CRM adoption"] },
      { name: "Better Tech & People Skills", description: "€500m technology investment and AI/GenAI at scale", targets: ["400 new tech hires", "15 AI/ML models deployed"] },
    ],
    financialTargets: {
      revenue: "€18.0bn by 2027",
      profit: "€3.8bn cumulative net profit 2025-2027",
      margin: "92% combined ratio",
    },
  },
  sustainabilityData: {
    esgRating: "AA (MSCI)",
    carbonTargets: ["Net zero by 2050", "46.2% GHG intensity reduction by 2030"],
    climateMetrics: [
      { name: "Scope 1 Emissions", value: "12,500", unit: "tCO2e", target: "8,000" },
      { name: "Scope 2 Emissions", value: "8,200", unit: "tCO2e", target: "5,000" },
    ],
  },
  projects: [],
  competitors: ["Generali", "Allianz Italia", "Poste Italiane", "Cattolica/Zurich", "Reale Mutua"],
  regulatoryBody: "IVASS",
  tagline: "Enterprise Transformation Governance Framework",
  strategicPlanPeriod: "2025-2027",
  isDefault: true,
};

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function parseCompetitors(raw: any): string[] | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return raw.split(",").map((s: string) => s.trim()).filter(Boolean);
    }
  }
  return null;
}

function parseConfig(raw: any): CompanyConfig {
  const aiResearch = typeof raw.aiResearchData === "string"
    ? JSON.parse(raw.aiResearchData || "{}")
    : (raw.aiResearchData || {});
  const strategicPlan = typeof raw.strategicPlan === "string"
    ? JSON.parse(raw.strategicPlan || "{}")
    : (raw.strategicPlan || {});
  const sustainabilityData = typeof raw.sustainabilityData === "string"
    ? JSON.parse(raw.sustainabilityData || "{}")
    : (raw.sustainabilityData || {});
  const divisionsData = typeof raw.divisionsData === "string"
    ? JSON.parse(raw.divisionsData || "[]")
    : (raw.divisionsData || []);
  const projectsData = typeof raw.projectsData === "string"
    ? JSON.parse(raw.projectsData || "[]")
    : (raw.projectsData || []);

  return {
    id: raw.id || "default",
    companyName: raw.companyName || "Unknown Company",
    companySlug: slugify(raw.companyName || "unknown"),
    industry: raw.industry || aiResearch.industry || "",
    ticker: raw.ticker || aiResearch.ticker,
    logoUrl: raw.logoUrl,
    primaryColor: raw.primaryColor || "#183A56",
    secondaryColor: raw.secondaryColor || "#2E7D32",
    accentColor: raw.accentColor || "#C8102E",
    ceo: raw.ceo || aiResearch.ceo || "",
    cfo: raw.cfo || aiResearch.cfo || "",
    cro: raw.cro || aiResearch.cro,
    employees: raw.employees || aiResearch.employees || 0,
    revenue: raw.revenue || aiResearch.revenue || "",
    currency: raw.currency || "USD",
    locale: raw.locale || "en-US",
    headquarters: raw.headquarters || aiResearch.headquarters || "",
    fiscalYear: raw.fiscalYear || aiResearch.fiscalYear || "",
    divisions: divisionsData.length > 0 ? divisionsData : (aiResearch.divisions || []),
    strategicPlan: strategicPlan.name ? strategicPlan : (aiResearch.strategicPlan || DEFAULT_COMPANY_CONFIG.strategicPlan),
    sustainabilityData: sustainabilityData.esgRating ? sustainabilityData : (aiResearch.sustainabilityData || DEFAULT_COMPANY_CONFIG.sustainabilityData),
    projects: projectsData.length > 0 ? projectsData : (aiResearch.projects || []),
    leadershipInsights: aiResearch.leadershipInsights,
    competitors: parseCompetitors(raw.competitors) || aiResearch.competitors || [],
    regulatoryBody: raw.regulatoryBody || aiResearch.regulatoryBody,
    tagline: raw.tagline || aiResearch.tagline,
    heroImageUrl: raw.heroImageUrl,
    faviconUrl: raw.faviconUrl,
    dataSources: aiResearch.dataSources || [],
    strategicPlanPeriod: (strategicPlan.period || aiResearch.strategicPlan?.period || ""),
    isDefault: false,
  };
}

const CompanyConfigContext = createContext<CompanyConfig>(DEFAULT_COMPANY_CONFIG);

export function CompanyConfigProvider({ children }: { children: ReactNode }) {
  const { data: activeConfig } = useQuery({
    queryKey: ["/api/white-label/active"],
    queryFn: async () => {
      const res = await fetch("/api/white-label/active");
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 30000,
    retry: false,
  });

  const config = activeConfig ? parseConfig(activeConfig) : DEFAULT_COMPANY_CONFIG;

  useEffect(() => {
    setCompanySlugForStorage(config.companySlug);
  }, [config.companySlug]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--color-brand-primary', config.primaryColor);
    root.style.setProperty('--color-brand-primary-light', config.primaryColor + '1A');
    root.style.setProperty('--color-brand-primary-hover', darkenHex(config.primaryColor, 0.2));
    root.style.setProperty('--color-brand-secondary', config.secondaryColor);
    root.style.setProperty('--color-brand-accent', config.accentColor);
    root.style.setProperty('--color-semantic-success', config.secondaryColor);
    root.style.setProperty('--color-semantic-error', config.accentColor);
    root.style.setProperty('--color-semantic-info', config.primaryColor);
  }, [config.primaryColor, config.secondaryColor, config.accentColor]);

  useEffect(() => {
    if (!config.isDefault) {
      document.title = `${config.companyName} — Transformation Dashboard`;
    } else {
      document.title = "Enterprise Transformation Dashboard";
    }
    const link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (link) {
      if (config.faviconUrl) {
        link.href = config.faviconUrl;
      } else {
        link.href = "/favicon.ico";
      }
    }
  }, [config.companyName, config.faviconUrl, config.isDefault]);

  return (
    <CompanyConfigContext.Provider value={config}>
      {children}
    </CompanyConfigContext.Provider>
  );
}

export function useCompanyConfig(): CompanyConfig {
  return useContext(CompanyConfigContext);
}

export { DEFAULT_COMPANY_CONFIG };
