import { getActiveCurrencySymbol } from '../lib/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { 
  industryBenchmarks, 
  ukPrtMarketData, 
  lgYearOverYearData,
  type IndustryCompetitor 
} from "@/lib/scenarios";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  ResponsiveContainer, 
  Tooltip as RechartsTooltip,
  Legend,
  LineChart,
  Line,
  Cell
} from "recharts";
import { motion } from "framer-motion";
import { TrendingUp, Building2, Trophy, Target, Info } from "lucide-react";
import { useCompanyConfig } from "@/lib/company-config-context";

function cs() { return getActiveCurrencySymbol(); }


const COMPETITOR_GRAY = "var(--color-neutral-grey500)";

export function MarketShareChart() {
  const { companyName, primaryColor, isDefault } = useCompanyConfig();
  const UNI_BLUE = 'var(--color-brand-primary)';
  const getBarColor = (name: string): string => {
    return name === companyName ? UNI_BLUE : COMPETITOR_GRAY;
  };

  if (!isDefault) {
    return (
      <Card className="bg-card" data-testid="card-market-share">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Building2 size={18} className="text-[var(--color-brand-primary)]" />
            Insurance Market Share
          </CardTitle>
          <CardDescription>{companyName} vs competitors by gross written premiums</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-[280px] text-muted-foreground text-sm">
            Market benchmark data not yet available for {companyName}
          </div>
        </CardContent>
      </Card>
    );
  }

  const data = industryBenchmarks.map(c => ({
    name: c.name.length > 15 ? c.name.substring(0, 12) + "..." : c.name,
    volume: c.prtVolume2024,
    share: c.marketShare,
    isActiveCompany: c.name === companyName
  })).sort((a, b) => b.volume - a.volume);

  return (
    <Card className="bg-card" data-testid="card-market-share">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 size={18} className="text-[var(--color-brand-primary)]" />
              Insurance Market Share H1 2025
            </CardTitle>
            <CardDescription>{companyName} vs competitors by gross written premiums</CardDescription>
          </div>
          <Badge variant="outline" className="text-xs">
            Total: {cs()}{ukPrtMarketData.totalVolume2024}bn
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
              <XAxis type="number" domain={[0, 18]} tickFormatter={(v) => `${cs()}${v}bn`} />
              <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12 }} />
              <RechartsTooltip 
                formatter={(value: number, name: string) => [`${cs()}${value}bn`, 'GWP']}
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb' }}
              />
              <Bar dataKey="volume" radius={[0, 4, 4, 0]}>
                {data.map((entry, index) => (
                  <Cell key={index} fill={entry.isActiveCompany ? UNI_BLUE : COMPETITOR_GRAY} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 flex items-center justify-center gap-6 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded" style={{ backgroundColor: UNI_BLUE }} />
            <span>{companyName}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded" style={{ backgroundColor: COMPETITOR_GRAY }} />
            <span>Competitors</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function YearOverYearChart() {
  const UNI_BLUE = 'var(--color-brand-primary)';
  const UNI_GREEN = 'var(--color-brand-secondary)';
  return (
    <Card className="bg-card" data-testid="card-yoy-performance">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <TrendingUp size={18} className="text-[var(--color-brand-secondary)]" />
              Year-over-Year Performance
            </CardTitle>
            <CardDescription>Premium volume and consolidated profit trajectory</CardDescription>
          </div>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger>
                <Info size={16} className="text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p>2023 & 2024 are actuals from financial reports. Projections and targets from the strategic plan.</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lgYearOverYearData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="year" />
              <YAxis 
                yAxisId="left" 
                domain={[0, 20]} 
                tickFormatter={(v) => `${cs()}${v}bn`}
                label={{ value: 'Premiums', angle: -90, position: 'insideLeft', offset: -5 }}
              />
              <YAxis 
                yAxisId="right" 
                orientation="right" 
                domain={[900, 1400]} 
                tickFormatter={(v) => `${cs()}${v}m`}
                label={{ value: 'Net Profit', angle: 90, position: 'insideRight', offset: -5 }}
              />
              <RechartsTooltip 
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb' }}
                formatter={(value: number, name: string) => {
                  if (name === `prtVolume`) return [`${cs()}${value}bn`, `Premiums`];
                  if (name === `operatingProfit`) return [`${cs()}${value}m`, `Net Profit`];
                  return [value, name];
                }}
              />
              <Legend />
              <Line 
                yAxisId="left" 
                type="monotone" 
                dataKey="prtVolume" 
                stroke={UNI_BLUE} 
                strokeWidth={3}
                dot={{ fill: UNI_BLUE, strokeWidth: 2 }}
                name="Premiums"
              />
              <Line 
                yAxisId="right" 
                type="monotone" 
                dataKey="operatingProfit" 
                stroke={UNI_GREEN} 
                strokeWidth={3}
                dot={{ fill: UNI_GREEN, strokeWidth: 2 }}
                name="Net Profit"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

export function CompetitorCards() {
  const { companyName: configCompanyName, primaryColor: configPrimaryColor, isDefault } = useCompanyConfig();

  if (!isDefault) {
    return (
      <Card className="bg-card" data-testid="card-competitor-comparison">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Trophy size={18} className="text-amber-500" />
            Competitive Positioning
          </CardTitle>
          <CardDescription>{configCompanyName} market positioning vs key competitors</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-[200px] text-muted-foreground text-sm">
            Competitor benchmark data not yet available for {configCompanyName}
          </div>
        </CardContent>
      </Card>
    );
  }

  const topCompetitors = industryBenchmarks.filter(c => c.name !== configCompanyName).slice(0, 4);
  const activeCompany = industryBenchmarks.find(c => c.name === configCompanyName)!;

  return (
    <Card className="bg-card" data-testid="card-competitor-comparison">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Trophy size={18} className="text-amber-500" />
              Competitive Positioning
            </CardTitle>
            <CardDescription>{configCompanyName} market positioning vs key competitors</CardDescription>
          </div>
          <Badge style={{ backgroundColor: 'var(--color-brand-primary)' }}>#1 Insurance Group</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
          <div className="flex items-center justify-between mb-2">
            <span className="font-semibold" style={{ color: configPrimaryColor }}>{configCompanyName}</span>
            <span className="text-2xl font-bold text-[var(--color-brand-primary)]">{cs()}{activeCompany.prtVolume2024}bn</span>
          </div>
          <div className="flex gap-4 text-sm text-muted-foreground">
            <span>{activeCompany.transactions2024} projects</span>
            <span>•</span>
            <span>{activeCompany.marketShare}% market share</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {activeCompany.notableDeals.map((deal, i) => (
              <Badge key={i} variant="secondary" className="text-xs">{deal}</Badge>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {topCompetitors.map((competitor, index) => (
            <motion.div
              key={competitor.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className="p-3 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              data-testid={`competitor-card-${index}`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-sm truncate">{competitor.name.replace("Generali Italia", "Generali").replace("Allianz Italia", "Allianz")}</span>
                <span className="font-semibold">{cs()}{competitor.prtVolume2024}bn</span>
              </div>
              <div className="flex gap-2 text-xs text-muted-foreground">
                <span>{competitor.transactions2024} deals</span>
                <span>•</span>
                <span>{competitor.marketShare}%</span>
              </div>
              <div className="mt-2 w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                <div 
                  className="h-1.5 rounded-full bg-gray-400"
                  style={{ width: `${(competitor.prtVolume2024 / activeCompany.prtVolume2024) * 100}%` }}
                />
              </div>
            </motion.div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function MarketOverview() {
  const { companyName, isDefault } = useCompanyConfig();

  if (!isDefault) {
    return (
      <Card className="bg-card" data-testid="card-market-overview">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Target size={18} className="text-[var(--color-brand-primary)]" />
            Insurance Market Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-[120px] text-muted-foreground text-sm">
            Market overview data not yet available for {companyName}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-card" data-testid="card-market-overview">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <Target size={18} className="text-[var(--color-brand-primary)]" />
          Insurance Market Overview
        </CardTitle>
        <CardDescription>Source: Insurance Industry Data 2024, Market Research</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <div className="text-2xl font-bold text-[var(--color-brand-primary)]">{cs()}{ukPrtMarketData.totalVolume2024}bn</div>
            <div className="text-xs text-muted-foreground">2024 Total Premiums</div>
          </div>
          <div className="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <div className="text-2xl font-bold text-[var(--color-brand-secondary)]">{ukPrtMarketData.totalTransactions2024}</div>
            <div className="text-xs text-muted-foreground">Projects (Record)</div>
          </div>
          <div className="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <div className="text-2xl font-bold text-amber-600">{ukPrtMarketData.largeDeals2024}</div>
            <div className="text-xs text-muted-foreground">Deals Over {cs()}1bn</div>
          </div>
          <div className="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <div className="text-2xl font-bold text-purple-600">{ukPrtMarketData.marketGrowthRate}%</div>
            <div className="text-xs text-muted-foreground">CAGR Growth</div>
          </div>
        </div>
        <div className="mt-4 text-center text-sm text-muted-foreground">
          2023: {cs()}{ukPrtMarketData.totalVolume2023}bn → 2024: {cs()}{ukPrtMarketData.totalVolume2024}bn (+{ukPrtMarketData.marketGrowthRate}%) → 2025 Est: {cs()}{ukPrtMarketData.projectedVolume2025}bn
        </div>
      </CardContent>
    </Card>
  );
}

export function IndustryBenchmarksSection() {
  return (
    <motion.section 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Industry Benchmarks & Comparison</h2>
          <p className="text-muted-foreground">Performance vs industry competitors</p>
        </div>
      </div>

      <MarketOverview />
      
      <div className="grid md:grid-cols-2 gap-6">
        <MarketShareChart />
        <YearOverYearChart />
      </div>

      <CompetitorCards />
    </motion.section>
  );
}
