import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import {
  Target, CheckCircle2, TrendingUp, AlertTriangle,
  ChevronRight, ChevronDown, Bot, DollarSign,
  Building2, Repeat, Brain, AlertCircle, RefreshCw,
  Sparkles, Wrench,
} from 'lucide-react';
import { experimental_useObject as useObject } from '@ai-sdk/react';
import { formatValueInMillions } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AgentSidebar, MobileMenuButton } from '@/components/AgentSidebar';
import { RouteBreadcrumb } from '@/components/RouteBreadcrumb';
import { CrossAgentCollaboration } from '@/components/CrossAgentCollaboration';
import { CrossAgentActivityFeed } from '@/components/CrossAgentActivityFeed';
import { DrillDownDrawer } from '@/components/DrillDownDrawer';
import { useSegments } from '@/hooks/useCompanyData';
import { useSimulation } from '@/contexts/SimulationContext';
import { useAgentData } from '@/hooks/useAgentData';
import {
  type DataMode,
  type TransformedObjective,
  type TransformedEnterpriseOkr,
} from '@/lib/agentDataTransformers';
import { useOKRData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";
import { useToast } from '@/hooks/use-toast';
import { agentColors } from '@/lib/designTokens';
import { cn } from '@/lib/utils';
import { DashboardShell, DashboardSurface } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { ToolCallIntervention, type ToolCallStatus } from '@/components/agent-first/ToolCallIntervention';
import { insightSpecSchema } from '@/components/agent-first/insightSpec';

interface RawIntervention {
  id: string;
  type: string;
  severity?: string;
  title: string;
  description: string;
  projectId?: string;
  projectName?: string;
  confidence?: string;
  suggestedAction?: string;
  impact?: string;
  status: string;
  agentSource?: string;
  createdAt?: string;
}

const HIGHLIGHT_TONE: Record<string, string> = {
  positive: 'text-emerald-600',
  negative: 'text-red-600',
  neutral: 'text-gray-700',
};

function NavBar() {
  return (
    <header className="h-16 border-b border-border bg-white flex items-center px-4 md:px-8 justify-between sticky top-0 z-50">
      <div className="flex items-center gap-4 md:gap-8">
        <MobileMenuButton />
        <Link href="/">
          <CompanyLogo size="md" className="cursor-pointer whitespace-nowrap" />
        </Link>
        <nav className="hidden md:flex gap-6">
          <Link href="/dashboard" className="text-sm font-medium text-[var(--color-brand-primary)]">Dashboard</Link>
        </nav>
      </div>
    </header>
  );
}

function ObjectiveCard({ objective, mode }: { objective: TransformedObjective, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="overflow-hidden" data-testid={`objective-card-${objective.id}`}>
      <div 
        className="p-4 cursor-pointer hover:bg-gray-50 transition-colors"
        onClick={() => setExpanded(!expanded)}
        data-testid={`objective-toggle-${objective.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-14 h-14 rounded-full flex items-center justify-center text-white font-bold text-lg ${
              objective.status === 'ahead' ? 'bg-green-500' :
              objective.status === 'on-track' ? 'bg-blue-500' : 'bg-amber-500'
            }`}>
              {objective.progress}%
            </div>
            <div>
              <h3 className="font-semibold text-base">{objective.title}</h3>
              <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                <span className="flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  {objective.division}
                </span>
                <span>{objective.owner}</span>
                <span className="flex items-center gap-1 text-green-600">
                  <DollarSign className="h-3 w-3" />
                  {formatValueInMillions(objective.totalValueImpact.costSavings + objective.totalValueImpact.revenueImpact)} value
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={
              objective.status === 'ahead' ? 'default' :
              objective.status === 'on-track' ? 'secondary' : 'destructive'
            }>
              {objective.status}
            </Badge>
            {expanded ? (
              <ChevronDown className="h-5 w-5 text-gray-400" />
            ) : (
              <ChevronRight className="h-5 w-5 text-gray-400" />
            )}
          </div>
        </div>
      </div>
      
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-gray-100"
          >
            <div className="p-4 bg-gray-50">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                <div className="bg-white p-3 rounded-lg border flex items-center gap-3">
                  <DollarSign className="h-5 w-5 text-green-500" />
                  <div>
                    <p className="text-xs text-gray-500">Cost Savings</p>
                    <p className="font-bold text-green-600">{formatValueInMillions(objective.totalValueImpact.costSavings)}</p>
                  </div>
                </div>
                <div className="bg-white p-3 rounded-lg border flex items-center gap-3">
                  <TrendingUp className="h-5 w-5 text-blue-500" />
                  <div>
                    <p className="text-xs text-gray-500">Revenue Impact</p>
                    <p className="font-bold text-blue-600">{formatValueInMillions(objective.totalValueImpact.revenueImpact)}</p>
                  </div>
                </div>
              </div>

              <h4 className="font-semibold text-sm mb-3">Key Results & Linked Initiatives</h4>
              <div className="space-y-4">
                {objective.keyResults.map((kr, i) => (
                  <div key={i} className="bg-white p-4 rounded-lg border">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm">{kr.title}</span>
                      <span className="text-sm font-bold text-orange-600">{kr.progress}%</span>
                    </div>
                    <Progress value={kr.progress} className="h-1.5 mb-2" />
                    <div className="flex items-center justify-between text-xs text-gray-500 mb-3">
                      <span>Current: {kr.current}</span>
                      <span>Target: {kr.target}</span>
                    </div>
                    
                    {kr.linkedInitiatives.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <p className="text-xs font-medium text-gray-500 mb-2 flex items-center gap-1">
                          <Repeat className="h-3 w-3" />
                          Contributing Initiatives
                        </p>
                        <div className="space-y-2">
                          {kr.linkedInitiatives.map((init, j) => (
                            <div key={j} className="flex items-center justify-between p-2 bg-orange-50 rounded border border-orange-100">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-sm text-orange-800">{init.name}</span>
                                  <Badge variant={
                                    init.status === 'complete' ? 'default' :
                                    init.status === 'at-risk' ? 'destructive' : 'secondary'
                                  } className="text-[10px]">
                                    {init.status}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                                  <span>{init.division}</span>
                                  <span>Phase: {init.phase}</span>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="text-lg font-bold text-orange-600">+{init.contribution}%</span>
                                <p className="text-[10px] text-green-600">{init.valueImpact}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {kr.linkedInitiatives.length === 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <p className="text-xs text-gray-400 italic">No initiatives linked to this key result</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200">
                <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <Bot className="h-4 w-4 text-purple-500" />
                  Collaborating Agents
                </h4>
                <div className="flex flex-wrap gap-2">
                  {objective.collaboratingAgents.map((agent, i) => (
                    <div key={i} className="flex items-center gap-2 px-3 py-2 bg-purple-50 rounded-lg border border-purple-100">
                      <div className={`w-2 h-2 rounded-full ${mode === 'VRO' ? 'bg-green-500' : 'bg-gray-400'}`} />
                      <span className="font-medium text-sm text-purple-800">{agent.agentName}</span>
                      <span className="text-xs text-gray-500">{agent.lastSync}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

function EnterpriseOkrCard({ okr }: { okr: TransformedEnterpriseOkr }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="overflow-hidden border-l-4 border-l-orange-400" data-testid={`enterprise-okr-${okr.id}`}>
      <div
        className="p-4 cursor-pointer hover:bg-orange-50/50 transition-colors"
        onClick={() => setExpanded(!expanded)}
        data-testid={`enterprise-okr-toggle-${okr.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm ${
              okr.status === 'ahead' ? 'bg-green-500' :
              okr.status === 'on-track' ? 'bg-blue-500' : 'bg-amber-500'
            }`}>
              {okr.overallProgress}%
            </div>
            <div>
              <h3 className="font-semibold text-base">{okr.name}</h3>
              <p className="text-xs text-gray-500 mt-0.5">{okr.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={
              okr.status === 'ahead' ? 'default' :
              okr.status === 'on-track' ? 'secondary' : 'destructive'
            } className="text-xs capitalize">
              {okr.status.replace('-', ' ')}
            </Badge>
            <Badge variant="outline" className="text-xs">{okr.keyResults.length} KRs</Badge>
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
          </div>
        </div>
        <Progress value={okr.overallProgress} className="h-1.5 mt-3" />
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3">
              {okr.keyResults.map((kr) => (
                <div key={kr.id} className="p-3 bg-gray-50 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">{kr.name}</span>
                    <span className="text-sm font-bold text-orange-600">{kr.progress}%</span>
                  </div>
                  <Progress value={kr.progress} className="h-1.5 mb-2" />
                  <div className="flex items-center gap-4 text-xs text-gray-500">
                    <span>Current: {kr.currentValue} {kr.unit}</span>
                    <span>Target: {kr.targetValue} {kr.unit}</span>
                    <Badge variant="outline" className="text-[10px] capitalize">{kr.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

// ─── Agent-first composition helpers ──────────────────────────────────────

function OKRHero({ prompt, context, fallbackTitle, agentLabel }: {
  prompt: string;
  context: Record<string, unknown>;
  fallbackTitle: string;
  agentLabel: string;
}) {
  const { object: insight, submit, isLoading, error } = useObject({
    api: '/api/agent/insight',
    schema: insightSpecSchema,
    id: `okr-insight-${context.dataMode ?? 'live'}`,
  });

  useEffect(() => {
    submit({ prompt, context });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, JSON.stringify(context)]);

  return (
    <DashboardSurface className="relative overflow-hidden" testId="okr-hero">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at top right, rgba(249,115,22,0.12) 0%, rgba(249,115,22,0) 55%), radial-gradient(ellipse at bottom left, rgba(99,102,241,0.08) 0%, rgba(99,102,241,0) 55%)',
        }}
      />
      <div className="relative grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg flex items-center justify-center bg-orange-50 text-orange-600">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold uppercase tracking-wide text-orange-600">
              {agentLabel} · streaming
            </span>
            {isLoading && (
              <Badge variant="outline" className="text-[10px] border-0 bg-orange-50 text-orange-700">live</Badge>
            )}
          </div>
          <h2 className="text-xl font-semibold text-gray-900 tracking-tight" data-testid="okr-hero-headline">
            {insight?.headline ?? (isLoading ? 'Composing OKR read-out…' : fallbackTitle)}
          </h2>
          <p className="text-sm text-gray-700 leading-relaxed" data-testid="okr-hero-summary">
            {insight?.summary ?? (error ? `Insight failed: ${error.message}` : 'The OKR Agent is reviewing the live objective ladder…')}
          </p>
          {insight?.recommendations && insight.recommendations.length > 0 && (
            <ul className="space-y-1.5 mt-2" data-testid="okr-hero-recommendations">
              {insight.recommendations
                .filter((r): r is { title: string; rationale: string; priority?: 'critical' | 'high' | 'medium' | 'low' } =>
                  !!r && typeof r.title === 'string' && typeof r.rationale === 'string')
                .slice(0, 3)
                .map((rec, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0 text-orange-600" />
                    <span>
                      <span className="font-semibold text-gray-900">{rec.title}</span>
                      {rec.priority && (
                        <Badge variant="outline" className="ml-2 text-[10px] capitalize border-0 bg-gray-100 text-gray-700">
                          {rec.priority}
                        </Badge>
                      )}
                      <span className="block text-xs text-gray-600 mt-0.5">{rec.rationale}</span>
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </div>
        {insight?.highlights && insight.highlights.length > 0 && (
          <div className="grid grid-cols-2 gap-2 content-start" data-testid="okr-hero-highlights">
            {insight.highlights
              .filter((h): h is { label: string; value: string; delta?: string; tone?: 'positive' | 'negative' | 'neutral' } =>
                !!h && typeof h.label === 'string' && typeof h.value === 'string')
              .slice(0, 4)
              .map((h, i) => (
                <div key={i} className="rounded-lg border border-gray-200 bg-white/70 p-3">
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 truncate">{h.label}</div>
                  <div className="text-lg font-semibold text-gray-900 tracking-tight">{h.value}</div>
                  {h.delta && <div className={cn('text-[11px] mt-0.5', HIGHLIGHT_TONE[h.tone ?? 'neutral'])}>{h.delta}</div>}
                </div>
              ))}
          </div>
        )}
      </div>
    </DashboardSurface>
  );
}

function OKRInterventionStream({ onNavigate }: { onNavigate?: (projectId: string) => void }) {
  const { toast } = useToast();
  const [interventions, setInterventions] = useState<RawIntervention[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const fetchInterventions = useCallback(async () => {
    try {
      const params = new URLSearchParams({ status: 'pending', agent: 'OKR' });
      const r = await fetch(`/api/interventions?${params.toString()}`);
      if (!r.ok) return;
      const data = await r.json();
      setInterventions((data.interventions ?? []).slice(0, 6));
    } catch (e) {
      console.warn('[OKRInterventionStream] failed', e);
    }
  }, []);

  useEffect(() => {
    fetchInterventions();
    const t = setInterval(fetchInterventions, 20000);
    return () => clearInterval(t);
  }, [fetchInterventions]);

  const handleApprove = useCallback(async (id: string) => {
    setPendingId(id);
    try {
      const r = await fetch('/api/interventions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interventionId: id }),
      });
      if (!r.ok) throw new Error(await r.text());
      toast({ title: 'Intervention approved', description: 'OKR Agent cascade initiated.' });
      fetchInterventions();
    } catch (e: unknown) {
      toast({ title: 'Approval failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setPendingId(null);
    }
  }, [fetchInterventions, toast]);

  const handleDismiss = useCallback(async (id: string) => {
    setPendingId(id);
    try {
      const r = await fetch('/api/interventions/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interventionId: id }),
      });
      if (!r.ok) throw new Error(await r.text());
      toast({ title: 'Intervention dismissed' });
      fetchInterventions();
    } catch (e: unknown) {
      toast({ title: 'Dismiss failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setPendingId(null);
    }
  }, [fetchInterventions, toast]);

  return (
    <DashboardSurface compact testId="okr-intervention-stream">
      <div className="flex items-center gap-2 mb-3">
        <Wrench className="h-4 w-4 text-orange-500" />
        <span className="text-sm font-semibold text-gray-900">Pending tool calls</span>
        <Badge variant="outline" className="ml-auto text-[10px] border-0 bg-amber-100 text-amber-700">
          {interventions.length} pending
        </Badge>
      </div>
      <div className="space-y-3">
        {interventions.length === 0 && (
          <div className="text-xs text-gray-500 text-center py-4 border border-dashed rounded-md">
            No pending OKR interventions. The OKR Agent will queue tool calls here when objectives need rebalancing.
          </div>
        )}
        {interventions.map((iv) => {
          const status: ToolCallStatus = iv.status === 'pending'
            ? (pendingId === iv.id ? 'executing' : 'pending')
            : (iv.status as ToolCallStatus);
          const sev = (iv.severity ?? 'medium') as 'critical' | 'high' | 'medium' | 'low';
          return (
            <ToolCallIntervention
              key={iv.id}
              toolName="proposeIntervention"
              headline={iv.title}
              description={iv.description}
              input={{
                type: iv.type,
                severity: sev,
                projectId: iv.projectId,
                suggestedAction: iv.suggestedAction,
                impact: iv.impact,
              }}
              status={status}
              severity={sev}
              confidence={iv.confidence ? parseFloat(iv.confidence) : undefined}
              projectName={iv.projectName}
              onProjectClick={iv.projectId && onNavigate ? () => onNavigate(iv.projectId!) : undefined}
              agentSource={iv.agentSource ?? undefined}
              onApprove={() => handleApprove(iv.id)}
              onDismiss={() => handleDismiss(iv.id)}
              testId={`tool-intervention-${iv.id}`}
            />
          );
        })}
      </div>
    </DashboardSurface>
  );
}

function AgentKpiTile({
  label,
  value,
  caption,
  tone = 'neutral',
  icon,
  testId,
}: {
  label: string;
  value: string;
  caption?: string;
  tone?: 'positive' | 'negative' | 'neutral' | 'warning';
  icon?: React.ReactNode;
  testId?: string;
}) {
  const valueColor =
    tone === 'positive' ? 'text-emerald-600'
    : tone === 'negative' ? 'text-red-600'
    : tone === 'warning' ? 'text-amber-600'
    : 'text-gray-900';
  return (
    <DashboardSurface compact testId={testId}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
          <p className={cn('text-2xl font-semibold tracking-tight mt-0.5', valueColor)} data-testid={testId ? `${testId}-value` : undefined}>
            {value}
          </p>
        </div>
        {icon && <div className="text-gray-300 flex-shrink-0">{icon}</div>}
      </div>
      {caption && <p className="text-[11px] text-gray-500 mt-2">{caption}</p>}
    </DashboardSurface>
  );
}

export default function OKRDashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const [, navigate] = useLocation();
  const liveData = useAgentData('okr');
  const { data: divisions = [] } = useSegments();
  const { objectives, enterpriseOkrs, companyMetrics, isLoading, error } = useOKRData();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });
  const { companyName } = useCompanyConfig();

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'okr',
      entityName: 'OKR Agent',
      breadcrumb: ['Dashboard', 'OKR']
    });
  }, [setPageContext]);

  const { isDefault } = useCompanyConfig();
  const handleDrillDown = (entityType: string, entityId: string) => {
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8 space-y-8" data-testid="loading-okr">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="space-y-2"><Skeleton className="h-7 w-64" /><Skeleton className="h-4 w-48" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              {[1,2,3,4,5,6].map(i => (
                <Card key={i}><CardContent className="p-4 space-y-3"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-24" /><Skeleton className="h-1.5 w-full" /></CardContent></Card>
              ))}
            </div>
            <div className="space-y-4">
              {[1,2,3].map(i => <Card key={i}><CardContent className="p-4 space-y-3"><div className="flex items-center gap-4"><Skeleton className="h-14 w-14 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-48" /><Skeleton className="h-3 w-32" /></div></div></CardContent></Card>)}
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8">
            <Alert variant="destructive" data-testid="error-okr">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load OKR data</AlertTitle>
              <AlertDescription className="flex items-center justify-between">
                <span>{error instanceof Error ? error.message : 'An unexpected error occurred.'}</span>
                <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="ml-4 shrink-0">
                  <RefreshCw className="h-4 w-4 mr-1" /> Retry
                </Button>
              </AlertDescription>
            </Alert>
          </main>
        </div>
      </div>
    );
  }

  const allOkrCount = enterpriseOkrs.length + objectives.length;
  const allProgressItems = [
    ...enterpriseOkrs.map(o => o.overallProgress),
    ...objectives.map(o => o.progress)
  ];
  const avgProgress = allOkrCount > 0 ? Math.round(allProgressItems.reduce((a, b) => a + b, 0) / allOkrCount) : 0;
  const totalValue = objectives.reduce((sum, o) => sum + o.totalValueImpact.costSavings + o.totalValueImpact.revenueImpact, 0);
  const totalInitiatives = objectives.reduce((sum, o) => 
    sum + o.keyResults.reduce((s, kr) => s + kr.linkedInitiatives.length, 0), 0);

  const aheadCount = enterpriseOkrs.filter(o => o.status === 'ahead').length + objectives.filter(o => o.status === 'ahead').length;
  const onTrackCount = enterpriseOkrs.filter(o => o.status === 'on-track').length + objectives.filter(o => o.status === 'on-track').length;
  const atRiskCount = enterpriseOkrs.filter(o => o.status === 'at-risk').length + objectives.filter(o => o.status === 'at-risk').length;

  const overallProgress = liveData.metrics.avgConfidence || avgProgress;
  const totalValueAggregate = liveData.metrics.totalValue || totalValue;
  const atRiskAggregate = liveData.metrics.atRiskProjects || atRiskCount;
  const totalInitiativesAggregate = liveData.metrics.totalProjects || totalInitiatives;

  const heroPrompt =
    `Summarise ${companyName}'s OKR portfolio. ` +
    `${enterpriseOkrs.length} enterprise objectives, ${objectives.length} division OKRs, average progress ${overallProgress}%. ` +
    `Total value at stake: ${formatValueInMillions(totalValueAggregate)} across ${totalInitiativesAggregate} contributing initiatives. ` +
    `${aheadCount} ahead, ${onTrackCount} on track, ${atRiskAggregate} at risk. ` +
    `Recommend the top 3 actions an OKR lead should sequence next.`;

  const titleSlot = (
    <>
      <Target className="h-5 w-5 text-orange-600" />
      <Badge className="bg-green-100 text-green-700 gap-1">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
        </span>
        Live
      </Badge>
      <Badge variant="outline">{dataMode} Mode</Badge>
      <Badge variant="outline" className="text-[10px] border-0" style={{ background: agentColors.surface, color: agentColors.text }}>
        <Brain className="h-3 w-3 mr-1" /> Agent-first
      </Badge>
    </>
  );

  const actions = (
    <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1 shrink-0">
      <button
        onClick={() => setViewMode('realtime')}
        className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${viewMode === 'realtime' ? 'bg-white shadow-sm text-green-700' : 'text-gray-500'}`}
        data-testid="btn-realtime"
      >
        Real-time
      </button>
      <button
        onClick={() => setViewMode('snapshot')}
        className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${viewMode === 'snapshot' ? 'bg-white shadow-sm text-blue-700' : 'text-gray-500'}`}
        data-testid="btn-snapshot"
      >
        Historical Trend
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />

      <div className="flex">
        <AgentSidebar />

        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          <DashboardShell
            title="OKR Agent — Objective Ladder"
            subtitle={`Enterprise objectives, division OKRs, key results, and the initiatives feeding them across ${companyName}.`}
            titleSlot={titleSlot}
            actions={actions}
            hero={
              <OKRHero
                prompt={heroPrompt}
                context={{ mode: 'vro', dataMode, companyName }}
                fallbackTitle="OKR portfolio — performance snapshot"
                agentLabel="OKR Agent"
              />
            }
            sidecar={<OKRInterventionStream onNavigate={(id) => navigate(`/projects/${id}`)} />}
            testId="dashboard-okr"
          >
            <ActionItemsPanel title="OKR Items Needing Attention" agentFilter="OKR" />

            <div className="grid grid-cols-1 md:grid-cols-6 gap-3" data-testid="okr-kpi-strip">
              <AgentKpiTile
                label="Overall Progress"
                value={`${overallProgress}%`}
                tone="neutral"
                icon={<Target className="h-7 w-7" />}
                testId="metric-progress"
              />
              <AgentKpiTile
                label="Total Value"
                value={formatValueInMillions(totalValueAggregate)}
                caption="across all OKRs"
                tone="positive"
                icon={<DollarSign className="h-7 w-7" />}
                testId="metric-value"
              />
              <AgentKpiTile
                label="Ahead"
                value={String(aheadCount)}
                caption="exceeding targets"
                tone="positive"
                icon={<TrendingUp className="h-7 w-7" />}
                testId="metric-ahead"
              />
              <AgentKpiTile
                label="On Track"
                value={String(onTrackCount)}
                caption="meeting targets"
                tone="neutral"
                icon={<CheckCircle2 className="h-7 w-7" />}
                testId="metric-on-track"
              />
              <AgentKpiTile
                label="At Risk"
                value={String(atRiskAggregate)}
                caption="needs attention"
                tone={atRiskAggregate > 0 ? 'warning' : 'positive'}
                icon={<AlertTriangle className="h-7 w-7" />}
                testId="metric-at-risk"
              />
              <AgentKpiTile
                label="Linked Initiatives"
                value={String(totalInitiativesAggregate)}
                caption="contributing"
                tone="neutral"
                icon={<Repeat className="h-7 w-7" />}
                testId="metric-initiatives"
              />
            </div>

            <AIRecommendations agentType="okr" />

            {enterpriseOkrs.length > 0 && (
              <AgentWidgetCard
                title="Enterprise OKRs"
                subtitle="Top-of-house objectives — expand to inspect key results"
                icon={<Target className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-[10px]">{enterpriseOkrs.length} objectives</Badge>}
                testId="card-enterprise-okrs"
                commentary={{
                  agentName: 'OKR Agent',
                  commentary: `Enterprise OKRs hold ${enterpriseOkrs.filter((o) => o.status === 'on-track').length} on-track and ${enterpriseOkrs.filter((o) => o.status === 'at-risk').length} at-risk. The OKR Agent watches for cascading drift from these objectives down to division KRs.`,
                  reasoning: 'Status is computed from the weighted progress of each OKR\'s key results. At-risk thresholds use the same envelope as initiative scoring.',
                  sources: [{ label: 'Enterprise OKR ladder', caption: `${enterpriseOkrs.length} top-level objectives` }],
                  confidence: 0.76,
                  compact: true,
                }}
              >
                <div className="space-y-3">
                  {enterpriseOkrs.map((okr) => (
                    <EnterpriseOkrCard key={okr.id} okr={okr} />
                  ))}
                </div>
              </AgentWidgetCard>
            )}

            <AgentWidgetCard
              title="Division OKRs"
              subtitle="Click any objective to inspect key results and contributing initiatives"
              icon={<Building2 className="h-4 w-4" />}
              badges={<Badge variant="outline" className="text-[10px]">{objectives.length} OKRs</Badge>}
              testId="card-division-okrs"
              commentary={{
                agentName: 'OKR Agent',
                commentary: atRiskCount > 0
                  ? `${atRiskCount} division OKRs are at risk. Priority is on objectives whose contributing initiatives are also flagged at-risk by the TMO Agent — those are the cascade points.`
                  : `All division OKRs are on track or ahead. Capacity headroom can be reinvested into stretch KRs flagged by the OKR Agent next sync.`,
                reasoning: 'Status combines the rolled-up KR progress with the status of contributing initiatives. Cross-agent signals from TMO are weighted at 0.4×.',
                sources: [{ label: 'Division OKRs × contributing initiatives', caption: `${objectives.length} OKRs · ${totalInitiatives} initiatives` }],
                confidence: 0.71,
                compact: true,
              }}
            >
              <div className="space-y-3">
                {objectives.map((objective) => (
                  <ObjectiveCard key={objective.id} objective={objective} mode={dataMode} />
                ))}
              </div>
            </AgentWidgetCard>

            <GenerativeWidget
              endpoint="/api/agent/widget"
              prompt={`Compose a chart that distributes the ${enterpriseOkrs.length + objectives.length} objectives across status buckets (ahead / on-track / at-risk). Use a pie chart with green/blue/amber colors. Include a 1-2 sentence OKR Agent commentary on the distribution and what action follows.`}
              context={{ mode: 'vro', dataMode, companyName, totalOkrs: enterpriseOkrs.length + objectives.length }}
              id={`gen-widget-okr-${dataMode}`}
              initialTitle="Composing OKR status mix…"
              testId="generative-widget-okr"
            />

            <AgentWidgetCard
              title="Cross-Agent Activity"
              subtitle="Recent collaboration across OKR, TMO, FinOps, and Governance agents"
              icon={<Brain className="h-4 w-4" />}
              testId="card-cross-agent-activity"
            >
              <CrossAgentActivityFeed maxItems={5} compact />
            </AgentWidgetCard>

            <CrossAgentCollaboration />
          </DashboardShell>
        </main>
      </div>

      <DrillDownDrawer
        isOpen={drillDownOpen}
        onClose={() => setDrillDownOpen(false)}
        entityType={drillDownEntity.type}
        entityId={drillDownEntity.id}
      />
    </div>
  );
}
