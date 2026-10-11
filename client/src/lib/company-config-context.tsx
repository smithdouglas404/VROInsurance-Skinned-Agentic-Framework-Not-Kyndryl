import { getActiveCurrencySymbol } from './utils';
import { companyIdentityFact } from "@shared/companyIdentityFact";
import { createContext, useContext, useEffect, useRef, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { setCompanySlugForStorage } from "./widgetRegistry";
import { setActiveConfigIdHeader, readTenantOverride } from "./queryClient";
import type { CeoPriority } from "./ceoPriorityLinks";

export type { CeoPriority } from "./ceoPriorityLinks";

function cs() { return getActiveCurrencySymbol(); }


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
  ceoPriorities?: CeoPriority[];
}

export interface SustainabilityConfig {
  esgRating?: string;
  carbonTargets?: string[];
  climateMetrics?: Array<{ name: string; value: string; unit: string; target?: string }>;
}

export interface AcquisitionConfig {
  name: string;
  announced?: string;
  completed?: string;
  date?: string;
  location?: string;
  description?: string;
  rationale?: string;
}

export interface DivestitureConfig {
  name: string;
  date?: string;
  value?: string;
  description?: string;
}

export interface AdditionalExecutiveConfig {
  title: string;
  name: string;
  location?: string;
  focus?: string;
  since?: string;
}

export interface GroundedFactsConfig {
  acquisitions?: AcquisitionConfig[];
  divestitures?: DivestitureConfig[];
  additionalExecutives?: AdditionalExecutiveConfig[];
  keyBusinessChallenges?: string[];
  rebranding?: string;
  strategicOfferings?: string[];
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
  groundedFacts?: GroundedFactsConfig;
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
  /** HITL/HOOTL Phase 1 — controls how agent decisions are labeled in the UI. */
  autonomyMode: "off" | "hitl" | "hootl" | "auto";
}

const DEFAULT_COMPANY_CONFIG: CompanyConfig = {
  id: "default",
  companyName: "Demo Insurance Group",
  companySlug: "demo-insurance",
  industry: "Insurance",
  primaryColor: "#183A56",
  secondaryColor: "#2E7D32",
  accentColor: "#C8102E",
  ceo: "Chief Executive Officer",
  cfo: "Chief Financial Officer",
  cro: "Chief Risk Officer",
  employees: 10000,
  revenue: `${cs()}10.0bn`,
  currency: "USD",
  locale: "en-US",
  headquarters: "Not Configured",
  fiscalYear: "2024-2025",
  divisions: [],
  strategicPlan: {
    name: "Strategic Transformation Plan",
    period: "2025-2027",
    pillars: [
      { name: "Industrial Profitability", description: "Risk-based portfolio optimization and product engineering excellence", targets: ["Optimize combined ratio", "Risk-based portfolio optimization"] },
      { name: "Integrated Offering", description: "Data-driven retail platform and digital health ecosystem", targets: ["75% digital engagement", "Grow health premium"] },
      { name: "Distribution Network", description: "Omnichannel distribution model", targets: ["Grow distribution premium", "90% CRM adoption"] },
      { name: "Tech & People Skills", description: "Technology investment and AI/GenAI at scale", targets: ["Expand tech talent", "Deploy AI/ML models"] },
    ],
    financialTargets: {
      revenue: "Growth targets defined in strategic plan",
      profit: "Cumulative net profit targets 2025-2027",
      margin: "Target combined ratio",
    },
  },
  sustainabilityData: {
    esgRating: "Not Rated",
    carbonTargets: ["Net zero by 2050", "GHG intensity reduction targets"],
    climateMetrics: [
      { name: "Scope 1 Emissions", value: "N/A", unit: "tCO2e", target: "TBD" },
      { name: "Scope 2 Emissions", value: "N/A", unit: "tCO2e", target: "TBD" },
    ],
  },
  projects: [],
  competitors: [],
  regulatoryBody: "Insurance Regulator",
  tagline: "Enterprise Portfolio Agentic Framework",
  strategicPlanPeriod: "2025-2027",
  isDefault: true,
  autonomyMode: "hitl",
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
  const groundedFactsRaw = typeof raw.groundedFacts === "string"
    ? (() => { try { return JSON.parse(raw.groundedFacts || "{}"); } catch { return {}; } })()
    : (raw.groundedFacts || {});
  const groundedFacts: GroundedFactsConfig = {
    acquisitions: Array.isArray(groundedFactsRaw.acquisitions) ? groundedFactsRaw.acquisitions : undefined,
    divestitures: Array.isArray(groundedFactsRaw.divestitures) ? groundedFactsRaw.divestitures : undefined,
    additionalExecutives: Array.isArray(groundedFactsRaw.additionalExecutives) ? groundedFactsRaw.additionalExecutives : undefined,
    keyBusinessChallenges: Array.isArray(groundedFactsRaw.keyBusinessChallenges) ? groundedFactsRaw.keyBusinessChallenges : undefined,
    rebranding: typeof groundedFactsRaw.rebranding === "string" ? groundedFactsRaw.rebranding : undefined,
    strategicOfferings: Array.isArray(groundedFactsRaw.strategicOfferings) ? groundedFactsRaw.strategicOfferings : undefined,
  };

  return {
    id: raw.id || "default",
    companyName: raw.companyName || "Unknown Company",
    companySlug: slugify(raw.companyName || "unknown"),
    industry: raw.industry || aiResearch.industry || "",
    ticker: companyIdentityFact(raw.ticker) ?? companyIdentityFact(aiResearch.ticker),
    logoUrl: raw.logoUrl,
    primaryColor: raw.primaryColor || "#183A56",
    secondaryColor: raw.secondaryColor || "#2E7D32",
    accentColor: raw.accentColor || "#C8102E",
    ceo: raw.ceo || aiResearch.ceo || "",
    cfo: raw.cfo || aiResearch.cfo || "",
    cro: raw.cro || aiResearch.cro,
    employees: raw.employees || aiResearch.employees || 0,
    revenue: companyIdentityFact(raw.revenue) ?? companyIdentityFact(aiResearch.revenue) ?? "",
    currency: raw.currency || "USD",
    locale: raw.locale || "en-US",
    headquarters: companyIdentityFact(raw.headquarters) ?? companyIdentityFact(aiResearch.headquarters) ?? "",
    fiscalYear: raw.fiscalYear || aiResearch.fiscalYear || "",
    divisions: divisionsData.length > 0 ? divisionsData : (aiResearch.divisions || []),
    strategicPlan: strategicPlan.name ? strategicPlan : (aiResearch.strategicPlan || DEFAULT_COMPANY_CONFIG.strategicPlan),
    sustainabilityData: sustainabilityData.esgRating ? sustainabilityData : (aiResearch.sustainabilityData || DEFAULT_COMPANY_CONFIG.sustainabilityData),
    projects: projectsData.length > 0 ? projectsData : (aiResearch.projects || []),
    groundedFacts,
    leadershipInsights: aiResearch.leadershipInsights,
    competitors: parseCompetitors(raw.competitors) || aiResearch.competitors || [],
    regulatoryBody: raw.regulatoryBody || aiResearch.regulatoryBody,
    tagline: raw.tagline || aiResearch.tagline,
    heroImageUrl: raw.heroImageUrl,
    faviconUrl: raw.faviconUrl,
    dataSources: aiResearch.dataSources || [],
    strategicPlanPeriod: (strategicPlan.period || aiResearch.strategicPlan?.period || ""),
    isDefault: false,
    autonomyMode: (["off", "hitl", "hootl", "auto"].includes(raw.autonomyMode) ? raw.autonomyMode : "hitl") as CompanyConfig["autonomyMode"],
  };
}

const CompanyConfigContext = createContext<CompanyConfig>(DEFAULT_COMPANY_CONFIG);
const CompanyConfigResolvedContext = createContext(false);

export function CompanyConfigProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const tenantOverride = readTenantOverride();
  const { data: activeConfig, isSuccess: isConfigResolved } = useQuery({
    queryKey: tenantOverride ? ["/api/white-label/active", tenantOverride] : ["/api/white-label/active"],
    queryFn: async () => {
      const res = await fetch(tenantOverride
        ? `/api/white-label/config/${encodeURIComponent(tenantOverride)}`
        : "/api/white-label/active");
      if (!res.ok) throw new Error("Failed to resolve active company configuration");
      return res.json();
    },
    staleTime: 30000,
    retry: false,
  });

  const config = activeConfig ? parseConfig(activeConfig) : DEFAULT_COMPANY_CONFIG;

  // Invalidate all tenant-scoped caches when the active tenant changes,
  // so every hook refetches with the new tenant's data instead of serving stale rows.
  // Also publish the active config id to the API layer so subsequent requests
  // attach the `x-config-id` header and the server's getRequestConfigId(req)
  // resolves the per-request tenant instead of falling back to global state.
  const prevTenantId = useRef<string | null>(null);
  useEffect(() => {
    if (!isConfigResolved) return;
    setActiveConfigIdHeader(config.id || null);
    if (prevTenantId.current !== null && prevTenantId.current !== config.id) {
      queryClient.invalidateQueries({
        predicate: (q) => {
          const k = q.queryKey?.[0];
          return typeof k !== "string" || k !== "/api/white-label/active";
        },
      });
    }
    prevTenantId.current = config.id;
  }, [config.id, isConfigResolved, queryClient]);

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
    <CompanyConfigResolvedContext.Provider value={isConfigResolved}>
      <CompanyConfigContext.Provider value={config}>
        {children}
      </CompanyConfigContext.Provider>
    </CompanyConfigResolvedContext.Provider>
  );
}

export function getCurrencySymbol(currency: string): string {
  const map: Record<string, string> = {
    USD: '$', EUR: '€', GBP: '£', PEN: 'S/ ', BRL: 'R$', CLP: 'CLP$',
    MXN: 'MX$', COP: 'COL$', ARS: 'ARS$', JPY: '¥', CNY: '¥', CHF: 'CHF',
    AUD: 'A$', CAD: 'C$', INR: '₹', KRW: '₩', SEK: 'kr', NOK: 'kr',
  };
  return map[currency] || '$';
}

export function useCompanyConfig(): CompanyConfig & { currencySymbol: string } {
  const config = useContext(CompanyConfigContext);
  return { ...config, currencySymbol: getCurrencySymbol(config.currency) };
}

/** True only after the active tenant (including a real default tenant) has resolved. */
export function useCompanyConfigResolved(): boolean {
  return useContext(CompanyConfigResolvedContext);
}

export { DEFAULT_COMPANY_CONFIG };
