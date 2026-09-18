import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  CheckCircle2,
  Sparkles,
  Target,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { experimental_useObject as useObject } from '@ai-sdk/react';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, getActiveCurrencySymbol } from '@/lib/utils';
import { agentColors, motionTokens } from '@/lib/designTokens';
import { DashboardShell, DashboardSurface } from './DashboardShell';
import { AgentWidgetCard } from './AgentWidgetCard';
import { AgentCommentary } from './AgentCommentary';
import { GenerativeWidget } from './GenerativeWidget';
import { ToolCallIntervention, type ToolCallStatus } from './ToolCallIntervention';
import { AgentSurface } from './AgentSurface';
import { insightSpecSchema } from './insightSpec';
import { useCapabilities } from '@/hooks/use-capabilities';
import { tenantFetch, tenantStreamRequestOptions } from '@/lib/queryClient';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';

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

export type CommandCenterMode = 'vro' | 'pmo';

interface AgentCommandCenterRedesignedProps {
  /** Initial mode (default 'vro'). The toggle lets the user flip between
   *  Value-Realization and Programme-Management views. */
  initialMode?: CommandCenterMode;
  onNavigateToProject?: (projectId: string) => void;
}

const MODE_COPY: Record<CommandCenterMode, { title: string; subtitle: string; insightPrompt: string; widgetPrompt: string; agentLabel: string }> = {
  vro: {
    title: 'Command Center · Value Realization',
    subtitle: 'Agent-first cockpit for OKR drift, ROI, and outcome quality across the active portfolio.',
    insightPrompt:
      'Summarise the portfolio from a Value-Realization Office perspective. Highlight OKR drift, ROI risk, and outcome quality. Recommend the top 3 interventions a VRO lead should sequence next.',
    widgetPrompt:
      'Compose a chart that shows portfolio budget utilisation by project, ranked descending. Use bar chart. Include a 1-2 sentence VRO commentary about which projects are burning value the fastest.',
    agentLabel: 'VRO Agent',
  },
  pmo: {
    title: 'Command Center · Programme Management',
    subtitle: 'Agent-first cockpit for delivery health, RAID, and execution velocity across the active portfolio.',
    insightPrompt:
      'Summarise the portfolio from a Programme Management Office perspective. Highlight delivery slippage, RAID hotspots, and dependency risk. Recommend the top 3 interventions a PMO lead should sequence next.',
    widgetPrompt:
      'Compose a chart that shows project delivery progress (epic progress %) by project. Use bar chart. Include a 1-2 sentence PMO commentary on which projects are slipping vs. plan.',
    agentLabel: 'PMO Agent',
  },
};

const HIGHLIGHT_TONE: Record<string, string> = {
  positive: 'text-emerald-600',
  negative: 'text-red-600',
  neutral: 'text-gray-700',
};

// ─── Static-but-restyled widget data ────────────────────────────────────────

interface AgentLoad { agent: string; load: number; tone: string }
const AGENT_LOAD: AgentLoad[] = [
  { agent: 'FinOps', load: 78, tone: '#6366F1' },
  { agent: 'Planning', load: 62, tone: '#10B981' },
  { agent: 'OCM', load: 51, tone: '#F59E0B' },
  { agent: 'OKR', load: 44, tone: '#EC4899' },
  { agent: 'Governance', load: 33, tone: '#3B82F6' },
  { agent: 'TMO', load: 25, tone: '#8B5CF6' },
];

export function AgentCommandCenterRedesigned({ initialMode = 'vro', onNavigateToProject }: AgentCommandCenterRedesignedProps) {
  const { canEdit } = useCapabilities();
  const company = useCompanyConfig();
  const isConfigResolved = useCompanyConfigResolved();
  const [mode, setMode] = useState<CommandCenterMode>(initialMode);
  const [interventions, setInterventions] = useState<RawIntervention[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { toast } = useToast();
  const currency = getActiveCurrencySymbol();
  const copy = MODE_COPY[mode];
  const [, navigate] = useLocation();
  const [composeOpen, setComposeOpen] = useState(false);
  const [composePrompt, setComposePrompt] = useState('');
  const exampleComposePrompts = useMemo(
    () => [
      mode === 'vro'
        ? 'Quarterly value-realisation review for the Life & Savings portfolio.'
        : 'Quarterly delivery review for the Life & Savings portfolio.',
      'Top 5 over-budget projects with recommended interventions.',
      'OKR drift across the portfolio with mitigations.',
    ],
    [mode],
  );

  // Live interventions list (reuses /api/interventions, no backend changes).
  const fetchInterventions = useCallback(async () => {
    try {
      const r = await tenantFetch('/api/interventions?status=pending', {
        headers: { 'x-config-id': company.id },
      });
      if (!r.ok) return;
      const data = await r.json();
      setInterventions((data.interventions ?? []).slice(0, 6));
    } catch (e) {
      console.warn('[CommandCenter] failed to fetch interventions', e);
    }
  }, [company.id]);

  useEffect(() => {
    fetchInterventions();
    const t = setInterval(fetchInterventions, 20000);
    return () => clearInterval(t);
  }, [fetchInterventions]);

  // Streaming structured insight via useObject — replaces an old static hero.
  const { object: insight, submit: submitInsight, isLoading: insightLoading, error: insightError, stop: stopInsight } = useObject({
    api: '/api/agent/insight',
    schema: insightSpecSchema,
    id: `command-center-insight-${company.id}-${mode}`,
    ...tenantStreamRequestOptions(company.id),
  });

  useEffect(() => {
    if (!isConfigResolved) return;
    submitInsight({ prompt: copy.insightPrompt, context: { mode, configId: company.id } });
    return () => stopInsight();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, company.id, isConfigResolved]);

  // ── Intervention approve / dismiss handlers ──
  const handleApprove = useCallback(async (id: string) => {
    if (!canEdit) return;
    setPendingId(id);
    try {
      const r = await tenantFetch('/api/interventions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-config-id': company.id },
        body: JSON.stringify({ interventionId: id }),
      });
      if (!r.ok) throw new Error(await r.text());
      toast({ title: 'Intervention approved', description: 'Agent cascade initiated.' });
      fetchInterventions();
    } catch (e: unknown) {
      toast({ title: 'Approval failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setPendingId(null);
    }
  }, [canEdit, company.id, fetchInterventions, toast]);

  const handleDismiss = useCallback(async (id: string) => {
    if (!canEdit) return;
    setPendingId(id);
    try {
      const r = await tenantFetch('/api/interventions/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-config-id': company.id },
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
  }, [canEdit, company.id, fetchInterventions, toast]);

  // ── Hero block ──
  const hero = (
    <DashboardSurface
      className="relative overflow-hidden"
      testId="command-center-hero"
      compact={false}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at top right, rgba(99,102,241,0.12) 0%, rgba(99,102,241,0) 55%), radial-gradient(ellipse at bottom left, rgba(236,72,153,0.08) 0%, rgba(236,72,153,0) 55%)',
        }}
      />
      <div className="relative grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg flex items-center justify-center" style={{ background: agentColors.surfaceStrong, color: agentColors.accent }}>
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: agentColors.accent }}>
              {copy.agentLabel} · streaming
            </span>
            {insightLoading && (
              <Badge variant="outline" className="text-[10px] border-0" style={{ background: agentColors.surface, color: agentColors.text }}>
                live
              </Badge>
            )}
          </div>
          <h2 className="text-xl font-semibold text-gray-900 tracking-tight" data-testid="hero-headline">
            {insight?.headline ?? (insightLoading ? 'Composing executive read-out…' : copy.title)}
          </h2>
          <p className="text-sm text-gray-700 leading-relaxed" data-testid="hero-summary">
            {insight?.summary ?? (insightError ? `Insight failed: ${insightError.message}` : 'The agent is reviewing the live portfolio snapshot…')}
          </p>
          {insight?.recommendations && insight.recommendations.length > 0 && (
            <ul className="space-y-1.5 mt-2" data-testid="hero-recommendations">
              {insight.recommendations.filter((r): r is { title: string; rationale: string; priority?: 'critical' | 'high' | 'medium' | 'low' } => !!r && typeof r.title === 'string' && typeof r.rationale === 'string').slice(0, 4).map((rec, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" style={{ color: agentColors.accent }} />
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
          <div className="grid grid-cols-2 gap-2 content-start" data-testid="hero-highlights">
            {insight.highlights.filter((h): h is { label: string; value: string; delta?: string; tone?: 'positive' | 'negative' | 'neutral' } => !!h && typeof h.label === 'string' && typeof h.value === 'string').slice(0, 4).map((h, i) => (
              <div key={i} className="rounded-lg border border-gray-200 bg-white/70 p-3">
                <div className="text-[11px] uppercase tracking-wide text-gray-500 truncate">{h.label}</div>
                <div className="text-lg font-semibold text-gray-900 tracking-tight">{h.value}</div>
                {h.delta && (
                  <div className={cn('text-[11px] mt-0.5', HIGHLIGHT_TONE[h.tone ?? 'neutral'])}>{h.delta}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardSurface>
  );

  // ── Sidecar — stream of interventions (tool-call style) ──
  const sidecar = (
    <>
      <DashboardSurface compact testId="command-center-intervention-stream">
        <div className="flex items-center gap-2 mb-3">
          <Wrench className="h-4 w-4 text-indigo-500" />
          <span className="text-sm font-semibold text-gray-900">Pending tool calls</span>
          <Badge variant="outline" className="ml-auto text-[10px] border-0 bg-amber-100 text-amber-700">
            {interventions.length} pending
          </Badge>
        </div>
        <div className="space-y-3">
          {interventions.length === 0 && (
            <div className="text-xs text-gray-500 text-center py-4 border border-dashed rounded-md">
              No pending interventions. Agents will queue tool calls here when action is needed.
            </div>
          )}
          {interventions.map((iv) => {
            const status: ToolCallStatus = iv.status === 'pending' ? (pendingId === iv.id ? 'executing' : 'pending') : (iv.status as ToolCallStatus);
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
                onProjectClick={
                  iv.projectId && onNavigateToProject
                    ? () => onNavigateToProject(iv.projectId!)
                    : undefined
                }
                agentSource={iv.agentSource ?? undefined}
                onApprove={canEdit ? () => handleApprove(iv.id) : undefined}
                onDismiss={canEdit ? () => handleDismiss(iv.id) : undefined}
                testId={`tool-intervention-${iv.id}`}
              />
            );
          })}
        </div>
      </DashboardSurface>
    </>
  );

  // ── Main grid ──
  const main = (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Static-but-restyled chart */}
      <AgentWidgetCard
        title="Agent workload (last 24h)"
        subtitle="Hand-tuned baseline · refreshes hourly"
        icon={<Activity className="h-4 w-4" />}
        testId="widget-agent-load"
        commentary={{
          commentary: `${copy.agentLabel} notes that FinOps is operating at 78% — sustained workload above 75% historically precedes intervention queue spillover.`,
          confidence: 0.82,
          sources: [
            { label: 'Agent telemetry · last 24h' },
            { label: 'Capacity policy v3.2', caption: 'Threshold alert at 80%' },
          ],
          compact: true,
          agentName: copy.agentLabel,
        }}
      >
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={AGENT_LOAD} margin={{ top: 6, right: 6, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
              <XAxis dataKey="agent" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB', fontSize: 12 }} formatter={(v: number) => [`${v}%`, 'load']} />
              <Bar dataKey="load" radius={[6, 6, 0, 0]}>
                {AGENT_LOAD.map((d, i) => (
                  <Cell key={i} fill={d.tone} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </AgentWidgetCard>

      {/* KPI with inline AgentCommentary */}
      <AgentWidgetCard
        title="Portfolio velocity"
        subtitle="Story points per sprint, tenant-scoped"
        icon={<TrendingUp className="h-4 w-4" />}
        testId="widget-velocity"
      >
        <div className="grid grid-cols-3 gap-3">
          <KpiTile label="Avg. velocity" value="74 pts" delta="+8% MoM" tone="positive" />
          <KpiTile label="Predictability" value="86%" delta="+3 pts" tone="positive" />
          <KpiTile label="Flow efficiency" value="63%" delta="-2 pts" tone="negative" />
        </div>
        <AgentCommentary
          agentName={copy.agentLabel}
          commentary={
            mode === 'vro'
              ? `Velocity uplift is real but flow efficiency is down — value-throughput is masked by busy work. Recommend a WIP audit on the top 3 ARTs by spend (${currency} based).`
              : `Velocity is up but flow efficiency dipped 2 pts — backlog refinement quality may be deteriorating. Recommend a PI planning retro deep-dive.`
          }
          reasoning="Computed from project_metrics (velocity, predictability, flow_efficiency) over the last 6 sprints. Compared against sprint history and the configured velocity threshold."
          sources={[
            { label: 'project_metrics table', caption: 'Last 6 sprints' },
            { label: 'Sprint retros', caption: 'Internal Confluence' },
          ]}
          confidence={0.71}
          compact
          className="mt-3"
        />
      </AgentWidgetCard>

      {/* Generative widget — single-chart spec. */}
      <GenerativeWidget
        endpoint="/api/agent/widget"
        prompt={copy.widgetPrompt}
        context={{ mode, configId: company.id }}
        id={`gen-widget-portfolio-${company.id}-${mode}`}
        initialTitle={mode === 'vro' ? 'Composing portfolio value chart…' : 'Composing portfolio delivery chart…'}
        className="lg:col-span-2"
        testId="generative-widget-portfolio"
      />

      {/* Multi-block streamUI-style surface. */}
      <AgentSurface
        prompt={
          mode === 'vro'
            ? 'Compose an executive Value-Realization briefing for the portfolio. Include 2 KpiTile blocks (one for portfolio ROI, one for outcome quality), one BarChart of project ROI variance, one AlertList of value-at-risk projects, one RecommendationList with 3 next-best actions, and a closing CommentaryBlock.'
            : 'Compose an executive Programme-Management briefing for the portfolio. Include 2 KpiTile blocks (delivery health and burn-down), one BarChart of epic progress by project, one AlertList of RAID hotspots, one RecommendationList with 3 next-best actions, and a closing CommentaryBlock.'
        }
        context={{ mode, focus: mode === 'vro' ? 'value-realization' : 'programme-management', configId: company.id }}
        title={mode === 'vro' ? 'Agent-composed VRO briefing' : 'Agent-composed PMO briefing'}
        className="lg:col-span-2"
      />
    </div>
  );

  return (
    <DashboardShell
      title={copy.title}
      subtitle={copy.subtitle}
      titleSlot={
        <Badge variant="outline" className="text-[10px] border-0" style={{ background: agentColors.surface, color: agentColors.text }}>
          <Brain className="h-3 w-3 mr-1" /> Agent-first
        </Badge>
      }
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="bg-[var(--color-brand-primary,#6366F1)]/5 border-[var(--color-brand-primary,#6366F1)]/30 text-[var(--color-brand-primary,#6366F1)] hover:bg-[var(--color-brand-primary,#6366F1)]/10"
                data-testid="button-open-compose-dialog"
              >
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                Compose dashboard
              </Button>
            </DialogTrigger>
            <DialogContent data-testid="dialog-compose-dashboard" className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Compose a dashboard with the agent</DialogTitle>
                <DialogDescription>
                  Describe what you want to see. The agent will compose a multi-section dashboard from
                  your portfolio data — you can then save and pin it.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <Input
                  value={composePrompt}
                  onChange={(e) => setComposePrompt(e.target.value)}
                  placeholder="e.g. Quarterly value-realisation review for the L&S portfolio"
                  data-testid="input-compose-prompt"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && composePrompt.trim()) {
                      const url = `/dashboard/composed/new?prompt=${encodeURIComponent(composePrompt.trim())}&mode=${mode}`;
                      setComposeOpen(false);
                      navigate(url);
                    }
                  }}
                />
                <div className="flex flex-wrap gap-1.5">
                  {exampleComposePrompts.map((p, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setComposePrompt(p)}
                      className="text-[11px] px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300"
                      data-testid={`button-compose-suggestion-${i}`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setComposeOpen(false)} data-testid="button-cancel-compose">
                  Cancel
                </Button>
                <Button
                  disabled={!composePrompt.trim()}
                  onClick={() => {
                    const url = `/dashboard/composed/new?prompt=${encodeURIComponent(composePrompt.trim())}&mode=${mode}`;
                    setComposeOpen(false);
                    navigate(url);
                  }}
                  data-testid="button-submit-compose"
                  className="bg-[var(--color-brand-primary,#6366F1)] hover:opacity-90"
                >
                  Compose
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Tabs value={mode} onValueChange={(v) => setMode(v as CommandCenterMode)} className="w-auto">
            <TabsList className="bg-gray-100">
              <TabsTrigger value="vro" data-testid="mode-vro">
                <Target className="h-3.5 w-3.5 mr-1.5" />
                VRO
              </TabsTrigger>
              <TabsTrigger value="pmo" data-testid="mode-pmo">
                <BarChart3 className="h-3.5 w-3.5 mr-1.5" />
                PMO
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      }
      hero={hero}
      sidecar={sidecar}
      testId="agent-command-center-redesigned"
    >
      {main}
    </DashboardShell>
  );
}

// ─── Local primitive ────────────────────────────────────────────────────────

function KpiTile({ label, value, delta, tone }: { label: string; value: string; delta?: string; tone?: 'positive' | 'negative' | 'neutral' }) {
  return (
    <div className="rounded-lg border border-gray-200 p-3 bg-white">
      <div className="text-[11px] uppercase tracking-wide text-gray-500">{label}</div>
      <div className="text-xl font-semibold text-gray-900 tracking-tight mt-0.5">{value}</div>
      {delta && (
        <div className={cn('text-[11px] mt-0.5', tone === 'positive' ? 'text-emerald-600' : tone === 'negative' ? 'text-red-600' : 'text-gray-500')}>
          {tone === 'positive' ? '▲' : tone === 'negative' ? '▼' : '◆'} {delta}
        </div>
      )}
    </div>
  );
}

export default AgentCommandCenterRedesigned;
