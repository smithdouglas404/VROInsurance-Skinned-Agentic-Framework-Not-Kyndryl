import { useState, useEffect } from 'react';
import { Link, useLocation } from "wouter";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { usePageContext } from "@/contexts/PageContext";
import { ArrowLeft, Leaf, TrendingDown, Target, AlertTriangle, Thermometer, Factory, Home, Building2, Globe2, Shield, Briefcase, Car } from "lucide-react";
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCompanyOverview, useClimateData } from "@/hooks/useCompanyData";
import { useCompanyConfig } from "@/lib/company-config-context";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell, Legend, LineChart, Line, RadialBarChart, RadialBar } from "recharts";

export default function SustainabilityPage() {
  const [, navigate] = useLocation();
  const { setPageContext } = usePageContext();
  const { data: _companyOverview } = useCompanyOverview();
  const { companyName, strategicPlanPeriod, currencySymbol, isDefault } = useCompanyConfig();
  const defaultClimate: any = {
    currencySymbol: currencySymbol,
    headline: { operationalFootprintReduction: { value: 0, baseYear: 2019 }, financedEmissionsReduction: { value: 0, baseYear: 2019 }, transitionFinance: { value: 0 }, netZeroTargetYear: 2050, sdgInvestments: { value: 0, current: 0 }, esgPremiumsTarget: { value: 0 }, scope12Target: { value: 0, by: 2030 } },
    targets: { portfolioTemperature: { current: 0, target: 1.5 }, esgPremiums: { target: 0, current: 0, by: 2027 }, sdgInvestments: { target: 0, current: 0, by: 2027 }, carbonIntensityReduction: { target: 0, progress: 0, by: 2030 }, nzaoaCarbonIntensity: { target: 0, progress: 0, by: 2030 } },
    operational: { totalFootprint2024: { value: 0 }, largestContributor: '', scope1And2Reduction: { value: 0, vsYear: 2019 } },
    context: { warmestYearOnRecord: 2024, temperatureBreached: { value: 0 }, probabilityOf1_5Breach: { timeframe: '', likelihood: '' }, worstCaseWarming: { value: 0 } }
  };
  const { data: climateData = defaultClimate } = useClimateData();
  const cs = climateData?.currencySymbol || currencySymbol;
  const sdgTotal = climateData?.headline?.sdgInvestments?.value || 0;
  const sdgCurrent = climateData?.headline?.sdgInvestments?.current || 0;
  const scope12Target = climateData?.headline?.scope12Target?.value || 0;
  const scope12By = climateData?.headline?.scope12Target?.by || 2030;
  const esgPremTarget = climateData?.headline?.esgPremiumsTarget?.value || 0;
  const esgPremBy = climateData?.targets?.esgPremiums?.by || 2027;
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

  const scope12Progress = climateData?.operational?.scope1And2Reduction?.value || 0;
  const baselineYear = climateData?.headline?.operationalFootprintReduction?.baseYear || 2019;
  const targetReduction = scope12Target || 46.2;
  const yearsElapsed = 2024 - baselineYear;
  const yearsTotal = scope12By - baselineYear;
  const annualRate = yearsTotal > 0 ? targetReduction / yearsTotal : 0;

  const emissionsTrajectory = [
    { year: String(baselineYear), emissions: 100, target: 100 },
    ...Array.from({ length: Math.min(yearsElapsed, 5) }, (_, i) => {
      const yr = baselineYear + i + 1;
      const prog = 100 - (scope12Progress * (i + 1) / yearsElapsed);
      const tgt = 100 - annualRate * (i + 1);
      return { year: String(yr), emissions: Math.round(prog), target: Math.round(tgt) };
    }),
    { year: String(scope12By), emissions: null, target: Math.round(100 - targetReduction) },
    { year: "2050", emissions: null, target: 0 }
  ];

  const totalFootprint = climateData?.operational?.totalFootprint2024?.value || 31000;
  const operationalBreakdown = [
    { name: "Buildings & Offices", value: Math.round(totalFootprint * 0.40), color: "var(--color-brand-accent)" },
    { name: "Corporate Fleet", value: Math.round(totalFootprint * 0.28), color: "var(--color-brand-primary)" },
    { name: "Business Travel", value: Math.round(totalFootprint * 0.14), color: "var(--color-semantic-warning-amber)" },
    { name: "Data Centers", value: Math.round(totalFootprint * 0.12), color: "#6366f1" },
    { name: "Other Operations", value: Math.round(totalFootprint * 0.06), color: "var(--color-neutral-grey500)" }
  ];

  const portfolioTemp = climateData?.targets?.portfolioTemperature?.current || 2.1;
  const temperatureData = [
    { name: "Current Portfolio", value: portfolioTemp, fill: "var(--color-semantic-warning-amber)" },
    { name: "Paris Target", value: climateData?.targets?.portfolioTemperature?.target || 1.5, fill: "#10b981" }
  ];

  const esgPremCurrent = climateData?.targets?.esgPremiums?.current || 0;
  const nzaoaProgress = climateData?.targets?.nzaoaCarbonIntensity?.progress || 0;
  const nzaoaTarget = climateData?.targets?.nzaoaCarbonIntensity?.target || 50;
  const sdgDeployPct = sdgTotal > 0 ? Math.round((sdgCurrent / sdgTotal) * 100) : 0;
  const insuranceProgressMetrics = [
    { category: `Scope 1&2 Net Zero by ${scope12By}`, current: scope12Progress, target: targetReduction },
    { category: `Scope 3 Net Zero by ${scope12By}`, current: climateData?.targets?.carbonIntensityReduction?.progress || 0, target: climateData?.targets?.carbonIntensityReduction?.target || 50 },
    { category: "ESG Premiums Penetration", current: esgPremCurrent, target: esgPremTarget },
    { category: "NZAOA Portfolio Alignment", current: nzaoaProgress, target: nzaoaTarget },
    { category: "SDG Investment Deployment", current: sdgDeployPct, target: 100 }
  ];

  const sdgScale = sdgTotal > 0 ? sdgTotal / 1800 : 1;
  const investmentPortfolioData = [
    { sector: "Green Bonds", allocation: Math.round(620 * sdgScale), color: "#10b981" },
    { sector: "SDG Thematic", allocation: Math.round(480 * sdgScale), color: "#3b82f6" },
    { sector: "Renewable Energy", allocation: Math.round(380 * sdgScale), color: "var(--color-semantic-warning-amber)" },
    { sector: "Social Housing", allocation: Math.round(200 * sdgScale), color: "#8b5cf6" },
    { sector: "Circular Economy", allocation: Math.round(120 * sdgScale), color: "#ec4899" }
  ];

  const divisionKpis: any[] = [];
  const divisionOkrs: any[] = [];
  const divisionRisks: any[] = [];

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
              <p className="text-2xl font-bold">{climateData.headline.netZeroTargetYear}</p>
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
                    {cs}{sdgTotal.toLocaleString()}M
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
                    {climateData.headline.netZeroTargetYear}
                  </p>
                  <p className="text-xs text-gray-400">full value chain net zero</p>
                  <p className="text-[9px] text-gray-300 italic mt-1">{companyName} Climate Strategy</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="strategy" className="space-y-6">
          <TabsList className="bg-white shadow-sm">
            <TabsTrigger value="strategy" data-testid="tab-strategy">Strategy Overview</TabsTrigger>
            <TabsTrigger value="emissions" data-testid="tab-emissions">Emissions & Targets</TabsTrigger>
            <TabsTrigger value="investment" data-testid="tab-investment">Investment Portfolio</TabsTrigger>
            <TabsTrigger value="esg-products" data-testid="tab-esg-products">ESG Products</TabsTrigger>
            <TabsTrigger value="context" data-testid="tab-context">Climate Context</TabsTrigger>
          </TabsList>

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
                    <p className="text-sm text-purple-700 mt-1">{companyName?.toLowerCase().includes('burns') ? `Deploying ${cs}${sdgTotal.toLocaleString()}M in sustainable infrastructure backlog and aligning the ESOP portfolio to Net Zero by ${climateData.headline.netZeroTargetYear}` : `Deploying ${cs}${sdgTotal.toLocaleString()}M in SDG thematic investments and aligning portfolio to Net Zero by ${climateData.headline.netZeroTargetYear}`}</p>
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
                <p className="text-2xl font-bold text-blue-700">{climateData.headline.netZeroTargetYear}</p>
                <p className="text-sm text-blue-600">Net Zero Target Year</p>
                <p className="text-[9px] text-blue-400 italic mt-1">{companyName} Climate Strategy</p>
              </div>
              <div className="p-4 bg-amber-50 rounded-lg text-center cursor-pointer hover:bg-amber-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('commitment-esg', 'esg-premiums'); } }} onClick={() => handleDrillDown('commitment-esg', 'esg-premiums')} data-testid="metric-esg-premiums">
                <p className="text-2xl font-bold text-amber-700">{esgPremTarget}%</p>
                <p className="text-sm text-amber-600">{companyName?.toLowerCase().includes('burns') ? 'Sustainable Backlog Target' : 'ESG Premiums Target'}</p>
                <p className="text-[9px] text-amber-400 italic mt-1">{companyName} {strategicPlanPeriod} Strategic Plan</p>
              </div>
              <div className="p-4 bg-purple-50 rounded-lg text-center cursor-pointer hover:bg-purple-100 transition-colors" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleDrillDown('commitment-sdg', 'sdg-invest'); } }} onClick={() => handleDrillDown('commitment-sdg', 'sdg-invest')} data-testid="metric-sdg-investments">
                <p className="text-2xl font-bold text-purple-700">{cs}{sdgTotal.toLocaleString()}M</p>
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
                      <Area type="monotone" dataKey="emissions" stroke="var(--color-brand-accent)" fill="#C50B3020" name="Actual Emissions" />
                      <Area type="monotone" dataKey="target" stroke="#10b981" fill="#10b98120" name="SBTi Target Pathway" strokeDasharray="5 5" />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('carbon-footprint', 'footprint-chart-001')} data-testid="card-carbon-footprint">
                <CardHeader>
                  <CardTitle>Operational Carbon Footprint Breakdown</CardTitle>
                  <CardDescription>Total: {climateData.operational.totalFootprint2024.value.toLocaleString()} tCO2e</CardDescription>
                </CardHeader>
                <CardContent>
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
                        label={({ name, percent }) => `${name.split(" ")[0]} ${(percent * 100).toFixed(0)}%`}
                      >
                        {operationalBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => [`${value.toLocaleString()} tCO2e`, "Emissions"]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <p className="text-sm text-gray-500 text-center mt-2">
                    Largest contributor: Buildings & Offices
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card data-testid="card-current-progress">
              <CardHeader>
                <CardTitle>Current Reduction Progress</CardTitle>
                <CardDescription>42% achieved toward 63% target (2019 baseline)</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="font-medium">Scope 1&2 Reduction</span>
                      <span className="font-bold text-green-600">42% / 63%</span>
                    </div>
                    <Progress value={(42 / 63) * 100} className="h-4" />
                    <p className="text-xs text-gray-400 mt-1">67% of 2030 net zero target achieved</p>
                  </div>
                </div>
              </CardContent>
            </Card>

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
                          <p className="text-2xl font-bold">{kpi.value2024 || '—'}</p>
                          {kpi.unit && <span className="text-sm text-gray-400">{kpi.unit}</span>}
                        </div>
                        {kpi.target2025 && (
                          <p className="text-xs text-gray-400 mt-1">Target 2025: {kpi.target2025}{kpi.unit ? ` ${kpi.unit}` : ''}</p>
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
                    <p className="text-2xl font-bold text-green-700">50%</p>
                    <p className="text-sm text-green-600">Carbon Intensity Reduction</p>
                    <p className="text-xs text-gray-500 mt-1">Listed equities & corporate bonds by 2030</p>
                  </div>
                  <div className="p-4 bg-blue-50 rounded-lg text-center cursor-pointer hover:bg-blue-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('nzaoa-engagement', 'engagement-001'); }} data-testid="metric-nzaoa-engagement">
                    <p className="text-2xl font-bold text-blue-700">Top 20</p>
                    <p className="text-sm text-blue-600">Company Engagement</p>
                    <p className="text-xs text-gray-500 mt-1">Direct engagement with highest emitters</p>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-lg text-center cursor-pointer hover:bg-purple-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('nzaoa-temperature', 'temp-align-001'); }} data-testid="metric-nzaoa-temperature">
                    <p className="text-2xl font-bold text-purple-700">1.5°C</p>
                    <p className="text-sm text-purple-600">Portfolio Alignment Goal</p>
                    <p className="text-xs text-gray-500 mt-1">Paris Agreement aligned trajectory</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('sdg-investments', 'sdg-chart-001')} data-testid="card-sdg-investments">
              <CardHeader>
                <CardTitle>SDG Thematic Investment Allocation</CardTitle>
                <CardDescription>{cs}{sdgTotal.toLocaleString()}M deployed across sustainable development goals</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={investmentPortfolioData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" tickFormatter={(v) => `${cs}${v}M`} />
                    <YAxis type="category" dataKey="sector" width={120} />
                    <Tooltip formatter={(value: number) => [`${cs}${value}M`, "Allocation"]} />
                    <Bar dataKey="allocation" radius={[0, 4, 4, 0]}>
                      {investmentPortfolioData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="cursor-pointer hover:shadow-lg transition-shadow" onClick={() => handleDrillDown('portfolio-temperature-target', 'temp-target-001')} data-testid="card-portfolio-temp-target">
              <CardHeader>
                <CardTitle>Portfolio Temperature Alignment</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="text-center py-4">
                    <div className="text-2xl font-bold text-amber-600">{climateData.targets.portfolioTemperature.current}°C</div>
                    <p className="text-gray-500 mt-2">Current implied temperature</p>
                    <Badge variant="secondary" className="mt-2">
                      Paris target: {climateData.targets.portfolioTemperature.target}°C
                    </Badge>
                  </div>
                  <div className="space-y-3">
                    <div className="p-3 bg-green-50 rounded-lg">
                      <p className="text-sm font-medium text-green-800">Coal & Mining Exclusion</p>
                      <p className="text-xs text-green-700">No new investments in coal, oil sands, or Arctic drilling</p>
                    </div>
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <p className="text-sm font-medium text-blue-800">Engagement Strategy</p>
                      <p className="text-xs text-blue-700">Active stewardship with top 20 carbon-intensive holdings</p>
                    </div>
                    <div className="p-3 bg-purple-50 rounded-lg">
                      <p className="text-sm font-medium text-purple-800">NZAOA Member</p>
                      <p className="text-xs text-purple-700">Committed to net-zero investment portfolio by 2050</p>
                    </div>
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
                    <div className="p-4 bg-green-50 border border-green-200 rounded-lg cursor-pointer hover:bg-green-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('green-box', 'greenbox-001'); }} data-testid="metric-green-box">
                      <div className="flex items-center gap-2 mb-1">
                        <Car className="h-5 w-5 text-green-700" />
                        <h4 className="font-semibold text-green-800">Green Box Telematics</h4>
                      </div>
                      <p className="text-sm text-green-700 mt-1">Over 4 million connected vehicles promoting eco-driving behavior and reducing CO2 emissions through usage-based insurance</p>
                      <Badge className="mt-2 bg-green-600">4M+ Connected Vehicles</Badge>
                    </div>
                    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg cursor-pointer hover:bg-blue-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('virtual-claims', 'vclaims-001'); }} data-testid="metric-virtual-claims">
                      <h4 className="font-semibold text-blue-800">Virtual Claims Assessment</h4>
                      <p className="text-sm text-blue-700 mt-1">Digital-first claims handling reducing travel emissions and accelerating settlement times by 40%</p>
                    </div>
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer hover:bg-amber-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('unep-fit', 'unep-001'); }} data-testid="metric-unep-fit">
                      <h4 className="font-semibold text-amber-800">UNEP FI PSI Member</h4>
                      <p className="text-sm text-amber-700 mt-1">Signatory to Principles for Sustainable Insurance, integrating ESG across underwriting decisions</p>
                    </div>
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
                    <p className="text-2xl font-bold text-red-600">{climateData.context.warmestYearOnRecord}</p>
                    <p className="text-sm text-red-700">Warmest Year on Record</p>
                    <p className="text-xs text-gray-500 mt-1">Since records began in 1850</p>
                  </div>
                  <div className="p-4 bg-amber-50 rounded-lg text-center cursor-pointer hover:bg-amber-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('temperature-breach', 'temp-breach-001'); }} data-testid="metric-temperature-breach">
                    <p className="text-2xl font-bold text-amber-600">{climateData.context.temperatureBreached.value}°C</p>
                    <p className="text-sm text-amber-700">Temperature Breached</p>
                    <p className="text-xs text-gray-500 mt-1">First calendar year above threshold</p>
                  </div>
                  <div className="p-4 bg-orange-50 rounded-lg text-center cursor-pointer hover:bg-orange-100 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('permanent-breach', 'breach-probability'); }} data-testid="metric-permanent-breach">
                    <p className="text-2xl font-bold text-orange-600">{climateData.context.probabilityOf1_5Breach.timeframe}</p>
                    <p className="text-sm text-orange-700">Permanent 1.5°C Breach</p>
                    <p className="text-xs text-gray-500 mt-1">{climateData.context.probabilityOf1_5Breach.likelihood}</p>
                  </div>
                  <div className="p-4 bg-red-100 rounded-lg text-center cursor-pointer hover:bg-red-200 transition-colors" onClick={(e) => { e.stopPropagation(); handleDrillDown('worst-case', 'worst-warming'); }} data-testid="metric-worst-case">
                    <p className="text-2xl font-bold text-red-700">{climateData.context.worstCaseWarming.value}°C</p>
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
