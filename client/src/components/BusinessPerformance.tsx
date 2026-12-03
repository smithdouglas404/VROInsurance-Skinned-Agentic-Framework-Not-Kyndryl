import { getActiveCurrencySymbol } from '../lib/utils';
import { formatFiniteFixed } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { 
  divisionalProfitData, 
  groupFinancials, 
  aumBreakdown,
  globalPRTData,
  strategicTargets2028,
  climateMetrics,
  shareholderReturns,
  lgAnnualReportData
} from "@/lib/scenarios";
import { cn } from "@/lib/utils";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  ResponsiveContainer, 
  Tooltip as RechartsTooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line
} from "recharts";
import { motion } from "framer-motion";
import { 
  TrendingUp, 
  TrendingDown, 
  Building2, 
  PieChart as PieChartIcon, 
  Target, 
  Leaf,
  Euro,
  BarChart3,
  Globe,
  Info
} from "lucide-react";
import { formatValueInMillions, formatMoney } from "@/lib/formatters";

import { cssVar } from "@/lib/designTokens";

function cs() { return getActiveCurrencySymbol(); }


const UNI_BLUE = cssVar.brandPrimary;
const UNI_GREEN = cssVar.brandSecondary;

function CorporateKPIs() {
  const kpis = [
    { 
      label: "Total Premiums", 
      value: lgAnnualReportData.prtVolume.actual2025,
      unit: lgAnnualReportData.prtVolume.unit,
      baseline: `2024: ${formatMoney((Number(lgAnnualReportData.prtVolume.baseline2024) || 0) * 1000)}`,
      target: `Target: ${formatMoney((Number(lgAnnualReportData.prtVolume.target2027) || 0) * 1000)}`,
      progress: Math.round((lgAnnualReportData.prtVolume.actual2025 / lgAnnualReportData.prtVolume.target2027) * 100),
      color: "text-[var(--color-brand-primary)]",
      source: lgAnnualReportData.prtVolume.source
    },
    { 
      label: "Combined Ratio", 
      value: lgAnnualReportData.combinedRatio.actual2025,
      unit: lgAnnualReportData.combinedRatio.unit,
      baseline: `2024: ${lgAnnualReportData.combinedRatio.baseline2024}%`,
      target: `Target: ${lgAnnualReportData.combinedRatio.target2027}%`,
      progress: Math.round((lgAnnualReportData.combinedRatio.actual2025 / lgAnnualReportData.combinedRatio.target2027) * 100),
      color: "text-[var(--color-brand-secondary)]",
      source: lgAnnualReportData.combinedRatio.source
    },
    { 
      label: "Cost Savings", 
      value: lgAnnualReportData.costSavings.actual2025,
      unit: `${cs()}m`,
      baseline: `2024: ${formatValueInMillions(lgAnnualReportData.costSavings.baseline2024)}`,
      target: `Target: ${formatValueInMillions(lgAnnualReportData.costSavings.target2027)}`,
      progress: Math.round((lgAnnualReportData.costSavings.actual2025 / lgAnnualReportData.costSavings.target2027) * 100),
      color: "text-[var(--color-brand-secondary)]",
      source: lgAnnualReportData.costSavings.source
    },
    { 
      label: "Digital Investment", 
      value: lgAnnualReportData.digitalInvestment.actual2025,
      unit: `${cs()}m`,
      baseline: `2024: ${formatValueInMillions(lgAnnualReportData.digitalInvestment.baseline2024)}`,
      target: `Target: ${formatValueInMillions(lgAnnualReportData.digitalInvestment.target2027)}`,
      progress: Math.round((lgAnnualReportData.digitalInvestment.actual2025 / lgAnnualReportData.digitalInvestment.target2027) * 100),
      color: "text-[var(--color-brand-primary)]",
      source: lgAnnualReportData.digitalInvestment.source
    }
  ];

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Building2 className="h-4 w-4 text-gray-500" />
        <span className="text-sm font-medium text-gray-600">Corporate KPIs (9M25 Consolidated Results)</span>
      </div>
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <div
            key={i}
            className="bg-gray-50 border border-gray-200 rounded-[4px] p-4 flex flex-col"
            data-testid={`corporate-kpi-${kpi.label.toLowerCase().replace(/\s+/g, '-')}`}
          >
            <span className="text-xs font-medium text-gray-500 mb-1">{kpi.label}</span>
            <div className="flex items-baseline gap-1">
              <span className={cn("text-2xl font-bold", kpi.color)}>{kpi.value}</span>
              <span className="text-sm text-gray-500">{kpi.unit}</span>
            </div>
            <div className="mt-2">
              <Progress value={Math.min(kpi.progress, 100)} className="h-1.5" />
              <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                <span>{kpi.baseline}</span>
                <span>{kpi.target}</span>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-gray-200">
              <p className="text-[10px] font-semibold text-[var(--color-brand-primary)]">{kpi.source
                .replace(/(?:^|[.;]\s*)No segment-level target is stated in this source\.?/gi, "")
                .replace(/;?\s*Demo operating target\b/gi, "")
                .replace(/[;,.]\s*$/, "")
                .trim()}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MetricCard({ 
  title, 
  value, 
  change, 
  unit, 
  icon: Icon,
  source 
}: { 
  title: string; 
  value: number | string; 
  change?: number; 
  unit: string;
  icon: React.ElementType;
  source?: string;
}) {
  return (
    <Card className="bg-card" data-testid={`metric-${title.toLowerCase().replace(/\s+/g, '-')}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-muted-foreground font-medium">{title}</p>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-bold">{value}</span>
              <span className="text-sm text-muted-foreground">{unit}</span>
            </div>
            {change !== undefined && (
              <div className={`flex items-center gap-1 text-xs mt-1 ${change >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                {change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                <span>{change >= 0 ? '+' : ''}{change}% YoY</span>
              </div>
            )}
          </div>
          <div className="p-2 rounded-lg" style={{ backgroundColor: cssVar.brandPrimaryLight }}>
            <Icon size={20} className="text-[var(--color-brand-primary)]" />
          </div>
        </div>
        {source && (
          <p className="text-[10px] text-muted-foreground mt-2 truncate">{source}</p>
        )}
      </CardContent>
    </Card>
  );
}

function DivisionalProfitChart() {
  const data = divisionalProfitData.map(d => ({
    name: d.division.replace("Motor Insurance", "Motor Ins.").replace("Non-Motor Insurance", "Non-Motor Ins.").replace("Health Insurance", "Health Ins.").replace("Agency Network", "Agency").replace("Distribution", "Distrib."),
    "2023": d.profit2023,
    "2024": d.profit2024,
    change: d.change
  }));

  return (
    <Card className="bg-card" data-testid="card-divisional-profit">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <BarChart3 size={18} className="text-[var(--color-brand-primary)]" />
              Operating Profit by Division
            </CardTitle>
            <CardDescription>2023 vs 2024 comparison ({cs()}m)</CardDescription>
          </div>
          <Badge className="bg-green-100 text-green-700">+6% Core Growth</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => formatValueInMillions(v)} />
              <RechartsTooltip 
                formatter={(value: number) => [formatValueInMillions(value), '']}
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb' }}
              />
              <Legend />
              <Bar dataKey="2023" fill="var(--color-neutral-grey500)" name="2023" radius={[4, 4, 0, 0]} />
              <Bar dataKey="2024" fill={UNI_BLUE} name="2024" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {divisionalProfitData.map((d, i) => (
            <div key={i} className="text-center p-2 bg-gray-50 rounded">
              <span className={`text-xs font-medium ${d.change >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                {d.change >= 0 ? '+' : ''}{d.change}%
              </span>
              <p className="text-[10px] text-muted-foreground truncate">{d.division.split(' ')[0]}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function AUMBreakdownChart() {
  const pieData = aumBreakdown.slice(1).map(a => ({
    name: a.segment,
    value: a.aum2024,
    color: a.color
  }));

  return (
    <Card className="bg-card" data-testid="card-aum-breakdown">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <PieChartIcon size={18} className="text-[var(--color-brand-secondary)]" />
              Assets Under Management
            </CardTitle>
            <CardDescription>Key AUM segments ({cs()}bn)</CardDescription>
          </div>
          <Badge variant="outline" className="text-xs">{cs()}1.1tn Total (vs {cs()}1.2tn 2023)</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                paddingAngle={2}
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <RechartsTooltip 
                formatter={(value: number) => [formatMoney((Number(value) || 0) * 1000), '']}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-2">
          {aumBreakdown.slice(1).map((a, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <div className="w-3 h-3 rounded" style={{ backgroundColor: a.color }} />
              <span className="truncate">{a.segment}</span>
              <span className={`ml-auto font-medium ${a.change >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                {a.change >= 0 ? '+' : ''}{a.change}%
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function GlobalPRTChart() {
  const data = [
    { region: "Motor", value: globalPRTData.motorGWP2024, color: UNI_BLUE },
    { region: "Non-Motor", value: globalPRTData.nonMotorGWP2024, color: UNI_GREEN },
    { region: "Health", value: globalPRTData.healthGWP2024, color: "#6366f1" }
  ];

  return (
    <Card className="bg-card" data-testid="card-global-prt">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <Globe size={18} className="text-[var(--color-brand-primary)]" />
          Insurance Portfolio 2024
        </CardTitle>
        <CardDescription>{cs()}{globalPRTData.totalGlobal2024}bn total investment portfolio</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {data.map((d, i) => (
            <div key={i}>
              <div className="flex justify-between text-sm mb-1">
                <span>{d.region}</span>
                <span className="font-medium">{formatMoney((Number(d.value) || 0) * 1000)}</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div 
                  className="h-3 rounded-full transition-all duration-500"
                  style={{ 
                    width: `${(d.value / (globalPRTData.motorGWP2024 + globalPRTData.nonMotorGWP2024 + globalPRTData.healthGWP2024)) * 100}%`,
                    backgroundColor: d.color
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 pt-3 border-t">
          <div className="text-center">
            <span className="text-lg font-bold text-[var(--color-brand-primary)]">{globalPRTData.combinedRatio2024}%</span>
            <p className="text-xs text-muted-foreground">Combined Ratio</p>
          </div>
          <div className="text-center">
            <span className="text-lg font-bold text-[var(--color-brand-secondary)]">{globalPRTData.solvencyII2024}%</span>
            <p className="text-xs text-muted-foreground">Solvency II Coverage</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StrategicTargetsCard() {
  return (
    <Card className="bg-card" data-testid="card-strategic-targets">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <Target size={18} className="text-amber-500" />
          2028 Strategic Targets
        </CardTitle>
        <CardDescription>Progress toward medium-term goals</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {strategicTargets2028.map((t, i) => (
            <div key={i}>
              <div className="flex justify-between text-sm mb-1">
                <span>{t.metric}</span>
                <span className="text-muted-foreground">
                  {t.current2024}{t.unit} → {t.target2028}{t.unit}
                </span>
              </div>
              <Progress value={t.progress} className="h-2" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function ClimateMetricsCard() {
  return (
    <Card className="bg-card" data-testid="card-climate-metrics">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Leaf size={18} className="text-green-600" />
              Climate & ESG Progress
            </CardTitle>
            <CardDescription>Key environmental metrics from Climate Report 2024</CardDescription>
          </div>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <Info size={16} className="text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p>Verified by Deloitte. TCFD-aligned reporting.</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 bg-green-50 rounded-lg text-center">
            <span className="text-xl font-bold text-green-700">{climateMetrics.ghgIntensityReduction.current}%</span>
            <p className="text-xs text-green-600">GHG Intensity Reduction</p>
            <p className="text-[10px] text-muted-foreground">Target: {climateMetrics.ghgIntensityReduction.target2030}% by 2030</p>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg text-center">
            <span className="text-xl font-bold text-blue-700">{climateMetrics.temperatureAlignment.current}°C</span>
            <p className="text-xs text-blue-600">Temperature Alignment</p>
            <p className="text-[10px] text-muted-foreground">Target: 1.5°C Paris</p>
          </div>
          <div className="p-3 bg-purple-50 rounded-lg text-center">
            <span className="text-xl font-bold text-purple-700">{cs()}{climateMetrics.sdgInvestments.current}bn</span>
            <p className="text-xs text-purple-600">SDG Thematic Investments</p>
          </div>
          <div className="p-3 bg-amber-50 rounded-lg text-center">
            <span className="text-xl font-bold text-amber-700">{climateMetrics.esgPremiumsCoverage.current}%</span>
            <p className="text-xs text-amber-600">ESG Premiums Share</p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground border-t pt-3">
          <span>Coal Exclusion: Active</span>
          <span>Net Zero: 2050</span>
          <span>Top {climateMetrics.nzaoaEngagements.current} Companies Engaged</span>
        </div>
      </CardContent>
    </Card>
  );
}

function ShareholderReturnsCard() {
  const totalBuybacks = shareholderReturns.buyback2024Completed + shareholderReturns.buybackAnnounced;
  
  return (
    <Card className="bg-card" data-testid="card-shareholder-returns">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <Euro size={18} className="text-[var(--color-brand-primary)]" />
          Shareholder Returns
        </CardTitle>
        <CardDescription>Capital allocation 2024-2027</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-center mb-4">
          <span className="text-3xl font-bold text-[var(--color-brand-primary)]">{formatMoney(shareholderReturns.totalReturnTarget2024_27)}+</span>
          <p className="text-sm text-muted-foreground">Total Return Target (40% of market cap)</p>
        </div>
        <div className="space-y-2">
          <div className="flex justify-between items-center p-2 bg-gray-50 rounded">
            <span className="text-sm">2024 Buyback (Completed)</span>
            <Badge variant="secondary">{formatValueInMillions(shareholderReturns.buyback2024Completed)}</Badge>
          </div>
          <div className="flex justify-between items-center p-2 bg-blue-50 rounded">
            <span className="text-sm">New Buyback (Announced)</span>
            <Badge style={{ backgroundColor: cssVar.brandPrimary }}>{formatValueInMillions(shareholderReturns.buybackAnnounced)}</Badge>
          </div>
          <div className="flex justify-between items-center p-2 bg-green-50 rounded">
            <span className="text-sm">Digital Transformation Investment</span>
            <Badge style={{ backgroundColor: cssVar.brandSecondary }}>{formatValueInMillions(shareholderReturns.capitalInvestment)}</Badge>
          </div>
        </div>
        <div className="mt-3 text-center text-xs text-muted-foreground">
          Dividend Growth: {shareholderReturns.dividendGrowth2025Plus}% p.a. from 2025
        </div>
      </CardContent>
    </Card>
  );
}

type DataMode = "VRO" | "PMO";

export function BusinessPerformanceSection({ mode = "VRO" }: { mode?: DataMode }) {
  const { coreOperatingProfit, dividendPerShare, solvencyIICoverage, coreEPSGrowth } = groupFinancials;
  
  // PMO shows slower progress (30% less impact)
  const pmoMultiplier = 0.7;
  
  return (
    <motion.section 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">
            {mode === "VRO" ? "Business Performance (VRO)" : "Business Performance (PMO)"}
          </h2>
          <p className="text-muted-foreground">
            {mode === "VRO" 
              ? "Full Year Results 2024 - Demonstrating deep business understanding"
              : "Full Year Results 2024 - Traditional reporting view (30% slower progress)"
            }
          </p>
        </div>
        <Badge variant={mode === "VRO" ? "default" : "secondary"} className="text-xs">
          {mode === "VRO" ? "VRO Accelerated" : "PMO Standard"}
        </Badge>
      </div>

      {mode === "PMO" && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-sm text-amber-800">
            <strong>PMO Governance Mode:</strong> Traditional project management approach with monthly reporting cycles, 
            reactive risk management, and manual benefit tracking. Progress is typically 30-40% slower than VRO methodology.
          </p>
        </div>
      )}

      {mode === "VRO" && <CorporateKPIs />}

      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard 
          title="Core Operating Profit" 
          value={`${cs()}${mode === "VRO" ? coreOperatingProfit.value2024 : Math.round(coreOperatingProfit.value2024 * pmoMultiplier)}`}
          change={mode === "VRO" ? coreOperatingProfit.change : Math.round(coreOperatingProfit.change * pmoMultiplier)}
          unit="m"
          icon={TrendingUp}
        />
        <MetricCard 
          title="Dividend per Share" 
          value={Number.isFinite(dividendPerShare.value2024) ? (mode === "VRO" ? dividendPerShare.value2024 : formatFiniteFixed(dividendPerShare.value2024 * pmoMultiplier, 2)) : "—"}
          change={mode === "VRO" ? dividendPerShare.change : Math.round(dividendPerShare.change * pmoMultiplier)}
          unit="p"
          icon={Euro}
        />
        <MetricCard 
          title="Solvency II Coverage" 
          value={mode === "VRO" ? solvencyIICoverage.value2024 : Math.round(solvencyIICoverage.value2024 * 0.95)}
          unit="%"
          icon={Building2}
        />
        <MetricCard 
          title="Core EPS Growth" 
          value={mode === "VRO" ? `+${coreEPSGrowth.value2024}` : `+${Math.round(coreEPSGrowth.value2024 * pmoMultiplier)}`}
          unit="%"
          icon={BarChart3}
        />
      </div>
      
      <div className="grid md:grid-cols-2 gap-6">
        <DivisionalProfitChart />
        <AUMBreakdownChart />
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <GlobalPRTChart />
        <StrategicTargetsCard />
        <ShareholderReturnsCard />
      </div>

      <ClimateMetricsCard />
    </motion.section>
  );
}
