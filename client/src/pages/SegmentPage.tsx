import { getActiveCurrencySymbol } from '../lib/utils';
import { ALLIANZ_DEMO_ID, ALLIANZ_RESULT_SOURCE } from "@shared/allianzDemoResults";
import { BUPA_DEMO_ID, BUPA_DEMO_SOURCE } from "@shared/bupaDemoScenario";
import { BUPA_GROUP_ID } from "@shared/bupaGroupReport";
import { useBupaGroupReport } from "@/hooks/useBupaGroupReport";
import { BupaReportedRevenue } from "@/components/BupaReportedRevenue";
import { useState, useMemo, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useParams, Link, useLocation } from "wouter";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { ArrowLeft, TrendingUp, TrendingDown, Target, AlertTriangle, Lightbulb, Users, ChevronRight, Link2, ArrowRight, Filter, GitBranch, Sparkles, Zap, Activity, ExternalLink, FileText, AlertCircle, RefreshCw, CheckCircle2 } from "lucide-react";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAIAlerts, useBenchmarks, useDivisions, useFullDivision, useRiskData } from "@/hooks/useCompanyData";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCompanyConfig } from "@/lib/company-config-context";
import { useCapabilities } from "@/hooks/use-capabilities";
import { tenantFetch } from "@/lib/queryClient";
import { MetricEvidenceEditor, type MetricEvidenceUpdate } from "@/components/MetricEvidenceEditor";
import { AIAgentRecommendation } from "@/components/AIAgentRecommendation";
import { formatMoney, formatFinancial, formatPercent, hasFinancialData, formatValueWithUnit, formatRoi } from "@/lib/formatters";
import { resolveDivisionProfitPeriods } from "@shared/divisionProfitPeriods";
import { hasExplicitUndisclosedOperatingProfitDisclosure } from "@shared/dataProvenance";
import { getSafeStages, getStageLabel, type EnrichedProject, getProjectFeatureCount, getProjectStoryCount, getProjectTaskCount } from "@/lib/projects";
import { useEnrichedProjects } from "@/hooks/useProjects";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Legend } from "recharts";
import { DrillDownDrawer } from "@/components/DrillDownDrawer";
import { usePageContext } from "@/contexts/PageContext";
import { useBUPortfolios, type BUPortfolio } from '@/hooks/usePortfolioData';
import { Brain, DollarSign, Percent, BarChart3, PieChart, Wallet } from "lucide-react";
import { FitText, FitTextGroup } from '@/components/FitText';
import { DashboardSurface } from '@/components/agent-first/DashboardShell';
import { ServiceHealthPanel } from '@/components/segment/ServiceHealthPanel';
import { SegmentStrategyOverview } from '@/components/segment/SegmentStrategyOverview';
import { formatReportedMetricValue, isUnavailableMetricValue, reportedMetricNumericValue } from '@shared/reportedMetricValue';
import { ProjectStatusBadge, getProjectStatusStyles } from '@/components/ProjectStatusBadge';
import { SegmentProjectIndex, SegmentProjectStatusTiles, projectCardId } from '@/components/segment/SegmentProjectIndex';
import { getProjectStatus, summarizeProjectStatuses } from '@shared/projectStatus';
import { averageExpectedRoi, formatRoiPercent, parseRoiPercent } from '@shared/projectRoi';
import { parseSegmentKeyResults as parseKeyResults, type ParsedKeyResult } from "@/lib/segmentKeyResults";

function cs() { return getActiveCurrencySymbol(); }

function displayKpiSource(source: string): string {
  return source
    .replace(/(?:^|[.;]\s*)No segment-level target is stated in this source\.?/gi, "")
    .replace(/;?\s*Demo operating target\b/gi, "")
    .replace(/[;,.]\s*$/, "")
    .trim();
}

function hasKpiValue(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined || isUnavailableMetricValue(value)) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  const t = value.trim().toLowerCase();
  return t !== '' && t !== 'not found' && t !== 'not disclosed' && t !== 'n/a' && t !== '—' && t !== '-';
}

function formatKpiValue(value: string | number | null, unit: string | null): string {
  return formatReportedMetricValue(value, unit);
}

function getKpiPeriodLabels(
  reportingPeriod: string | null | undefined,
  fallbackCurrent: string,
  fallbackPrior: string,
): { current: string; prior: string } {
  const match = reportingPeriod?.match(/\b(FY\d{4}|(?:3Q|9M)\d{2})\s+(?:\([^)]*\)\s*)?vs\.?\s*(FY\d{4}|(?:3Q|9M)\d{2})\b/i);
  return match
    ? { current: match[1].toUpperCase(), prior: match[2].toUpperCase() }
    : { current: fallbackCurrent, prior: fallbackPrior };
}

const legacySlugs: Record<string, string> = {
  'motor': 'motor',
  'motor-insurance': 'motor',
  'non-motor': 'non-motor',
  'non-motor-insurance': 'non-motor',
  'health': 'health',
  'health-insurance': 'health',
  'life': 'life',
  'life-insurance': 'life',
  'agency': 'agency',
  'agency-network': 'agency',
  'bancassurance': 'bancassurance',
  'bper-bancassurance': 'bancassurance',
  'corporate': 'corporate',
  'corporate-other': 'corporate',
  'corporate-and-other': 'corporate',
};

const segmentNameMapping: Record<string, string[]> = {
  'motor': ['Motor Insurance'],
  'div-motor': ['Motor Insurance'],
  'non-motor': ['Non-Motor Insurance'],
  'div-nonmotor': ['Non-Motor Insurance'],
  'health': ['Health Insurance'],
  'div-health': ['Health Insurance'],
  'life': ['Life Insurance'],
  'div-life': ['Life Insurance'],
  'agency': ['Agency Network'],
  'div-agency': ['Agency Network'],
  'bancassurance': ['Distribution'],
  'div-bancassurance': ['Distribution'],
  'corporate': ['Corporate & Holding'],
  'div-corporate': ['Corporate & Holding'],
  // WTW reportable segments → constituent division names (used to filter AI alerts)
  'seg-rb': ['Risk & Broking', 'Corporate Risk & Broking', 'Reinsurance', 'Insurance Consulting & Technology'],
  'seg-hwc': ['Health, Wealth & Career', 'Health & Benefits', 'Retirement', 'Talent & Rewards', 'Benefits Delivery & Administration'],
  'seg-enterprise': ['Corporate & Enterprise', 'Enterprise', 'Cybersecurity & Risk Engineering', 'Data & Analytics', 'Global Services & Solutions', 'Finance & Corporate', 'Legal & Compliance'],
  'default': ['Motor Insurance', 'Non-Motor Insurance', 'Health Insurance', 'Life Insurance', 'Agency Network', 'Distribution', 'Corporate & Holding']
};

const segmentToPortfolioMapping: Record<string, string> = {
  'motor': 'portfolio-motor',
  'div-motor': 'portfolio-motor',
  'non-motor': 'portfolio-nonmotor',
  'div-nonmotor': 'portfolio-nonmotor',
  'health': 'portfolio-health',
  'div-health': 'portfolio-health',
  'life': 'portfolio-life',
  'div-life': 'portfolio-life',
  'agency': 'portfolio-agency',
  'div-agency': 'portfolio-agency',
  'bancassurance': 'portfolio-banca',
  'div-bancassurance': 'portfolio-banca',
  'corporate': 'portfolio-corporate',
  'div-corporate': 'portfolio-corporate',
};

const segmentToDivisionId: Record<string, string> = {
  'motor': 'motor',
  'div-motor': 'motor',
  'motor-insurance': 'motor',
  'non-motor': 'non-motor',
  'div-nonmotor': 'non-motor',
  'non-motor-insurance': 'non-motor',
  'health': 'health',
  'div-health': 'health',
  'health-insurance': 'health',
  'life': 'life',
  'div-life': 'life',
  'life-insurance': 'life',
  'agency': 'agency',
  'div-agency': 'agency',
  'agency-network': 'agency',
  'bancassurance': 'bancassurance',
  'div-bancassurance': 'bancassurance',
  'bper-bancassurance': 'bancassurance',
  'corporate': 'corporate',
  'div-corporate': 'corporate',
  'corporate-other': 'corporate',
  'corporate-and-other': 'corporate',
};

function getSegmentDataSources(name: string, period: string): Record<string, { source: string; reference: string; note?: string }[]> {
  return {
    'motor': [
      { source: `${name} ${period} Strategic Plan`, reference: 'Stronger Industrial Profitability — Motor pricing, telematics, claims digitalization targets' },
      { source: `${name} Financial Reports`, reference: 'Motor segment premiums, combined ratio, claims frequency data' },
      { source: 'Market Data', reference: 'Motor insurance market benchmarks' },
    ],
    'non-motor': [
      { source: `${name} ${period} Strategic Plan`, reference: 'Non-Life premiums targets, Nat Cat exposure management' },
      { source: `${name} Financial Reports`, reference: 'Non-Motor premiums growth, product mix, portfolio de-risking progress' },
    ],
    'health': [
      { source: `${name} ${period} Strategic Plan`, reference: 'Health ecosystem, integrated offering' },
      { source: `${name} Financial Reports`, reference: 'Health segment GWP, claims ratio, platform metrics' },
    ],
    'life': [
      { source: `${name} ${period} Strategic Plan`, reference: 'Capital-light product shift, protection mix targets' },
      { source: `${name} Financial Reports`, reference: 'Life GWP, protection mix, unit-linked share' },
    ],
    'agency': [
      { source: `${name} ${period} Strategic Plan`, reference: 'Stronger Distribution — Agency CRM, specialist roles, sales capacity' },
      { source: `${name} Financial Reports`, reference: 'Agency network productivity, multi-policy penetration rates' },
    ],
    'bancassurance': [
      { source: `${name} ${period} Strategic Plan`, reference: 'Distribution expansion, platform growth, Non-Life distribution' },
      { source: `${name} Financial Reports`, reference: 'Distribution channel premiums, partnership KPIs' },
    ],
    'corporate': [
      { source: `${name} ${period} Strategic Plan`, reference: 'Holding & corporate functions, cumulative dividends, solvency' },
      { source: `${name} Financial Reports`, reference: 'Consolidated profit, equity, investments' },
    ],
  };
}

const divIdToSlug: Record<string, string> = {
  'motor': 'motor',
  'div-motor': 'motor',
  'non-motor': 'non-motor',
  'div-nonmotor': 'non-motor',
  'health': 'health',
  'div-health': 'health',
  'life': 'life',
  'div-life': 'life',
  'agency': 'agency',
  'div-agency': 'agency',
  'bancassurance': 'bancassurance',
  'div-bancassurance': 'bancassurance',
  'corporate': 'corporate',
  'div-corporate': 'corporate',
};

function resolveSegmentKey(id: string): string {
  if (legacySlugs[id]) return legacySlugs[id];
  if (divIdToSlug[id]) return divIdToSlug[id];
  // Strip optional config UUID prefix and return the trailing seg-*/div-* slug
  // e.g. "1e6aa80a-...-seg-rb" -> "seg-rb", "1e6aa80a-...-div-3" -> "div-3"
  const tailMatch = id.match(/(seg-[a-z0-9-]+|div-[a-z0-9-]+)$/i);
  if (tailMatch) return tailMatch[1];
  return id;
}

export default function SegmentPage() {
  const params = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const capabilities = useCapabilities();
  const [, setLocation] = useLocation();
  const { setPageContext } = usePageContext();
  const [stageFilter, setStageFilter] = useState<string>("all");
  const { data: aiAlerts = [] } = useAIAlerts();
  const { data: industryBenchmarks } = useBenchmarks();
  const { data: riskData } = useRiskData();
  const [riskReportAlert, setRiskReportAlert] = useState<typeof aiAlerts[number] | null>(null);
  const initialTab = (() => {
    const t = new URLSearchParams(window.location.search).get('tab') || '';
    return ['overview', 'outcomes', 'projects', 'alerts'].includes(t) ? t : 'overview';
  })();
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const { buPortfolios } = useBUPortfolios();
  const { id: activeCompanyId, companyName, strategicPlanPeriod, currencySymbol, fiscalYear } = useCompanyConfig();
  const {data:bupaReport}=useBupaGroupReport();
  const isAllianzDemo = activeCompanyId === ALLIANZ_DEMO_ID;
  const isBupaDemo = activeCompanyId === BUPA_DEMO_ID;
  const isBupaGroup = activeCompanyId === BUPA_GROUP_ID;
  const isMetLife = /^\s*metlife(?:,?\s+inc\.?)?\s*$/i.test(companyName);
  const segmentDataSources = getSegmentDataSources(companyName, strategicPlanPeriod);
  const configuredFiscalYears = (fiscalYear || '').match(/\b(?:19|20)\d{2}\b/g) || [];
  const currentFiscalYear = configuredFiscalYears.length
    ? Number(configuredFiscalYears[configuredFiscalYears.length - 1])
    : null;
  const currentPeriodLabel = currentFiscalYear ? `FY${currentFiscalYear}` : 'Current';
  const priorPeriodLabel = currentFiscalYear ? `FY${currentFiscalYear - 1}` : 'Prior';
  
  // Get the fromTab query parameter to know where to navigate back
  const searchParams = new URLSearchParams(window.location.search);
  const fromTab = searchParams.get('fromTab') || 'portfolios';
  const backToDashboard = `/dashboard?tab=${encodeURIComponent(fromTab)}${/^bupa\b/i.test(companyName) ? `&tenant=${encodeURIComponent(activeCompanyId)}` : ""}`;
  
  const rawId = params.id || '';
  const segmentKey = resolveSegmentKey(rawId);
  const divisionId = segmentToDivisionId[segmentKey] || segmentToDivisionId[rawId] || rawId;
  
  // Fetch division from database API (needs div-* format)
  const { data: fullDivisionData, isLoading: isLoadingDivision, isError: isDivisionError, error: divisionError } = useFullDivision(divisionId);
  const division = fullDivisionData?.division;
  const hasSourceBackedProfit = division?.profitProvenance?.status === "verified";
  const profitProvenance = division?.profitProvenance;
  const profitProvenanceSource = profitProvenance?.status === "verified"
    ? profitProvenance.source
    : "";
  const hasSourceBackedPrudentialIncome = profitProvenanceSource.startsWith("Prudential Financial");
  const hasSourceBackedAllianzProfit = profitProvenanceSource.startsWith("Allianz Group Annual Report 2025");
  const divisionProfitPeriods = division
    ? resolveDivisionProfitPeriods({
        profit2023: division.profit2023,
        profit2024: division.profit2024,
        profit2025: division.profit2025,
        changePercent: division.changePercent,
        useFY2025Actual: hasSourceBackedProfit,
      })
    : null;
  const divisionCurrentPeriodLabel = hasSourceBackedProfit
    ? `FY${divisionProfitPeriods?.currentYear ?? 2024}`
    : currentPeriodLabel;
  const divisionPriorPeriodLabel = hasSourceBackedProfit
    ? `FY${divisionProfitPeriods?.priorYear ?? 2023}`
    : priorPeriodLabel;
  const kpiPriorPeriodLabel = isBupaGroup ? "FY2024" : hasSourceBackedPrudentialIncome
    ? "FY2023"
    : hasSourceBackedAllianzProfit
      ? divisionPriorPeriodLabel
      : priorPeriodLabel;
  const kpiCurrentPeriodLabel = isBupaGroup ? "FY2025" : hasSourceBackedPrudentialIncome
    ? "FY2024"
    : hasSourceBackedAllianzProfit
      ? divisionCurrentPeriodLabel
      : currentPeriodLabel;
  const divisionKpis = (fullDivisionData?.kpis || []).filter(kpi =>
    kpi.status !== "superseded" && hasKpiValue(kpi.value2024),
  );
  const hasExplicitProfitGap = divisionKpis.some(hasExplicitUndisclosedOperatingProfitDisclosure);
  const divisionOkrs = fullDivisionData?.okrs || [];
  const hasExplicitOkrKpiLinks = divisionOkrs.some(okr =>
    parseKeyResults(okr.keyResults).some(kr => Boolean(kr.kpiId)),
  );
  const divisionRisks = (fullDivisionData?.risks || []).filter((risk: any) => !isBupaGroup
    || (risk.level !== "not-assessed" && risk.type !== "Division risk assessment disclosure"));
  const divisionRiskAssessmentGaps = divisionRisks.filter((risk: any) =>
    String(risk.level ?? "").toLowerCase() === "not-assessed"
    || String(risk.type ?? "").toLowerCase() === "division risk assessment disclosure",
  );
  
  // Fetch all enriched projects (properly mapped with safe/deliverables/etc)
  const { data: enrichedProjects = [], isLoading: isLoadingProjects } = useEnrichedProjects();
  const { data: allDivisions = [] } = useDivisions();
  
  // Filter to this segment's division
  const segmentNames = segmentNameMapping[segmentKey] || segmentNameMapping['default'] || [];
  const allDivisionIdVariants = useMemo(() => {
    const variants = new Set<string>();
    if (divisionId) {
      variants.add(divisionId);
      variants.add(`div-${divisionId}`);
      if (divisionId === 'non-motor') variants.add('div-nonmotor');
      if (divisionId === 'bancassurance') variants.add('div-bancassurance');
      if (divisionId.startsWith('div-')) variants.add(divisionId.replace('div-', ''));
      const childDivs = allDivisions.filter((d: any) => d.parentId === divisionId);
      for (const child of childDivs) {
        variants.add(child.id);
        if (child.id.startsWith('div-')) variants.add(child.id.replace('div-', ''));
      }
      if (isBupaGroup) {
        let size = 0;
        while (size !== variants.size) {
          size = variants.size;
          for (const child of allDivisions as Array<{id:string;parentId?:string|null}>)
            if (child.parentId && variants.has(child.parentId)) variants.add(child.id);
        }
      }
    }
    return variants;
  }, [divisionId, allDivisions, isBupaGroup]);
  const segmentProjects = useMemo(() => {
    // A Bupa segment without saved links must not inherit the entire portfolio.
    if (/^bupa\b/i.test(companyName)) {
      return enrichedProjects.filter(p => allDivisionIdVariants.has(p.divisionId || ''));
    }
    if (allDivisionIdVariants.size > 0) {
      const byDivision = enrichedProjects.filter(p => allDivisionIdVariants.has(p.divisionId || ''));
      if (byDivision.length > 0) return byDivision;
    }
    if (segmentNames.length === 0) return enrichedProjects;
    return enrichedProjects.filter(p => segmentNames.includes(p.bu));
  }, [allDivisionIdVariants, segmentNames, enrichedProjects, companyName]);
  
  const [selectedEntity, setSelectedEntity] = useState<{ type: string; id: string } | null>(null);
  
  // Update page context for Ask PM
  useEffect(() => {
    if (division) {
      setPageContext({
        pageType: 'segment',
        entityId: division.id,
        entityName: division.name,
        breadcrumb: ['Dashboard', division.name]
      });
    }
  }, [division, setPageContext]);
  
  // Apply stage filter
  const filteredProjects = useMemo(() => {
    if (stageFilter === "all") return segmentProjects;
    return segmentProjects.filter(p => p.safeStage === stageFilter);
  }, [segmentProjects, stageFilter]);
  
  const handleDrillDown = (type: string, id: string) => {
    // Always navigate to full project detail page for projects
    if (type === 'project') {
      setLocation(`/project/${id}`);
      return;
    }
    setSelectedEntity({ type, id });
  };
  
  // Show loading state while fetching segment data
  if (isLoadingDivision) {
    return (
      <div className="min-h-screen bg-[#F6F6F6]" data-testid="loading-segment">
        <header className="bg-white shadow-sm border-b">
          <div className="container mx-auto px-4 py-4">
            <div className="flex items-center gap-4">
              <Skeleton className="h-10 w-10 rounded" />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-7 w-48" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
                <Skeleton className="h-4 w-32" />
              </div>
              <div className="text-right space-y-2">
                <Skeleton className="h-4 w-28 ml-auto" />
                <Skeleton className="h-9 w-36 ml-auto" />
              </div>
            </div>
          </div>
        </header>
        <main className="container mx-auto px-4 py-6 space-y-6">
          <div className="flex gap-2">
            {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-9 w-24 rounded-md" />)}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2"><CardContent className="p-6 space-y-4"><Skeleton className="h-16 w-full" /><div className="grid grid-cols-4 gap-4">{[1,2,3,4].map(i => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}</div></CardContent></Card>
            <Card><CardContent className="p-6"><Skeleton className="h-48 w-full" /></CardContent></Card>
          </div>
        </main>
      </div>
    );
  }
  
  if (isDivisionError) {
    return (
      <div className="min-h-screen bg-[#F6F6F6] flex items-center justify-center p-8" data-testid="error-segment">
        <Alert variant="destructive" className="max-w-lg">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Failed to load segment</AlertTitle>
          <AlertDescription className="mt-2">
            {(divisionError as Error)?.message || "An unexpected error occurred while loading this segment."}
            <Button variant="outline" size="sm" className="mt-3 flex items-center gap-2" onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" /> Retry
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!division) {
    return (
      <div className="min-h-screen bg-[#F6F6F6] flex items-center justify-center">
        <Card className="p-8">
          <h1 className="text-2xl font-bold text-[#C50B30]">Segment not found</h1>
          <Link href="/dashboard">
            <Button className="mt-4" onClick={() => setLocation('/dashboard')} data-testid="link-back-dashboard">Return to Dashboard</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const divisionAlerts = aiAlerts.filter(a => {
    if (a.division === division.name) return true;
    if (a.division === division.id) return true;
    const mappedNames = segmentNameMapping[segmentKey] || [];
    return mappedNames.includes(a.division);
  });
  
  // Get portfolio data for VRO/PMO metrics (static fallback)
  const portfolioId = segmentToPortfolioMapping[segmentKey];
  const staticPortfolioData = portfolioId ? buPortfolios.find(p => p.id === portfolioId) : undefined;
  
  // Calculate real metrics from database projects
  const projectsWithVelocity = segmentProjects.filter(p => p.safe?.velocity > 0);
  const avgVelocity = projectsWithVelocity.length > 0 
    ? Math.round(projectsWithVelocity.reduce((sum, p) => sum + p.safe.velocity, 0) / projectsWithVelocity.length)
    : staticPortfolioData?.velocity || 0;
    
  const projectsWithPredictability = segmentProjects.filter(p => p.safe?.predictability > 0);
  const avgPredictability = projectsWithPredictability.length > 0
    ? Math.round(projectsWithPredictability.reduce((sum, p) => sum + p.safe.predictability, 0) / projectsWithPredictability.length)
    : staticPortfolioData?.predictability || 0;
    
  const currentPIProject = segmentProjects.find(p => p.safe?.currentPI);
  const currentPI = currentPIProject?.safe?.currentPI || 'PI pending';
  
  const expectedRoiSummary = averageExpectedRoi(segmentProjects.map(project => project.expectedROI));
  const healthScore = summarizeProjectStatuses(segmentProjects).healthScore;
    
  // Create calculated portfolioData that prefers real data
  const portfolioData = staticPortfolioData ? {
    ...staticPortfolioData,
    velocity: avgVelocity,
    predictability: avgPredictability,
    currentPI: currentPI,
    healthScore: healthScore
  } : undefined;
  
  // The operating series share one percentage scale. Do not mix them with
  // source-backed financial amounts, which remain visible in the KPI cards.
  const bupaBenefitKpi = divisionKpis.find(kpi => /annual net operating benefit/i.test(kpi.name));
  const operatingChartKpis = isAllianzDemo
    ? divisionKpis.filter(kpi => kpi.source === ALLIANZ_RESULT_SOURCE)
    : [];
  const chartPriorPeriodLabel = operatingChartKpis.length ? "FY2025" : kpiPriorPeriodLabel;
  const chartCurrentPeriodLabel = operatingChartKpis.length ? "FY2026" : kpiCurrentPeriodLabel;
  const kpiChartData = (operatingChartKpis.length ? operatingChartKpis : divisionKpis).slice(0, 4).map(kpi => ({
    name: kpi.name.length > 15 ? kpi.name.slice(0, 15) + "..." : kpi.name,
    [chartPriorPeriodLabel]: reportedMetricNumericValue(kpi.value2023, kpi.unit),
    [chartCurrentPeriodLabel]: reportedMetricNumericValue(kpi.value2024, kpi.unit),
    "Target": reportedMetricNumericValue(kpi.target2025, kpi.unit)
  }));

  const hasFinancials = divisionProfitPeriods?.currentProfit != null || divisionProfitPeriods?.priorProfit != null;
  const lossChangeAmount = divisionProfitPeriods?.priorProfit != null && divisionProfitPeriods.currentProfit != null &&
    divisionProfitPeriods.priorProfit < 0 && divisionProfitPeriods.currentProfit < 0
    ? Math.abs(divisionProfitPeriods.currentProfit) - Math.abs(divisionProfitPeriods.priorProfit)
    : null;
  const lossChangeLabel = lossChangeAmount === null
    ? null
    : lossChangeAmount > 0
      ? `Loss widened by ${formatFinancial(lossChangeAmount)} YoY`
      : lossChangeAmount < 0
        ? `Loss narrowed by ${formatFinancial(Math.abs(lossChangeAmount))} YoY`
        : 'Loss unchanged YoY';
  const profitTrend = hasFinancials ? [
    { year: divisionPriorPeriodLabel, profit: divisionProfitPeriods?.priorProfit ?? null },
    { year: divisionCurrentPeriodLabel, profit: divisionProfitPeriods?.currentProfit ?? null },
  ] : [];

  return (
    <div className="min-h-screen bg-[#F6F6F6]">
      <RouteBreadcrumb labelOverrides={{ [rawId]: division.name }} />
      <header className="bg-white shadow-sm border-b-4" style={{ borderColor: division.color || '#666' }}>
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-wrap items-center gap-4">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => setLocation(backToDashboard)}
              data-testid="button-back"
              aria-label="Go back to dashboard"
              className={isMetLife ? "shrink-0" : undefined}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-bold" style={{ color: division.color || '#666' }} data-testid="text-division-name">
                  {division.name}
                </h1>
                {lossChangeLabel ? (
                  <Badge
                    variant={lossChangeAmount !== null && lossChangeAmount > 0 ? "destructive" : "default"}
                    className="text-sm"
                    data-testid="badge-loss-change"
                  >
                    {lossChangeLabel}
                  </Badge>
                ) : hasFinancialData(divisionProfitPeriods?.changePercent) ? (
                  <Badge 
                    variant={(divisionProfitPeriods?.changePercent ?? 0) >= 0 ? "default" : "destructive"}
                    className="text-sm"
                    data-testid="badge-change-percent"
                  >
                    {formatPercent(divisionProfitPeriods?.changePercent)} {isBupaGroup?"profit YoY":"YoY"}
                  </Badge>
                ) : null}
              </div>
              <p className="text-gray-600 mt-1">{division.ceo}</p>
            </div>
            {isBupaGroup&&<BupaReportedRevenue segment={bupaReport?.segments.find(s=>`${BUPA_GROUP_ID}-${s.key}`===divisionId)}/>}
            {(!isBupaGroup || hasSourceBackedProfit) && <div className={isMetLife ? "w-full text-left sm:w-auto sm:max-w-[45%] sm:text-right" : "text-right max-w-full"}>
              <p className="text-sm text-gray-500">
                {isBupaGroup ? "Underlying profit (non-GAAP), FY2025" : isBupaDemo ? "Annual Net Operating Benefit FY2026" : hasSourceBackedPrudentialIncome
                  ? `Adjusted operating income before income taxes (non-GAAP), ${divisionCurrentPeriodLabel}`
                  : hasSourceBackedAllianzProfit
                    ? `Operating profit (loss), ${divisionCurrentPeriodLabel} — reported actual`
                    : hasExplicitProfitGap
                      ? `Operating Profit ${currentPeriodLabel} — not reported in reviewed sources`
                      : `Operating Profit ${currentPeriodLabel} — unverified record`}
              </p>
              <p className="text-2xl font-bold" style={{ color: division.color || '#666' }} data-testid="text-profit">
                {isBupaDemo
                  ? formatKpiValue(bupaBenefitKpi?.value2024 ?? null, bupaBenefitKpi?.unit ?? "")
                  : formatFinancial(divisionProfitPeriods?.currentProfit)}
              </p>
              {hasSourceBackedProfit && divisionProfitPeriods?.priorProfit != null && (
                <p className="text-xs text-gray-500">
                  {divisionPriorPeriodLabel}: {formatFinancial(divisionProfitPeriods.priorProfit)} · Source: {profitProvenanceSource}
                </p>
              )}
            </div>}
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className={isMetLife ? "flex h-auto w-full flex-wrap justify-start gap-1 bg-white shadow-sm sm:inline-flex sm:w-auto" : "bg-white shadow-sm"}>
            <TabsTrigger value="overview" data-testid="tab-overview">Overview</TabsTrigger>
            <TabsTrigger value="outcomes" data-testid="tab-outcomes">Outcomes & Alignment</TabsTrigger>
            <TabsTrigger value="projects" data-testid="tab-projects">Projects ({segmentProjects.length})</TabsTrigger>
            <TabsTrigger value="alerts" data-testid="tab-alerts">AI Alerts ({divisionAlerts.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="space-y-6">
              {divisionRiskAssessmentGaps.map((risk: any, index: number) => (
                <Alert key={risk.id ?? index} data-testid="risk-assessment-gap">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Division risk assessment not reported</AlertTitle>
                  <AlertDescription>
                    <p>{risk.description}</p>
                    {risk.mitigation && <p className="mt-1">{risk.mitigation}</p>}
                  </AlertDescription>
                </Alert>
              ))}
              <SegmentStrategyOverview divisionId={division.id} fallback={(forStrategyDetail) => <div className="space-y-4">
                <div>
                  {!forStrategyDetail && <h2 className="text-lg font-semibold text-gray-900 mb-1">Reportable Segment Overview</h2>}
                  <p className="text-sm text-gray-500" data-testid="text-description">{division.description}</p>
                </div>

                <FitTextGroup>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {divisionKpis.map((kpi, i) => {
                      const nameLower = kpi.name.toLowerCase();
                      const isVerifiedFY2025Profit = hasSourceBackedPrudentialIncome
                        && Number.isFinite(division.profit2025)
                        && nameLower.includes("adjusted operating income before income taxes");
                      const displayedKpiValue = isVerifiedFY2025Profit
                        ? String(division.profit2025)
                        : kpi.value2024;
                      const displayedKpiTrend = isVerifiedFY2025Profit && division.profit2024 != null && Number.isFinite(division.profit2024)
                        ? division.profit2025! > division.profit2024
                          ? "up"
                          : division.profit2025! < division.profit2024
                            ? "down"
                            : "stable"
                        : kpi.trend;
                      const disclosed = isVerifiedFY2025Profit || hasKpiValue(kpi.value2024);
                      const hasTarget = hasKpiValue(kpi.target2025);
                      const rawStatus = (kpi.status || '').toLowerCase();
                      const isReportedOnly = disclosed && !hasTarget;
                      const isGood = disclosed && hasTarget && (rawStatus === 'on-track' || rawStatus === 'green');
                      const isWarn = disclosed && hasTarget && (rawStatus === 'at-risk' || rawStatus === 'amber' || rawStatus === 'yellow');
                      const toneColor = !disclosed || isReportedOnly ? 'text-gray-500' : isGood ? 'text-emerald-600' : isWarn ? 'text-amber-600' : 'text-rose-600';
                      const iconBg = !disclosed || isReportedOnly ? 'bg-gray-50' : isGood ? 'bg-emerald-50' : isWarn ? 'bg-amber-50' : 'bg-rose-50';

                      // Pick icon based on KPI name keywords
                      const KpiIcon = nameLower.includes('revenue') || nameLower.includes('profit') || nameLower.includes('income')
                        ? DollarSign
                        : nameLower.includes('ratio') || nameLower.includes('margin') || nameLower.includes('%')
                        ? Percent
                        : nameLower.includes('growth') || nameLower.includes('trend')
                        ? BarChart3
                        : nameLower.includes('share') || nameLower.includes('mix')
                        ? PieChart
                        : Wallet;

                      return (
                        <DashboardSurface key={i} compact testId={`kpi-tile-${i}`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] uppercase tracking-wide text-gray-500 font-medium mb-1 leading-tight min-h-[32px]">
                                {kpi.name}
                              </p>
                              <FitText
                                className="font-semibold tracking-tight"
                                maxFontSize={26}
                                style={{ color: division.color || '#1f2937' }}
                              >
                                {formatKpiValue(displayedKpiValue, kpi.unit)}
                              </FitText>
                              {isVerifiedFY2025Profit && (
                                <p className="text-[10px] text-emerald-700 mt-0.5">
                                  FY2025 actual · 2025 Annual Report, printed p. 18
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 mt-2" data-testid={`kpi-trend-${i}`}>
                                {disclosed && displayedKpiTrend === "up" ? (
                                  <TrendingUp className={`h-3.5 w-3.5 ${toneColor}`} />
                                ) : disclosed && displayedKpiTrend === "down" ? (
                                  <TrendingDown className={`h-3.5 w-3.5 ${toneColor}`} />
                                ) : null}
                                <span className={`text-xs font-medium ${toneColor}`}>
                                  {!disclosed ? 'Not available' : isReportedOnly ? 'Reported' : isGood ? 'On track' : isWarn ? 'At risk' : 'Off track'}
                                </span>
                              </div>
                            </div>
                            <div className={`p-2 rounded-lg ${iconBg} flex-shrink-0`}>
                              <KpiIcon className="h-5 w-5" style={{ color: division.color || '#6b7280' }} />
                            </div>
                          </div>
                          {kpi.source && !isBupaDemo && (
                            <p className="text-[10px] text-gray-400 mt-3 pt-2 border-t border-gray-100 truncate">
                              {isVerifiedFY2025Profit
                                ? "Source: Prudential Financial, Inc. 2025 Annual Report, printed p. 18 (non-GAAP; USD millions)."
                                : displayKpiSource(kpi.source)}
                            </p>
                          )}
                        </DashboardSurface>
                      );
                    })}
                  </div>
                </FitTextGroup>
              </div>} />

              <ServiceHealthPanel
                divisionColor={division.color}
                divisionName={division.name}
                projectIds={segmentProjects.map((p) => p.id)}
              />
            </div>

            {/* VRO VALUE + PMO DELIVERY Dual-Lane Metrics */}
            {portfolioData && (
              <div className="space-y-4" data-testid="division-vro-pmo-section">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* VRO VALUE section (teal) - uses actual project data */}
                  <Card className="border-teal-200 bg-gradient-to-br from-teal-50 to-emerald-50">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-3 h-3 rounded-full bg-teal-500" />
                        <span className="text-sm font-bold text-teal-700">VALUE</span>
                      </div>
                      <div className="space-y-3">
                        <div className="flex justify-between items-baseline">
                          <span className="text-sm text-teal-600">Avg. Expected ROI</span>
                          <span className="text-xl font-bold text-teal-700">{formatRoiPercent(expectedRoiSummary.value)}</span>
                        </div>
                        <p className="text-[11px] text-teal-600">Planning estimates · {expectedRoiSummary.count} of {segmentProjects.length} projects report an ROI percentage</p>
                        <div className="flex justify-between items-baseline">
                          <span className="text-sm text-teal-600">Programs</span>
                          <span className="text-xl font-bold text-teal-700">{segmentProjects.length}</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-sm text-teal-600">Assessed delivery health</span>
                          <span className="text-xl font-bold text-teal-700" title="Green / assessed; planning and unassessed excluded">{portfolioData.healthScore == null ? 'Not assessed' : `${portfolioData.healthScore}%`}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                  
                  {/* PMO DELIVERY section (blue) - uses actual project data */}
                  <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50">
                    <CardContent className="p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <div className="w-3 h-3 rounded-full bg-blue-500" />
                        <span className="text-sm font-bold text-blue-700">DELIVERY</span>
                      </div>
                      <div className="space-y-3">
                        <div className="flex justify-between items-baseline">
                          <span className="text-sm text-blue-600">Projects</span>
                          <span className="text-xl font-bold text-blue-700">{segmentProjects.length}</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-sm text-blue-600">On-Time</span>
                          <span className="text-xl font-bold text-blue-700">{portfolioData.predictability}%</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-sm text-blue-600">Features</span>
                          <span className="text-xl font-bold text-blue-700">{segmentProjects.reduce((sum, p) => sum + (p.featureCount || p.features?.length || 0), 0)}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* SAFe 6.0 Metrics */}
                  <Card className="border-gray-200 bg-white">
                    <CardContent className="p-4">
                      <div className="grid grid-cols-3 gap-3 text-center">
                        <div className="p-3 bg-gray-50 rounded-lg">
                          <p className="text-2xl font-bold text-amber-600">{portfolioData.velocity}</p>
                          <p className="text-xs text-gray-500">Velocity</p>
                        </div>
                        <div className="p-3 bg-gray-50 rounded-lg">
                          <p className="text-2xl font-bold text-amber-600">{portfolioData.predictability}%</p>
                          <p className="text-xs text-gray-500">Predict.</p>
                        </div>
                        <div className="p-3 bg-gray-50 rounded-lg">
                          <p className="text-2xl font-bold text-purple-600">{portfolioData.currentPI}</p>
                          <p className="text-xs text-gray-500">Current PI</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* OKRs */}
                {portfolioData.okrs.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {portfolioData.okrs.map((okr, idx) => (
                      <Card key={idx} className="border-gray-200">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-gray-800">{okr.objective}</span>
                            <Badge 
                              variant="outline" 
                              className={
                                okr.status === 'on-track' ? 'bg-green-100 text-green-700 border-green-300' :
                                okr.status === 'at-risk' ? 'bg-amber-100 text-amber-700 border-amber-300' :
                                'bg-red-100 text-red-700 border-red-300'
                              }
                            >
                              {okr.status}
                            </Badge>
                          </div>
                          <Progress value={okr.progress} className="h-2" />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}

                {/* AI Signal */}
                {portfolioData.topAISignal && (
                  <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-indigo-50">
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <Brain className="h-5 w-5 text-purple-600 mt-0.5" />
                        <p className="text-sm text-purple-800">{portfolioData.topAISignal.message}</p>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            <Card className="border-l-4" style={{ borderLeftColor: division.color || '#666' }}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-amber-500" />
                  AI Insights for {division.name}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {divisionAlerts.length > 0 ? divisionAlerts.slice(0, 3).map(alert => (
                    <div key={alert.id} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                      {alert.severity === "success" ? (
                        <CheckCircle2 className="h-5 w-5 mt-0.5 text-green-500" />
                      ) : alert.severity === "info" ? (
                        <Lightbulb className="h-5 w-5 mt-0.5 text-blue-500" />
                      ) : (
                        <AlertTriangle className={`h-5 w-5 mt-0.5 ${alert.severity === "critical" ? "text-red-500" : alert.severity === "warning" ? "text-amber-500" : "text-blue-500"}`} />
                      )}
                      <div className="flex-1">
                        <p className="font-medium">{alert.title}</p>
                        <p className="text-sm text-gray-600 mt-1">{alert.description}</p>
                        <div className="flex gap-2 mt-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRiskReportAlert(alert)}
                            data-testid={`alert-action-details-${alert.id}`}
                          >
                            Details
                          </Button>
                        </div>
                      </div>
                      <Badge variant="outline">{alert.confidence}% confidence</Badge>
                    </div>
                  )) : (
                    <div className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                      <CheckCircle2 className="h-5 w-5 mt-0.5 text-green-500" />
                      <div className="flex-1">
                        <p className="font-medium">{division.name} — No Issues Detected</p>
                        <p className="text-sm text-gray-600 mt-1">All monitored metrics for {division.name} are within expected parameters. Continue current execution cadence.</p>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Data Sources Citation */}
            {(() => {
              const hardcodedSources = segmentDataSources[segmentKey] || [];
              const dynamicSources: { source: string; reference: string }[] = hardcodedSources.length > 0
                ? hardcodedSources
                : [
                    ...(divisionKpis.length > 0 ? [{ source: `${division.name} KPI Tracking`, reference: `${divisionKpis.length} KPI records — reported measures, targets when published, and explicit data gaps` }] : []),
                    ...(divisionOkrs.length > 0 ? [{ source: `${division.name} OKR Framework`, reference: `${divisionOkrs.length} strategic objectives with key results tracking` }] : []),
                    ...(segmentProjects.length > 0 ? [{ source: `${division.name} Project Portfolio`, reference: `${segmentProjects.length} active projects — status, milestones, and resource data` }] : []),
                    ...(division.description ? [{
                      source: hasSourceBackedPrudentialIncome
                        ? "Prudential 2025 Annual Report, printed p.18"
                        : "Recorded division description — source document unverified",
                      reference: division.description,
                    }] : []),
                  ];
              return dynamicSources.length > 0 ? (
              <Card className="bg-slate-50 border-slate-200">
                <CardContent className="py-4">
                  <div className="flex items-start gap-3">
                    <div className="p-1.5 bg-slate-200 rounded-full mt-0.5">
                      <ExternalLink className="h-3.5 w-3.5 text-slate-600" />
                    </div>
                    <div className="flex-1">
                      <h4 className="text-sm font-semibold text-slate-700 mb-2">Data Sources for {division.name}</h4>
                      <div className="space-y-1.5">
                        {dynamicSources.map((ds, idx) => (
                          <div key={idx} className="flex items-start gap-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 flex-shrink-0" />
                            <div>
                              <span className="text-xs font-medium text-slate-700">{ds.source}</span>
                              <span className="text-xs text-slate-500"> — {ds.reference}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-2 italic">
                        These are recorded source labels, not verification of official publications. Profit fields are unverified; historical estimates may remain. Project progress metrics may include VRO/PMO simulation assumptions.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              ) : null;
            })()}
          </TabsContent>

          <TabsContent value="outcomes" className="space-y-6">
            {/* Color Legend for OKR-KPI Mapping */}
            <Card className="bg-slate-50 border-slate-200">
              <CardContent className="py-3">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-700">OKR to KPI Mapping:</span>
                    {divisionOkrs.map((okr, i) => {
                      const okrColors = ['#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#10b981'];
                      return (
                        <div key={i} className="flex items-center gap-1.5">
                          <div 
                            className="w-3 h-3 rounded-full" 
                            style={{ backgroundColor: okrColors[i % okrColors.length] }}
                          />
                          <span className="text-xs text-slate-600">OKR {i + 1}</span>
                        </div>
                      );
                    })}
                  </div>
                  <span className="text-xs text-slate-500">Hover over an OKR or KPI to highlight connections</span>
                </div>
              </CardContent>
            </Card>

            {/* Two-pane layout: OKR hierarchy on left, linked KPIs on right */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Pane: OKR Hierarchy with Status */}
              <div className="space-y-4">
                <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-blue-900">
                      <Target className="h-5 w-5 text-blue-600" />
                      Strategic Objectives (OKRs)
                    </CardTitle>
                    <CardDescription className="text-blue-700">
                      {divisionOkrs.length} objectives linked to {divisionKpis.length} KPI records
                    </CardDescription>
                  </CardHeader>
                </Card>
                
                {divisionOkrs.map((okr, i) => {
                  const okrColors = ['#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#10b981'];
                  const okrColor = okrColors[i % okrColors.length];
                  const keyResults = parseKeyResults(okr.keyResults);
                  const measuredKeyResults = keyResults.filter(
                    (kr) => kr.progress !== null && kr.target !== null && kr.target > 0,
                  );
                  const overallProgress = measuredKeyResults.length > 0
                    ? Math.round(
                      measuredKeyResults.reduce((sum: number, kr: ParsedKeyResult) => {
                      // Detect reduction metrics (where current > target means we haven't reached goal yet)
                      // E.g., "Reduce outage duration" where current=18, target=5 (lower is better)
                      const resultText = (kr.result || '').toLowerCase();
                      const isReductionMetric = resultText.includes('reduce') || 
                                                resultText.includes('decrease') ||
                                                resultText.includes('lower');
                      
                      let progress: number;
                      if (isReductionMetric && kr.progress! > kr.target!) {
                        const baseline = kr.progress! * 2;
                        const reduction = baseline - kr.progress!;
                        const targetReduction = baseline - kr.target!;
                        progress = Math.min(100, (reduction / targetReduction) * 100);
                      } else {
                          progress = (kr.progress! / kr.target!) * 100;
                      }
                      return sum + progress;
                      }, 0) / measuredKeyResults.length,
                    )
                    : null;
                  const linkedKpiIds = new Set(keyResults.flatMap(kr => kr.kpiId ? [kr.kpiId] : []));
                  const linkedKpiCount = hasExplicitOkrKpiLinks
                    ? divisionKpis.filter(kpi => linkedKpiIds.has(kpi.id)).length
                    : divisionKpis.filter((_, ki) => divisionOkrs.length > 0 && ki % divisionOkrs.length === i).length;
                  
                  return (
                    <Card 
                      key={i} 
                      className="border-l-4 hover:shadow-lg transition-all cursor-pointer group"
                      style={{ borderLeftColor: okrColor }}
                      data-testid={`okr-card-${i}`}
                    >
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <CardTitle className="text-base flex items-center gap-2">
                              <Badge 
                                className="text-[10px] px-1.5" 
                                style={{ backgroundColor: okrColor, color: 'white' }}
                              >
                                OKR {i + 1}
                              </Badge>
                              <div className={`w-2.5 h-2.5 rounded-full ${
                                overallProgress === null ? 'bg-slate-300' :
                                overallProgress >= 80 ? 'bg-green-500' : 
                                overallProgress >= 50 ? 'bg-amber-500' : 'bg-red-500'
                              }`} />
                              <span className="group-hover:text-blue-700 transition-colors">{okr.objective}</span>
                            </CardTitle>
                            <CardDescription className="mt-1 text-xs flex items-center gap-3">
                              <span>Owner: {okr.owner}</span>
                              <span>Due: {okr.dueDate}</span>
                              <span className="flex items-center gap-1" style={{ color: okrColor }}>
                                <ArrowRight className="h-3 w-3" />
                                Drives {linkedKpiCount} KPI{linkedKpiCount !== 1 ? 's' : ''}
                              </span>
                            </CardDescription>
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-bold" style={{ color: overallProgress === null ? '#64748b' : okrColor }}>
                              {overallProgress === null ? '—' : `${overallProgress}%`}
                            </div>
                            {overallProgress !== null && (
                              <span className="text-xs text-gray-500">
                                {measuredKeyResults.length} key result{measuredKeyResults.length === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="pt-0">
                        <div className="space-y-3">
                          {keyResults.map((kr: ParsedKeyResult, j: number) => {
                            const resultText = (kr.result || '').toLowerCase();
                            const isReductionMetric = resultText.includes('reduce') || 
                                                      resultText.includes('decrease') ||
                                                      resultText.includes('lower');
                            
                            const hasProgress = kr.progress !== null && kr.target !== null && kr.target > 0;
                            let krProgress: number | null = null;
                            if (hasProgress && isReductionMetric && kr.progress! > kr.target!) {
                              // For reduction metrics: show inverse progress
                              const baseline = kr.progress! * 2;
                              const reduction = baseline - kr.progress!;
                              const targetReduction = baseline - kr.target!;
                              krProgress = Math.round(Math.min(100, (reduction / targetReduction) * 100));
                            } else if (hasProgress) {
                              krProgress = Math.round((kr.progress! / kr.target!) * 100);
                            }
                            const actualLabel = kr.progress === null ? null : formatKpiValue(kr.progress, kr.unit);
                            const targetLabel = kr.target === null ? null : formatKpiValue(kr.target, kr.unit);
                            
                            return (
                              <div key={j} className="p-3 bg-gray-50 rounded-lg">
                                <div className="flex justify-between items-center mb-2">
                                  <span className="text-sm font-medium">{kr.result || 'Key Result'}</span>
                                  {krProgress !== null && (
                                    <Badge
                                      variant={krProgress >= 80 ? "default" : krProgress >= 50 ? "secondary" : "destructive"}
                                      className="text-xs"
                                    >
                                      {krProgress}% of target
                                    </Badge>
                                  )}
                                </div>
                                {krProgress === null
                                  ? kr.progress !== null
                                    ? <p className="text-xs text-slate-600">
                                        Reported {kr.period ? `${kr.period} ` : ''}actual: <span className="font-medium">{actualLabel}</span>.{" "}
                                        {kr.target === null ? "No target is stated in the cited source." : `Target: ${targetLabel}.`}
                                      </p>
                                    : null
                                  : <>
                                      <Progress value={Math.max(0, Math.min(100, krProgress))} className="h-2" />
                                      <p className="mt-1 text-xs text-slate-600">
                                        {kr.period ? `${kr.period} ` : ''}{isAllianzDemo && kr.source === ALLIANZ_RESULT_SOURCE ? "current" : "actual"}: <span className="font-medium">{actualLabel}</span>
                                        {targetLabel ? ` · target: ${targetLabel}` : ""}
                                      </p>
                                    </>}
                                {kr.source && !(isAllianzDemo && kr.source === ALLIANZ_RESULT_SOURCE) && (
                                  kr.sourceUrl
                                    ? <a
                                        href={kr.sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="mt-2 inline-flex text-[10px] text-slate-500 underline underline-offset-2 hover:text-blue-700"
                                      >
                                        {kr.source}
                                      </a>
                                    : <p className="mt-2 text-[10px] text-slate-500">{kr.source}</p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Right Pane: Linked KPIs with Analytics */}
              <div className="space-y-4">
                <Card className="bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-emerald-900">
                      <TrendingUp className="h-5 w-5 text-emerald-600" />
                      Key Performance Indicators (KPIs)
                    </CardTitle>
                    <CardDescription className="text-emerald-700">
                      {divisionKpis.filter(kpi => hasKpiValue(kpi.target2025)).length} of {divisionKpis.length} metrics have targets
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={180}>
                      <BarChart data={kpiChartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 9 }} angle={-20} textAnchor="end" height={60} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: '10px' }} />
                        <Bar dataKey={chartPriorPeriodLabel} fill="var(--color-neutral-grey500)" name={chartPriorPeriodLabel} />
                        <Bar dataKey={chartCurrentPeriodLabel} fill="#059669" name={chartCurrentPeriodLabel} />
                        <Bar dataKey="Target" fill="#10b981" name="Target" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                {/* KPI Cards with OKR Linkage - Color Coded */}
                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {divisionKpis.map((kpi, i) => {
                    const okrColors = ['#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#10b981'];
                    const linkedOkrIndex = hasExplicitOkrKpiLinks
                      ? divisionOkrs.findIndex(okr =>
                          parseKeyResults(okr.keyResults).some(kr => kr.kpiId === kpi.id),
                        )
                      : divisionOkrs.length ? i % divisionOkrs.length : -1;
                    const linkedOkr = linkedOkrIndex >= 0 ? divisionOkrs[linkedOkrIndex] : undefined;
                    const okrColor = linkedOkrIndex >= 0 ? okrColors[linkedOkrIndex % okrColors.length] : '#94a3b8';
                    
                    const isVerifiedFY2025Profit = hasSourceBackedPrudentialIncome
                      && Number.isFinite(division.profit2025)
                      && kpi.name.toLowerCase().includes("adjusted operating income before income taxes");
                    const isOperatingKpi = (isAllianzDemo && kpi.source === ALLIANZ_RESULT_SOURCE)
                      || (isBupaDemo && kpi.source === BUPA_DEMO_SOURCE);
                    const kpiPeriodLabels = getKpiPeriodLabels(kpi.reportingPeriod, kpiCurrentPeriodLabel, kpiPriorPeriodLabel);
                    const displayedCurrentPeriodLabel = isOperatingKpi ? "FY2026" : isVerifiedFY2025Profit ? divisionCurrentPeriodLabel : kpiPeriodLabels.current;
                    const displayedPriorPeriodLabel = isOperatingKpi ? "FY2025" : isVerifiedFY2025Profit ? divisionPriorPeriodLabel : kpiPeriodLabels.prior;
                    const disclosed = isVerifiedFY2025Profit || hasKpiValue(kpi.value2024);
                    const priorReportedValue = reportedMetricNumericValue(kpi.value2024, kpi.unit);
                    const value2024 = isVerifiedFY2025Profit
                      ? division.profit2025
                      : reportedMetricNumericValue(kpi.value2024, kpi.unit);
                    const value2023 = isVerifiedFY2025Profit
                      ? priorReportedValue
                      : reportedMetricNumericValue(kpi.value2023, kpi.unit);
                    const target2025 = reportedMetricNumericValue(kpi.target2025, kpi.unit);
                    const hasTarget = hasKpiValue(kpi.target2025) && target2025 !== null;
                    const hasPrior = (isVerifiedFY2025Profit ? hasKpiValue(kpi.value2024) : hasKpiValue(kpi.value2023))
                      && value2023 !== null;
                    const rawProgressPercent = value2024 !== null && target2025 !== null && target2025 > 0
                      ? (value2024 / target2025) * 100
                      : null;
                    const progressPercent = rawProgressPercent !== null && Number.isFinite(rawProgressPercent)
                      ? Math.round(rawProgressPercent)
                      : null;
                    const rawVariance = isVerifiedFY2025Profit
                      ? divisionProfitPeriods?.changePercent ?? null
                      : value2024 !== null && value2023 !== null && value2023 > 0
                        ? ((value2024 - value2023) / value2023) * 100
                        : null;
                    const variance = rawVariance !== null && Number.isFinite(rawVariance) ? Math.round(rawVariance) : null;
                    
                    return (
                      <Card 
                        key={i} 
                        className="border-l-4 hover:shadow-lg transition-all cursor-pointer"
                        style={{ borderLeftColor: okrColor }}
                        data-testid={`kpi-card-${i}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-sm">{kpi.name}</span>
                                <Badge 
                                  variant={!disclosed || !hasTarget || kpi.status === "reported" ? "outline" : kpi.status === "on-track" ? "default" : kpi.status === "at-risk" ? "secondary" : "destructive"}
                                  className="text-[10px]"
                                >
                                  {!disclosed ? 'Not available' : !hasTarget ? 'Reported' : (kpi.status || 'Status unavailable')}
                                </Badge>
                              </div>
                              {linkedOkr && (
                                <div 
                                  className="flex items-center gap-1.5 mt-2 p-1.5 rounded-md"
                                  style={{ backgroundColor: `${okrColor}15` }}
                                >
                                  <Badge 
                                    className="text-[9px] px-1" 
                                    style={{ backgroundColor: okrColor, color: 'white' }}
                                  >
                                    OKR {linkedOkrIndex + 1}
                                  </Badge>
                                  <span className="text-[11px] font-medium" style={{ color: okrColor }}>
                                    {linkedOkr.objective.length > 35 
                                      ? linkedOkr.objective.substring(0, 35) + '...' 
                                      : linkedOkr.objective}
                                  </span>
                                </div>
                              )}
                            </div>
                            <div className="text-right">
                              <div className="text-xl font-bold" style={{ color: okrColor }}>
                                {formatKpiValue(isVerifiedFY2025Profit ? String(division.profit2025) : kpi.value2024, kpi.unit)}
                              </div>
                              {disclosed && hasPrior && variance !== null && (
                              <div className="flex items-center gap-1 justify-end">
                                {variance >= 0 ? (
                                  <TrendingUp className="h-3 w-3 text-green-600" />
                                ) : (
                                  <TrendingDown className="h-3 w-3 text-red-600" />
                                )}
                                <span className={`text-xs ${variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {variance >= 0 ? '+' : ''}{variance}% YoY
                                </span>
                              </div>
                              )}
                            </div>
                          </div>
                          
                          {/* Progress gauge */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs text-gray-500">
                              <span>{hasTarget ? 'Progress to Target' : 'Reported / no target'}</span>
                              <span>{disclosed && hasTarget && progressPercent !== null ? `${progressPercent}%` : '—'}</span>
                            </div>
                            <div className="relative">
                              <Progress value={disclosed && hasTarget && progressPercent !== null ? Math.min(100, progressPercent) : 0} className="h-2" />
                            </div>
                            <div className="flex justify-between text-[10px] text-gray-400">
                              <span>{displayedCurrentPeriodLabel}: {formatKpiValue(isVerifiedFY2025Profit ? String(division.profit2025) : kpi.value2024, kpi.unit)}</span>
                              <span>Target: {hasTarget ? formatKpiValue(kpi.target2025, kpi.unit) : 'No target'}</span>
                            </div>
                          </div>
                          {kpi.source && !isOperatingKpi && (
                            <div className="flex items-center gap-1 mt-2 pt-2 border-t border-gray-100">
                              <FileText className="h-3 w-3 text-gray-300 flex-shrink-0" />
                              <span className="text-[9px] text-gray-400 italic truncate" data-testid={`kpi-source-${i}`}>
                                {isVerifiedFY2025Profit
                                  ? "Source: Prudential Financial, Inc. 2025 Annual Report, printed p. 18 (non-GAAP; USD millions)."
                                  : displayKpiSource(kpi.source)}
                              </span>
                            </div>
                          )}
                          <MetricEvidenceEditor
                            sourceTitle={kpi.source}
                            sourceUrl={kpi.sourceUrl}
                            reportingPeriod={kpi.reportingPeriod}
                            measuredScope={kpi.measuredScope}
                            evidenceVerified={kpi.evidenceVerified}
                            evidenceStatus={kpi.evidenceStatus}
                            canEdit={capabilities.isAuthenticated && capabilities.canEdit && kpi.configId === activeCompanyId}
                            onSave={async (update: MetricEvidenceUpdate) => {
                              const response = await tenantFetch(
                                `/api/divisions/${encodeURIComponent(divisionId)}/kpis/${encodeURIComponent(kpi.id)}`,
                                {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json", "x-config-id": activeCompanyId },
                                  body: JSON.stringify(update),
                                },
                              );
                              if (!response.ok) {
                                const body = await response.json().catch(() => null);
                                throw new Error(body?.error || "KPI evidence could not be saved.");
                              }
                              await Promise.all([
                                queryClient.invalidateQueries({ queryKey: ["/api/divisions", divisionId, "full"] }),
                                queryClient.invalidateQueries({ queryKey: ["/api/divisions"] }),
                                queryClient.invalidateQueries({ queryKey: ["/api/segments"] }),
                              ]);
                            }}
                          />
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Summary Insight Card */}
            <Card className="bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200">
              <CardContent className="py-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-purple-100 rounded-full">
                    <Sparkles className="h-5 w-5 text-purple-600" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-purple-900">AI-Generated Alignment Summary</h4>
                    <p className="text-sm text-purple-800 mt-1">
                      {divisionOkrs.length} strategic objectives are driving {divisionKpis.filter(k => hasKpiValue(k.value2024) && hasKpiValue(k.target2025) && k.status === 'on-track').length} of {divisionKpis.length} KPIs on track.
                      {divisionKpis.filter(k => hasKpiValue(k.value2024) && hasKpiValue(k.target2025) && k.status === 'at-risk').length > 0 && (
                        <span className="text-amber-700"> {divisionKpis.filter(k => hasKpiValue(k.value2024) && hasKpiValue(k.target2025) && k.status === 'at-risk').length} KPIs require attention to meet their targets.</span>
                      )}
                      {divisionKpis.filter(k => hasKpiValue(k.value2024) && hasKpiValue(k.target2025) && k.status === 'off-track').length > 0 && (
                        <span className="text-red-700"> {divisionKpis.filter(k => hasKpiValue(k.value2024) && hasKpiValue(k.target2025) && k.status === 'off-track').length} KPIs are off-track and may impact objective completion.</span>
                      )}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="projects" className="space-y-6">
            {/* Stage Filter Bar */}
            <Card className="p-4">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-gray-500" />
                  <span className="text-sm font-medium text-gray-600">Filter by Stage</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant={stageFilter === "all" ? "default" : "outline"}
                    onClick={() => setStageFilter("all")}
                    data-testid="filter-all-stages"
                  >
                    All Stages ({segmentProjects.length})
                  </Button>
                  {getSafeStages().map(stage => {
                    const count = segmentProjects.filter(p => p.safeStage === stage).length;
                    if (count === 0) return null;
                    return (
                      <Button
                        key={stage}
                        size="sm"
                        variant={stageFilter === stage ? "default" : "outline"}
                        onClick={() => setStageFilter(stage)}
                        className={stageFilter === stage ? "" : "hover:bg-gray-100"}
                        data-testid={`filter-stage-${stage}`}
                      >
                        {getStageLabel(stage)} ({count})
                      </Button>
                    );
                  })}
                </div>
              </div>
            </Card>
            
            {/* Projects Summary */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              <SegmentProjectStatusTiles projects={filteredProjects} />
              {expectedRoiSummary.count > 0 && <Card className="p-4 bg-blue-50 border-blue-200" data-testid="kpi-roi">
                <div className="text-2xl font-bold text-blue-700">{formatRoiPercent(expectedRoiSummary.value)}</div>
                <div className="text-sm text-blue-600">Avg. Expected ROI</div>
                <div className="mt-1 text-xs text-blue-500">Planning estimate · {expectedRoiSummary.count}/{segmentProjects.length} projects</div>
              </Card>}
            </div>

            <SegmentProjectIndex projects={filteredProjects} total={segmentProjects.length} />

            {filteredProjects.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-gray-500">No projects match the selected filter</p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredProjects.map((project, i) => (
                  <Card 
                    key={project.id} 
                    id={projectCardId(project.id)}
                    tabIndex={-1}
                    className={`scroll-mt-24 border-l-4 ${getProjectStatusStyles(project.status).border}`}
                    data-testid={`project-card-${project.id}`}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <CardTitle className="text-lg">{project.name}</CardTitle>
                          <div className="flex gap-2 mt-2 flex-wrap">
                            {(() => {
                              const p = project.priority;
                              const cls =
                                p === 'critical' ? 'border-red-500 text-red-700 bg-red-50' :
                                p === 'high' ? 'border-amber-500 text-amber-700 bg-amber-50' :
                                p === 'medium' ? 'border-slate-400 text-slate-700 bg-slate-50' :
                                'border-slate-300 text-slate-600 bg-slate-50';
                              return (
                                <Badge variant="outline" className={cls} data-testid={`badge-priority-${project.id}`}>
                                  Priority: {p ? p.charAt(0).toUpperCase() + p.slice(1) : 'Not Set'}
                                </Badge>
                              );
                            })()}
                            <ProjectStatusBadge
                              status={project.status}
                              data-testid={`badge-status-${project.id}`}
                            />
                            <Badge variant="outline" className="border-blue-500 text-blue-700">
                              <GitBranch className="h-3 w-3 mr-1" />
                              {getStageLabel(project.safeStage)}
                            </Badge>
                          </div>
                        </div>
                        <span
                          className={`text-lg font-bold whitespace-nowrap ${(parseRoiPercent(project.expectedROI) ?? 0) < 0 ? "text-red-600" : "text-green-600"}`}
                          title={formatRoi(project.expectedROI)}
                          data-testid={`text-project-roi-${project.id}`}
                        >
                          {formatRoiPercent(parseRoiPercent(project.expectedROI))}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-2">
                      <p className="text-gray-700 text-sm mb-4 line-clamp-3" data-testid={`text-project-summary-${project.id}`}>{(() => {
                        const d = project.description || '';
                        const m = d.match(/(?:^|\n)\s*(?:##\s*PMO Plan|\*\*Phases\*\*)/i);
                        return (m && m.index !== undefined ? d.slice(0, m.index) : d).trim();
                      })()}</p>
                      
                      {/* VRO VALUE + PMO DELIVERY Dual-Lane Metrics */}
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        {/* VRO VALUE (teal) */}
                        <div className="p-3 bg-gradient-to-br from-teal-50 to-emerald-50 rounded-lg border border-teal-200">
                          <div className="flex items-center gap-1.5 mb-2">
                            <div className="w-2 h-2 rounded-full bg-teal-500" />
                            <span className="text-xs font-bold text-teal-700">VALUE</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[10px] text-teal-600 block">Expected ROI · estimate</span>
                              <span
                                className={`text-sm font-bold truncate block ${(parseRoiPercent(project.expectedROI) ?? 0) < 0 ? "text-red-700" : "text-teal-700"}`}
                                title={formatRoi(project.expectedROI)}
                                data-testid={`text-project-vro-roi-${project.id}`}
                              >
                                {formatRoiPercent(parseRoiPercent(project.expectedROI))}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-teal-600 block">Epic</span>
                              <span className="text-sm font-bold text-teal-700">{project.safe.epicProgress}%</span>
                            </div>
                          </div>
                        </div>
                        
                        {/* PMO DELIVERY (blue) */}
                        <div className="p-3 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg border border-blue-200">
                          <div className="flex items-center gap-1.5 mb-2">
                            <div className="w-2 h-2 rounded-full bg-blue-500" />
                            <span className="text-xs font-bold text-blue-700">DELIVERY</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <span className="text-[10px] text-blue-600 block">On-Time</span>
                              <span className="text-sm font-bold text-blue-700">{project.safe.predictability}%</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-blue-600 block">Deliverables</span>
                              <span className="text-sm font-bold text-blue-700">{project.deliverables.completed}/{project.deliverables.total}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* SAFe Metrics Row */}
                      <div className="grid grid-cols-4 gap-2 mb-4 p-2 bg-gray-50 rounded-lg">
                        <div className="text-center">
                          <span className="text-lg font-bold text-amber-600">{project.safe.velocity}</span>
                          <span className="text-[10px] text-gray-500 block">Velocity</span>
                        </div>
                        <div className="text-center">
                          <span className="text-lg font-bold text-amber-600">{project.safe.predictability}%</span>
                          <span className="text-[10px] text-gray-500 block">Predict.</span>
                        </div>
                        <div className="text-center">
                          <span className="text-lg font-bold text-purple-600">{project.safe.flowEfficiency}%</span>
                          <span className="text-[10px] text-gray-500 block">Flow Eff.</span>
                        </div>
                        <div className="text-center">
                          <span className="text-lg font-bold text-purple-600">{project.safe.currentPI}</span>
                          <span className="text-[10px] text-gray-500 block">PI</span>
                        </div>
                      </div>
                      
                      {/* Budget & Timeline Progress */}
                      <div className="grid grid-cols-2 gap-4 mb-4">
                        <div className="p-3 bg-gray-50 rounded-lg">
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-600">Budget</span>
                            <span className="font-medium">{formatValueWithUnit(project.budget.spent, project.budget.unit)} / {formatValueWithUnit(project.budget.total, project.budget.unit)}</span>
                          </div>
                          {project.budget.spent != null && project.budget.total != null && project.budget.total > 0 && <Progress value={(project.budget.spent / project.budget.total) * 100} className="h-2" />}
                        </div>
                        <div className="p-3 bg-gray-50 rounded-lg">
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-600">Timeline</span>
                            <span className="font-medium">{project.timeline.elapsed}/{project.timeline.total} {project.timeline.unit}</span>
                          </div>
                          <Progress value={(project.timeline.elapsed / project.timeline.total) * 100} className="h-2" />
                        </div>
                      </div>

                      {/* OKR Progress */}
                      {project.safe.okr && (
                        <div className="p-3 bg-purple-50 rounded-lg border border-purple-200 mb-4">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <Target className="h-4 w-4 text-purple-600" />
                              <span className="text-xs font-medium text-purple-800">OKR: {project.safe.okr.objective}</span>
                            </div>
                            <Badge variant="outline" className="text-[10px] border-purple-300 text-purple-700 bg-purple-100">
                              {project.safe.okr.progress}%
                            </Badge>
                          </div>
                          <Progress value={project.safe.okr.progress} className="h-1.5" />
                          <p className="text-[10px] text-purple-600 mt-1">Key Result: {project.safe.okr.keyResult}</p>
                        </div>
                      )}

                      {/* AI Signals */}
                      {project.aiSignals && project.aiSignals.length > 0 && (
                        <div className="space-y-2 mb-4">
                          {project.aiSignals.slice(0, 2).map((signal, idx) => (
                            <div 
                              key={idx}
                              className={`p-2 rounded-lg border text-xs ${
                                signal.type === 'warning' ? 'bg-amber-50 border-amber-200 text-amber-800' :
                                signal.type === 'opportunity' ? 'bg-green-50 border-green-200 text-green-800' :
                                signal.type === 'prediction' ? 'bg-blue-50 border-blue-200 text-blue-800' :
                                'bg-gray-50 border-gray-200 text-gray-800'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                <Activity className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                                <div className="flex-1">
                                  <span className="font-medium">{signal.message}</span>
                                  <div className="flex items-center gap-2 mt-1 text-[10px] opacity-70">
                                    <span>{signal.confidence}% confidence</span>
                                    <span>•</span>
                                    <span>{signal.dataSource}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Proactive Actions */}
                      {project.proactiveActions && project.proactiveActions.length > 0 && (
                        <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 mb-4">
                          <div className="flex items-center gap-2 mb-2">
                            <Zap className="h-4 w-4 text-amber-600" />
                            <span className="text-xs font-bold text-amber-700">Proactive Actions ({project.proactiveActions.length})</span>
                          </div>
                          <div className="space-y-1.5">
                            {project.proactiveActions.slice(0, 2).map((action, idx) => (
                              <div key={idx} className="flex items-center justify-between p-2 bg-white rounded border border-amber-100">
                                <div className="flex-1">
                                  <p className="text-xs font-medium text-gray-800">{action.action}</p>
                                  <p className="text-[10px] text-amber-600">Impact: {action.impact}</p>
                                </div>
                                <Badge 
                                  variant="outline" 
                                  className={`text-[9px] ${
                                    action.urgency === 'immediate' ? 'border-red-300 text-red-600 bg-red-50' :
                                    action.urgency === 'this-week' ? 'border-amber-300 text-amber-600 bg-amber-50' :
                                    'border-gray-300 text-gray-600 bg-gray-50'
                                  }`}
                                >
                                  {action.urgency}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {project.aiRecommendation && (
                        <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 mb-4">
                          <div className="flex items-start gap-2">
                            <Sparkles className="h-5 w-5 text-blue-600 mt-0.5" />
                            <div>
                              <p className="text-sm font-medium text-blue-800">AI Recommendation</p>
                              <p className="text-sm text-blue-700 mt-1">{project.aiRecommendation}</p>
                            </div>
                          </div>
                        </div>
                      )}
                      
                      {project.dependencies && project.dependencies.length > 0 && (
                        <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 mb-4">
                          <div className="flex items-center gap-2 mb-2">
                            <Link2 className="h-4 w-4 text-gray-600" />
                            <p className="text-sm font-medium text-gray-700">
                              Cross-Project Dependencies ({project.projectDependencyCount ?? project.dependencies.filter((dep: any) => dep.dependencyScope === 'project').length})
                            </p>
                          </div>
                          <div className="space-y-2">
                            {project.dependencies
                              .filter((dep) => dep.dependencyScope === 'project')
                              .slice(0, 2).map((dep, depIdx) => (
                              <div 
                                key={depIdx} 
                                className="flex items-center gap-2 p-2 bg-white rounded border cursor-pointer hover:bg-gray-50 transition-colors"
                                onClick={() => handleDrillDown('project', dep.projectId)}
                                data-testid={`dependency-${project.id}-${depIdx}`}
                              >
                                <div className={`w-3 h-3 rounded-full flex-shrink-0 ${
                                  dep.health === 'green' ? 'bg-green-500' : 
                                  dep.health === 'yellow' ? 'bg-yellow-500' : 
                                  dep.health === 'red' ? 'bg-red-500' : 'bg-slate-400'
                                }`} />
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1">
                                    <span className="text-xs text-gray-500 uppercase">
                                      {dep.type === 'blocks' ? 'Blocks' : dep.type === 'blocked-by' ? 'Blocked by' : 'Related to'}
                                    </span>
                                    <ArrowRight className="h-3 w-3 text-gray-400" />
                                    <span className="text-sm font-medium text-gray-800 truncate">{dep.projectName || dep.targetProjectName || dep.name}</span>
                                  </div>
                                </div>
                                <Badge 
                                  variant="outline" 
                                  className={`text-[10px] flex-shrink-0 ${
                                    dep.health === 'green' ? 'border-green-500 text-green-700 bg-green-50' :
                                    dep.health === 'yellow' ? 'border-yellow-500 text-yellow-700 bg-yellow-50' :
                                    dep.health === 'red' ? 'border-red-500 text-red-700 bg-red-50' : 'border-slate-300 text-slate-600 bg-slate-50'
                                  }`}
                                >
                                  {dep.health === 'green' ? 'Healthy' : dep.health === 'yellow' ? 'At Risk' : dep.health === 'red' ? 'Blocked' : 'Not assessed'}
                                </Badge>
                              </div>
                            ))}
                            {(project.projectDependencyCount ?? 0) > 2 && (
                              <p className="text-xs text-gray-500 text-center">+{(project.projectDependencyCount ?? 0) - 2} more project links</p>
                            )}
                            {(project.externalFactorCount ?? 0) > 0 && (
                              <p className="text-xs text-gray-500">
                                {project.externalFactorCount} external factors are tracked separately and do not count as project links.
                              </p>
                            )}
                            {(project.unresolvedDependencyCount ?? 0) > 0 && (
                              <p className="text-xs text-amber-700">
                                {project.unresolvedDependencyCount} target{project.unresolvedDependencyCount === 1 ? '' : 's'} could not be matched to a project.
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                      
                      <div className="flex gap-2">
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => setSelectedEntity({ type: 'project', id: project.id })}
                          data-testid={`flyout-project-${project.id}`}
                        >
                          Quick View
                        </Button>
                        <Button 
                          size="sm" 
                          style={{ backgroundColor: division.color || '#666' }}
                          onClick={() => setLocation(`/project/${project.id}`)}
                          data-testid={`view-project-${project.id}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5 mr-1" />
                          Full Page
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="alerts" className="space-y-4">
            {divisionAlerts.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <p className="text-gray-500">No active AI alerts for this division</p>
                </CardContent>
              </Card>
            ) : (
              divisionAlerts.map(alert => (
                <AIAgentRecommendation
                  key={alert.id}
                  alert={alert}
                  accentColor={division.color || '#666'}
                  onAction={(alertId, actionLabel) => {
                    if (actionLabel === 'Open Risk Center') {
                      const alertData = divisionAlerts.find(a => a.id === alertId);
                      const category = alertData?.title?.toLowerCase().includes('credit') ? 'credit'
                        : alertData?.title?.toLowerCase().includes('liquidity') ? 'liquidity'
                        : alertData?.title?.toLowerCase().includes('market') ? 'market'
                        : alertData?.title?.toLowerCase().includes('insurance') ? 'insurance'
                        : '';
                      setLocation(`/risk${category ? `?highlight=${category}` : ''}`);
                    } else if (actionLabel === 'Generate Risk Report' || actionLabel === 'Details') {
                      const alertData = divisionAlerts.find(a => a.id === alertId);
                      if (alertData) setRiskReportAlert(alertData);
                    } else if (actionLabel === 'View At-Risk Projects' || actionLabel === 'View Projects' || actionLabel === 'View Project') {
                      // Try to navigate directly to the specific project(s) named in the alert.
                      // The server-generated description has the format:
                      //   "X of Y projects in <Division> are at risk or delayed: <Name1>, <Name2> and N more."
                      const alertData = divisionAlerts.find(a => a.id === alertId);
                      const desc = alertData?.description || '';
                      const afterColon = desc.split(/:\s*/).slice(1).join(': ');
                      const cleaned = afterColon
                        .replace(/\s+and\s+\d+\s+more\.?\s*$/i, '')
                        .replace(/\.\s*$/, '');
                      const namesFromDesc = cleaned
                        ? cleaned.split(/,\s*/).map(s => s.trim()).filter(Boolean)
                        : [];
                      const matched = namesFromDesc
                        .map(n => {
                          const lower = n.toLowerCase();
                          return (
                            enrichedProjects.find(p => p.name.toLowerCase() === lower) ||
                            enrichedProjects.find(p => p.name.toLowerCase().startsWith(lower)) ||
                            enrichedProjects.find(p => lower.startsWith(p.name.toLowerCase()))
                          );
                        })
                        .filter((p): p is NonNullable<typeof p> => !!p);
                      if (matched.length === 1) {
                        // Exactly one project named — go straight to it
                        handleDrillDown('project', matched[0].id);
                      } else {
                        // Zero or multiple — switch to the Projects tab on this same
                        // segment page so the user sees the in-context list instead
                        // of being bounced to the main dashboard.
                        setActiveTab('projects');
                        if (matched.length > 1) {
                          setStageFilter('all');
                        }
                        setTimeout(() => {
                          document.querySelector('[data-testid="tab-projects"]')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 50);
                      }
                    } else if (actionLabel === 'View OKR Status') {
                      setLocation('/dashboard/okr');
                    } else if (actionLabel === 'View Resource Map' || actionLabel === 'WSJF Prioritization') {
                      setLocation('/dashboard/planning');
                    } else if (actionLabel === 'Schedule Review' || actionLabel === 'Schedule Triage') {
                      const alertData = divisionAlerts.find(a => a.id === alertId);
                      if (alertData) setRiskReportAlert(alertData);
                    } else {
                      const alertData = divisionAlerts.find(a => a.id === alertId);
                      if (alertData) {
                        setRiskReportAlert(alertData);
                      } else {
                        handleDrillDown('alert-action', `${alertId}-${actionLabel}`);
                      }
                    }
                  }}
                />
              ))
            )}
          </TabsContent>
        </Tabs>
      </main>
      
      <DrillDownDrawer
        isOpen={!!selectedEntity}
        onClose={() => setSelectedEntity(null)}
        entityType={selectedEntity?.type || 'entity'}
        entityId={selectedEntity?.id || ''}
      />

      <Sheet open={!!riskReportAlert} onOpenChange={(open) => { if (!open) setRiskReportAlert(null); }}>
        <SheetContent className="sm:max-w-lg overflow-y-auto" data-testid="sheet-segment-risk-report">
          <SheetHeader>
            <SheetTitle data-testid="text-segment-risk-report-title">Risk Report</SheetTitle>
          </SheetHeader>
          {riskReportAlert && (
            <div className="space-y-4 mt-4">
              <div className="flex items-center gap-2">
                <Badge variant={riskReportAlert.severity === 'critical' ? 'destructive' : 'secondary'} data-testid="badge-segment-report-severity">
                  {riskReportAlert.severity}
                </Badge>
                <Badge variant="outline" data-testid="badge-segment-report-type">{riskReportAlert.type}</Badge>
                <span className="text-sm text-muted-foreground ml-auto">Confidence: {riskReportAlert.confidence}%</span>
              </div>

              <div>
                <h3 className="font-semibold text-lg" data-testid="text-segment-report-alert-title">{riskReportAlert.title}</h3>
                <p className="text-sm text-muted-foreground mt-1">{riskReportAlert.description}</p>
              </div>

              <div className="p-3 bg-purple-50 rounded-lg border border-purple-100">
                <p className="text-xs font-semibold text-purple-700 uppercase tracking-wide mb-1">Prediction</p>
                <p className="text-sm text-gray-800" data-testid="text-segment-report-prediction">{riskReportAlert.prediction}</p>
              </div>

              <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide mb-1">Recommendation</p>
                <p className="text-sm text-gray-800" data-testid="text-segment-report-recommendation">{riskReportAlert.recommendation}</p>
              </div>

              <div className="p-3 bg-gray-50 rounded-lg border">
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Key Metrics</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">Metric:</span>
                    <span className="ml-1 font-medium">{riskReportAlert.metric}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Value:</span>
                    <span className="ml-1 font-medium">{riskReportAlert.value}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Division:</span>
                    <span className="ml-1 font-medium">{riskReportAlert.division}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Target:</span>
                    <span className="ml-1 font-medium">{riskReportAlert.targetPersona}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Source:</span>
                    <span className="ml-1 font-medium">{riskReportAlert.source}</span>
                  </div>
                </div>
              </div>

              {riskData?.categories && (() => {
                const severityCounts = { high: 0, medium: 0, low: 0 };
                const relatedCategories: { name: string; subRisks: { name: string; severity: string; trend: string }[] }[] = [];
                const alertTitle = riskReportAlert.title.toLowerCase();
                for (const cat of riskData.categories) {
                  const matchesCategory = alertTitle.includes(cat.id) || alertTitle.includes(cat.name.toLowerCase().replace(' risk', ''));
                  for (const sr of cat.subRisks || []) {
                    if (sr.severity === 'high') severityCounts.high++;
                    else if (sr.severity === 'medium') severityCounts.medium++;
                    else severityCounts.low++;
                  }
                  if (matchesCategory) {
                    relatedCategories.push({ name: cat.name, subRisks: cat.subRisks || [] });
                  }
                }
                return (
                  <>
                    <div className="p-3 bg-amber-50 rounded-lg border border-amber-100" data-testid="section-segment-severity-breakdown">
                      <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-2">Enterprise Severity Breakdown</p>
                      <div className="flex gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-red-500" />
                          <span className="text-sm font-medium">{severityCounts.high} High</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-amber-500" />
                          <span className="text-sm font-medium">{severityCounts.medium} Medium</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-green-500" />
                          <span className="text-sm font-medium">{severityCounts.low} Low</span>
                        </div>
                      </div>
                    </div>

                    {relatedCategories.length > 0 && (
                      <div className="p-3 bg-red-50 rounded-lg border border-red-100" data-testid="section-segment-related-risks">
                        <p className="text-xs font-semibold text-red-700 uppercase tracking-wide mb-2">Related Enterprise Risks</p>
                        <div className="space-y-2">
                          {relatedCategories.map((cat, ci) => (
                            <div key={ci}>
                              <p className="text-sm font-medium">{cat.name}</p>
                              <div className="ml-3 mt-1 space-y-1">
                                {cat.subRisks.slice(0, 4).map((sr, si) => (
                                  <div key={si} className="flex items-center gap-2 text-xs">
                                    <Badge variant={sr.severity === 'high' ? 'destructive' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                      {sr.severity}
                                    </Badge>
                                    <span className="text-gray-700">{sr.name}</span>
                                    <span className={`text-[10px] ${sr.trend === 'worsening' ? 'text-red-500' : sr.trend === 'improving' ? 'text-green-500' : 'text-gray-400'}`}>
                                      {sr.trend}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {relatedCategories.length === 0 && riskData.emergingRisks?.keyEmergingRisks?.length > 0 && (
                      <div className="p-3 bg-red-50 rounded-lg border border-red-100" data-testid="section-segment-emerging-risks">
                        <p className="text-xs font-semibold text-red-700 uppercase tracking-wide mb-2">Modeled Review Topics — Not Assessed Risks</p>
                        <p className="mb-2 text-xs text-gray-600">Applicability, probability and impact are unknown; these are not reported company exposures.</p>
                        <div className="space-y-1">
                          {riskData.emergingRisks.keyEmergingRisks.slice(0, 3).map((er: { name: string; impact: string; probability: string; horizon: string }, i: number) => (
                            <div key={i} className="flex items-center gap-2 text-xs">
                              <Badge variant={er.impact === 'high' ? 'destructive' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                {er.impact}
                              </Badge>
                              <span className="text-gray-700">{er.name}</span>
                              <span className="text-gray-400">{er.horizon}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

              <div className="flex gap-2 pt-2">
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    const category = riskReportAlert.title?.toLowerCase().includes('credit') ? 'credit'
                      : riskReportAlert.title?.toLowerCase().includes('liquidity') ? 'liquidity'
                      : riskReportAlert.title?.toLowerCase().includes('market') ? 'market'
                      : riskReportAlert.title?.toLowerCase().includes('insurance') ? 'insurance'
                      : '';
                    setRiskReportAlert(null);
                    setLocation(`/risk${category ? `?highlight=${category}` : ''}`);
                  }}
                  data-testid="button-segment-report-open-risk-center"
                >
                  Open Risk Center
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRiskReportAlert(null)}
                  data-testid="button-segment-report-close"
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
