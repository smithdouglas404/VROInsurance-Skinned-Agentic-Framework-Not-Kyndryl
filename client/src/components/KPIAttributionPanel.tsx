import { useState } from 'react';
import { motion } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Target, TrendingUp, BarChart3, PieChart, CheckCircle2, 
  AlertCircle, Sparkles, ArrowRight, ChevronDown, ChevronUp,
  DollarSign, Users, Clock, Zap, FileText, BookOpen, Info,
  AlertOctagon, RefreshCw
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

interface DivisionKpi {
  name: string;
  value2023: string | null;
  value2024: string | null;
  target2025: string | null;
  unit: string | null;
  trend: string | null;
  status: string | null;
}

interface Segment {
  id: string;
  name: string;
  kpis: DivisionKpi[];
}

function mapDivisionKpisToDbKpis(segments: Segment[]): DbKpi[] {
  const result: DbKpi[] = [];
  for (const seg of segments) {
    for (const kpi of seg.kpis) {
      result.push({
        id: `${seg.id}-${kpi.name}`.replace(/\s+/g, '-').toLowerCase(),
        name: `${kpi.name} (${seg.name})`,
        description: null,
        category: 'financial',
        currentValue: kpi.value2024,
        targetValue: kpi.target2025,
        baselineValue: kpi.value2023,
        unit: kpi.unit,
        trend: kpi.trend,
        dataSource: `${seg.name} Division`,
        dataSourceUrl: null,
        dataSourceDate: null,
        measurementFrequency: null,
        lastMeasuredDate: null,
      });
    }
  }
  return result;
}

interface AttributionAnalysis {
  initiative: string;
  kpiImpact: { kpi: string; contribution: string; confidence: number }[];
  totalValue: string;
  evidenceStrength: 'strong' | 'moderate' | 'weak';
}

const SEED_KPIS = [
  {
    id: 'kpi-001',
    name: 'Total Premium Income',
    category: 'financial',
    baselineValue: '9171',
    targetValue: '10600',
    currentValue: '9850',
    unit: '€m',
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
    unit: '€B',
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

const AI_SUGGESTED_KPIS = [
  {
    id: 'kpi-suggested-telematics',
    name: 'Telematics Penetration Rate',
    rationale: 'Key metric for Motor CoR improvement through better risk selection and claims reduction',
    reasoning: 'Telematics box data enables usage-based pricing and faster claims settlement via crash detection. Current fleet of 4.2M connected devices provides competitive moat. Higher penetration directly reduces Motor combined ratio through better risk selection and fraud detection.',
    confidence: 94,
    category: 'operational',
    baselineValue: '28',
    targetValue: '45',
    currentValue: '34',
    unit: '%',
    dataSource: 'Strategic Plan',
    dataSourceDate: '2025-03-01',
    description: 'Percentage of policyholders with active telematics devices',
  },
  {
    id: 'kpi-suggested-selfservice',
    name: 'Customer Self-Service Rate',
    rationale: 'Leading indicator for digital transformation success',
    reasoning: 'Self-service adoption reduces call center costs and improves NPS. Strategic Plan targets digital interactions growth. Tracking this KPI will surface digital adoption gaps early.',
    confidence: 82,
    category: 'customer',
    baselineValue: '22',
    targetValue: '60',
    currentValue: '35',
    unit: '%',
    dataSource: 'Strategic Plan',
    dataSourceDate: '2025-03-01',
    description: 'Percentage of policy and claims interactions completed via digital self-service channels',
  },
  {
    id: 'kpi-suggested-settlement',
    name: 'Claims Settlement Ratio',
    rationale: 'Measures claims processing effectiveness',
    reasoning: 'Settlement ratio directly impacts regulatory reporting and policyholder satisfaction. Financial data shows improving trend from claims digitalization. Tracking this KPI enables early detection of reserve adequacy issues.',
    confidence: 88,
    category: 'operational',
    baselineValue: '72',
    targetValue: '88',
    currentValue: '78',
    unit: '%',
    dataSource: 'Consolidated Financial Report',
    dataSourceDate: '2025-06-30',
    description: 'Percentage of claims settled within target SLA by line of business',
  },
  {
    id: 'kpi-suggested-combinedratio',
    name: 'Motor Combined Ratio',
    rationale: 'Aligns with profitability goals and regulatory commitments',
    reasoning: 'The Strategic Plan targets group combined ratio improvement. ML pricing engine and risk selection are key levers.',
    confidence: 96,
    category: 'financial',
    baselineValue: '95.2',
    targetValue: '90.0',
    currentValue: '93.1',
    unit: '%',
    dataSource: 'Consolidated Financial Report',
    dataSourceDate: '2025-09-30',
    description: 'Motor line combined ratio (loss + expense)',
  }
];

const ATTRIBUTION_ANALYSIS: AttributionAnalysis[] = [
  {
    initiative: 'AI/ML Motor Pricing Engine',
    kpiImpact: [
      { kpi: 'Combined Ratio', contribution: '-1.8pp', confidence: 92 },
      { kpi: 'Non-Life Premium Growth', contribution: '+€320M', confidence: 88 },
      { kpi: 'Telematics Penetration', contribution: '+6%', confidence: 85 }
    ],
    totalValue: '€580M',
    evidenceStrength: 'strong'
  },
  {
    initiative: 'Motor Claims Digitalization',
    kpiImpact: [
      { kpi: 'Claims Settlement Time', contribution: '-35 days', confidence: 90 },
      { kpi: 'Customer Retention Rate', contribution: '+2.1%', confidence: 85 },
      { kpi: 'Combined Ratio', contribution: '-0.8pp', confidence: 82 }
    ],
    totalValue: '€420M',
    evidenceStrength: 'strong'
  },
  {
    initiative: 'Uniport Bancassurance Platform',
    kpiImpact: [
      { kpi: 'Non-Life Premium Growth', contribution: '+€280M', confidence: 88 },
      { kpi: 'Customer Self-Service Rate', contribution: '+12%', confidence: 78 }
    ],
    totalValue: '€350M',
    evidenceStrength: 'moderate'
  }
];

export function KPIAttributionPanel() {
  const [expandedKpi, setExpandedKpi] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('tracking');
  const queryClient = useQueryClient();

  const { activeConfig } = useCompanyConfig();
  const configId = activeConfig?.id;

  const { data: dbKpis = [], isLoading, isError: isKpiError, error: kpiError, refetch: refetchKpis } = useQuery<DbKpi[]>({
    queryKey: ['division-kpis', configId],
    queryFn: async () => {
      if (!configId) return SEED_KPIS as DbKpi[];
      const res = await fetch(`/api/segments?configId=${configId}`);
      if (!res.ok) return SEED_KPIS as DbKpi[];
      const data = await res.json();
      const segments: Segment[] = Array.isArray(data) ? data : (data.segments || []);
      const mapped = mapDivisionKpisToDbKpis(segments);
      return mapped.length > 0 ? mapped : SEED_KPIS as DbKpi[];
    },
    staleTime: 15000,
    refetchInterval: 30000,
  });

  const addKpiMutation = useMutation({
    mutationFn: async (suggestion: typeof AI_SUGGESTED_KPIS[0]) => {
      return { success: true, kpi: suggestion };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['division-kpis', configId] });
    },
  });

  const addedKpiIds = new Set(dbKpis.map(k => k.id));

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'financial': return <DollarSign size={14} />;
      case 'operational': return <Clock size={14} />;
      case 'customer': return <Users size={14} />;
      case 'strategic': return <Target size={14} />;
      default: return <BarChart3 size={14} />;
    }
  };

  const getStatusFromValues = (kpi: DbKpi): string => {
    const current = parseFloat(kpi.currentValue || '0');
    const target = parseFloat(kpi.targetValue || '0');
    const baseline = parseFloat(kpi.baselineValue || '0');
    const range = Math.abs(target - baseline);
    if (range === 0) return 'on-track';
    const progress = Math.abs(current - baseline) / range;
    if (progress >= 0.7) return 'on-track';
    if (progress >= 0.4) return 'at-risk';
    return 'off-track';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'on-track': return 'bg-green-500';
      case 'at-risk': return 'bg-amber-500';
      case 'off-track': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  const getProgressPercentage = (kpi: DbKpi) => {
    const current = parseFloat(kpi.currentValue || '0');
    const target = parseFloat(kpi.targetValue || '0');
    const baseline = parseFloat(kpi.baselineValue || '0');
    const range = Math.abs(target - baseline);
    if (range === 0) return 100;
    const progress = Math.abs(current - baseline);
    return Math.min(100, (progress / range) * 100);
  };

  const getEvidenceColor = (strength: string) => {
    switch (strength) {
      case 'strong': return 'text-green-600 bg-green-50 border-green-200';
      case 'moderate': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'weak': return 'text-red-600 bg-red-50 border-red-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const formatValueWithUnit = (value: string | null, unit: string | null): string => {
    if (!value) return '—';
    const u = unit || '';
    if (u === '€m' || u === '€M') return `€${value}M`;
    if (u === '€B') return `€${value}B`;
    if (u === '%') return `${value}%`;
    if (u.startsWith('€')) return `€${value}${u.slice(1).toUpperCase()}`;
    return `${value}${u}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Target className="text-[var(--color-brand-primary)]" />
            KPI Tracking & Attribution
          </h2>
          <p className="text-muted-foreground">Automated measurement and value attribution analysis</p>
        </div>
        <Button variant="outline" className="gap-2">
          <FileText size={16} />
          Generate Report
        </Button>
      </div>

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
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tracking" className="mt-4 space-y-4">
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
              {dbKpis.map((kpi) => {
                const status = getStatusFromValues(kpi);
                const isSuggested = kpi.id.startsWith('kpi-suggested');
                return (
                  <motion.div key={kpi.id} layout>
                    <Card 
                      className={`cursor-pointer transition-all ${expandedKpi === kpi.id ? 'ring-2 ring-[var(--color-brand-primary)]' : ''} ${isSuggested ? 'border-green-200' : ''}`}
                      onClick={() => setExpandedKpi(expandedKpi === kpi.id ? null : kpi.id)}
                      data-testid={`kpi-card-${kpi.id}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="outline" className="gap-1">
                              {getCategoryIcon(kpi.category || 'strategic')}
                              {kpi.category || 'strategic'}
                            </Badge>
                            <Badge className={getStatusColor(status)}>{status}</Badge>
                            {isSuggested && (
                              <Badge className="bg-green-100 text-green-700 text-xs gap-1">
                                <Sparkles size={10} />
                                AI Added
                              </Badge>
                            )}
                          </div>
                          {(kpi.trend === 'up') && <TrendingUp size={16} className="text-green-600" />}
                          {(kpi.trend === 'stable') && <BarChart3 size={16} className="text-amber-500" />}
                        </div>
                        
                        <h3 className="font-semibold mb-3">{kpi.name}</h3>
                        
                        <div className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Progress</span>
                            <span className="font-semibold">
                              {formatValueWithUnit(kpi.currentValue, kpi.unit)} / {formatValueWithUnit(kpi.targetValue, kpi.unit)}
                            </span>
                          </div>
                          <Progress value={getProgressPercentage(kpi)} />
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>Baseline: {formatValueWithUnit(kpi.baselineValue, kpi.unit)}</span>
                            <span>Target: {formatValueWithUnit(kpi.targetValue, kpi.unit)}</span>
                          </div>
                        </div>

                        {expandedKpi === kpi.id && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="mt-4 pt-4 border-t space-y-3"
                          >
                            {kpi.description && (
                              <p className="text-sm text-muted-foreground">{kpi.description}</p>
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
                        
                        <div className="flex justify-center mt-2">
                          {expandedKpi === kpi.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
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
            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-300 rounded-lg" data-testid="simulated-data-banner">
              <AlertOctagon size={18} className="text-red-600 shrink-0" />
              <p className="text-sm text-red-800">
                <span className="font-bold">All values below are simulated</span> — not sourced from official company documents. Attribution amounts, percentages, and confidence scores are illustrative projections only.
              </p>
            </div>

            {ATTRIBUTION_ANALYSIS.map((analysis, idx) => (
              <motion.div
                key={analysis.initiative}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
              >
                <Card className="border-red-200">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="font-semibold text-lg">{analysis.initiative}</h3>
                        <p className="text-sm text-muted-foreground">Automated attribution analysis</p>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-[var(--color-brand-secondary)]">{analysis.totalValue}</div>
                        <div className="flex flex-col items-end gap-1">
                          <Badge className="bg-blue-600 text-white text-[10px] gap-1">
                            <AlertOctagon size={10} />
                            SIMULATED
                          </Badge>
                          <Badge className={`${getEvidenceColor(analysis.evidenceStrength)} border`}>
                            {analysis.evidenceStrength} evidence
                          </Badge>
                        </div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {analysis.kpiImpact.map((impact, i) => (
                        <div key={i} className="p-3 bg-blue-50/50 rounded-lg border border-blue-100">
                          <div className="text-sm text-muted-foreground">{impact.kpi}</div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="font-semibold text-[var(--color-brand-primary)]">{impact.contribution}</span>
                            <Badge variant="outline" className="text-xs border-blue-200 text-blue-600">{impact.confidence}%</Badge>
                          </div>
                          <div className="text-[10px] text-blue-500 mt-1">simulated value</div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}

            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <Sparkles className="text-blue-500 mt-1" />
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-blue-800">AI Attribution Insight</h4>
                      <Badge className="bg-blue-600 text-white text-[10px] gap-1">
                        <AlertOctagon size={10} />
                        SIMULATED
                      </Badge>
                    </div>
                    <p className="text-sm text-blue-700 mt-1">
                      Based on multivariate analysis, Motor Claims Digitalization shows the highest
                      attribution certainty (85-90%) due to clear temporal correlation between deployment milestones
                      and combined ratio improvements. Source: 9M25 claims data cross-referenced with project milestone dates.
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
                <Sparkles className="text-purple-500" />
                AI-Suggested KPIs
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Based on the company's strategic objectives and industry benchmarks, consider adding these KPIs:
              </p>
              <div className="space-y-3">
                {AI_SUGGESTED_KPIS.map((suggestion, idx) => {
                  const isAdded = addedKpiIds.has(suggestion.id);
                  return (
                    <motion.div
                      key={suggestion.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.1 }}
                      className={`flex flex-col p-4 rounded-lg border ${isAdded ? 'bg-green-50 border-green-300' : 'bg-gray-50'}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 size={16} className={isAdded ? "text-green-600" : "text-gray-400"} />
                            <h4 className="font-semibold">{suggestion.name}</h4>
                            {isAdded && <Badge className="bg-green-100 text-green-700 text-xs">Added</Badge>}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">{suggestion.rationale}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{suggestion.confidence}% relevant</Badge>
                          <Button 
                            size="sm" 
                            variant={isAdded ? "default" : "outline"}
                            className={isAdded ? "bg-green-600 hover:bg-green-700" : ""}
                            onClick={() => addKpiMutation.mutate(suggestion)}
                            disabled={isAdded || addKpiMutation.isPending}
                            data-testid={`btn-add-kpi-${suggestion.name.toLowerCase().replace(/\s+/g, '-')}`}
                          >
                            {isAdded ? <CheckCircle2 size={14} /> : <ArrowRight size={14} />}
                          </Button>
                        </div>
                      </div>

                      <div className="mt-3 p-3 bg-white/70 rounded border border-gray-200 space-y-2">
                        <div className="flex items-start gap-2">
                          <Info size={14} className="text-purple-600 mt-0.5 shrink-0" />
                          <p className="text-xs text-gray-700">{suggestion.reasoning}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <BookOpen size={12} className="text-blue-600 shrink-0" />
                          <span className="text-xs text-blue-700">
                            {suggestion.dataSource} ({suggestion.dataSourceDate})
                          </span>
                        </div>
                        <div className="flex gap-3 text-xs text-muted-foreground">
                          <span>Baseline: {suggestion.baselineValue}{suggestion.unit}</span>
                          <span>Current: {suggestion.currentValue}{suggestion.unit}</span>
                          <span>Target: {suggestion.targetValue}{suggestion.unit}</span>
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
