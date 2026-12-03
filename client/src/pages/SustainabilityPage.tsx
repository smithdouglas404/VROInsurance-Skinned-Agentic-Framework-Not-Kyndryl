import { useState, useEffect } from 'react';
import { Link, useLocation } from "wouter";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { ReportedSustainabilityView } from "@/components/ReportedSustainabilityView";
import { RecordedClimateView } from "@/components/RecordedClimateView";
import { usePageContext } from "@/contexts/PageContext";
import { ArrowLeft, Leaf, TrendingDown, Target, AlertTriangle, Thermometer, Factory, Home, Building2, Globe2, Shield, Briefcase, Car, Sparkles, TrendingUp, FileCheck, Trees, Lightbulb } from "lucide-react";
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCompanyOverview, useClimateData } from "@/hooks/useCompanyData";
import { useCompanyConfig } from "@/lib/company-config-context";
import { formatMoney, formatFiniteNumber, formatFinitePercent } from "@/lib/formatters";
import { formatReportedMetricValue, isUnavailableMetricValue } from "@shared/reportedMetricValue";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, Legend, LineChart, Line, RadialBarChart, RadialBar } from "recharts";
import type { ReportedSustainability } from "@shared/sustainabilityReport";

export default function SustainabilityPage() {
  const [, navigate] = useLocation();
  const { setPageContext } = usePageContext();
  const { data: _companyOverview } = useCompanyOverview();
  const { companyName, strategicPlanPeriod, currencySymbol, isDefault } = useCompanyConfig();
  const { data: climateData, isLoading, isError, error, refetch } = useClimateData();
  const cs = climateData?.currencySymbol || currencySymbol;
  const dash = (v: any) => (v === null || v === undefined || isUnavailableMetricValue(v) ? '—' : v);
  const sdgTotal = climateData?.headline?.sdgInvestments?.value ?? null;
  const sdgCurrent = climateData?.headline?.sdgInvestments?.current ?? null;
  const scope12Target = climateData?.headline?.scope12Target?.value ?? null;
  const scope12By = climateData?.headline?.scope12Target?.by ?? null;
  const esgPremTarget = climateData?.headline?.esgPremiumsTarget?.value ?? null;
  const esgPremBy = climateData?.targets?.esgPremiums?.by ?? null;
  const [selectedEntity, setSelectedEntity] = useState<{type: string; id: string} | null>(null);
  const handleDrillDown = (type: string, id: string) => setSelectedEntity({ type, id });

  useEffect(() => {
    setPageContext({
      pageType: 'tool',
      entityId: 'sustainability',
      entityName: 'Sustainability & ESG',
      breadcrumb: ['Dashboard', 'Sustainability']
    });
  }, [setPageContext]);

  const scope12Progress = climateData?.operational?.scope1And2Reduction?.value ?? null;
  const baselineYear = climateData?.headline?.operationalFootprintReduction?.baseYear ?? null;
  const targetReduction = scope12Target;

  // Emissions trajectory: only built when DB provides scope12 progress + target
  const yearsElapsed = baselineYear ? (new Date().getFullYear() - baselineYear) : 0;
  const yearsTotal = (scope12By && baselineYear) ? scope12By - baselineYear : 0;
  const annualRate = (yearsTotal > 0 && targetReduction != null) ? targetReduction / yearsTotal : 0;
  const canShowTrajectory = baselineYear && scope12By && targetReduction != null && scope12Progress != null;
  const emissionsTrajectory = canShowTrajectory ? [
    { year: String(baselineYear), emissions: 100, target: 100 },
    ...Array.from({ length: Math.min(yearsElapsed, 5) }, (_, i) => {
      const yr = baselineYear + i + 1;
      const prog = 100 - (scope12Progress * (i + 1) / yearsElapsed);
      const tgt = 100 - annualRate * (i + 1);
      return { year: String(yr), emissions: Math.round(prog), target: Math.round(tgt) };
    }),
    { year: String(scope12By), emissions: null, target: Math.round(100 - targetReduction) },
    ...(climateData?.headline?.netZeroTargetYear ? [{ year: String(climateData.headline.netZeroTargetYear), emissions: null, target: 0 }] : [])
  ] : [];

  const totalFootprint = climateData?.operational?.totalFootprint2024?.value ?? null;

  // Operational breakdown is derived from real DB Scope 1/2/3 rows, NOT a hardcoded 40/28/14/12/6 split
  const ownOps = climateData?.detail?.ownOpsEmissions || [];
  const colorPalette = ["var(--color-brand-accent)", "var(--color-brand-primary)", "var(--color-semantic-warning-amber)", "#6366f1", "var(--color-neutral-grey500)"];
  const operationalBreakdown = ownOps
    .filter((e: any) => e?.value && (String(e.unit || '').includes('CO2') || String(e.unit || '').includes('tCO')))
    .map((e: any, i: number) => ({ name: e.name, value: e.value, color: colorPalette[i % colorPalette.length] }));

  const portfolioTemp = climateData?.targets?.portfolioTemperature?.current ?? null;
  const portfolioTempTarget = climateData?.targets?.portfolioTemperature?.target ?? null;

  const esgPremCurrent = climateData?.targets?.esgPremiums?.current ?? null;
  const nzaoaProgress = climateData?.targets?.nzaoaCarbonIntensity?.progress ?? null;
  const nzaoaTarget = climateData?.targets?.nzaoaCarbonIntensity?.target ?? null;
  const sdgDeployPct = (sdgTotal && sdgCurrent) ? Math.round((sdgCurrent / sdgTotal) * 100) : null;
  const insuranceProgressMetrics = [
    { category: `Scope 1&2 Net Zero${scope12By ? ` by ${scope12By}` : ''}`, current: scope12Progress, target: targetReduction },
    { category: `Scope 3 Net Zero${scope12By ? ` by ${scope12By}` : ''}`, current: climateData?.targets?.carbonIntensityReduction?.progress ?? null, target: climateData?.targets?.carbonIntensityReduction?.target ?? null },
    { category: "ESG Premiums Penetration", current: esgPremCurrent, target: esgPremTarget },
    { category: "NZAOA Portfolio Alignment", current: nzaoaProgress, target: nzaoaTarget },
    { category: "SDG Investment Deployment", current: sdgDeployPct, target: sdgDeployPct != null ? 100 : null }
  ].filter(m => m.current != null && m.target != null);

  // Investment portfolio: derived from real DB exposure rows (Coal/O&G/Unconventional/Green), not hardcoded sectors
  const invDetail = climateData?.detail?.investments || [];
  const sectorColors: Record<string, string> = {
    "Cumulative Green Investments": "#10b981",
    "General Account Coal Exposure": "#dc2626",
    "General Account Oil & Gas Exposure": "#ea580c",
    "Unconventional Oil & Gas Exposure": "#9a3412",
    "General Account Carbon Intensity Reduction (Listed Corp Debt + Equities + RE)": "#6366f1"
  };
  const investmentPortfolioData = invDetail
    .filter((iv: any) => iv?.value != null && (String(iv.unit || '').startsWith('€')))
    .map((iv: any) => ({ sector: iv.name, allocation: iv.value, unit: iv.unit, color: sectorColors[iv.name] || "#3b82f6" }));

  const divisionKpis: any[] = [];
  const divisionOkrs: any[] = [];
  const divisionRisks: any[] = [];

  if (isError) {
    const errorMessage = error instanceof Error ? error.message : "Sustainability data could not be loaded.";
    return (
      <div className="min-h-screen bg-[#F6F6F6]">
        <RouteBreadcrumb />
        <header className="bg-gradient-to-r from-green-800 to-green-600 text-white shadow-lg">
          <div className="container mx-auto flex items-center gap-4 px-4 py-6">
            <Button variant="ghost" size="icon" className="text-white hover:bg-green-700 hover:text-white" onClick={() => window.history.back()} aria-label="Go back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <Leaf className="h-8 w-8" />
            <h1 className="text-2xl font-bold">Sustainability &amp; ESG</h1>
          </div>
        </header>
        <main className="container mx-auto px-4 py-12">
          <Card className="mx-auto max-w-xl border-red-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="h-5 w-5" />
                Unable to load sustainability data
              </CardTitle>
              <CardDescription>{errorMessage}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => void refetch()} data-testid="button-retry-sustainability">Retry</Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // Render guard: avoid crashes during initial async load
  if (isLoading || !climateData) {
    return (
      <div className="min-h-screen bg-[#F6F6F6]">
        <RouteBreadcrumb />
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="text-sm text-gray-500" data-testid="sustainability-loading">Loading sustainability data…</div>
        </div>
      </div>
    );
  }

  if (climateData.reportedSustainability) {
    return (
      <ReportedSustainabilityView
        report={climateData.reportedSustainability as ReportedSustainability}
      />
    );
  }

  if (climateData.provenance?.kind === "recorded-metrics") {
    return <RecordedClimateView data={climateData} companyName={companyName} />;
  }

  // Safe formatters
  const fmtMoney = (v: any) => (v == null ? '—' : formatMoney(Number(v)));
  const fmtNum = (v: any) => formatFiniteNumber(v);
  const netZeroYear = climateData?.headline?.netZeroTargetYear ?? null;
  const warmestYear = climateData?.context?.warmestYearOnRecord ?? null;
  const tempBreached = climateData?.context?.temperatureBreached?.value ?? null;
  const breach1_5Tf = climateData?.context?.probabilityOf1_5Breach?.timeframe ?? null;
  const breach1_5Lk = climateData?.context?.probabilityOf1_5Breach?.likelihood ?? null;
  const worstWarming = climateData?.context?.worstCaseWarming?.value ?? null;

  return (
    <div className="min-h-screen bg-[#F6F6F6]">
      <RouteBreadcrumb />
      <header className="bg-gradient-to-r from-green-800 to-green-600 text-white shadow-lg">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="icon" 
              className="text-white hover:bg-green-700" 
              onClick={() => window.history.back()}
              data-testid="button-back"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <Leaf className="h-8 w-8" />
                <h1 className="text-2xl font-bold" data-testid="text-page-title">Sustainability & ESG</h1>
              </div>
              <p className="text-green-100 mt-1">{companyName} Climate Change Strategy | TCFD Aligned</p>
            </div>
            <div className="text-right">
              <p className="text-green-100 text-sm">Net Zero Target</p>
              <p className="text-2xl font-bold">{netZeroYear ?? '—'}</p>
              {climateData?.headline?.sbtiValidated && <Badge className="bg-white text-green-800 mt-1">SBTi Validated</Badge>}
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <Card className="border-t-4 border-t-green-600 cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('scope12-reduction', 'scope12-001')} data-testid="card-operational-reduction">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 rounded-lg">
                  <TrendingDown className="h-6 w-6 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Scope 1&2 Net Zero Target</p>
                  <p className="text-2xl font-bold text-green-600" data-testid="text-operational-reduction">
                    -{targetReduction}%
                  </p>
                  <p className="text-xs text-gray-400">by {scope12By} from {baselineYear} baseline</p>
                  <p className="text-[9px] text-gray-300 italic mt-1">{companyName} Climate Strategy</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-blue-600 cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('financed-emissions', 'financed-001')} data-testid="card-financed-emissions">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Factory className="h-6 w-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">SDG Investments</p>
                  <p className="text-2xl font-bold text-blue-600" data-testid="text-financed-reduction">
                    {fmtMoney(sdgTotal)}
                  </p>
                  <p className="text-xs text-gray-400">thematic SDG investments</p>
                  <p className="text-[9px] text-gray-300 italic mt-1">{companyName} {strategicPlanPeriod} Strategic Plan</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-amber-500 cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('portfolio-temperature', 'temp-001')} data-testid="card-portfolio-temperature">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-100 rounded-lg">
                  <Thermometer className="h-6 w-6 text-amber-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">{companyName?.toLowerCase().includes('burns') ? 'Sustainable Backlog Target' : 'ESG Premiums Target'}</p>
                  <p className="text-2xl font-bold text-amber-600" data-testid="text-portfolio-temp">
                    {esgPremTarget}%
                  </p>
                  <p className="text-xs text-gray-400">{companyName?.toLowerCase().includes('burns') ? `of project backlog by ${esgPremBy}` : `of total premiums by ${esgPremBy}`}</p>
                  <p className="text-[9px] text-gray-300 italic mt-1">{companyName} {strategicPlanPeriod} Strategic Plan</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-t-4 border-t-purple-600 cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('transition-finance', 'finance-001')} data-testid="card-transition-finance">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Globe2 className="h-6 w-6 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-500">Net Zero Target</p>
                  <p className="text-2xl font-bold text-purple-600" data-testid="text-transition-finance">
                    {netZeroYear ?? '—'}
                  </p>
                  <p className="text-xs text-gray-400">full value chain net zero</p>
                  <p className="text-[9px] text-gray-300 italic mt-1">{companyName} Climate Strategy</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="strategy" className="space-y-6">
          <TabsList className="bg-white shadow-sm flex-wrap h-auto">
            <TabsTrigger value="insights" data-testid="tab-insights"><Sparkles className="h-3.5 w-3.5 mr-1" />AI Insights</TabsTrigger>
            <TabsTrigger value="strategy" data-testid="tab-strategy">Strategy Overview</TabsTrigger>
            <TabsTrigger value="emissions" data-testid="tab-emissions">Emissions & Targets</TabsTrigger>
            <TabsTrigger value="investment" data-testid="tab-investment">Investment Portfolio</TabsTrigger>
            <TabsTrigger value="underwriting" data-testid="tab-underwriting">Underwriting</TabsTrigger>
            <TabsTrigger value="biodiversity" data-testid="tab-biodiversity"><Trees className="h-3.5 w-3.5 mr-1" />Biodiversity</TabsTrigger>
            <TabsTrigger value="disclosure" data-testid="tab-disclosure"><FileCheck className="h-3.5 w-3.5 mr-1" />Disclosure & Risk</TabsTrigger>
            <TabsTrigger value="esg-products" data-testid="tab-esg-products">ESG Products</TabsTrigger>
            <TabsTrigger value="context" data-testid="tab-context">Climate Context</TabsTrigger>
          </TabsList>

          <TabsContent value="insights" className="space-y-4">
            <Card data-testid="card-insights-header">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-purple-600" /> AI-Generated Insights & Recommendations</CardTitle>
                <CardDescription>Interpretations of recorded sustainability metrics. Verify source labels against original disclosures before use.</CardDescription>
              </CardHeader>
            </Card>
            {(['strength','concern','recommendation'] as const).map(group => {
              const items = (climateData?.insights || []).filter((i: any) => i.type === group);
              if (!items.length) return null;
              const cfg = group === 'strength'
                ? { icon: TrendingUp, color: 'green', label: 'Strengths', bg: 'bg-green-50', border: 'border-l-green-500', text: 'text-green-800' }
                : group === 'concern'
                ? { icon: AlertTriangle, color: 'amber', label: 'Concerns from Annual Report', bg: 'bg-amber-50', border: 'border-l-amber-500', text: 'text-amber-900' }
                : { icon: Lightbulb, color: 'blue', label: 'Recommended Actions', bg: 'bg-blue-50', border: 'border-l-blue-500', text: 'text-blue-900' };
              const Icon = cfg.icon;
              return (
                <Card key={group} data-testid={`card-insights-${group}`}>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg"><Icon className={`h-5 w-5 text-${cfg.color}-600`} /> {cfg.label} <Badge variant="outline" className="ml-2">{items.length}</Badge></CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {items.map((ins: any, i: number) => (
                        <div key={i} className={`${cfg.bg} border-l-4 ${cfg.border} rounded-r p-4`} data-testid={`insight-${group}-${i}`}>
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <p className={`font-semibold ${cfg.text}`}>{ins.title}</p>
                            {ins.severity && <Badge variant={ins.severity === 'high' ? 'destructive' : 'outline'} className="text-[10px]">{ins.severity}</Badge>}
                          </div>
                          <p className="text-sm text-gray-700 mt-1">{ins.body}</p>
                          {ins.sources?.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-gray-200/60">
                              {ins.sources.filter((s: string) => s).map((s: string, j: number) => (
                                <p key={j} className="text-[10px] text-gray-500 italic">↳ {s}</p>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>

          <TabsContent value="biodiversity" className="space-y-4">
            <Card data-testid="card-biodiversity-overview">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Trees className="h-5 w-5 text-green-700" /> Biodiversity Commitments &amp; Programs</CardTitle>
                <CardDescription>Recorded biodiversity entries; source labels are shown where available and are not independently verified.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(climateData?.detail?.biodiversity || []).map((b: any, i: number) => (
                    <div key={i} className="p-4 border-l-4 border-l-green-600 bg-green-50/50 rounded-r" data-testid={`biodiv-${i}`}>
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <p className="font-semibold text-green-900 text-sm">{b.name}</p>
                        {b.value != null && <Badge className="bg-green-700 text-white text-[10px]">{b.value}{b.unit && b.unit !== 'count' ? ` ${b.unit}` : ''}</Badge>}
                      </div>
                      {b.description && <p className="text-xs text-gray-700 mt-1">{b.description}</p>}
                      {b.target != null && <p className="text-[10px] text-green-700 mt-1">Target: {b.target}{b.unit ? ` ${b.unit}` : ''} {b.targetYear ? `by ${b.targetYear}` : ''}</p>}
                      {b.source && <p className="text-[9px] text-gray-400 italic mt-2">↳ {b.source}</p>}
                    </div>
                  ))}
                  {(!climateData?.detail?.biodiversity || climateData.detail.biodiversity.length === 0) && (
                    <p className="text-sm text-gray-500 col-span-2">No biodiversity disclosures available for this entity.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="underwriting" className="space-y-4">
            <Card data-testid="card-underwriting">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5 text-blue-700" /> Underwriting Decarbonization &amp; Adaptation</CardTitle>
                <CardDescription>Insurance portfolio climate alignment — exclusion policies and adaptation product growth</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(climateData?.detail?.underwriting || []).map((u: any, i: number) => {
                    const isAdapt = u.category?.includes('Adaptation');
                    return (
                      <div key={i} className={`p-4 border-l-4 ${isAdapt ? 'border-l-emerald-500 bg-emerald-50/50' : 'border-l-rose-500 bg-rose-50/50'} rounded-r`} data-testid={`uw-${i}`}>
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <p className="font-semibold text-sm">{u.name}</p>
                          <Badge variant="outline" className="text-[9px]">{isAdapt ? 'Adaptation' : 'Decarbonization'}</Badge>
                        </div>
                        <div className="flex items-baseline gap-2 mt-1">
                          <p className="text-2xl font-bold">{fmtNum(u.value)}<span className="text-sm font-normal text-gray-500"> {u.unit}</span></p>
                          {u.target != null && <span className="text-xs text-gray-500">→ {fmtNum(u.target)} {u.unit} by {u.targetYear}</span>}
                        </div>
                        {u.progress != null && <Progress value={u.progress} className="h-2 mt-2" />}
                        {u.description && <p className="text-xs text-gray-700 mt-2">{u.description}</p>}
                        {u.source && <p className="text-[9px] text-gray-400 italic mt-2">↳ {u.source}</p>}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-investments-detail">
              <CardHeader>
                <CardTitle>Investment Portfolio Decarbonization (Detail)</CardTitle>
                <CardDescription>General Account exposure breakdown vs decarbonization commitments</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(climateData?.detail?.investments || []).map((iv: any, i: number) => {
                    const isGreen = iv.category?.includes('Green');
                    return (
                      <div key={i} className={`p-4 border-l-4 ${isGreen ? 'border-l-green-600 bg-green-50/50' : 'border-l-orange-500 bg-orange-50/50'} rounded-r`} data-testid={`inv-${i}`}>
                        <p className="font-semibold text-sm">{iv.name}</p>
                        <div className="flex items-baseline gap-2 mt-1">
                          <p className="text-2xl font-bold">{fmtNum(iv.value)}<span className="text-sm font-normal text-gray-500"> {iv.unit}</span></p>
                          {iv.target != null && <span className="text-xs text-gray-500">→ {fmtNum(iv.target)} {iv.unit} by {iv.targetYear}</span>}
                        </div>
                        {iv.progress != null && <Progress value={iv.progress} className="h-2 mt-2" />}
                        {iv.description && <p className="text-xs text-gray-700 mt-2">{iv.description}</p>}
                        {iv.source && <p className="text-[9px] text-gray-400 italic mt-2">↳ {iv.source}</p>}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="disclosure" className="space-y-4">
            <Card data-testid="card-disclosure">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><FileCheck className="h-5 w-5 text-indigo-700" /> Climate Disclosure &amp; Assurance</CardTitle>
                <CardDescription>CSRD ESRS E1, TCFD alignment, sustainability assurance level, and LTI linkage</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(climateData?.detail?.disclosure || []).map((d: any, i: number) => (
                    <div key={i} className="p-4 border-l-4 border-l-indigo-500 bg-indigo-50/50 rounded-r" data-testid={`disc-${i}`}>
                      <p className="font-semibold text-sm text-indigo-900">{d.name}</p>
                      <div className="flex items-baseline gap-2 mt-1">
                        <p className="text-xl font-bold">{d.value}<span className="text-sm font-normal text-gray-500"> {d.unit}</span></p>
                        {d.target != null && <span className="text-xs text-gray-500">target {d.target} {d.unit} by {d.targetYear}</span>}
                      </div>
                      {d.description && <p className="text-xs text-gray-700 mt-2">{d.description}</p>}
                      {d.source && <p className="text-[9px] text-gray-400 italic mt-2">↳ {d.source}</p>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-climate-risk">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-red-600" /> Climate Risk Management</CardTitle>
                <CardDescription>Supervisory stress tests, GUO review coverage, and physical-risk PML disclosure</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(climateData?.detail?.climateRisk || []).map((r: any, i: number) => (
                    <div key={i} className="p-4 border-l-4 border-l-red-500 bg-red-50/50 rounded-r" data-testid={`crisk-${i}`}>
                      <p className="font-semibold text-sm text-red-900">{r.name}</p>
                      <p className="text-2xl font-bold mt-1">{fmtNum(r.value)}<span className="text-sm font-normal text-gray-500"> {r.unit}</span></p>
                      {r.description && <p className="text-xs text-gray-700 mt-2">{r.description}</p>}
                      {r.source && <p className="text-[9px] text-gray-400 italic mt-2">↳ {r.source}</p>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-own-ops-emissions">
              <CardHeader>
                <CardTitle>Own Operations Emissions (Scope-by-Scope)</CardTitle>
                <CardDescription>Disclosed Scope 1, Scope 2 (market-based) and Scope 3 business travel — basis for NZ macrotarget 6</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(climateData?.detail?.ownOpsEmissions || []).map((e: any, i: number) => (
                    <div key={i} className="p-4 border rounded-lg" data-testid={`oo-${i}`}>
                      <p className="font-semibold text-sm">{e.name}</p>
                      <p className="text-2xl font-bold mt-1">{fmtNum(e.value)}<span className="text-sm font-normal text-gray-500"> {e.unit}</span></p>
                      {e.target != null && <p className="text-xs text-gray-500 mt-1">Target: {e.target} {e.unit} by {e.targetYear}</p>}
                      {e.description && <p className="text-xs text-gray-700 mt-2">{e.description}</p>}
                      {e.source && <p className="text-[9px] text-gray-400 italic mt-2">↳ {e.source}</p>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="strategy" className="space-y-6">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('triple-role', 'triple-role-001')} data-testid="card-triple-role">
              <CardHeader>
                <CardTitle>{companyName}'s Role in Climate Action</CardTitle>
                <CardDescription>{companyName} addresses climate change across multiple dimensions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 bg-green-50 rounded-lg text-center cursor-pointer hover:bg-green-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); handleDrillDown('role-carrier', 'carrier-001'); } }} onClick={(e) => { e.stopPropagation(); handleDrillDown('role-carrier', 'carrier-001'); }} data-testid="metric-role-carrier">
                    <Shield className="h-8 w-8 text-green-600 mx-auto mb-2" />
                    <p className="font-bold text-green-800">{companyName?.toLowerCase().includes('burns') ? 'Resilience Engineer' : 'Risk Carrier'}</p>
                    <p className="text-sm text-green-700 mt-1">{companyName?.toLowerCase().includes('burns') ? 'Designing climate-resilient infrastructure across power, water, transmission and federal facility programs' : 'Underwriting climate-resilient insurance products and managing physical risk exposure across the portfolio'}</p>
                  </div>
                  <div className="p-4 bg-blue-50 rounded-lg text-center cursor-pointer hover:bg-blue-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); handleDrillDown('role-manager', 'manager-001'); } }} onClick={(e) => { e.stopPropagation(); handleDrillDown('role-manager', 'manager-001'); }} data-testid="metric-role-manager">
                    <Target className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                    <p className="font-bold text-blue-800">{companyName?.toLowerCase().includes('burns') ? 'Decarbonization Advisor' : 'Risk Manager'}</p>
                    <p className="text-sm text-blue-700 mt-1">{companyName?.toLowerCase().includes('burns') ? 'Helping clients reduce emissions through electrification, hydrogen, BESS, microgrids and carbon-capture solutions' : 'Helping clients reduce climate exposure through prevention, telematics, and eco-driving solutions'}</p>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-lg text-center cursor-pointer hover:bg-purple-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); handleDrillDown('role-investor', 'investor-001'); } }} onClick={(e) => { e.stopPropagation(); handleDrillDown('role-investor', 'investor-001'); }} data-testid="metric-role-investor">
                    <Briefcase className="h-8 w-8 text-purple-600 mx-auto mb-2" />
                    <p className="font-bold text-purple-800">{companyName?.toLowerCase().includes('burns') ? 'Employee-Owner Steward' : 'Institutional Investor'}</p>
                    <p className="text-sm text-purple-700 mt-1">{companyName?.toLowerCase().includes('burns') ? `Deploying ${fmtMoney(sdgTotal)} in sustainable infrastructure backlog${netZeroYear ? ` and aligning the ESOP portfolio to Net Zero by ${netZeroYear}` : ''}` : `Deploying ${fmtMoney(sdgTotal)} in SDG thematic investments${netZeroYear ? ` and aligning portfolio to Net Zero by ${netZeroYear}` : ''}`}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 bg-green-50 rounded-lg text-center cursor-pointer hover:bg-green-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('commitment-scope12', 'scope12-target'); } }} onClick={() => handleDrillDown('commitment-scope12', 'scope12-target')} data-testid="metric-scope12-target">
                <p className="text-2xl font-bold text-green-700">-{targetReduction}%</p>
                <p className="text-sm text-green-600">Scope 1&2 Net Zero by {scope12By}</p>
                <p className="text-[9px] text-green-400 italic mt-1">{companyName} Climate Strategy</p>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg text-center cursor-pointer hover:bg-blue-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('commitment-netzero', 'netzero-2050'); } }} onClick={() => handleDrillDown('commitment-netzero', 'netzero-2050')} data-testid="metric-netzero-target">
                <p className="text-2xl font-bold text-blue-700">{netZeroYear ?? '—'}</p>
                <p className="text-sm text-blue-600">Net Zero Target Year</p>
                <p className="text-[9px] text-blue-400 italic mt-1">{companyName} Climate Strategy</p>
              </div>
              <div className="p-4 bg-amber-50 rounded-lg text-center cursor-pointer hover:bg-amber-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('commitment-esg', 'esg-premiums'); } }} onClick={() => handleDrillDown('commitment-esg', 'esg-premiums')} data-testid="metric-esg-premiums">
                <p className="text-2xl font-bold text-amber-700">{esgPremTarget}%</p>
                <p className="text-sm text-amber-600">{companyName?.toLowerCase().includes('burns') ? 'Sustainable Backlog Target' : 'ESG Premiums Target'}</p>
                <p className="text-[9px] text-amber-400 italic mt-1">{companyName} {strategicPlanPeriod} Strategic Plan</p>
              </div>
              <div className="p-4 bg-purple-50 rounded-lg text-center cursor-pointer hover:bg-purple-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('commitment-sdg', 'sdg-invest'); } }} onClick={() => handleDrillDown('commitment-sdg', 'sdg-invest')} data-testid="metric-sdg-investments">
                <p className="text-2xl font-bold text-purple-700">{fmtMoney(sdgTotal)}</p>
                <p className="text-sm text-purple-600">SDG Investments</p>
                <p className="text-[9px] text-purple-400 italic mt-1">{companyName} {strategicPlanPeriod} Strategic Plan</p>
              </div>
            </div>

            {divisionOkrs.length > 0 && (
              <Card data-testid="card-climate-okrs">
                <CardHeader>
                  <CardTitle>Climate Division OKRs</CardTitle>
                  <CardDescription>Key objectives from the Climate & Sustainability division</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {divisionOkrs.map((okr, i) => {
                      let keyResults: { result: string; progress: number; target: number; unit: string }[] = [];
                      try {
                        keyResults = JSON.parse(okr.keyResults || '[]').map((kr: any) => ({
                          result: kr.result || kr.description || kr.name || '',
                          progress: kr.progress || 0,
                          target: kr.target || 100,
                          unit: kr.unit || '%'
                        }));
                      } catch {}
                      return (
                        <div key={okr.id || i} className="p-4 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('climate-okr', okr.id); } }} onClick={() => handleDrillDown('climate-okr', okr.id)} data-testid={`card-okr-${i}`}>
                          <div className="flex justify-between items-start mb-2">
                            <p className="font-semibold">{okr.objective}</p>
                            {okr.owner && <Badge variant="outline">{okr.owner}</Badge>}
                          </div>
                          {keyResults.length > 0 && (
                            <div className="space-y-2 mt-2">
                              {keyResults.map((kr, j) => (
                                <div key={j}>
                                  <div className="flex justify-between text-sm">
                                    <span className="text-gray-600">{kr.result}</span>
                                    <span className="font-medium">{kr.progress}{kr.unit} / {kr.target}{kr.unit}</span>
                                  </div>
                                  <Progress value={(kr.progress / kr.target) * 100} className="h-2 mt-1" />
                                </div>
                              ))}
                            </div>
                          )}
                          {okr.dueDate && <p className="text-xs text-gray-400 mt-2">Due: {okr.dueDate}</p>}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {divisionRisks.length > 0 && (
              <Card data-testid="card-climate-risks">
                <CardHeader>
                  <CardTitle>Climate Risk Register</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {divisionRisks.map((risk, i) => (
                      <div key={risk.id || i} className="p-4 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('climate-risk', risk.id); } }} onClick={() => handleDrillDown('climate-risk', risk.id)} data-testid={`card-risk-${i}`}>
                        <div className="flex items-center gap-2 mb-2">
                          <Badge variant={risk.level === 'high' ? 'destructive' : risk.level === 'medium' ? 'secondary' : 'outline'}>
                            {risk.level}
                          </Badge>
                          <span className="font-medium">{risk.type}</span>
                        </div>
                        <p className="text-sm text-gray-600">{risk.description}</p>
                        {risk.mitigation && <p className="text-sm text-green-600 mt-2">Mitigation: {risk.mitigation}</p>}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="emissions" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('emissions-trajectory', 'emissions-chart-001')} data-testid="card-emissions-trajectory">
                <CardHeader>
                  <CardTitle>Scope 1&2 Emissions Reduction Trajectory</CardTitle>
                  <CardDescription>Indexed to {baselineYear} baseline (100) — Target: -{targetReduction}% by {scope12By} (net zero)</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={emissionsTrajectory}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="year" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Area type="monotone" dataKey="emissions" stroke="var(--color-brand-accent)" fill="#C50B3020" name="Illustrative linear interpolation — not actual emissions" />
                      <Area type="monotone" dataKey="target" stroke="#10b981" fill="#10b98120" name="Illustrative target pathway — not SBTi validation" strokeDasharray="5 5" />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('carbon-footprint', 'footprint-chart-001')} data-testid="card-carbon-footprint">
                <CardHeader>
                  <CardTitle>Operational Carbon Footprint Breakdown</CardTitle>
                  <CardDescription>{totalFootprint != null ? `Total: ${fmtNum(totalFootprint)} tCO2e` : 'Disclosed Scope 1/2/3 lines (DB-sourced)'}</CardDescription>
                </CardHeader>
                <CardContent>
                  {operationalBreakdown.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie
                            data={operationalBreakdown}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={100}
                            paddingAngle={2}
                            dataKey="value"
                            label={({ name, percent }) => `${String(name).split(" ")[0]} ${formatFinitePercent(percent * 100, 0)}`}
                          >
                            {operationalBreakdown.map((entry: any, index: number) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value: number, _n: any, p: any) => [`${fmtNum(value)} ${p?.payload?.unit || 'tCO2e'}`, "Emissions"]} />
                        </PieChart>
                      </ResponsiveContainer>
                      {climateData?.operational?.largestContributor && (
                        <p className="text-sm text-gray-500 text-center mt-2">Largest contributor: {climateData.operational.largestContributor}</p>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-gray-500 text-center py-12">No emissions breakdown disclosed for this entity.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {(scope12Progress != null && targetReduction != null) && (
              <Card data-testid="card-current-progress">
                <CardHeader>
                  <CardTitle>Current Reduction Progress</CardTitle>
                  <CardDescription>{scope12Progress}% achieved toward {targetReduction}% target{baselineYear ? ` (${baselineYear} baseline)` : ''}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between mb-2">
                        <span className="font-medium">Scope 1&2 Reduction</span>
                        <span className="font-bold text-green-600">{scope12Progress}% / {targetReduction}%</span>
                      </div>
                      <Progress value={Math.min(100, (scope12Progress / targetReduction) * 100)} className="h-4" />
                      <p className="text-xs text-gray-400 mt-1">{Math.round((scope12Progress / targetReduction) * 100)}% of {scope12By || ''} net zero target achieved</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {divisionKpis.length > 0 && (
              <Card data-testid="card-climate-kpis">
                <CardHeader>
                  <CardTitle>Climate Division KPIs</CardTitle>
                  <CardDescription>Key performance indicators from division data</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {divisionKpis.map((kpi, i) => (
                      <div key={kpi.id || i} className="p-4 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('climate-kpi', kpi.id); } }} onClick={() => handleDrillDown('climate-kpi', kpi.id)} data-testid={`card-kpi-${i}`}>
                        <p className="text-sm text-gray-500">{kpi.name}</p>
                        <div className="flex items-baseline gap-2 mt-1">
                          <p className="text-2xl font-bold">{formatReportedMetricValue(kpi.value2024, kpi.unit)}</p>
                          {kpi.unit && <span className="text-sm text-gray-400">{kpi.unit}</span>}
                        </div>
                        {kpi.target2025 && (
                          <p className="text-xs text-gray-400 mt-1">Target 2025: {formatReportedMetricValue(kpi.target2025, kpi.unit)}</p>
                        )}
                        <div className="flex items-center gap-2 mt-2">
                          {kpi.status && (
                            <Badge variant={kpi.status === 'on-track' ? 'default' : kpi.status === 'at-risk' ? 'secondary' : 'destructive'} className={kpi.status === 'on-track' ? 'bg-green-600' : ''}>
                              {kpi.status}
                            </Badge>
                          )}
                          {kpi.trend && (
                            <span className={`text-xs ${kpi.trend === 'up' ? 'text-green-600' : kpi.trend === 'down' ? 'text-red-600' : 'text-gray-400'}`}>
                              {kpi.trend === 'up' ? '↑' : kpi.trend === 'down' ? '↓' : '→'} {kpi.trend}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="investment" className="space-y-6">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('nzaoa-commitments', 'nzaoa-001')} data-testid="card-nzaoa-commitments">
              <CardHeader>
                <CardTitle>NZAOA Commitments</CardTitle>
                <CardDescription>Net-Zero Asset Owner Alliance — Investment Portfolio Decarbonization</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 bg-green-50 rounded-lg text-center cursor-pointer hover:bg-green-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('nzaoa-equity', 'equity-001'); }} data-testid="metric-nzaoa-equity">
                    <p className="text-2xl font-bold text-green-700">{nzaoaTarget != null ? `${nzaoaTarget}%` : '—'}</p>
                    <p className="text-sm text-green-600">Carbon Intensity Reduction Target</p>
                    <p className="text-xs text-gray-500 mt-1">Progress to date: {nzaoaProgress != null ? `${nzaoaProgress}%` : '—'}</p>
                  </div>
                  <div className="p-4 bg-blue-50 rounded-lg text-center cursor-pointer hover:bg-blue-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('nzaoa-engagement', 'engagement-001'); }} data-testid="metric-nzaoa-engagement">
                    <p className="text-2xl font-bold text-blue-700">{climateData?.detail?.investments?.find((i: any) => /Engagement/i.test(i.name))?.value ?? '—'}</p>
                    <p className="text-sm text-blue-600">Engaged Investee Companies</p>
                    <p className="text-xs text-gray-500 mt-1">{climateData?.detail?.investments?.find((i: any) => /Engagement/i.test(i.name))?.note || 'Active engagement track (DB-sourced)'}</p>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-lg text-center cursor-pointer hover:bg-purple-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('nzaoa-temperature', 'temp-align-001'); }} data-testid="metric-nzaoa-temperature">
                    <p className="text-2xl font-bold text-purple-700">{portfolioTempTarget != null ? `${portfolioTempTarget}°C` : '—'}</p>
                    <p className="text-sm text-purple-600">Portfolio Alignment Goal</p>
                    <p className="text-xs text-gray-500 mt-1">Current portfolio: {portfolioTemp != null ? `${portfolioTemp}°C` : '—'}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('sdg-investments', 'sdg-chart-001')} data-testid="card-sdg-investments">
              <CardHeader>
                <CardTitle>Investment Portfolio — Climate Exposure</CardTitle>
                <CardDescription>{sdgTotal != null ? `${formatMoney(Number(sdgTotal) || 0)} deployed across sustainable / climate-aligned themes` : 'DB-sourced portfolio exposure (Coal, Oil & Gas, Green, Decarbonization)'}</CardDescription>
              </CardHeader>
              <CardContent>
                {investmentPortfolioData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={investmentPortfolioData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" tickFormatter={(v) => `${v}`} />
                      <YAxis type="category" dataKey="sector" width={180} />
                      <Tooltip formatter={(value: number, _n: any, p: any) => [`${value} ${p?.payload?.unit || ''}`, "Exposure"]} />
                      <Bar dataKey="allocation" radius={[0, 4, 4, 0]}>
                        {investmentPortfolioData.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-sm text-gray-500 text-center py-12">No investment-portfolio exposure data disclosed.</p>
                )}
              </CardContent>
            </Card>

            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('portfolio-temperature-target', 'temp-target-001')} data-testid="card-portfolio-temp-target">
              <CardHeader>
                <CardTitle>Portfolio Temperature Alignment</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="text-center py-4">
                    <div className="text-2xl font-bold text-amber-600">{portfolioTemp != null ? `${portfolioTemp}°C` : '—'}</div>
                    <p className="text-gray-500 mt-2">Current implied temperature</p>
                    <Badge variant="secondary" className="mt-2">
                      Paris target: {portfolioTempTarget != null ? `${portfolioTempTarget}°C` : '—'}
                    </Badge>
                  </div>
                  <div className="space-y-3">
                    {(climateData?.detail?.investments || []).filter((iv: any) => iv?.note).slice(0, 3).map((iv: any, i: number) => {
                      const palette = [
                        { bg: 'bg-green-50', titleColor: 'text-green-800', textColor: 'text-green-700' },
                        { bg: 'bg-blue-50', titleColor: 'text-blue-800', textColor: 'text-blue-700' },
                        { bg: 'bg-purple-50', titleColor: 'text-purple-800', textColor: 'text-purple-700' }
                      ][i];
                      return (
                        <div key={i} className={`p-3 ${palette.bg} rounded-lg`}>
                          <p className={`text-sm font-medium ${palette.titleColor}`}>{iv.name}</p>
                          <p className={`text-xs ${palette.textColor}`}>{iv.note}{iv.value != null ? ` — ${iv.value}${iv.unit || ''}` : ''}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="esg-products" className="space-y-6">
            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('esg-premiums', 'esg-prem-001')} data-testid="card-esg-premiums-progress">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-green-600" />
                  ESG Insurance Products Progress
                </CardTitle>
                <CardDescription>Target: {esgPremTarget}% of total premiums from ESG-aligned products</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    {insuranceProgressMetrics.map((item, i) => (
                      <div key={i} className="p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('insurance-progress', `progress-${item.category.toLowerCase().replace(/\s+/g, '-')}`); }} data-testid={`metric-insurance-${i}`}>
                        <div className="flex justify-between mb-2">
                          <span className="font-medium">{item.category}</span>
                          <span className="text-green-600 font-bold">{item.current}%</span>
                        </div>
                        <Progress value={(item.current / item.target) * 100} className="h-3" />
                        <p className="text-xs text-gray-400 mt-1">Target: {item.target}%</p>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-4">
                    {(climateData?.detail?.underwriting || []).filter((u: any) => u && u.name).slice(0, 3).map((u: any, i: number) => {
                      const palette = [
                        { bg: 'bg-green-50', border: 'border-green-200', hover: 'hover:bg-green-100', titleColor: 'text-green-800', textColor: 'text-green-700', badge: 'bg-green-600' },
                        { bg: 'bg-blue-50', border: 'border-blue-200', hover: 'hover:bg-blue-100', titleColor: 'text-blue-800', textColor: 'text-blue-700', badge: 'bg-blue-600' },
                        { bg: 'bg-amber-50', border: 'border-amber-200', hover: 'hover:bg-amber-100', titleColor: 'text-amber-800', textColor: 'text-amber-700', badge: 'bg-amber-600' }
                      ][i];
                      return (
                        <div key={i} className={`p-4 ${palette.bg} border ${palette.border} rounded-lg cursor-pointer ${palette.hover} transition-colors`} onClick={(e) => { e.stopPropagation(); handleDrillDown('underwriting-program', `uw-${i}`); }} data-testid={`metric-underwriting-${i}`}>
                          <h4 className={`font-semibold ${palette.titleColor}`}>{u.name}</h4>
                          {u.value != null && <p className={`text-2xl font-bold ${palette.titleColor} mt-1`}>{u.value}{u.unit || ''}</p>}
                          {u.note && <p className={`text-sm ${palette.textColor} mt-1`}>{u.note}</p>}
                          {u.source && <p className="text-xs text-gray-500 mt-2 italic">{u.source}</p>}
                        </div>
                      );
                    })}
                    {(!climateData?.detail?.underwriting || climateData.detail.underwriting.length === 0) && (
                      <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-500" data-testid="esg-products-empty">No ESG product details disclosed for this entity yet.</div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('exclusion-policy', 'exclusion-001')} data-testid="card-exclusion-policy">
              <CardHeader>
                <CardTitle>Exclusion & Restriction Policies</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 border border-red-200 bg-red-50 rounded-lg text-center" data-testid="metric-coal-exclusion">
                    <p className="font-bold text-red-800">Coal & Mining</p>
                    <p className="text-sm text-red-700 mt-1">No underwriting or investment in thermal coal extraction or coal-fired power generation</p>
                    <Badge variant="destructive" className="mt-2">Excluded</Badge>
                  </div>
                  <div className="p-4 border border-orange-200 bg-orange-50 rounded-lg text-center" data-testid="metric-oil-restriction">
                    <p className="font-bold text-orange-800">Unconventional Oil & Gas</p>
                    <p className="text-sm text-orange-700 mt-1">Restrictions on oil sands, Arctic drilling, and ultra-deep offshore projects</p>
                    <Badge variant="secondary" className="mt-2">Restricted</Badge>
                  </div>
                  <div className="p-4 border border-green-200 bg-green-50 rounded-lg text-center" data-testid="metric-transition-support">
                    <p className="font-bold text-green-800">Transition Support</p>
                    <p className="text-sm text-green-700 mt-1">Active support for clients transitioning to low-carbon business models</p>
                    <Badge className="mt-2 bg-green-600">Active</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="context" className="space-y-6">
            <Card className="border-l-4 border-l-red-500 cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('climate-reality', 'reality-2024')} data-testid="card-climate-reality">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-red-500" />
                  Climate Reality 2024
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 bg-red-50 rounded-lg text-center cursor-pointer hover:bg-red-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('warmest-year', 'warmest-2024'); }} data-testid="metric-warmest-year">
                    <p className="text-2xl font-bold text-red-600">{warmestYear ?? '—'}</p>
                    <p className="text-sm text-red-700">Warmest Year on Record</p>
                    <p className="text-xs text-gray-500 mt-1">Since records began in 1850</p>
                  </div>
                  <div className="p-4 bg-amber-50 rounded-lg text-center cursor-pointer hover:bg-amber-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('temperature-breach', 'temp-breach-001'); }} data-testid="metric-temperature-breach">
                    <p className="text-2xl font-bold text-amber-600">{tempBreached != null ? `${tempBreached}°C` : '—'}</p>
                    <p className="text-sm text-amber-700">Temperature Breached</p>
                    <p className="text-xs text-gray-500 mt-1">First calendar year above threshold</p>
                  </div>
                  <div className="p-4 bg-orange-50 rounded-lg text-center cursor-pointer hover:bg-orange-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('permanent-breach', 'breach-probability'); }} data-testid="metric-permanent-breach">
                    <p className="text-2xl font-bold text-orange-600">{breach1_5Tf || '—'}</p>
                    <p className="text-sm text-orange-700">Permanent 1.5°C Breach</p>
                    <p className="text-xs text-gray-500 mt-1">{breach1_5Lk || ''}</p>
                  </div>
                  <div className="p-4 bg-red-100 rounded-lg text-center cursor-pointer hover:bg-red-200 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('worst-case', 'worst-warming'); }} data-testid="metric-worst-case">
                    <p className="text-2xl font-bold text-red-700">{worstWarming != null ? `${worstWarming}°C` : '—'}</p>
                    <p className="text-sm text-red-800">Worst Case Warming</p>
                    <p className="text-xs text-gray-500 mt-1">On current trajectory</p>
                  </div>
                </div>

                <div className="mt-6 p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('company-response', 'response-001'); }} data-testid="metric-company-response">
                  <h4 className="font-semibold mb-2">{companyName} Response</h4>
                  <p className="text-sm text-gray-700">
                    {isDefault
                      ? "\"As Italy's leading insurer, climate risk is central to our business model. Rising temperatures, extreme weather events, and transition risks directly impact our underwriting, claims, and investment portfolios. We are committed to building climate resilience across our operations, products, and investments — supporting our clients and communities in the transition to a low-carbon economy.\""
                      : `\"As a leading insurer, climate risk is central to ${companyName}'s business model. We are committed to building climate resilience across our operations, products, and investments — supporting our clients and communities in the transition to a low-carbon economy.\"`}
                  </p>
                  {isDefault && <p className="text-sm text-gray-500 mt-2">— Group CEO</p>}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="mt-4 text-center">
          <p className="text-xs text-gray-400">Source: {companyName} Climate Change Strategy</p>
        </div>

        <DrillDownDrawer
          isOpen={!!selectedEntity}
          onClose={() => setSelectedEntity(null)}
          entityType={selectedEntity?.type || 'entity'}
          entityId={selectedEntity?.id || ''}
        />
      </main>
    </div>
  );
}
