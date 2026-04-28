import { getActiveCurrencySymbol } from '../lib/utils';
import { formatMoney } from '../lib/formatters';
import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Target, TrendingUp, TrendingDown, BarChart3, PieChart, CheckCircle2,
  AlertCircle, Sparkles, ArrowRight, ChevronDown, ChevronUp,
  DollarSign, Users, Clock, Zap, FileText, BookOpen, Info,
  AlertOctagon, RefreshCw, Leaf, UserCog, Activity, ShieldCheck, Minus
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCompanyConfig } from '@/lib/company-config-context';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

function cs() { return getActiveCurrencySymbol(); }

const AXA_CONFIG_ID = '635f0940-8db2-4946-874e-c2b9a8557f22';

interface DbKpi {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  currentValue: string | null;
  targetValue: string | null;
  baselineValue: string | null;
  unit: string | null;
  trend: string | null;
  dataSource: string | null;
  dataSourceUrl: string | null;
  dataSourceDate: string | null;
  measurementFrequency: string | null;
  lastMeasuredDate: string | null;
}

interface AttributionAnalysis {
  initiative: string;
  kpiImpact: { kpi: string; contribution: string; confidence: number }[];
  totalValue: string;
  evidenceStrength: 'strong' | 'moderate' | 'weak';
}

const DEFAULT_SEED_KPIS = [
  {
    id: 'kpi-001',
    name: 'Total Premium Income',
    category: 'financial',
    baselineValue: '9171',
    targetValue: '10600',
    currentValue: '9850',
    unit: `${cs()}m`,
    trend: 'up',
    description: 'Total gross written premiums across Non-Life and Life segments',
    dataSource: 'Consolidated Financial Report',
    dataSourceDate: '2025-06-30',
  },
  {
    id: 'kpi-002',
    name: 'Customer Retention Rate',
    category: 'customer',
    baselineValue: '92',
    targetValue: '96',
    currentValue: '94.2',
    unit: '%',
    trend: 'up',
    description: 'Policyholder retention across business lines',
    dataSource: 'Strategic Plan',
    dataSourceDate: '2025-03-01',
  },
  {
    id: 'kpi-003',
    name: 'Claims Settlement Time',
    category: 'operational',
    baselineValue: '120',
    targetValue: '45',
    currentValue: '68',
    unit: 'days',
    trend: 'up',
    description: 'Average time from claim notification to settlement across all lines',
    dataSource: 'Consolidated Financial Report',
    dataSourceDate: '2025-06-30',
  },
  {
    id: 'kpi-004',
    name: 'Non-Life Premium Growth',
    category: 'strategic',
    baselineValue: '9.2',
    targetValue: '10.6',
    currentValue: '9.8',
    unit: `${cs()}B`,
    trend: 'up',
    description: 'Non-Life GWP growth toward Strategic Plan target',
    dataSource: 'Strategic Plan',
    dataSourceDate: '2025-03-01',
  },
  {
    id: 'kpi-005',
    name: 'Combined Ratio',
    category: 'financial',
    baselineValue: '96.5',
    targetValue: '92.0',
    currentValue: '92.7',
    unit: '%',
    trend: 'up',
    description: 'Non-Life combined ratio (loss ratio + expense ratio)',
    dataSource: 'Consolidated Financial Report',
    dataSourceDate: '2025-09-30',
  },
  {
    id: 'kpi-006',
    name: 'Solvency II Ratio',
    category: 'strategic',
    baselineValue: '210',
    targetValue: '250',
    currentValue: '222',
    unit: '%',
    trend: 'stable',
    description: 'Regulatory Solvency II ratio',
    dataSource: 'Consolidated Financial Report',
    dataSourceDate: '2025-09-30',
  }
];

const AXA_SEED_KPIS = [
  {
    id: 'axa-kpi-2', name: 'Underlying Earnings', category: 'financial',
    baselineValue: '7200', targetValue: '8800', currentValue: '8368',
    unit: '€m', trend: 'up',
    description: 'Group underlying earnings — Unlock the Future plan targets ~€9.5bn by 2026',
    dataSource: 'AXA URD 2024 / HY26 Activity Report', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-3', name: 'Underlying EPS', category: 'financial',
    baselineValue: '3.42', targetValue: '4.50', currentValue: '3.86',
    unit: '€', trend: 'up',
    description: 'Underlying EPS — committed 6-8% CAGR 2023-2026',
    dataSource: 'AXA URD 2024', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-1', name: 'Solvency II Ratio', category: 'financial',
    baselineValue: '227', targetValue: '220', currentValue: '224',
    unit: '%', trend: 'stable',
    description: 'Regulatory capital ratio — managed within 190-220% target band',
    dataSource: 'AXA SFCR 2024', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-4', name: 'Underlying ROE', category: 'financial',
    baselineValue: '15.2', targetValue: '16.5', currentValue: '16.0',
    unit: '%', trend: 'up',
    description: 'Underlying return on equity — Unlock the Future target above 15%',
    dataSource: 'AXA URD 2024', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-11', name: 'P&C Combined Ratio', category: 'operational',
    baselineValue: '94.0', targetValue: '89.5', currentValue: '90.5',
    unit: '%', trend: 'up',
    description: 'Group P&C all-year CoR — Unlock the Future target <93% by 2026',
    dataSource: 'AXA URD 2024', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-13', name: 'New Business Value (NBV)', category: 'operational',
    baselineValue: '1900', targetValue: '2400', currentValue: '2200',
    unit: '€m', trend: 'up',
    description: 'L&H new business contribution to value — driver of CSM growth',
    dataSource: 'AXA URD 2024', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-16', name: 'Customer NPS', category: 'customer',
    baselineValue: '38', targetValue: '48', currentValue: '42',
    unit: 'pts', trend: 'up',
    description: 'Group Net Promoter Score — Unlock the Future target #1 NPS in 80% of geographies',
    dataSource: 'AXA Activity Report 2024', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-20', name: 'STP Rate (Claims)', category: 'operational',
    baselineValue: '38', targetValue: '65', currentValue: '48',
    unit: '%', trend: 'up',
    description: 'Straight-through-processing rate for claims handling — GenAI enabled',
    dataSource: 'AXA Group Operations KPI Pack', dataSourceDate: '2026-09-30',
  },
  {
    id: 'axa-kpi-22', name: 'Green Investments', category: 'esg',
    baselineValue: '24', targetValue: '40', currentValue: '30',
    unit: '€bn', trend: 'up',
    description: 'Green investments stock — AXA committed €26bn by 2030 (raised target)',
    dataSource: 'AXA Climate & Biodiversity Report 2024', dataSourceDate: '2026-09-30',
  },
];

function getNonDefaultSeedKpis(currencySymbol: string, configId?: string) {
  if (configId === AXA_CONFIG_ID) return AXA_SEED_KPIS;
  return [
    {
      id: 'kpi-001', name: 'Net Written Premiums', category: 'financial',
      baselineValue: '4200', targetValue: '5100', currentValue: '4680',
      unit: `${currencySymbol}m`, trend: 'up',
      description: 'Total net written premiums across Life, P&C, and Health segments',
      dataSource: 'Annual Report & Financial Statements', dataSourceDate: '2025-06-30',
    },
    {
      id: 'kpi-002', name: 'Customer Retention Rate', category: 'customer',
      baselineValue: '85', targetValue: '92', currentValue: '88.5',
      unit: '%', trend: 'up',
      description: 'Policyholder renewal rate across all business lines',
      dataSource: 'Operational Dashboard', dataSourceDate: '2025-03-01',
    },
    {
      id: 'kpi-003', name: 'Claims Processing Time', category: 'operational',
      baselineValue: '90', targetValue: '30', currentValue: '52',
      unit: 'days', trend: 'up',
      description: 'Average time from claim filing to resolution',
      dataSource: 'Claims Management System', dataSourceDate: '2025-06-30',
    },
    {
      id: 'kpi-004', name: 'Premium Growth Rate', category: 'strategic',
      baselineValue: '6.5', targetValue: '12.0', currentValue: '9.2',
      unit: '%', trend: 'up',
      description: 'Year-over-year growth in gross written premiums',
      dataSource: 'Financial Planning Report', dataSourceDate: '2025-03-01',
    },
    {
      id: 'kpi-005', name: 'Loss Ratio', category: 'financial',
      baselineValue: '68.5', targetValue: '60.0', currentValue: '63.8',
      unit: '%', trend: 'up',
      description: 'Incurred losses as a percentage of earned premiums',
      dataSource: 'Annual Report & Financial Statements', dataSourceDate: '2025-09-30',
    },
    {
      id: 'kpi-006', name: 'Digital Adoption Rate', category: 'strategic',
      baselineValue: '18', targetValue: '45', currentValue: '29',
      unit: '%', trend: 'up',
      description: 'Percentage of customers using digital channels for policy management and claims',
      dataSource: 'Digital Transformation Report', dataSourceDate: '2025-09-30',
    }
  ];
}

const DEFAULT_AI_SUGGESTED_KPIS = [
  {
    id: 'kpi-suggested-telematics',
    name: 'Telematics Penetration Rate',
    rationale: 'Key metric for Motor CoR improvement through better risk selection and claims reduction',
    reasoning: 'Telematics box data enables usage-based pricing and faster claims settlement via crash detection. Current fleet of 4.2M connected devices provides competitive moat. Higher penetration directly reduces Motor combined ratio through better risk selection and fraud detection.',
    confidence: 94, category: 'operational',
    baselineValue: '28', targetValue: '45', currentValue: '34',
    unit: '%', dataSource: 'Strategic Plan', dataSourceDate: '2025-03-01',
    description: 'Percentage of policyholders with active telematics devices',
  },
  {
    id: 'kpi-suggested-selfservice',
    name: 'Customer Self-Service Rate',
    rationale: 'Leading indicator for digital transformation success',
    reasoning: 'Self-service adoption reduces call center costs and improves NPS. Strategic Plan targets digital interactions growth. Tracking this KPI will surface digital adoption gaps early.',
    confidence: 82, category: 'customer',
    baselineValue: '22', targetValue: '60', currentValue: '35',
    unit: '%', dataSource: 'Strategic Plan', dataSourceDate: '2025-03-01',
    description: 'Percentage of policy and claims interactions completed via digital self-service channels',
  },
  {
    id: 'kpi-suggested-settlement',
    name: 'Claims Settlement Ratio',
    rationale: 'Measures claims processing effectiveness',
    reasoning: 'Settlement ratio directly impacts regulatory reporting and policyholder satisfaction. Financial data shows improving trend from claims digitalization. Tracking this KPI enables early detection of reserve adequacy issues.',
    confidence: 88, category: 'operational',
    baselineValue: '72', targetValue: '88', currentValue: '78',
    unit: '%', dataSource: 'Consolidated Financial Report', dataSourceDate: '2025-06-30',
    description: 'Percentage of claims settled within target SLA by line of business',
  },
  {
    id: 'kpi-suggested-combinedratio',
    name: 'Motor Combined Ratio',
    rationale: 'Aligns with profitability goals and regulatory commitments',
    reasoning: 'The Strategic Plan targets group combined ratio improvement. ML pricing engine and risk selection are key levers.',
    confidence: 96, category: 'financial',
    baselineValue: '95.2', targetValue: '90.0', currentValue: '93.1',
    unit: '%', dataSource: 'Consolidated Financial Report', dataSourceDate: '2025-09-30',
    description: 'Motor line combined ratio (loss + expense)',
  }
];

const AXA_AI_SUGGESTED_KPIS = [
  {
    id: 'kpi-suggested-axa-genai-uw',
    name: 'GenAI Underwriting Coverage',
    rationale: 'Tracks Unlock the Future GenAI rollout across UW desks',
    reasoning: 'AXA targets GenAI co-pilot in Specialty, Commercial Lines and Health UW. Adoption rate is the leading indicator for CoR improvement and capacity uplift before financial impact crystallizes.',
    confidence: 93, category: 'operational',
    baselineValue: '8', targetValue: '60', currentValue: '24',
    unit: '%', dataSource: 'AXA Group Tech Strategy 2026', dataSourceDate: '2026-06-30',
    description: 'Percentage of underwriting decisions assisted by GenAI co-pilot across Group',
  },
  {
    id: 'kpi-suggested-axa-cyber',
    name: 'Specialty Cyber GWP Growth',
    rationale: 'AXA XL Cyber is the fastest-growing specialty line — direct CoR & top-line driver',
    reasoning: 'Cyber is forecast >15% CAGR globally through 2028. AXA XL has invested heavily in cyber UW capabilities; tracking GWP growth surfaces market-share capture vs Chubb/Allianz.',
    confidence: 91, category: 'strategic',
    baselineValue: '720', targetValue: '1100', currentValue: '880',
    unit: '€m', dataSource: 'AXA XL Specialty Lines Pack', dataSourceDate: '2026-06-30',
    description: 'Year-on-year GWP growth in AXA XL Specialty Cyber book',
  },
  {
    id: 'kpi-suggested-axa-climate',
    name: 'Climate-Aligned AUM Share',
    rationale: 'Material to AXA IM mandate and EU SFDR Article 9 product strategy',
    reasoning: 'AXA committed €26bn green investments by 2030. Tracking the share of AUM aligned with EU Taxonomy / Paris-aligned benchmarks signals fiduciary credibility and unlocks pension mandates.',
    confidence: 87, category: 'esg',
    baselineValue: '14', targetValue: '28', currentValue: '19',
    unit: '%', dataSource: 'AXA IM Sustainability Report 2024', dataSourceDate: '2026-06-30',
    description: 'Share of AXA IM AUM aligned with Paris-aligned / Article 9 frameworks',
  },
  {
    id: 'kpi-suggested-axa-health-nbv',
    name: 'Health & Protection NBV Margin',
    rationale: 'Health is a growth pillar — NBV margin signals quality of new business',
    reasoning: 'AXA targets Health & Protection as profitable growth engines. Margin (vs volume) tracking ensures the book grows on the right risk-return profile, especially in UK Health, Hong Kong, Japan.',
    confidence: 89, category: 'operational',
    baselineValue: '4.8', targetValue: '6.5', currentValue: '5.4',
    unit: '%', dataSource: 'AXA URD 2024 — Embedded Value', dataSourceDate: '2026-06-30',
    description: 'New business value margin on Health & Protection segments',
  },
  {
    id: 'kpi-suggested-axa-embedded',
    name: 'Embedded Insurance GWP (B2B2C)',
    rationale: 'Unlock the Future names B2B2C as a strategic distribution play',
    reasoning: 'Embedded insurance via partners (e.g. ING, BNP Paribas, Microsoft Marketplace) is a low-CAC channel. Tracking GWP through this lens surfaces partner-distribution productivity vs traditional agent network.',
    confidence: 84, category: 'strategic',
    baselineValue: '420', targetValue: '900', currentValue: '560',
    unit: '€m', dataSource: 'AXA Distribution Partnerships Report', dataSourceDate: '2026-06-30',
    description: 'Annual GWP generated via embedded / B2B2C partner channels',
  },
];

const NON_DEFAULT_AI_SUGGESTED_KPIS = [
  {
    id: 'kpi-suggested-claims-frequency',
    name: 'Claims Frequency Rate',
    rationale: 'Critical for underwriting profitability and risk portfolio management',
    reasoning: 'Claims frequency directly impacts loss ratios and reserve adequacy. Monitoring frequency trends by line of business enables proactive pricing adjustments and early identification of emerging risk patterns in the portfolio.',
    confidence: 91, category: 'operational',
    baselineValue: '12.5', targetValue: '9.0', currentValue: '10.8',
    unit: '%', dataSource: 'Claims Management System', dataSourceDate: '2025-03-01',
    description: 'Number of claims per 100 active policies across all business lines',
  },
  {
    id: 'kpi-suggested-mobile-engagement',
    name: 'Mobile App Engagement Rate',
    rationale: 'Leading indicator for digital channel adoption and customer retention',
    reasoning: 'Mobile engagement drives lower servicing costs and higher retention. Growing smartphone penetration creates opportunity for digital-first insurance distribution and self-service claims filing.',
    confidence: 84, category: 'customer',
    baselineValue: '15', targetValue: '40', currentValue: '24',
    unit: '%', dataSource: 'Digital Transformation Report', dataSourceDate: '2025-03-01',
    description: 'Percentage of policyholders actively using the mobile app monthly',
  },
  {
    id: 'kpi-suggested-expense-ratio',
    name: 'Expense Ratio',
    rationale: 'Measures operational efficiency and cost management effectiveness',
    reasoning: 'Expense ratio reduction is critical for competitive pricing. Digital process automation and channel optimization are key levers. Tracking enables benchmarking against regional peers and identifying cost reduction opportunities.',
    confidence: 89, category: 'financial',
    baselineValue: '38.5', targetValue: '30.0', currentValue: '34.2',
    unit: '%', dataSource: 'Annual Report & Financial Statements', dataSourceDate: '2025-06-30',
    description: 'Operating expenses as a percentage of net earned premiums',
  },
];

const DEFAULT_ATTRIBUTION_ANALYSIS: AttributionAnalysis[] = [
  {
    initiative: 'AI/ML Motor Pricing Engine',
    kpiImpact: [
      { kpi: 'Combined Ratio', contribution: '-1.8pp', confidence: 92 },
      { kpi: 'Non-Life Premium Growth', contribution: `+${cs()}320M`, confidence: 88 },
      { kpi: 'Telematics Penetration', contribution: '+6%', confidence: 85 }
    ],
    totalValue: `${cs()}580M`,
    evidenceStrength: 'strong'
  },
  {
    initiative: 'Motor Claims Digitalization',
    kpiImpact: [
      { kpi: 'Claims Settlement Time', contribution: '-35 days', confidence: 90 },
      { kpi: 'Customer Retention Rate', contribution: '+2.1%', confidence: 85 },
      { kpi: 'Combined Ratio', contribution: '-0.8pp', confidence: 82 }
    ],
    totalValue: `${cs()}420M`,
    evidenceStrength: 'strong'
  },
  {
    initiative: 'Enterprise Portal Distribution Platform',
    kpiImpact: [
      { kpi: 'Non-Life Premium Growth', contribution: `+${cs()}280M`, confidence: 88 },
      { kpi: 'Customer Self-Service Rate', contribution: '+12%', confidence: 78 }
    ],
    totalValue: `${cs()}350M`,
    evidenceStrength: 'moderate'
  }
];

const AXA_ATTRIBUTION_ANALYSIS: AttributionAnalysis[] = [
  {
    initiative: 'AXA XL Cyber Specialty Underwriting Platform',
    kpiImpact: [
      { kpi: 'P&C Combined Ratio', contribution: '-0.8pp', confidence: 91 },
      { kpi: 'Specialty GWP Growth', contribution: '+€420M', confidence: 88 },
      { kpi: 'GenAI UW Coverage', contribution: '+11pp', confidence: 86 }
    ],
    totalValue: '€520M',
    evidenceStrength: 'strong'
  },
  {
    initiative: 'France Telematics & Behavioral Pricing v2',
    kpiImpact: [
      { kpi: 'P&C Combined Ratio', contribution: '-1.4pp', confidence: 93 },
      { kpi: 'New Business Value (NBV)', contribution: '+€85M', confidence: 87 },
      { kpi: 'Customer NPS', contribution: '+3 pts', confidence: 80 }
    ],
    totalValue: '€310M',
    evidenceStrength: 'strong'
  },
  {
    initiative: 'AXA Tianping Asia P&C Underwriting Modernisation',
    kpiImpact: [
      { kpi: 'Asia GWP', contribution: '+€180M', confidence: 86 },
      { kpi: 'P&C Combined Ratio', contribution: '-1.2pp', confidence: 84 }
    ],
    totalValue: '€225M',
    evidenceStrength: 'moderate'
  },
  {
    initiative: 'Group GenAI Claims STP Programme',
    kpiImpact: [
      { kpi: 'STP Rate (Claims)', contribution: '+10pp', confidence: 92 },
      { kpi: 'Customer NPS', contribution: '+4 pts', confidence: 83 },
      { kpi: 'Underlying Earnings', contribution: '+€140M', confidence: 81 }
    ],
    totalValue: '€340M',
    evidenceStrength: 'strong'
  },
];

function getNonDefaultAttributionAnalysis(currencySymbol: string, configId?: string): AttributionAnalysis[] {
  if (configId === AXA_CONFIG_ID) return AXA_ATTRIBUTION_ANALYSIS;
  return [
    {
      initiative: 'Digital Claims Platform',
      kpiImpact: [
        { kpi: 'Claims Processing Time', contribution: '-28 days', confidence: 90 },
        { kpi: 'Customer Retention Rate', contribution: '+2.8%', confidence: 86 },
        { kpi: 'Expense Ratio', contribution: '-2.1pp', confidence: 83 }
      ],
      totalValue: `${currencySymbol}85M`,
      evidenceStrength: 'strong'
    },
    {
      initiative: 'Mobile-First Distribution Channel',
      kpiImpact: [
        { kpi: 'Digital Adoption Rate', contribution: '+8%', confidence: 88 },
        { kpi: 'Premium Growth Rate', contribution: '+1.5pp', confidence: 82 },
        { kpi: 'Mobile App Engagement', contribution: '+11%', confidence: 79 }
      ],
      totalValue: `${currencySymbol}62M`,
      evidenceStrength: 'strong'
    },
  ];
}

const CATEGORY_META: Record<string, { label: string; icon: React.ReactNode; color: string; bg: string; border: string }> = {
  financial:   { label: 'Financial',   icon: <DollarSign size={13} />, color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200' },
  operational: { label: 'Operational', icon: <Activity size={13} />,   color: 'text-blue-700',    bg: 'bg-blue-50',    border: 'border-blue-200' },
  customer:    { label: 'Customer',    icon: <Users size={13} />,      color: 'text-violet-700',  bg: 'bg-violet-50',  border: 'border-violet-200' },
  strategic:   { label: 'Strategic',   icon: <Target size={13} />,     color: 'text-amber-700',   bg: 'bg-amber-50',   border: 'border-amber-200' },
  esg:         { label: 'ESG',         icon: <Leaf size={13} />,       color: 'text-green-700',   bg: 'bg-green-50',   border: 'border-green-200' },
  people:      { label: 'People',      icon: <UserCog size={13} />,    color: 'text-pink-700',    bg: 'bg-pink-50',    border: 'border-pink-200' },
};

function categoryMeta(cat: string | null) {
  return CATEGORY_META[cat || 'strategic'] || CATEGORY_META.strategic;
}

export function KPIAttributionPanel() {
  const [expandedKpi, setExpandedKpi] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('tracking');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const queryClient = useQueryClient();
  const config = useCompanyConfig();
  const { isDefault, currencySymbol, id: configId } = config;

  const SEED_KPIS = isDefault ? DEFAULT_SEED_KPIS : getNonDefaultSeedKpis(currencySymbol, configId);
  const AI_SUGGESTED_KPIS = isDefault
    ? DEFAULT_AI_SUGGESTED_KPIS
    : (configId === AXA_CONFIG_ID ? AXA_AI_SUGGESTED_KPIS : NON_DEFAULT_AI_SUGGESTED_KPIS);
  const ATTRIBUTION_ANALYSIS = isDefault
    ? DEFAULT_ATTRIBUTION_ANALYSIS
    : getNonDefaultAttributionAnalysis(currencySymbol, configId);

  const { data: dbKpis = [], isLoading, isError: isKpiError, error: kpiError, refetch: refetchKpis } = useQuery<DbKpi[]>({
    queryKey: ['kpis'],
    queryFn: async () => {
      const res = await fetch('/api/kpis');
      if (!res.ok) throw new Error('Failed to fetch KPIs');
      const data = await res.json();
      return data.kpis || [];
    },
    staleTime: 15000,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!isLoading && dbKpis.length === 0) {
      seedKpis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, dbKpis.length]);

  const seedKpis = async () => {
    for (const kpi of SEED_KPIS) {
      try {
        const res = await fetch('/api/kpis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(kpi),
        });
        if (!res.ok) {
          console.warn(`[KPIPanel] seed failed for ${kpi.id}: ${res.status}`);
        }
      } catch (err) {
        console.warn(`[KPIPanel] seed exception for ${kpi.id}`, err);
      }
    }
    queryClient.invalidateQueries({ queryKey: ['kpis'] });
  };

  const addKpiMutation = useMutation({
    mutationFn: async (suggestion: typeof AI_SUGGESTED_KPIS[0]) => {
      const res = await fetch('/api/kpis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: suggestion.id,
          name: suggestion.name,
          category: suggestion.category,
          baselineValue: suggestion.baselineValue,
          targetValue: suggestion.targetValue,
          currentValue: suggestion.currentValue,
          unit: suggestion.unit,
          description: suggestion.description,
          dataSource: suggestion.dataSource,
          dataSourceDate: suggestion.dataSourceDate,
          trend: 'stable',
        }),
      });
      if (!res.ok) throw new Error('Failed to add KPI');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kpis'] });
    },
  });

  const addedKpiIds = new Set(dbKpis.map(k => k.id));

  // Direction-aware progress ratio. Returns >0 only when current moves *toward* target.
  // Negative when current moves the wrong direction (worse than baseline).
  const getDirectionalRatio = (kpi: DbKpi): number => {
    const current = parseFloat(kpi.currentValue || '0');
    const target = parseFloat(kpi.targetValue || '0');
    const baseline = parseFloat(kpi.baselineValue || '0');
    const span = target - baseline;
    if (span === 0) return 1;
    return (current - baseline) / span;
  };

  const getStatusFromValues = (kpi: DbKpi): string => {
    const ratio = getDirectionalRatio(kpi);
    if (ratio >= 0.7) return 'on-track';
    if (ratio >= 0.4) return 'at-risk';
    return 'off-track';
  };

  const STATUS_STYLE: Record<string, { dot: string; chip: string; label: string }> = {
    'on-track':  { dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'On Track' },
    'at-risk':   { dot: 'bg-amber-500',   chip: 'bg-amber-50 text-amber-700 border-amber-200',       label: 'At Risk' },
    'off-track': { dot: 'bg-rose-500',    chip: 'bg-rose-50 text-rose-700 border-rose-200',          label: 'Off Track' },
  };

  const getProgressPercentage = (kpi: DbKpi) => {
    const ratio = getDirectionalRatio(kpi);
    return Math.max(0, Math.min(100, ratio * 100));
  };

  const getEvidenceColor = (strength: string) => {
    switch (strength) {
      case 'strong': return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      case 'moderate': return 'text-amber-700 bg-amber-50 border-amber-200';
      case 'weak': return 'text-rose-700 bg-rose-50 border-rose-200';
      default: return 'text-gray-700 bg-gray-50 border-gray-200';
    }
  };

  const formatValueWithUnit = (value: string | null, unit: string | null): string => {
    if (!value) return '—';
    const u = unit || '';
    const numeric = Number(value);
    const isNum = !isNaN(numeric) && isFinite(numeric);
    // Currency-with-magnitude → route through formatMoney so values auto-promote
    // (e.g. 10058M -> €10.06B) and floating point precision artifacts never reach the UI.
    if (isNum && (u === '€m' || u === '€M' || u === `${cs()}m` || u === `${cs()}M`)) {
      return formatMoney(numeric);
    }
    if (isNum && (u === '€bn' || u === '€B' || u === `${cs()}B`)) {
      return formatMoney(numeric * 1000);
    }
    if (u === '%') return `${value}%`;
    if (u === '€') return `€${value}`;
    if (u === 'pts') return `${value} pts`;
    return `${value}${u}`;
  };

  // Summary stats for the header strip
  const summary = useMemo(() => {
    const counts = { total: dbKpis.length, onTrack: 0, atRisk: 0, offTrack: 0 };
    dbKpis.forEach(k => {
      const s = getStatusFromValues(k);
      if (s === 'on-track') counts.onTrack++;
      else if (s === 'at-risk') counts.atRisk++;
      else counts.offTrack++;
    });
    return counts;
  }, [dbKpis]);

  // Available categories present in data
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    dbKpis.forEach(k => set.add(k.category || 'strategic'));
    return Array.from(set);
  }, [dbKpis]);

  // Reset category filter if active category disappears (e.g., on tenant switch)
  useEffect(() => {
    if (categoryFilter !== 'all' && !availableCategories.includes(categoryFilter)) {
      setCategoryFilter('all');
    }
  }, [availableCategories, categoryFilter]);

  const filteredKpis = useMemo(
    () => categoryFilter === 'all' ? dbKpis : dbKpis.filter(k => (k.category || 'strategic') === categoryFilter),
    [dbKpis, categoryFilter]
  );

  // Export currently visible KPIs as CSV
  const handleExport = () => {
    const rows = [
      ['ID', 'Name', 'Category', 'Baseline', 'Current', 'Target', 'Unit', 'Status', '% to Target', 'Source', 'Source Date'],
      ...filteredKpis.map(k => [
        k.id, k.name, k.category || '', k.baselineValue || '', k.currentValue || '',
        k.targetValue || '', k.unit || '', getStatusFromValues(k),
        Math.round(getProgressPercentage(k)).toString(),
        k.dataSource || '', k.dataSourceDate || ''
      ]),
    ];
    const csv = rows.map(r =>
      r.map(cell => /[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell).join(',')
    ).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kpis-${(config.companySlug || 'export')}-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Target className="text-[var(--color-brand-primary)]" />
            KPI Tracking & Attribution
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Focused enterprise KPI set tied to {config.companyName}'s strategic plan, with automated value attribution.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-2" onClick={() => refetchKpis()} data-testid="btn-refresh-kpis">
            <RefreshCw size={14} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={handleExport}
            disabled={dbKpis.length === 0}
            data-testid="btn-export-kpis"
          >
            <FileText size={14} />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      {dbKpis.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="kpi-summary-strip">
          <Card className="border-l-4 border-l-[var(--color-brand-primary)]">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wide">Tracked KPIs</div>
                <div className="text-2xl font-bold mt-1">{summary.total}</div>
              </div>
              <ShieldCheck className="text-[var(--color-brand-primary)]" />
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-emerald-500">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wide">On Track</div>
                <div className="text-2xl font-bold mt-1 text-emerald-600">{summary.onTrack}</div>
              </div>
              <CheckCircle2 className="text-emerald-500" />
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-amber-500">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wide">At Risk</div>
                <div className="text-2xl font-bold mt-1 text-amber-600">{summary.atRisk}</div>
              </div>
              <AlertCircle className="text-amber-500" />
            </CardContent>
          </Card>
          <Card className="border-l-4 border-l-rose-500">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wide">Off Track</div>
                <div className="text-2xl font-bold mt-1 text-rose-600">{summary.offTrack}</div>
              </div>
              <AlertOctagon className="text-rose-500" />
            </CardContent>
          </Card>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="tracking" className="gap-2" data-testid="tab-kpi-tracking">
            <BarChart3 size={16} />
            KPI Tracking
            {dbKpis.length > 0 && (
              <Badge variant="secondary" className="ml-1 text-xs">{dbKpis.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="attribution" className="gap-2" data-testid="tab-kpi-attribution">
            <PieChart size={16} />
            Attribution Analysis
          </TabsTrigger>
          <TabsTrigger value="suggestions" className="gap-2" data-testid="tab-kpi-suggestions">
            <Sparkles size={16} />
            AI Suggestions
            {AI_SUGGESTED_KPIS.length > 0 && (
              <Badge variant="secondary" className="ml-1 text-xs">{AI_SUGGESTED_KPIS.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tracking" className="mt-4 space-y-4">
          {/* Category filter pills */}
          {dbKpis.length > 0 && (
            <div className="flex flex-wrap gap-2" data-testid="kpi-category-filter">
              <button
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                  categoryFilter === 'all'
                    ? 'bg-[var(--color-brand-primary)] text-white border-transparent'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                }`}
                data-testid="filter-all"
              >
                All ({dbKpis.length})
              </button>
              {availableCategories.map(cat => {
                const meta = categoryMeta(cat);
                const count = dbKpis.filter(k => (k.category || 'strategic') === cat).length;
                return (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all flex items-center gap-1.5 ${
                      categoryFilter === cat
                        ? `${meta.bg} ${meta.color} ${meta.border} ring-1 ring-current/20`
                        : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                    }`}
                    data-testid={`filter-${cat}`}
                  >
                    {meta.icon}
                    {meta.label} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {isKpiError ? (
            <Alert variant="destructive" data-testid="error-kpis">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load KPIs</AlertTitle>
              <AlertDescription className="mt-2">
                {(kpiError as Error)?.message || "An unexpected error occurred."}
                <Button variant="outline" size="sm" className="mt-3 flex items-center gap-2" onClick={() => refetchKpis()}>
                  <RefreshCw className="h-4 w-4" /> Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="loading-kpis">
              {[1,2,3,4,5,6].map(i => (
                <div key={i} className="rounded-lg border p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  <Skeleton className="h-8 w-24" />
                  <Skeleton className="h-2 w-full rounded-full" />
                  <Skeleton className="h-3 w-40" />
                </div>
              ))}
            </div>
          ) : dbKpis.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              Initializing KPI data...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredKpis.map((kpi) => {
                const status = getStatusFromValues(kpi);
                const meta = categoryMeta(kpi.category);
                const isExpanded = expandedKpi === kpi.id;
                const isSuggested = kpi.id.startsWith('kpi-suggested');
                const stStyle = STATUS_STYLE[status];
                const progress = getProgressPercentage(kpi);
                const trendIcon = kpi.trend === 'up'
                  ? <TrendingUp size={14} className="text-emerald-600" />
                  : kpi.trend === 'down'
                    ? <TrendingDown size={14} className="text-rose-600" />
                    : <Minus size={14} className="text-gray-400" />;

                return (
                  <motion.div key={kpi.id} layout>
                    <Card
                      className={`cursor-pointer transition-all hover:shadow-md focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)] focus-visible:outline-none ${
                        isExpanded ? 'ring-2 ring-[var(--color-brand-primary)] shadow-md' : ''
                      } ${isSuggested ? 'border-emerald-200' : ''}`}
                      onClick={() => setExpandedKpi(isExpanded ? null : kpi.id)}
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      aria-label={`${kpi.name}, ${stStyle.label}, ${formatValueWithUnit(kpi.currentValue, kpi.unit)} of target ${formatValueWithUnit(kpi.targetValue, kpi.unit)}. Press Enter to ${isExpanded ? 'collapse' : 'expand'} details.`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedKpi(isExpanded ? null : kpi.id);
                        }
                      }}
                      data-testid={`kpi-card-${kpi.id}`}
                    >
                      <CardContent className="p-4">
                        {/* Top row: category chip + status dot */}
                        <div className="flex items-center justify-between mb-3">
                          <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.bg} ${meta.color} ${meta.border}`}>
                            {meta.icon}
                            {meta.label}
                          </div>
                          <div className="flex items-center gap-2">
                            {isSuggested && (
                              <Badge className="bg-emerald-100 text-emerald-700 text-[10px] gap-1 border-0">
                                <Sparkles size={9} />
                                AI Added
                              </Badge>
                            )}
                            <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${stStyle.chip}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${stStyle.dot}`} />
                              {stStyle.label}
                            </span>
                          </div>
                        </div>

                        {/* Title */}
                        <h3 className="font-semibold text-[15px] mb-1 leading-tight">{kpi.name}</h3>

                        {/* Big current value */}
                        <div className="flex items-baseline gap-2 mb-3">
                          <span className="text-2xl font-bold text-gray-900" data-testid={`kpi-current-${kpi.id}`}>
                            {formatValueWithUnit(kpi.currentValue, kpi.unit)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            / target {formatValueWithUnit(kpi.targetValue, kpi.unit)}
                          </span>
                          <span className="ml-auto">{trendIcon}</span>
                        </div>

                        {/* Progress bar */}
                        <div className="space-y-1.5">
                          <div className="relative h-2 rounded-full bg-gray-100 overflow-hidden">
                            <div
                              className={`absolute inset-y-0 left-0 rounded-full ${stStyle.dot}`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <span>Baseline {formatValueWithUnit(kpi.baselineValue, kpi.unit)}</span>
                            <span className="font-medium">{Math.round(progress)}% to target</span>
                          </div>
                        </div>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="mt-4 pt-4 border-t space-y-3 overflow-hidden"
                            >
                              {kpi.description && (
                                <p className="text-sm text-muted-foreground leading-relaxed">{kpi.description}</p>
                              )}

                              {kpi.dataSource && (
                                <div className="flex items-start gap-2 p-2 bg-blue-50 rounded-lg border border-blue-100">
                                  <BookOpen size={14} className="text-blue-600 mt-0.5 shrink-0" />
                                  <div className="text-xs">
                                    <span className="font-medium text-blue-800">Source: </span>
                                    <span className="text-blue-700">{kpi.dataSource}</span>
                                    {kpi.dataSourceDate && (
                                      <span className="text-blue-500"> ({kpi.dataSourceDate})</span>
                                    )}
                                  </div>
                                </div>
                              )}

                              {kpi.measurementFrequency && (
                                <div className="text-xs text-muted-foreground">
                                  Measured: {kpi.measurementFrequency}
                                  {kpi.lastMeasuredDate && ` | Last: ${kpi.lastMeasuredDate}`}
                                </div>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <div className="flex justify-center mt-3 -mb-1 text-gray-300">
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="attribution" className="mt-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg" data-testid="simulated-data-banner">
              <AlertOctagon size={18} className="text-amber-600 shrink-0" />
              <p className="text-sm text-amber-900">
                <span className="font-semibold">Illustrative attribution.</span> Contribution amounts and confidence scores are model-driven projections, not audited financials. Source values use the underlying KPI dataset.
              </p>
            </div>

            {ATTRIBUTION_ANALYSIS.map((analysis, idx) => (
              <motion.div
                key={analysis.initiative}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.08 }}
              >
                <Card className="hover:shadow-md transition-shadow">
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between mb-4 gap-4 flex-wrap">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-lg">{analysis.initiative}</h3>
                          <Badge className={`${getEvidenceColor(analysis.evidenceStrength)} border text-[10px] uppercase tracking-wide`}>
                            {analysis.evidenceStrength} evidence
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">Multi-KPI attribution from initiative milestones</p>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Estimated value</div>
                        <div className="text-2xl font-bold text-[var(--color-brand-primary)]">{analysis.totalValue}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {analysis.kpiImpact.map((impact, i) => (
                        <div key={i} className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                          <div className="text-[11px] text-muted-foreground uppercase tracking-wide truncate">{impact.kpi}</div>
                          <div className="flex items-center justify-between mt-1.5">
                            <span className="font-semibold text-base text-[var(--color-brand-primary)]">{impact.contribution}</span>
                            <Badge variant="outline" className="text-[10px] border-gray-300">
                              {impact.confidence}% conf
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}

            <Card className="bg-gradient-to-br from-blue-50 to-violet-50 border-blue-200">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <Sparkles className="text-violet-600 mt-1 shrink-0" />
                  <div>
                    <h4 className="font-semibold text-blue-900">AI Attribution Insight</h4>
                    <p className="text-sm text-blue-800/90 mt-1 leading-relaxed">
                      {isDefault
                        ? 'Based on multivariate analysis, Motor Claims Digitalization shows the highest attribution certainty (85-90%) due to clear temporal correlation between deployment milestones and combined ratio improvements.'
                        : configId === AXA_CONFIG_ID
                          ? 'AXA XL Cyber Specialty Underwriting and France Telematics v2 are the top two attributable contributors to 2026 Combined Ratio improvement, based on PI-level milestone alignment with 9M26 financial data. GenAI Claims STP shows the strongest forward signal for FY26 underlying earnings uplift.'
                          : `Based on multivariate analysis, ${ATTRIBUTION_ANALYSIS[0]?.initiative || 'Digital Claims Platform'} shows the highest attribution certainty (86-90%) due to clear temporal correlation between deployment milestones and operational metric improvements.`
                      }
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="suggestions" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="text-violet-500" />
                AI-Suggested KPIs
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Forward-looking metrics aligned to {config.companyName}'s strategic plan. Add to your tracked set with one click.
              </p>
              <div className="space-y-3">
                {AI_SUGGESTED_KPIS.map((suggestion, idx) => {
                  const isAdded = addedKpiIds.has(suggestion.id);
                  const meta = categoryMeta(suggestion.category);
                  return (
                    <motion.div
                      key={suggestion.id}
                      initial={{ opacity: 0, x: -16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.06 }}
                      className={`p-4 rounded-lg border transition-all ${
                        isAdded
                          ? 'bg-emerald-50 border-emerald-300'
                          : 'bg-white border-gray-200 hover:border-gray-300 hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.bg} ${meta.color} ${meta.border}`}>
                              {meta.icon}
                              {meta.label}
                            </div>
                            <h4 className="font-semibold">{suggestion.name}</h4>
                            {isAdded && (
                              <Badge className="bg-emerald-100 text-emerald-700 text-[10px] gap-1 border-0">
                                <CheckCircle2 size={10} />
                                Added
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">{suggestion.rationale}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="outline" className="text-[11px]">{suggestion.confidence}% relevance</Badge>
                          <Button
                            size="sm"
                            variant={isAdded ? "default" : "outline"}
                            className={isAdded ? "bg-emerald-600 hover:bg-emerald-700 text-white" : ""}
                            onClick={() => addKpiMutation.mutate(suggestion)}
                            disabled={isAdded || addKpiMutation.isPending}
                            data-testid={`btn-add-kpi-${suggestion.name.toLowerCase().replace(/\s+/g, '-')}`}
                          >
                            {isAdded ? <CheckCircle2 size={14} /> : <><ArrowRight size={14} className="mr-1"/>Add</>}
                          </Button>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2">
                        <div className="p-2.5 bg-gray-50 rounded border border-gray-100">
                          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Baseline</div>
                          <div className="text-sm font-semibold" data-testid={`suggested-baseline-${suggestion.id}`}>
                            {formatValueWithUnit(suggestion.baselineValue, suggestion.unit)}
                          </div>
                        </div>
                        <div className="p-2.5 bg-blue-50 rounded border border-blue-100">
                          <div className="text-[10px] uppercase tracking-wide text-blue-600">Current</div>
                          <div className="text-sm font-semibold text-blue-800" data-testid={`suggested-current-${suggestion.id}`}>
                            {formatValueWithUnit(suggestion.currentValue, suggestion.unit)}
                          </div>
                        </div>
                        <div className="p-2.5 bg-emerald-50 rounded border border-emerald-100">
                          <div className="text-[10px] uppercase tracking-wide text-emerald-700">Target</div>
                          <div className="text-sm font-semibold text-emerald-800" data-testid={`suggested-target-${suggestion.id}`}>
                            {formatValueWithUnit(suggestion.targetValue, suggestion.unit)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 p-3 bg-violet-50/60 rounded border border-violet-100 space-y-2">
                        <div className="flex items-start gap-2">
                          <Info size={13} className="text-violet-600 mt-0.5 shrink-0" />
                          <p className="text-xs text-gray-700 leading-relaxed">{suggestion.reasoning}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <BookOpen size={11} className="text-blue-600 shrink-0" />
                          <span className="text-xs text-blue-700">
                            {suggestion.dataSource} ({suggestion.dataSourceDate})
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
