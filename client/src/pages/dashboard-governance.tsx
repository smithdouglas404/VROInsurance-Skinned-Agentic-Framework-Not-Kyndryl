import { useEffect, useState, useCallback, useMemo } from 'react';
import { SavedTenantRecords } from "@/components/SavedTenantRecords";
import { BupaGroupReportPanel } from "@/components/BupaGroupReportPanel";
import { BUPA_GROUP_ID } from "@shared/bupaGroupReport";
import { tenantFetch, tenantStreamRequestOptions } from '@/lib/queryClient';
import { Link, useLocation } from 'wouter';
import { usePageContext } from '@/contexts/PageContext';
import { experimental_useObject as useObject } from '@ai-sdk/react';
import {
  Shield, AlertTriangle, TrendingUp, CreditCard, Droplets,
  Settings, Users, Brain, Sparkles, Wrench, CheckCircle2,
  Compass,
} from 'lucide-react';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer,
} from 'recharts';
import { AgentSidebar, MobileMenuButton } from '@/components/AgentSidebar';
import { CompanyLogo } from '@/components/CompanyLogo';
import { RouteBreadcrumb } from '@/components/RouteBreadcrumb';
import { CrossAgentActivityFeed } from '@/components/CrossAgentActivityFeed';
import { CrossAgentCollaboration } from '@/components/CrossAgentCollaboration';
import { ActionItemsPanel } from '@/components/ActionItemsPanel';
import { AiopsLinkedActionBanner } from '@/components/AiopsLinkedActionBanner';
import { AIRecommendations } from '@/components/AIRecommendations';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAIAlerts, useRiskData } from '@/hooks/useCompanyData';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';
import { projectDetailPath } from '@/lib/projectNavigation';
import { useToast } from '@/hooks/use-toast';
import { agentColors } from '@/lib/designTokens';
import { cn } from '@/lib/utils';
import { FitText, FitTextGroup } from '@/components/FitText';
import { DashboardShell, DashboardSurface } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import type { Sop, SopStep } from '@shared/schema';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { ToolCallIntervention, type ToolCallStatus } from '@/components/agent-first/ToolCallIntervention';
import { insightSpecSchema } from '@/components/agent-first/insightSpec';
import RiskCenter from './RiskCenter';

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

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  insurance: <Shield className="h-4 w-4" />,
  market: <TrendingUp className="h-4 w-4" />,
  credit: <CreditCard className="h-4 w-4" />,
  liquidity: <Droplets className="h-4 w-4" />,
  'non-financial': <Settings className="h-4 w-4" />,
};

function SOPLibraryCard() {
  const { data, isLoading } = useQuery<{ sops: Sop[] }>({
    queryKey: ['/api/observability/sops'],
    queryFn: async () => {
      const r = await tenantFetch('/api/observability/sops');
      if (!r.ok) return { sops: [] };
      return r.json();
    },
  });
  const sops: Sop[] = data?.sops ?? [];
  return (
    <AgentWidgetCard
      title="SOP Library"
      subtitle="Standard Operating Procedures the Governance Agent applies during incident response"
      icon={<BookOpen className="h-4 w-4" />}
      badges={<Badge variant="outline" className="text-[10px]">{sops.length} SOPs</Badge>}
      testId="card-sop-library"
    >
      {isLoading ? (
        <div className="text-xs text-slate-400 italic">Loading SOPs…</div>
      ) : sops.length === 0 ? (
        <div className="text-xs text-slate-400 italic" data-testid="sop-library-empty">No SOPs registered yet.</div>
      ) : (
        <ul className="space-y-3">
          {sops.map((sop) => {
            const steps: SopStep[] = Array.isArray(sop.steps) ? sop.steps : [];
            return (
              <li key={sop.id} className="rounded-md border bg-white p-3" data-testid={`sop-row-${sop.id}`}>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-[10px] font-mono text-slate-500" data-testid={`sop-code-${sop.id}`}>{sop.code}</span>
                  <span className="text-sm font-semibold text-slate-800" data-testid={`sop-title-${sop.id}`}>{sop.title}</span>
                  {sop.category && <Badge variant="outline" className="text-[10px] capitalize">{sop.category}</Badge>}
                  {sop.regulator && <Badge variant="outline" className="text-[10px]">{sop.regulator}</Badge>}
                </div>
                {sop.summary && <div className="text-xs text-slate-600 mb-2">{sop.summary}</div>}
                <ol className="space-y-1 list-decimal list-inside">
                  {steps.map((s) => (
                    <li key={s.order} className="text-[11px] text-slate-700">
                      <span className="font-medium">{s.action}</span>
                      <span className="text-slate-500"> — {s.owner}</span>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ul>
      )}
    </AgentWidgetCard>
  );
}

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

function GovernanceHero({ prompt, context, fallbackTitle }: {
  prompt: string;
  context: Record<string, unknown>;
  fallbackTitle: string;
}) {
  const company = useCompanyConfig();
  const isConfigResolved = useCompanyConfigResolved();
  const requestConfigId = typeof context.configId === 'string' ? context.configId : company.id;
  const { object: insight, submit, isLoading, error, stop } = useObject({
    api: '/api/agent/insight',
    schema: insightSpecSchema,
    id: `governance-insight-${requestConfigId}-${context.companyName ?? 'live'}`,
    ...tenantStreamRequestOptions(requestConfigId),
  });

  useEffect(() => {
    if (!isConfigResolved) return;
    if (requestConfigId === BUPA_GROUP_ID) return;
    submit({ prompt, context });
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, JSON.stringify(context), isConfigResolved, requestConfigId]);

  return (
    <DashboardSurface className="relative overflow-hidden" testId="governance-hero">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at top right, rgba(15,118,110,0.12) 0%, rgba(15,118,110,0) 55%), radial-gradient(ellipse at bottom left, rgba(15,23,42,0.08) 0%, rgba(15,23,42,0) 55%)',
        }}
      />
      <div className="relative grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg flex items-center justify-center bg-slate-100 text-slate-700">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              {requestConfigId === BUPA_GROUP_ID ? "Governance · Annual Report 2025" : "Governance Guardian · streaming"}
            </span>
            {isLoading && (
              <Badge variant="outline" className="text-[10px] border-0 bg-slate-100 text-slate-700">live</Badge>
            )}
          </div>
          <h2 className="text-xl font-semibold text-gray-900 tracking-tight" data-testid="governance-hero-headline">
            {insight?.headline ?? (isLoading ? 'Composing governance posture…' : fallbackTitle)}
          </h2>
          <p className="text-sm text-gray-700 leading-relaxed" data-testid="governance-hero-summary">
            {requestConfigId === BUPA_GROUP_ID
              ? "Board and committee oversight, the Three Lines Model, principal risks and control frameworks are recorded from the annual report."
              : insight?.summary ?? (error ? `Insight failed: ${error.message}` : 'The Governance Guardian is reviewing risk categories, climate exposure, and the policy library…')}
          </p>
          {insight?.recommendations && insight.recommendations.length > 0 && (
            <ul className="space-y-1.5 mt-2" data-testid="governance-hero-recommendations">
              {insight.recommendations
                .filter((r): r is { title: string; rationale: string; priority?: 'critical' | 'high' | 'medium' | 'low' } =>
                  !!r && typeof r.title === 'string' && typeof r.rationale === 'string')
                .slice(0, 3)
                .map((rec, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0 text-slate-700" />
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 content-start" data-testid="governance-hero-highlights">
            {insight.highlights
              .filter((h): h is { label: string; value: string; delta?: string; tone?: 'positive' | 'negative' | 'neutral' } =>
                !!h && typeof h.label === 'string' && typeof h.value === 'string')
              .slice(0, 4)
              .map((h, i) => (
                <div key={i} className="min-w-0 rounded-lg border border-gray-200 bg-white/70 p-3">
                  <div className="text-[11px] uppercase tracking-wide text-gray-500 truncate">{h.label}</div>
                  <div className="break-words text-sm font-semibold leading-snug text-gray-900">{h.value}</div>
                  {h.delta && <div className={cn('break-words text-[11px] leading-snug mt-1', HIGHLIGHT_TONE[h.tone ?? 'neutral'])}>{h.delta}</div>}
                </div>
              ))}
          </div>
        )}
      </div>
    </DashboardSurface>
  );
}

function GovernanceInterventionStream({ onNavigate }: { onNavigate?: (projectId: string) => void }) {
  const { toast } = useToast();
  const [interventions, setInterventions] = useState<RawIntervention[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const fetchInterventions = useCallback(async () => {
    try {
      // Filter for "Governance" — server matches both "Governance Agent" and
      // "Governance Guardian" via case-insensitive substring on agentSource.
      const params = new URLSearchParams({ status: 'pending', agent: 'Governance' });
      const r = await tenantFetch(`/api/interventions?${params.toString()}`);
      if (!r.ok) return;
      const data = await r.json();
      setInterventions((data.interventions ?? []).slice(0, 6));
    } catch (e) {
      console.warn('[GovernanceInterventionStream] failed', e);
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
      const r = await tenantFetch('/api/interventions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ interventionId: id }),
      });
      if (!r.ok) throw new Error(await r.text());
      toast({ title: 'Intervention approved', description: 'Governance Guardian cascade initiated.' });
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
      const r = await tenantFetch('/api/interventions/dismiss', {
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
    <DashboardSurface compact testId="governance-intervention-stream">
      <div className="flex items-center gap-2 mb-3">
        <Wrench className="h-4 w-4 text-slate-700" />
        <span className="text-sm font-semibold text-gray-900">Pending tool calls</span>
        <Badge variant="outline" className="ml-auto text-[10px] border-0 bg-amber-100 text-amber-700">
          {interventions.length} pending
        </Badge>
      </div>
      <div className="space-y-3">
        {interventions.length === 0 && (
          <div className="text-xs text-gray-500 text-center py-4 border border-dashed rounded-md">
            No pending governance interventions. The Governance Guardian will queue tool calls here when policies, controls, or risk thresholds are breached.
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
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wide text-gray-500 min-h-[28px] leading-tight">{label}</p>
          <FitText className={cn('font-semibold tracking-tight mt-0.5', valueColor)} maxFontSize={24} data-testid={testId ? `${testId}-value` : undefined}>
            {value}
          </FitText>
        </div>
        {icon && <div className="text-gray-300 flex-shrink-0">{icon}</div>}
      </div>
      {caption && <p className="text-[11px] text-gray-500 mt-2">{caption}</p>}
    </DashboardSurface>
  );
}

type RiskSeverity = 'high' | 'medium' | 'low';
type RiskTrend = 'worsening' | 'stable' | 'improving';

interface SubRisk {
  name: string;
  description?: string;
  severity: RiskSeverity;
  trend: RiskTrend;
}

interface RiskCategory {
  id: string;
  name: string;
  subtitle?: string;
  icon?: string;
  color: string;
  subRisks: SubRisk[];
}

interface ThreeLineEntry {
  line: 1 | 2 | 3;
  name: string;
  role: string;
  accountable: string;
}

interface EmergingRisk {
  name: string;
  impact: string;
  probability: string;
  horizon: string;
}

interface RiskDataShape {
  categories: RiskCategory[];
  threeLines: ThreeLineEntry[];
  overview: { largestExposures: string[]; cro: string };
  emergingRisks: { keyEmergingRisks: EmergingRisk[]; description: string };
  climateRiskCategories: unknown[];
}

const EMPTY_RISK_DATA: RiskDataShape = {
  categories: [],
  threeLines: [],
  overview: { largestExposures: [], cro: '' },
  emergingRisks: { keyEmergingRisks: [], description: '' },
  climateRiskCategories: [],
};

export default function GovernanceDashboard() {
  const { setPageContext } = usePageContext();
  const [, navigate] = useLocation();
  const { id: configId, companyName } = useCompanyConfig();
  const { data: aiAlerts = [] } = useAIAlerts();
  const { data: riskDataRaw } = useRiskData();
  const riskData = (riskDataRaw ?? EMPTY_RISK_DATA) as RiskDataShape;

  useEffect(() => {
    setPageContext({
      pageType: 'tool',
      entityId: 'governance-and-risk',
      entityName: 'Governance and Risk',
      breadcrumb: ['Dashboard', 'Governance and Risk'],
    });
  }, [setPageContext]);

  const riskAlerts = useMemo(() => aiAlerts.filter((a) =>
    a.title?.toLowerCase().includes('risk') ||
    a.title?.toLowerCase().includes('credit') ||
    a.title?.toLowerCase().includes('longevity'),
  ), [aiAlerts]);

  const radarData = useMemo(() => riskData.categories.map((cat) => ({
    subject: cat.name.replace(' Risk', ''),
    severity:
      cat.subRisks.filter((r) => r.severity === 'high').length * 30 +
      cat.subRisks.filter((r) => r.severity === 'medium').length * 20 +
      cat.subRisks.filter((r) => r.severity === 'low').length * 10,
    fullMark: 100,
  })), [riskData.categories]);

  const totalCategories = riskData.categories.length;
  const totalSubRisks = useMemo(
    () => riskData.categories.reduce((s, c) => s + c.subRisks.length, 0),
    [riskData.categories],
  );
  const highSeverityCount = useMemo(
    () => riskData.categories.reduce(
      (s, c) => s + c.subRisks.filter((r) => r.severity === 'high').length,
      0,
    ),
    [riskData.categories],
  );
  const worseningCount = useMemo(
    () => riskData.categories.reduce(
      (s, c) => s + c.subRisks.filter((r) => r.trend === 'worsening').length,
      0,
    ),
    [riskData.categories],
  );
  const emergingRiskCount = riskData.emergingRisks?.keyEmergingRisks?.length ?? 0;
  const climateCategoriesCount = riskData.climateRiskCategories?.length ?? 0;
  const threeLinesCount = riskData.threeLines?.length ?? 0;

  const heroPrompt =
    `Summarise ${companyName}'s governance and risk posture. ` +
    `${totalCategories} risk categories with ${totalSubRisks} sub-risks (${highSeverityCount} high severity, ${worseningCount} worsening). ` +
    `${emergingRiskCount} emerging risks tracked, ${climateCategoriesCount} climate risk categories. ` +
    `${riskAlerts.length} active AI risk alerts. CRO: ${riskData.overview?.cro || '—'}. ` +
    `Largest exposures: ${(riskData.overview?.largestExposures ?? []).join(', ') || '—'}. ` +
    `Recommend the top 3 actions a Chief Risk Officer should sequence next.`;

  const titleSlot = (
    <>
      <Shield className="h-5 w-5 text-slate-700" />
      <Badge className="bg-green-100 text-green-700 gap-1">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
        </span>
        Live
      </Badge>
      {riskData.overview?.cro && (
        <Badge variant="outline" className="text-xs">CRO: {riskData.overview.cro}</Badge>
      )}
      <Badge variant="outline" className="text-[10px] border-0" style={{ background: agentColors.surface, color: agentColors.text }}>
        <Brain className="h-3 w-3 mr-1" /> Agent-first
      </Badge>
    </>
  );

  const actions = (riskData.overview?.largestExposures ?? []).length > 0 ? (
    <div className="flex items-center gap-2">
      <span className="text-[11px] uppercase tracking-wide text-gray-500">Largest exposures</span>
      <div className="flex gap-1">
        {(riskData.overview.largestExposures as string[]).map((exp, i) => (
          <Badge key={i} className="bg-red-500 text-white text-[10px]">{exp}</Badge>
        ))}
      </div>
    </div>
  ) : undefined;

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />

      <div className="flex">
        <AgentSidebar />

        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          <SavedTenantRecords module="governance" />
          <BupaGroupReportPanel section="governance" />
          <DashboardShell
            title="Governance and Risk"
            subtitle={`${companyName}'s risk command surface — categories, climate, emerging risks, and the policy library, narrated by the Governance Guardian.`}
            titleSlot={titleSlot}
            actions={actions}
            hero={
              <GovernanceHero
                prompt={heroPrompt}
                context={{ mode: 'vro', configId, companyName, totalCategories, highSeverityCount }}
                fallbackTitle={`${companyName} — governance posture snapshot`}
              />
            }
            sidecar={<GovernanceInterventionStream onNavigate={(id) => navigate(projectDetailPath(id))} />}
            testId="dashboard-governance"
          >
            {configId !== "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de" && configId !== BUPA_GROUP_ID && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm" data-testid="governance-provenance">
              Recorded register entries are not independently verified exposures. Governance examples, emerging risks and climate categories are modeled review topics with unknown probability and impact. Radar values are an illustrative weighted index, not a measured risk score.
            </p>}
            <AiopsLinkedActionBanner />
            <ActionItemsPanel title="Items Needing Attention" agentFilter="Governance" />

            <FitTextGroup>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3" data-testid="governance-kpi-strip">
                <AgentKpiTile
                  label="Risk Categories"
                  value={String(totalCategories)}
                  caption={`${totalSubRisks} sub-risks tracked`}
                  tone="neutral"
                  icon={<Shield className="h-7 w-7" />}
                  testId="metric-risk-categories"
                />
                <AgentKpiTile
                  label="High Severity"
                  value={String(highSeverityCount)}
                  caption={totalSubRisks > 0 ? `${Math.round((highSeverityCount / totalSubRisks) * 100)}% of sub-risks` : 'No data'}
                  tone={highSeverityCount > 0 ? 'negative' : 'positive'}
                  icon={<AlertTriangle className="h-7 w-7" />}
                  testId="metric-high-severity"
                />
                <AgentKpiTile
                  label="Worsening Trend"
                  value={String(worseningCount)}
                  caption="risks trending worse"
                  tone={worseningCount > 0 ? 'warning' : 'positive'}
                  icon={<TrendingUp className="h-7 w-7" />}
                  testId="metric-worsening"
                />
                <AgentKpiTile
                  label="Emerging Risks"
                  value={String(emergingRiskCount)}
                  caption={`${climateCategoriesCount} climate categories`}
                  tone="neutral"
                  icon={<Compass className="h-7 w-7" />}
                  testId="metric-emerging"
                />
                <AgentKpiTile
                  label="AI Risk Alerts"
                  value={String(riskAlerts.length)}
                  caption={riskAlerts.length > 0 ? 'open alerts' : 'no active alerts'}
                  tone={riskAlerts.length > 0 ? 'warning' : 'positive'}
                  icon={<Sparkles className="h-7 w-7" />}
                  testId="metric-risk-alerts"
                />
              </div>
            </FitTextGroup>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <AgentWidgetCard
                title="Risk Profile Radar"
                subtitle="Severity-weighted exposure across risk categories"
                icon={<Shield className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-[10px]">{totalCategories} categories</Badge>}
                testId="card-risk-radar"
                commentary={{
                  agentName: 'Governance Guardian',
                  commentary: highSeverityCount > 0
                    ? `${highSeverityCount} sub-risks flagged high severity. The radar concentrates exposure on the largest spokes — those are the categories the CRO should defend first.`
                    : `No high-severity sub-risks. Radar exposure is balanced; the Guardian will continue monitoring trend reversal across all categories.`,
                  reasoning: 'Severity score = (high × 30) + (medium × 20) + (low × 10) summed across each category\'s sub-risks. The radar plots that score against a 100-point envelope.',
                  sources: [{ label: 'Risk categories × sub-risk severity', caption: `${totalSubRisks} sub-risks` }],
                  confidence: 0.78,
                  compact: true,
                }}
              >
                {radarData.some(point => point.severity > 0) ? <ResponsiveContainer width="100%" height={220}>
                  <RadarChart data={radarData}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10 }} />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Radar name="Risk Severity" dataKey="severity" stroke="var(--color-brand-accent)" fill="var(--color-brand-accent)" fillOpacity={0.4} />
                  </RadarChart>
                </ResponsiveContainer> : <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
                  <Link href="/dashboard/risk" className="underline">View the principal risk register and mitigations</Link>
                </div>}
              </AgentWidgetCard>

              <AgentWidgetCard
                title="Three Lines of Defence"
                subtitle="Risk governance accountability model"
                icon={<Users className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-[10px]">{threeLinesCount} lines</Badge>}
                className="lg:col-span-2"
                testId="card-three-lines"
                commentary={{
                  agentName: 'Governance Guardian',
                  commentary: 'Three-lines accountability is balanced — each defence line owns distinct, non-overlapping responsibilities. The Guardian flags gaps when intervention volume in a line exceeds its baseline capacity.',
                  reasoning: 'Lines are sourced from the company-specific risk model. Each line carries a role and an accountability statement that the Guardian uses to attribute incoming interventions.',
                  sources: [{ label: 'Three lines of defence model', caption: `${companyName} governance framework` }],
                  confidence: 0.82,
                  compact: true,
                }}
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {riskData.threeLines.map((line) => (
                    <div
                      key={line.line}
                      className={`p-3 rounded-lg border ${
                        line.line === 1 ? 'bg-blue-50 border-blue-200'
                        : line.line === 2 ? 'bg-amber-50 border-amber-200'
                        : 'bg-green-50 border-green-200'
                      }`}
                      data-testid={`card-defence-line-${line.line}`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs ${
                          line.line === 1 ? 'bg-blue-600'
                          : line.line === 2 ? 'bg-amber-600'
                          : 'bg-green-600'
                        }`}>
                          {line.line}
                        </span>
                        <span className="font-semibold text-sm">{line.name}</span>
                      </div>
                      <p className="text-xs text-gray-600">{line.role}</p>
                      <p className="text-[11px] text-gray-500 mt-1.5 italic">{line.accountable}</p>
                    </div>
                  ))}
                </div>
              </AgentWidgetCard>
            </div>

            <AgentWidgetCard
              title="Risk Category Mix"
              subtitle="Severity composition across the live risk register"
              icon={<Compass className="h-4 w-4" />}
              testId="card-risk-category-mix"
              commentary={{
                agentName: 'Governance Guardian',
                commentary: worseningCount > 0
                  ? `${worseningCount} sub-risks are trending worse. The Guardian is watching for cascade — when worsening trends concentrate in a single category, it usually precedes a control breach within two reporting cycles.`
                  : `No sub-risks are currently trending worse. The category mix is stable; the Guardian recommends maintaining current control cadence.`,
                reasoning: 'Categories are coloured and ranked by their severity composition. Trend direction is sourced from the live risk register and refreshed on each tenant scope change.',
                sources: [{ label: 'Live risk register', caption: `${totalCategories} categories · ${totalSubRisks} sub-risks` }],
                confidence: 0.75,
                compact: true,
              }}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                {riskData.categories.map((cat) => {
                  const high = cat.subRisks.filter((r) => r.severity === 'high').length;
                  const med = cat.subRisks.filter((r) => r.severity === 'medium').length;
                  const low = cat.subRisks.filter((r) => r.severity === 'low').length;
                  return (
                    <div
                      key={cat.id}
                      className="border-l-4 rounded-md bg-white p-3 hover:shadow-md transition-all"
                      style={{ borderLeftColor: cat.color }}
                      data-testid={`category-summary-${cat.id}`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <div className="p-1 rounded" style={{ backgroundColor: `${cat.color}20` }}>
                          {CATEGORY_ICONS[cat.id] ?? <Shield className="h-4 w-4" />}
                        </div>
                        <span className="font-semibold text-sm text-gray-900 truncate">{cat.name}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold">
                        {high > 0 && <span className="text-red-600">● {high} high</span>}
                        {med > 0 && <span className="text-amber-600">● {med} med</span>}
                        {low > 0 && <span className="text-green-600">● {low} low</span>}
                        {high === 0 && med === 0 && low === 0 && (
                          <span className="text-gray-400 font-normal">No active risks</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </AgentWidgetCard>

            <SOPLibraryCard />

            <AIRecommendations agentType="governance" />

            <GenerativeWidget
              endpoint="/api/agent/widget"
              prompt={`Compose a chart that ranks the ${totalCategories} risk categories by their high+medium severity sub-risk counts. Use a horizontal bar chart with red for high counts. Include a 1-2 sentence Governance Guardian commentary on where exposure concentrates.`}
              context={{ mode: 'vro', configId, companyName, totalCategories, highSeverityCount }}
              id={`gen-widget-governance-${configId}`}
              initialTitle="Composing risk-exposure chart…"
              testId="generative-widget-governance"
            />

            <DashboardSurface testId="governance-deep-dive">
              <div className="flex items-center gap-2 mb-3">
                <Shield className="h-4 w-4 text-slate-700" />
                <h3 className="text-sm font-semibold text-gray-900">Risk Command Center — full deep dive</h3>
                <Badge variant="outline" className="text-[10px]">Categories · Emerging · Climate · Alerts · Policies</Badge>
              </div>
              <RiskCenter embedded />
            </DashboardSurface>

            <AgentWidgetCard
              title="Cross-Agent Activity"
              subtitle="Recent collaboration across Governance, FinOps, OCM, OKR, and TMO agents"
              icon={<Brain className="h-4 w-4" />}
              testId="card-cross-agent-activity"
            >
              <CrossAgentActivityFeed maxItems={5} compact />
            </AgentWidgetCard>

            <CrossAgentCollaboration />
          </DashboardShell>
        </main>
      </div>
    </div>
  );
}
