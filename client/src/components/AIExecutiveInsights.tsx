import { useState } from "react";
import { formatBudgetAggregate } from "@shared/projectBudget";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Brain, 
  AlertTriangle, 
  TrendingUp, 
  Lightbulb, 
  Target,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  ArrowUpRight,
  Clock,
  Zap,
  Shield,
  BarChart3,
  BookOpen,
  ExternalLink
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { DrillDownDrawer, type InsightDrilldownData } from "@/components/DrillDownDrawer";
import { usePortfolioMetrics } from "@/hooks/usePortfolioMetrics";
import { getActiveCurrencySymbol } from "@/lib/utils";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import type { ReStrategyBrief } from "@shared/reStrategyBrief";

interface ExecutiveInsight {
  headline: string;
  portfolioHealth: 'green' | 'amber' | 'red';
  healthSummary: string;
  keyRisks: Array<{
    title: string;
    impact: string;
    mitigation: string;
    severity: 'high' | 'medium' | 'low';
    linkedEntity?: string;
    linkedProjectId?: string;
    evidenceId?: string;
    classification?: 'proposed risk';
    sources?: ExecutiveEvidenceSource[];
  }>;
  opportunities: Array<{
    title: string;
    potentialValue: string;
    action: string;
    linkedEntity?: string;
    linkedProjectId?: string;
    evidenceId?: string;
    classification?: 'proposed opportunity';
    sources?: ExecutiveEvidenceSource[];
  }>;
  recommendations: Array<{
    action: string;
    rationale: string;
    priority: 'urgent' | 'high' | 'medium';
    actionRef?: string;
  }>;
  kpiHighlights: Array<{
    name: string;
    status: 'on-track' | 'at-risk' | 'off-track';
    delta: string;
  }>;
  generatedAt: string;
  reStrategyBrief?: ReStrategyBrief | null;
}

interface ExecutiveEvidenceSource {
  label: string;
  title: string;
  url: string;
  period: string;
  freshness: string;
  provenance: 'reviewed annual report';
}

export function ExecutiveSourceCitations({ sources }: { sources?: ExecutiveEvidenceSource[] }) {
  if (!sources?.length) return null;
  return (
    <div className="mt-2 pt-2 border-t border-slate-100 space-y-1.5" data-testid="executive-source-citations">
      {sources.map(source => (
        <a
          key={`${source.url}-${source.title}-${source.period}`}
          href={source.url}
          target="_blank"
          rel="noreferrer"
          onClick={event => event.stopPropagation()}
          className="block rounded bg-slate-50 px-2 py-1.5 text-[10px] text-slate-600 hover:bg-slate-100 hover:text-blue-700"
          title={`${source.provenance}: ${source.title}`}
        >
          <span className="flex items-center gap-1 font-semibold">
            <BookOpen className="h-3 w-3 shrink-0" />
            {source.label}
            <ExternalLink className="h-2.5 w-2.5 ml-auto shrink-0" />
          </span>
          <span className="block mt-0.5 text-slate-500">{source.freshness}</span>
        </a>
      ))}
    </div>
  );
}

async function fetchExecutiveInsights(configId: string): Promise<ExecutiveInsight> {
  const res = await tenantFetch('/api/insights/executive', {
    headers: { 'x-config-id': configId },
  });
  if (!res.ok) throw new Error('Failed to fetch insights');
  return res.json();
}

async function refreshExecutiveInsights(configId: string): Promise<ExecutiveInsight> {
  const res = await tenantFetch('/api/insights/executive/refresh', {
    method: 'POST',
    headers: { 'x-config-id': configId },
  });
  if (!res.ok) throw new Error('Failed to refresh insights');
  return res.json();
}

const healthColors = {
  green: { bg: 'bg-emerald-500', text: 'text-emerald-700', light: 'bg-emerald-50', border: 'border-emerald-200' },
  amber: { bg: 'bg-amber-500', text: 'text-amber-700', light: 'bg-amber-50', border: 'border-amber-200' },
  red: { bg: 'bg-red-500', text: 'text-red-700', light: 'bg-red-50', border: 'border-red-200' }
};

const severityColors = {
  high: 'bg-red-100 text-red-800 border-red-200',
  medium: 'bg-amber-100 text-amber-800 border-amber-200',
  low: 'bg-blue-100 text-blue-800 border-blue-200'
};

const priorityColors = {
  urgent: 'bg-red-600 text-white',
  high: 'bg-orange-500 text-white',
  medium: 'bg-blue-500 text-white'
};

const kpiStatusColors = {
  'on-track': 'text-emerald-600 bg-emerald-50',
  'at-risk': 'text-amber-600 bg-amber-50',
  'off-track': 'text-red-600 bg-red-50'
};

const EXECUTIVE_INSIGHTS_CACHE_REVISION = "source-backed-executive-v2";

export function AIExecutiveInsights() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const companyConfig = useCompanyConfig();
  const isCompanyConfigResolved = useCompanyConfigResolved();
  
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerEntity, setDrawerEntity] = useState<{ type: string; id: string } | null>(null);
  const [drawerInsightData, setDrawerInsightData] = useState<InsightDrilldownData | undefined>(undefined);
  const [isExpanded, setIsExpanded] = useState(false);
  const executiveInsightsQueryKey = [
    'executive-insights',
    companyConfig.id,
    EXECUTIVE_INSIGHTS_CACHE_REVISION,
  ] as const;

  const openDrilldown = (type: string, id: string, insightData?: InsightDrilldownData) => {
    setDrawerEntity({ type, id });
    setDrawerInsightData(insightData);
    setDrawerOpen(true);
  };

  const { data: insights, isLoading, error } = useQuery<ExecutiveInsight>({
    queryKey: executiveInsightsQueryKey,
    queryFn: () => fetchExecutiveInsights(companyConfig.id),
    enabled: isCompanyConfigResolved,
    staleTime: 24 * 60 * 60 * 1000,
    refetchOnWindowFocus: false
  });

  const { data: portfolioMetrics } = usePortfolioMetrics();
  const budgetAtRiskSummary = portfolioMetrics?.financial.budgetAtRiskSummary;
  const budgetAtRiskEpicCount = portfolioMetrics?.financial.budgetAtRiskEpicCount ?? 0;

  const refreshMutation = useMutation({
    mutationFn: () => refreshExecutiveInsights(companyConfig.id),
    onSuccess: (data) => {
      queryClient.setQueryData(executiveInsightsQueryKey, data);
    }
  });

  const toggleExpanded = () => {
    setIsExpanded((expanded) => !expanded);
  };

  const handleRiskClick = (risk: ExecutiveInsight["keyRisks"][number]) => {
    const riskId = risk.title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 40);
    
    const relatedItems: InsightDrilldownData['relatedItems'] = [];
    if (risk.linkedProjectId) {
      relatedItems.push({
        id: risk.linkedProjectId,
        name: risk.linkedEntity || risk.linkedProjectId,
        type: 'Project',
        entityType: 'project',
        entityId: risk.linkedProjectId,
        status: 'active',
      });
    }

    openDrilldown('risk', riskId, {
      title: risk.title,
      subtitle: `${risk.classification === 'proposed risk' ? 'Proposed risk' : 'Risk'} · Severity: ${risk.severity.toUpperCase()}`,
      description: `${risk.impact}\n\n${risk.mitigation}`,
      aiInsight: risk.classification === 'proposed risk'
        ? `This is a discussion proposal informed by reviewed source evidence, not an asserted incident or forecast. Severity for discussion: ${risk.severity}.`
        : `This risk was identified by the AI Executive Intelligence engine based on current portfolio data and strategic plan targets. Severity: ${risk.severity}.`,
      actions: [
        { id: `${riskId}-investigate`, label: 'Investigate Root Cause', description: 'Analyze underlying factors driving this risk' },
        { id: `${riskId}-mitigate`, label: 'Review Mitigation Plan', description: risk.mitigation },
        { id: `${riskId}-escalate`, label: 'Escalate to Steering Committee', description: 'Raise visibility with executive sponsors' },
      ],
      relatedItems,
      metrics: [
        { label: 'Severity', value: risk.severity.toUpperCase(), color: risk.severity === 'high' ? 'red' : risk.severity === 'medium' ? 'amber' : 'blue' },
        { label: 'Status', value: 'Active', trend: 'stable' },
      ],
    });
  };

  const handleOpportunityClick = (opp: ExecutiveInsight["opportunities"][number]) => {
    const oppId = opp.title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 40);
    
    const relatedItems: InsightDrilldownData['relatedItems'] = [];
    if (opp.linkedProjectId) {
      relatedItems.push({
        id: opp.linkedProjectId,
        name: opp.linkedEntity || opp.linkedProjectId,
        type: 'Project',
        entityType: 'project',
        entityId: opp.linkedProjectId,
        status: 'active',
      });
    }

    openDrilldown('opportunity', oppId, {
      title: opp.title,
      subtitle: `Potential Value: ${opp.potentialValue}`,
      description: opp.action,
      aiInsight: opp.classification === 'proposed opportunity'
        ? `This is a discussion proposal informed by reviewed source evidence, not a forecast or announced commitment. Reported evidence: ${opp.potentialValue}.`
        : `This opportunity was identified by the AI Executive Intelligence engine. Estimated value: ${opp.potentialValue}.`,
      actions: [
        { id: `${oppId}-evaluate`, label: 'Evaluate Opportunity', description: 'Assess feasibility, resource requirements, and timeline' },
        { id: `${oppId}-plan`, label: 'Create Action Plan', description: opp.action },
        { id: `${oppId}-assign`, label: 'Assign Ownership', description: 'Designate responsible team and budget allocation' },
      ],
      relatedItems,
      metrics: [
        { label: 'Potential Value', value: opp.potentialValue, color: 'teal' },
        { label: 'Status', value: 'Identified', trend: 'up' },
      ],
    });
  };

  const handleLinkedProjectClick = (e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    openDrilldown('project', projectId);
  };

  const handleActionClick = (rec: { action: string; rationale: string; priority: string; actionRef?: string }) => {
    const actionId = rec.action.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 40);
    
    const relatedItems: InsightDrilldownData['relatedItems'] = [];
    if (rec.actionRef) {
      const parts = rec.actionRef.split(':');
      if (parts.length >= 2 && parts[1]) {
        relatedItems.push({
          id: parts[1],
          name: parts[1].replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          type: parts[0] === 'OPEN_PROJECT' ? 'Project' : parts[0],
          entityType: parts[0] === 'OPEN_PROJECT' ? 'project' : parts[0].toLowerCase(),
          entityId: parts[1],
          status: 'active',
        });
      }
    }

    openDrilldown('action', actionId, {
      title: rec.action,
      subtitle: `Priority: ${rec.priority.toUpperCase()}`,
      description: rec.rationale,
      aiInsight: `This recommendation was generated by the AI Executive Intelligence engine based on portfolio performance analysis. Priority: ${rec.priority}.`,
      actions: [
        { id: `${actionId}-execute`, label: 'Execute Action', description: rec.rationale },
        { id: `${actionId}-track`, label: 'Track Progress', description: 'Monitor execution status and outcomes' },
        { id: `${actionId}-review`, label: 'Schedule Review', description: 'Set up a review checkpoint for this recommendation' },
      ],
      relatedItems,
      metrics: [
        { label: 'Priority', value: rec.priority.toUpperCase(), color: rec.priority === 'urgent' ? 'red' : rec.priority === 'high' ? 'amber' : 'blue' },
        { label: 'Status', value: 'Pending', trend: 'stable' },
      ],
    });
  };

  const keyRisks = insights?.keyRisks || [];
  const opportunities = insights?.opportunities || [];
  const recommendations = insights?.recommendations || [];
  const kpiHighlights = insights?.kpiHighlights || [];

  if (!isCompanyConfigResolved || isLoading) {
    return (
      <Card className="mb-6 border border-blue-100 bg-gradient-to-r from-blue-50/30 to-white">
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-50">
                <Brain className="h-5 w-5 text-blue-500 animate-pulse" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-700">AI Executive Intelligence</p>
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Analyzing portfolio data...
                </p>
              </div>
            </div>
            <Skeleton className="h-6 w-24" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error || !insights) {
    return (
      <Card className="mb-6 border-2 border-red-200 bg-gradient-to-r from-red-50/30 to-white">
        <CardContent className="py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-50">
                <Brain className="h-5 w-5 text-red-500" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900 flex items-center gap-2">
                  AI Executive Intelligence
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-100 border border-red-300 text-[10px] font-bold text-red-700">Anthropic Offline</span>
                </p>
                <p className="text-xs text-red-600">Unable to reach Anthropic API — insights unavailable</p>
              </div>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              className="border-red-200 text-red-700 hover:bg-red-50"
              onClick={() => refreshMutation.mutate()}
              disabled={refreshMutation.isPending}
            >
              <RefreshCw className={`h-3 w-3 mr-1 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const health = healthColors[insights.portfolioHealth];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="mb-6"
    >
      <Card className={`border-2 ${health.border} bg-gradient-to-br from-slate-50 to-white shadow-lg`}>
        <CardHeader 
          className="pb-3 cursor-pointer hover:bg-gray-50/50 transition-colors"
          onClick={toggleExpanded}
          data-testid="accordion-ai-insights-header"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg ${health.light}`}>
                <Brain className={`h-6 w-6 ${health.text}`} />
              </div>
              <div>
                <CardTitle className="text-lg font-semibold text-gray-900 flex flex-wrap items-center gap-2">
                  AI Executive Intelligence
                   <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 border border-blue-300 text-[10px] font-bold text-blue-700">
                     Grounded intelligence
                   </span>
                   <Badge
                     variant="outline"
                     className={`text-xs ${health.light} ${health.text} border-0`}
                     title="Company portfolio health"
                   >
                    <span className={`w-2 h-2 rounded-full ${health.bg} mr-1`} />
                    {insights.portfolioHealth.toUpperCase()}
                  </Badge>
                </CardTitle>
                <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                  <Clock className="h-3 w-3" />
                  Generated {new Date(insights.generatedAt).toLocaleTimeString()}
                  {!isExpanded && <span className="ml-2 text-blue-500">Click to expand</span>}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {budgetAtRiskEpicCount > 0 && (
                <div
                  className="hidden sm:flex flex-col items-end px-3 py-1.5 rounded-lg bg-red-50 border border-red-200"
                  data-testid="header-budget-at-risk"
                >
                  <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-red-500">
                    <AlertTriangle className="h-3 w-3" />
                    Budget at Risk
                  </div>
                  <div className="text-base font-bold text-red-700 leading-tight" data-testid="header-text-budget-at-risk">
                    {budgetAtRiskSummary ? formatBudgetAggregate(budgetAtRiskSummary) : "Not recorded"}
                  </div>
                  <div className="text-[10px] text-red-500 leading-tight" data-testid="header-text-budget-at-risk-detail">
                    {budgetAtRiskEpicCount} amber/red epics · explicit units only, no FX
                  </div>
                </div>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => { e.stopPropagation(); refreshMutation.mutate(); }}
                disabled={refreshMutation.isPending}
                className="text-gray-500 hover:text-blue-600"
                data-testid="button-refresh-insights"
              >
                <RefreshCw className={`h-4 w-4 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
              </Button>
              <motion.div
                animate={{ rotate: isExpanded ? 180 : 0 }}
                transition={{ duration: 0.2 }}
              >
                <ChevronDown className={`h-5 w-5 ${health.text}`} />
              </motion.div>
            </div>
          </div>
        </CardHeader>

        <AnimatePresence>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3 }}
              style={{ overflow: "hidden" }}
            >
              <CardContent className="space-y-5">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`p-4 rounded-lg ${health.light} border ${health.border}`}
          >
            <h3 className={`text-lg font-semibold ${health.text} mb-2`}>
              {insights.headline}
            </h3>
            <p className="text-sm text-gray-700">{insights.healthSummary}</p>
          </motion.div>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {kpiHighlights.map((kpi, i) => (
              <motion.div
                key={kpi.name}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.1 }}
                className={`flex-shrink-0 px-3 py-2 rounded-lg ${kpiStatusColors[kpi.status]} border`}
                data-testid={`kpi-highlight-${i}`}
              >
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" />
                  <span className="text-sm font-medium">{kpi.name}</span>
                </div>
                <p className="text-xs mt-1">{kpi.delta}</p>
              </motion.div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="h-4 w-4" />
                <h4 className="font-semibold text-sm">Key Risks</h4>
              </div>
              {keyRisks.map((risk, i) => (
                <motion.div
                 key={risk.evidenceId || `${risk.title}-${i}`}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 + i * 0.1 }}
                  className="p-3 rounded-lg bg-white border border-gray-200 hover:border-red-300 hover:shadow-sm transition-all cursor-pointer"
                  onClick={() => handleRiskClick(risk)}
                  data-testid={`risk-card-${i}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-gray-900">{risk.title}</span>
                    <Badge className={`text-xs ${severityColors[risk.severity]} border`}>
                      {risk.severity}
                    </Badge>
                  </div>
                   {risk.classification && (
                     <Badge variant="outline" className="mb-1 text-[10px] font-medium text-slate-600">
                       Proposal · not an asserted incident
                     </Badge>
                   )}
                  <p className="text-xs text-red-600 font-medium mb-1">{risk.impact}</p>
                  <p className="text-xs text-gray-600">{risk.mitigation}</p>
                  {risk.linkedEntity && (
                    <p className="text-xs mt-1 flex items-center gap-1">
                      <Shield className="h-3 w-3 text-gray-400" />
                      {risk.linkedProjectId ? (
                        <span 
                          className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer font-medium"
                          onClick={(e) => handleLinkedProjectClick(e, risk.linkedProjectId!)}
                          data-testid={`risk-project-link-${i}`}
                        >
                          {risk.linkedEntity} <ArrowUpRight className="h-3 w-3 inline" />
                        </span>
                      ) : (
                        <span className="text-gray-400">{risk.linkedEntity}</span>
                      )}
                    </p>
                  )}
                   <ExecutiveSourceCitations sources={risk.sources} />
                </motion.div>
              ))}
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <Lightbulb className="h-4 w-4" />
                <h4 className="font-semibold text-sm">Opportunities</h4>
              </div>
              {opportunities.map((opp, i) => (
                <motion.div
                 key={opp.evidenceId || `${opp.title}-${i}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.1 }}
                  className="p-3 rounded-lg bg-white border border-gray-200 hover:border-emerald-300 hover:shadow-sm transition-all cursor-pointer"
                  onClick={() => handleOpportunityClick(opp)}
                  data-testid={`opportunity-card-${i}`}
                >
                  <span className="text-sm font-medium text-gray-900">{opp.title}</span>
                   {opp.classification && (
                     <div>
                       <Badge variant="outline" className="mt-1 text-[10px] font-medium text-slate-600">
                         Proposal · not a forecast
                       </Badge>
                     </div>
                   )}
                  <p className="text-xs text-emerald-600 font-medium mt-1">{opp.potentialValue}</p>
                  <p className="text-xs text-gray-600 mt-1">{opp.action}</p>
                  {opp.linkedEntity && (
                    <p className="text-xs mt-1 flex items-center gap-1">
                      <Target className="h-3 w-3 text-gray-400" />
                      {opp.linkedProjectId ? (
                        <span 
                          className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer font-medium"
                          onClick={(e) => handleLinkedProjectClick(e, opp.linkedProjectId!)}
                          data-testid={`opportunity-project-link-${i}`}
                        >
                          {opp.linkedEntity} <ArrowUpRight className="h-3 w-3 inline" />
                        </span>
                      ) : (
                        <span className="text-gray-400">{opp.linkedEntity}</span>
                      )}
                    </p>
                  )}
                   <ExecutiveSourceCitations sources={opp.sources} />
                </motion.div>
              ))}
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 text-blue-700">
                <Zap className="h-4 w-4" />
                <h4 className="font-semibold text-sm">Recommended Actions</h4>
              </div>
              {recommendations.map((rec, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.1 }}
                  className="p-3 rounded-lg bg-white border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all cursor-pointer group"
                  onClick={() => handleActionClick(rec)}
                  data-testid={`recommendation-card-${i}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-gray-900 group-hover:text-blue-700 transition-colors">
                      {rec.action}
                    </span>
                    <Badge className={`text-xs ${priorityColors[rec.priority]} shrink-0`}>
                      {rec.priority}
                    </Badge>
                  </div>
                  <p className="text-xs text-gray-600">{rec.rationale}</p>
                  {rec.actionRef && (
                    <div className="flex items-center gap-1 mt-2 text-xs text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ArrowUpRight className="h-3 w-3" />
                      <span>Click to navigate</span>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          </div>
              </CardContent>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
      
      {drawerEntity && (
        <DrillDownDrawer
          isOpen={drawerOpen}
          onClose={() => {
            setDrawerOpen(false);
            setDrawerEntity(null);
            setDrawerInsightData(undefined);
          }}
          entityType={drawerEntity.type}
          entityId={drawerEntity.id}
          insightData={drawerInsightData}
        />
      )}
    </motion.div>
  );
}
