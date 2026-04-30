import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useLocation } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import {
  Repeat, Target, CheckCircle2, Flag,
  AlertTriangle, ChevronDown, ChevronRight, Bot,
  Calendar, Shield, Brain, AlertCircle, RefreshCw,
  Compass, Gauge, Sparkles, Wrench, Activity,
  Layers, TrendingUp,
} from 'lucide-react';
import { experimental_useObject as useObject } from '@ai-sdk/react';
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
  type TransformedAdoptionMetric,
  type TransformedInitiative
} from '@/lib/agentDataTransformers';
import { countInitiativesByStatus } from '@/lib/initiativeCounts';
import { useTMOData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { formatValueInMillions, formatMoney } from "@/lib/formatters";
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

// ---------- Strategic plan helpers ----------

// Parse "2024-2026" / "2024–2026" into a [startYear, endYear] tuple. Falls back
// gracefully when the plan period is missing or malformed.
function parsePlanPeriod(period: string | undefined): { startYear: number; endYear: number } | null {
  if (!period) return null;
  const m = period.match(/(\d{4}).*?(\d{4})/);
  if (!m) return null;
  const startYear = parseInt(m[1], 10);
  const endYear = parseInt(m[2], 10);
  if (!Number.isFinite(startYear) || !Number.isFinite(endYear) || endYear < startYear) return null;
  return { startYear, endYear };
}

// Given today's date and a plan period, compute the % of the plan elapsed (0-100)
// plus a friendly month-counter for headline display.
function computePlanProgress(period: string | undefined, today: Date = new Date()) {
  const parsed = parsePlanPeriod(period);
  if (!parsed) return { percent: 0, monthsElapsed: 0, totalMonths: 0, label: '—' };
  const start = new Date(parsed.startYear, 0, 1);
  const end = new Date(parsed.endYear + 1, 0, 1); // exclusive end (Jan 1 after final year)
  const totalMonths = (parsed.endYear - parsed.startYear + 1) * 12;
  const elapsedMs = today.getTime() - start.getTime();
  const totalMs = end.getTime() - start.getTime();
  const percentRaw = (elapsedMs / totalMs) * 100;
  const percent = Math.max(0, Math.min(100, Math.round(percentRaw)));
  const monthsElapsedRaw = Math.floor(((today.getFullYear() - parsed.startYear) * 12) + today.getMonth() + 1);
  const monthsElapsed = Math.max(0, Math.min(totalMonths, monthsElapsedRaw));
  return {
    percent,
    monthsElapsed,
    totalMonths,
    label: `Month ${monthsElapsed} of ${totalMonths}`,
  };
}

// Build a logistic S-curve sparkline path that asymptotes at `target` and
// passes through (todayX, current) so the rendered "today" marker always sits
// exactly on the curve. We solve for the logistic midpoint required to make
// the curve hit the current adoption at 70% horizontal travel:
//
//   current = target * sigmoid((todayX - mid) / k)
//   => mid = todayX - k * logit(current / target)
//
// where logit(p) = ln(p / (1-p)). Edge cases (current == 0 or current >= target)
// fall back to a clamped midpoint so the curve still draws cleanly.
//
// Returns the path `d` value plus the (x, y) coordinates of the today marker
// so callers don't have to recompute and risk drifting off the curve.
function buildSCurvePath(
  current: number,        // 0-100
  target: number,         // 0-100
  width: number,
  height: number,
  points = 24,
): { d: string; todayX: number; todayY: number } {
  const k = 0.18;                         // logistic steepness (in normalized units)
  const todayXNorm = 0.7;                 // today sits at 70% of horizontal travel
  const safeTarget = Math.max(1, target); // avoid divide-by-zero on missing target
  const ratio = Math.min(0.98, Math.max(0.02, current / safeTarget));
  const logit = Math.log(ratio / (1 - ratio));
  const mid = todayXNorm - k * logit;
  const yScale = safeTarget / 100;
  const sample = (x: number) => 1 / (1 + Math.exp(-(x - mid) / k));
  const segments: string[] = [];
  for (let i = 0; i <= points; i++) {
    const t = i / points;
    const yNorm = sample(t) * yScale;
    const px = t * width;
    const py = height - yNorm * height;
    segments.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  const todayX = todayXNorm * width;
  const todayY = height - sample(todayXNorm) * yScale * height;
  return { d: segments.join(' '), todayX, todayY };
}

// Match an initiative to one of the strategic plan's pillars by keyword overlap,
// returning the pillar index (or -1 if none matches strongly enough).
function pillarIndexForInitiative(initiative: TransformedInitiative, pillars: Array<{ name: string }>): number {
  if (!pillars.length) return -1;
  const text = `${initiative.name} ${initiative.description} ${initiative.division}`.toLowerCase();
  let bestIdx = -1;
  let bestScore = 0;
  pillars.forEach((p, idx) => {
    const tokens = p.name.toLowerCase().split(/\s+/).filter((t) => t.length > 3);
    const score = tokens.reduce((acc, t) => (text.includes(t) ? acc + 1 : acc), 0);
    if (score > bestScore) { bestScore = score; bestIdx = idx; }
  });
  return bestScore > 0 ? bestIdx : -1;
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

function AdoptionMetricCard({ metric, mode }: { metric: TransformedAdoptionMetric, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);
  // Sparkline geometry. We render a logistic S-curve that targets the segment's
  // own target adoption %, with the "today" marker placed where the segment
  // currently sits on its trajectory.
  const W = 120;
  const H = 36;
  // The path generator returns the today marker coordinates already projected
  // onto the curve, so the dot is guaranteed to sit exactly where the line
  // crosses today's progress.
  const { d: path, todayX, todayY } = useMemo(
    () => buildSCurvePath(metric.adoption, metric.target, W, H),
    [metric.adoption, metric.target],
  );
  const onTrack = metric.adoption / Math.max(1, metric.target) >= 0.85;

  return (
    <div className="border rounded-lg bg-white overflow-hidden hover:shadow-md transition-all" data-testid={`adoption-card-${metric.division.toLowerCase().replace(/\s+/g, '-')}`}>
      <div 
        className="p-3 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`adoption-${metric.division.toLowerCase().replace(/\s+/g, '-')}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {expanded ? <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" /> : <ChevronRight className="h-4 w-4 text-gray-400 shrink-0" />}
            <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: metric.color }} />
            <span className="font-medium text-sm truncate">{metric.division}</span>
          </div>
          <svg
            width={W}
            height={H}
            className="shrink-0"
            role="img"
            aria-label={`${metric.division} adoption trajectory: ${metric.adoption}% of ${metric.target}% target — ${onTrack ? 'on track' : 'behind plan'}`}
          >
            <title>{`${metric.division}: ${metric.adoption}% / ${metric.target}% target (${onTrack ? 'on track' : 'behind plan'})`}</title>
            <path d={path} fill="none" stroke={metric.color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
            {/* Target line at 100% of target */}
            <line x1={0} y1={H - (metric.target / 100) * H} x2={W} y2={H - (metric.target / 100) * H} stroke="#cbd5e1" strokeDasharray="2 3" strokeWidth={0.75} />
            {/* Today marker — color is decorative; status is conveyed via the
                aria-label above and the textual badge below so it's not color-only. */}
            <circle cx={todayX} cy={todayY} r={3} fill={onTrack ? '#16a34a' : '#dc2626'} />
          </svg>
          <div className="flex flex-col items-end shrink-0">
            <span className={`text-base font-bold ${onTrack ? 'text-teal-600' : 'text-amber-600'}`} data-testid={`adoption-pct-${metric.division.toLowerCase().replace(/\s+/g, '-')}`}>{metric.adoption}%</span>
            <span className="text-[10px] text-gray-400">target {metric.target}%</span>
            {/* Non-color textual status indicator paired with the sparkline marker. */}
            <span
              className={`text-[9px] font-medium uppercase tracking-wide ${onTrack ? 'text-green-600' : 'text-red-600'}`}
              data-testid={`adoption-status-${metric.division.toLowerCase().replace(/\s+/g, '-')}`}
            >
              {onTrack ? 'On track' : 'Behind'}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1.5 ml-7">
          <span>{metric.users.toLocaleString()} users</span>
          <span className={metric.trend.startsWith('+') ? 'text-green-600 font-medium' : 'text-red-600'}>{metric.trend}</span>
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
            <div className="p-3 bg-gray-50">
              <div className={`p-2 rounded border ${mode === 'VRO' ? 'bg-purple-50 border-purple-100' : 'bg-gray-100'}`}>
                <div className="flex items-center gap-2 mb-1">
                  <Bot className={`h-4 w-4 ${mode === 'VRO' ? 'text-purple-500' : 'text-gray-400'}`} />
                  <span className="text-xs font-medium">{mode === 'VRO' ? 'AI Insight' : 'Status'}</span>
                </div>
                <p className="text-xs text-gray-700">{metric.aiInsight}</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function InitiativeCard({ initiative, mode }: { initiative: TransformedInitiative, mode: DataMode }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div 
      className="border rounded-lg bg-white overflow-hidden transition-all hover:shadow-md"
      data-testid={`initiative-card-${initiative.id}`}
    >
      <div 
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
        data-testid={`initiative-toggle-${initiative.id}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!expanded); } }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            {expanded ? (
              <ChevronDown className="h-5 w-5 text-gray-400" />
            ) : (
              <ChevronRight className="h-5 w-5 text-gray-400" />
            )}
            <span className="font-semibold text-base">{initiative.name}</span>
          </div>
          <Badge variant={
            initiative.status === 'complete' ? 'default' :
            initiative.status === 'at-risk' ? 'destructive' : 'secondary'
          }>
            {initiative.status}
          </Badge>
        </div>
        <div className="flex items-center gap-4 text-xs text-gray-500 ml-8">
          <span>Phase: {initiative.phase}</span>
          <span>{initiative.impactedUsers.toLocaleString()} users</span>
          <span className="flex items-center gap-1">
            <Target className="h-3 w-3" />
            {initiative.okrMappings.length} OKRs linked
          </span>
          <span className="flex items-center gap-1">
            <Bot className="h-3 w-3" />
            {initiative.collaboratingAgents.length} agents
          </span>
        </div>
        <Progress value={initiative.progress} className="h-1.5 mt-3 ml-8" />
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
              <p className="text-sm text-gray-600 mb-4">{initiative.description}</p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500 mb-1">Cost Savings</p>
                  <p className="text-lg font-bold text-green-600">{formatValueInMillions(initiative.valueImpact.costSavings)}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500 mb-1">Revenue Impact</p>
                  <p className="text-lg font-bold text-blue-600">{formatValueInMillions(initiative.valueImpact.revenueImpact)}</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <p className="text-xs text-gray-500 mb-1">Efficiency Gain</p>
                  <p className="text-lg font-bold text-purple-600">{initiative.valueImpact.efficiencyGain}%</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Target className="h-4 w-4 text-orange-500" />
                    OKR Mappings
                  </h4>
                  <div className="space-y-3">
                    {initiative.okrMappings.map((okr, i) => (
                      <div key={i} className="p-2 bg-orange-50 rounded border border-orange-100">
                        <p className="font-medium text-sm text-orange-800">{okr.objectiveName}</p>
                        <div className="mt-2 space-y-1">
                          {okr.keyResults.map((kr, j) => (
                            <div key={j} className="flex items-center justify-between text-xs">
                              <span className="text-gray-600">{kr.name}</span>
                              <span className="font-bold text-orange-600">+{kr.contribution}%</span>
                            </div>
                          ))}
                        </div>
                        <p className="text-xs text-green-600 font-medium mt-2">{okr.valueImpact}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Bot className="h-4 w-4 text-purple-500" />
                    Collaborating Agents
                  </h4>
                  <div className="space-y-2">
                    {initiative.collaboratingAgents.map((agent, i) => (
                      <div key={i} className="flex items-center justify-between p-2 bg-purple-50 rounded border border-purple-100">
                        <div>
                          <p className="font-medium text-sm text-purple-800">{agent.agentName}</p>
                          <p className="text-xs text-gray-500">{agent.role}</p>
                        </div>
                        <div className="text-right">
                          <Badge variant={
                            agent.status === 'active' ? 'default' :
                            agent.status === 'complete' ? 'secondary' : 'outline'
                          } className="text-[10px]">
                            {agent.status}
                          </Badge>
                          <p className="text-[10px] text-gray-400 mt-1">{agent.lastSync}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-indigo-500" />
                    Milestones
                  </h4>
                  <div className="space-y-2">
                    {initiative.milestones.map((milestone, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <div className={`w-2 h-2 rounded-full ${
                          milestone.status === 'complete' ? 'bg-green-500' :
                          milestone.status === 'in-progress' ? 'bg-blue-500' : 'bg-gray-300'
                        }`} />
                        <span className="text-sm flex-1">{milestone.name}</span>
                        <span className="text-xs text-gray-500">{milestone.date}</span>
                        <Badge variant={
                          milestone.status === 'complete' ? 'default' :
                          milestone.status === 'in-progress' ? 'secondary' : 'outline'
                        } className="text-[10px]">
                          {milestone.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border">
                  <h4 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Shield className="h-4 w-4 text-red-500" />
                    Risks & Mitigations
                  </h4>
                  <div className="space-y-2">
                    {initiative.risks.map((risk, i) => (
                      <div key={i} className="p-2 bg-red-50 rounded border border-red-100">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm text-red-800">{risk.description}</span>
                          <Badge variant={
                            risk.severity === 'high' ? 'destructive' :
                            risk.severity === 'medium' ? 'secondary' : 'outline'
                          } className="text-[10px]">
                            {risk.severity}
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-600">Mitigation: {risk.mitigation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-200 flex items-center justify-between text-xs text-gray-500">
                <div className="flex items-center gap-4">
                  <span><strong>Segment:</strong> {initiative.division}</span>
                  <span><strong>Owner:</strong> {initiative.owner}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span>Started: {initiative.startDate}</span>
                  <span>Target: {initiative.targetDate}</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Agent-first composition helpers ──────────────────────────────────────

interface TMOHeroProps {
  prompt: string;
  context: Record<string, unknown>;
  fallbackTitle: string;
  agentLabel: string;
}

function TMOHero({ prompt, context, fallbackTitle, agentLabel }: TMOHeroProps) {
  const { object: insight, submit, isLoading, error } = useObject({
    api: '/api/agent/insight',
    schema: insightSpecSchema,
    id: `tmo-insight-${context.dataMode ?? 'live'}`,
  });

  useEffect(() => {
    submit({ prompt, context });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, JSON.stringify(context)]);

  return (
    <DashboardSurface className="relative overflow-hidden" testId="tmo-hero">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at top right, rgba(20,184,166,0.12) 0%, rgba(20,184,166,0) 55%), radial-gradient(ellipse at bottom left, rgba(99,102,241,0.08) 0%, rgba(99,102,241,0) 55%)',
        }}
      />
      <div className="relative grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div
              className="h-8 w-8 rounded-lg flex items-center justify-center"
              style={{ background: agentColors.surfaceStrong, color: agentColors.accent }}
            >
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: agentColors.accent }}>
              {agentLabel} · streaming
            </span>
            {isLoading && (
              <Badge variant="outline" className="text-[10px] border-0" style={{ background: agentColors.surface, color: agentColors.text }}>
                live
              </Badge>
            )}
          </div>
          <h2 className="text-xl font-semibold text-gray-900 tracking-tight" data-testid="tmo-hero-headline">
            {insight?.headline ?? (isLoading ? 'Composing transformation read-out…' : fallbackTitle)}
          </h2>
          <p className="text-sm text-gray-700 leading-relaxed" data-testid="tmo-hero-summary">
            {insight?.summary ?? (error ? `Insight failed: ${error.message}` : 'The agent is reviewing the live transformation snapshot…')}
          </p>
          {insight?.recommendations && insight.recommendations.length > 0 && (
            <ul className="space-y-1.5 mt-2" data-testid="tmo-hero-recommendations">
              {insight.recommendations
                .filter((r): r is { title: string; rationale: string; priority?: 'critical' | 'high' | 'medium' | 'low' } =>
                  !!r && typeof r.title === 'string' && typeof r.rationale === 'string')
                .slice(0, 3)
                .map((rec, i) => (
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
          <div className="grid grid-cols-2 gap-2 content-start" data-testid="tmo-hero-highlights">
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

interface InterventionStreamProps {
  agent: string;
  emptyHint: string;
  testId?: string;
  onNavigate?: (projectId: string) => void;
}

function InterventionStream({ agent, emptyHint, testId, onNavigate }: InterventionStreamProps) {
  const { toast } = useToast();
  const [interventions, setInterventions] = useState<RawIntervention[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const fetchInterventions = useCallback(async () => {
    try {
      const params = new URLSearchParams({ status: 'pending', agent });
      const r = await fetch(`/api/interventions?${params.toString()}`);
      if (!r.ok) return;
      const data = await r.json();
      setInterventions((data.interventions ?? []).slice(0, 6));
    } catch (e) {
      console.warn(`[InterventionStream:${agent}] failed`, e);
    }
  }, [agent]);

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
      toast({ title: 'Intervention approved', description: 'Agent cascade initiated.' });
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
    <DashboardSurface compact testId={testId ?? 'intervention-stream'}>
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
            {emptyHint}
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

// ─── Local KPI primitive (matches the agent-first surface tokens) ────────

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

export default function TMODashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const [, navigate] = useLocation();
  const liveData = useAgentData('tmo');
  const { data: divisions = [] } = useSegments();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });
  const companyConfig = useCompanyConfig();
  const { companyName, strategicPlan, strategicPlanPeriod, isDefault } = companyConfig;
  const planName = strategicPlan?.name || 'Strategic Transformation Plan';
  const planPillars = strategicPlan?.pillars || [];
  const planFinancialTargets = strategicPlan?.financialTargets || {};
  const planProgress = useMemo(() => computePlanProgress(strategicPlanPeriod), [strategicPlanPeriod]);

  // Update page context for Ask PM
  useEffect(() => {
    setPageContext({
      pageType: 'dashboard',
      entityId: 'tmo',
      entityName: `${planName} — Transformation Hub`,
      breadcrumb: ['Dashboard', 'Transformation']
    });
  }, [setPageContext, planName]);

  const handleDrillDown = (entityType: string, entityId: string) => {
    if (entityType === 'metric' && !isDefault) return;
    setDrillDownEntity({ type: entityType, id: entityId });
    setDrillDownOpen(true);
  };
  
  const { adoptionMetrics, initiatives, companyMetrics, isLoading, error } = useTMOData();

  // Derived metrics & sorted/grouped collections.
  // IMPORTANT: declare all hooks before any early `return` so React's hook
  // ordering remains stable across renders (otherwise the loading→loaded
  // transition triggers "rendered more hooks than previous render").
  // Value at Stake represents financial *exposure*, so we sum absolute values:
  // a -€50M cost overrun is just as much "at stake" as a +€50M revenue upside.
  // Without abs(), negative impacts would mask exposure and undercount risk.
  const valueAtStakeM = useMemo(
    () => initiatives.reduce(
      (sum, i) => sum + Math.abs(i.valueImpact?.revenueImpact || 0) + Math.abs(i.valueImpact?.costSavings || 0),
      0,
    ),
    [initiatives],
  );

  // Score initiatives by criticality so the most important ones surface first.
  // Criticality = max(|value impact in M|, $1M floor) × status weight × user pressure (capped 3×).
  // - abs() ensures negative-impact (e.g. cost-overrun) initiatives still surface by risk.
  // - $1M floor prevents zero-value at-risk items from being buried below low-value on-track items.
  // - user-pressure cap prevents one mega-segment from dominating the entire ranking.
  const initiativesByCriticality = useMemo(() => {
    const statusWeight = (s: string) => (s === 'at-risk' ? 2.5 : s === 'on-track' ? 1 : 0.4);
    const score = (i: TransformedInitiative) => {
      const rawValue = Math.abs(i.valueImpact?.revenueImpact || 0) + Math.abs(i.valueImpact?.costSavings || 0);
      const v = Math.max(rawValue, 1); // floor in €M so zero-value items aren't ranked at zero
      const usersPressure = Math.min(1 + (i.impactedUsers || 0) / 100_000, 3); // cap at 3×
      return v * statusWeight(i.status) * usersPressure;
    };
    return [...initiatives].sort((a, b) => score(b) - score(a));
  }, [initiatives]);

  // Group initiatives under the strategic plan's pillars (best-effort keyword match).
  // Initiatives that don't match any pillar are bucketed under "Cross-cutting".
  const pillarBuckets = useMemo(() => {
    if (!planPillars.length) return [] as Array<{ pillar: { name: string; description: string; targets: string[] }, items: TransformedInitiative[] }>;
    const buckets = planPillars.map((p) => ({ pillar: p, items: [] as TransformedInitiative[] }));
    const crossCutting: TransformedInitiative[] = [];
    initiatives.forEach((init) => {
      const idx = pillarIndexForInitiative(init, planPillars);
      if (idx >= 0) buckets[idx].items.push(init);
      else crossCutting.push(init);
    });
    if (crossCutting.length) {
      buckets.push({
        pillar: { name: 'Cross-cutting', description: 'Initiatives that span multiple strategic pillars.', targets: [] },
        items: crossCutting,
      });
    }
    return buckets;
  }, [initiatives, planPillars]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans text-foreground">
        <NavBar />
        <div className="flex">
          <AgentSidebar />
          <main className="flex-1 px-8 py-8 space-y-8" data-testid="loading-tmo">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <div className="space-y-2"><Skeleton className="h-7 w-64" /><Skeleton className="h-4 w-48" /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              {[1,2,3,4,5].map(i => (
                <Card key={i}><CardContent className="p-4 space-y-3"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-24" /><Skeleton className="h-1.5 w-full" /></CardContent></Card>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card><CardContent className="p-6 space-y-3">{[1,2,3,4].map(i => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</CardContent></Card>
              <Card><CardContent className="p-6 space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-20 w-full rounded-lg" />)}</CardContent></Card>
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
            <Alert variant="destructive" data-testid="error-tmo">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Failed to load TMO data</AlertTitle>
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

  const avgAdoption = adoptionMetrics.length > 0 ? Math.round(adoptionMetrics.reduce((sum, m) => sum + m.adoption, 0) / adoptionMetrics.length) : 0;
  const totalUsers = adoptionMetrics.reduce((sum, m) => sum + m.users, 0);
  // Centralised counter — guarantees the headline (initiatives.length) always
  // reconciles with the breakdown (complete + on-track + at-risk).
  // Invariant tested in tests/initiativeCounts.test.ts.
  const {
    complete: completeInitiatives,
    atRisk: atRiskInitiatives,
    onTrack: onTrackInitiatives,
  } = countInitiativesByStatus(initiatives);
  const segmentCount = adoptionMetrics.length || divisions.length;

  const heroSubtitle = `${companyName}'s enterprise transformation plan — execution health, value delivery, and pillar progress.`;
  const heroPrompt =
    `Summarise ${companyName}'s "${planName}" transformation programme. ` +
    `Highlight value-at-stake (${formatMoney(valueAtStakeM)}), at-risk initiatives (${atRiskInitiatives} of ${initiatives.length}), ` +
    `plan progress (${planProgress.percent}% — ${planProgress.label}), and adoption (${avgAdoption}% across ${segmentCount} segments). ` +
    `Recommend the top 3 actions a TMO lead should sequence next.`;

  const titleSlot = (
    <>
      <Badge variant="outline" className="text-xs" data-testid="badge-plan-period">
        {strategicPlanPeriod || '—'}
      </Badge>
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
            title={`"${planName}" — Transformation Hub`}
            subtitle={heroSubtitle}
            titleSlot={
              <>
                <Compass className="h-5 w-5 text-teal-600" />
                <span data-testid="text-tmo-plan-name" className="sr-only">{planName}</span>
                {titleSlot}
              </>
            }
            actions={actions}
            hero={
              <TMOHero
                prompt={heroPrompt}
                context={{ mode: 'vro', dataMode, companyName, planName }}
                fallbackTitle={`"${planName}" — execution snapshot`}
                agentLabel="TMO Agent"
              />
            }
            sidecar={
              <InterventionStream
                agent="TMO"
                emptyHint="No pending TMO interventions. The TMO Agent will queue tool calls here when action is needed."
                testId="tmo-intervention-stream"
                onNavigate={(id) => navigate(`/projects/${id}`)}
              />
            }
            testId="dashboard-tmo"
          >
            {Object.keys(planFinancialTargets).length > 0 && (
              <DashboardSurface compact testId="tmo-plan-targets">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold mr-2">Financial targets</span>
                  {Object.entries(planFinancialTargets).slice(0, 4).map(([k, v]) => (
                    <span key={k} className="text-gray-600" data-testid={`plan-target-${k}`}>
                      <span className="text-gray-400">{k}:</span> <span className="font-medium text-gray-800">{String(v)}</span>
                    </span>
                  ))}
                </div>
              </DashboardSurface>
            )}

            <ActionItemsPanel title="Items Needing Attention" agentFilter="TMO" />

            {/* Strategic KPI strip — agent-first surfaces */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3" data-testid="tmo-kpi-strip">
              <AgentKpiTile
                label="Plan Progress"
                value={`${planProgress.percent}%`}
                caption={planProgress.label}
                tone="neutral"
                icon={<Calendar className="h-7 w-7" />}
                testId="metric-plan-progress"
              />
              <AgentKpiTile
                label="Value at Stake"
                value={valueAtStakeM > 0 ? formatMoney(valueAtStakeM) : '—'}
                caption={`across ${initiatives.length} initiatives`}
                tone="positive"
                icon={<Sparkles className="h-7 w-7" />}
                testId="metric-value-at-stake"
              />
              <AgentKpiTile
                label="Active Initiatives"
                value={String(initiatives.length)}
                caption={`${completeInitiatives} complete · ${onTrackInitiatives} on track`}
                tone="neutral"
                icon={<Repeat className="h-7 w-7" />}
                testId="metric-initiatives"
              />
              <AgentKpiTile
                label="At Risk"
                value={String(atRiskInitiatives)}
                caption={initiatives.length > 0 ? `${Math.round((atRiskInitiatives / initiatives.length) * 100)}% of portfolio` : 'No active portfolio'}
                tone={atRiskInitiatives > 0 ? 'negative' : 'positive'}
                icon={<AlertTriangle className="h-7 w-7" />}
                testId="metric-at-risk"
              />
              <AgentKpiTile
                label="Capacity"
                value={`${avgAdoption}%`}
                caption={`${totalUsers.toLocaleString()} users · ${segmentCount} segments${companyMetrics?.totalEmployees ? ` · ${companyMetrics.totalEmployees.toLocaleString()} workforce` : ''}`}
                tone="neutral"
                icon={<Gauge className="h-7 w-7" />}
                testId="metric-capacity"
              />
            </div>

            {/* Strategic Pillars — agent commentary on the headline pillar widget */}
            {planPillars.length > 0 && (
              <AgentWidgetCard
                title={`Strategic Pillars — "${planName}"`}
                subtitle={`${planPillars.length} pillars · ${initiatives.length} initiatives`}
                icon={<Flag className="h-4 w-4" />}
                testId="card-strategic-pillars"
                badges={
                  <Badge variant="outline" className="text-[10px]">{pillarBuckets.length} buckets</Badge>
                }
                commentary={{
                  agentName: 'TMO Agent',
                  commentary: `${pillarBuckets.filter((b) => b.items.some((i) => i.status === 'at-risk')).length} of ${pillarBuckets.length} pillars contain at-risk initiatives. Capacity (${avgAdoption}%) is the leading indicator — pillars with concentrated at-risk load should be replanned before next steering review.`,
                  reasoning: 'Pillar buckets are matched by keyword overlap between initiative metadata and the strategic plan pillar names. Health % weights complete initiatives 1.0 and on-track 0.7 of total bucket size.',
                  sources: [
                    { label: 'Strategic plan pillars', caption: `${planName}` },
                    { label: 'Initiative status counts', caption: `${initiatives.length} active initiatives` },
                  ],
                  confidence: 0.78,
                  compact: true,
                }}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {pillarBuckets.map((bucket, idx) => {
                    const total = bucket.items.length;
                    const atRisk = bucket.items.filter((i) => i.status === 'at-risk').length;
                    const complete = bucket.items.filter((i) => i.status === 'complete').length;
                    const onTrack = total - atRisk - complete;
                    const healthPct = total > 0 ? Math.round(((complete + onTrack * 0.7) / total) * 100) : 0;
                    return (
                      <div
                        key={bucket.pillar.name}
                        className="border rounded-lg p-3 bg-gradient-to-br from-white to-slate-50 hover:shadow-md transition-all"
                        data-testid={`pillar-${idx}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-gray-900 truncate">{bucket.pillar.name}</p>
                            <p className="text-[11px] text-gray-500 line-clamp-2 mt-0.5">{bucket.pillar.description}</p>
                          </div>
                          <Badge variant="outline" className="text-[10px] shrink-0">{total}</Badge>
                        </div>
                        <div className="flex items-center gap-3 mt-3 text-[11px]">
                          <span className="text-green-600">● {complete} done</span>
                          <span className="text-blue-600">● {onTrack} on track</span>
                          <span className={atRisk > 0 ? 'text-red-600' : 'text-gray-400'}>● {atRisk} at risk</span>
                        </div>
                        <Progress value={healthPct} className="h-1 mt-2" />
                      </div>
                    );
                  })}
                </div>
              </AgentWidgetCard>
            )}

            <AIRecommendations agentType="tmo" />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <AgentWidgetCard
                title="Segment Adoption Rates"
                subtitle={`Live trajectories across ${companyName} business units`}
                icon={<Activity className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-[10px]">{adoptionMetrics.length} segments</Badge>}
                testId="card-segment-adoption"
              >
                <div className="space-y-2">
                  {adoptionMetrics.map((metric, i) => (
                    <AdoptionMetricCard key={i} metric={metric} mode={dataMode} />
                  ))}
                </div>
                <AgentCommentary
                  agentName="TMO Agent"
                  commentary={`Average adoption is ${avgAdoption}% — ${adoptionMetrics.filter((m) => m.adoption / Math.max(1, m.target) >= 0.85).length} of ${adoptionMetrics.length} segments are on their planned trajectory. Behind-plan segments compress capacity downstream of the plan's mid-point.`}
                  reasoning="Each sparkline is a logistic S-curve calibrated to pass through the segment's current adoption % at 70% horizontal travel; the marker indicates today's position vs. the segment-specific target."
                  sources={[{ label: 'Segment adoption metrics', caption: `${companyName} business units` }]}
                  confidence={0.74}
                  compact
                  className="mt-3"
                />
              </AgentWidgetCard>

              <AgentWidgetCard
                title="Active Change Initiatives"
                subtitle="Ranked by criticality (value × status × user pressure)"
                icon={<Layers className="h-4 w-4" />}
                badges={<Badge variant="outline" className="text-[10px]">{initiativesByCriticality.length} ranked</Badge>}
                testId="card-active-initiatives"
              >
                <div className="space-y-3" data-testid="initiative-list-sorted">
                  {initiativesByCriticality.map((initiative) => (
                    <InitiativeCard key={initiative.id} initiative={initiative} mode={dataMode} />
                  ))}
                </div>
                <AgentCommentary
                  agentName="TMO Agent"
                  commentary={atRiskInitiatives > 0
                    ? `${atRiskInitiatives} initiative${atRiskInitiatives === 1 ? ' is' : 's are'} at risk and surface to the top of the criticality stack. The TMO Agent recommends reviewing the top 2 with their respective programme owners before the next steering committee.`
                    : `No initiatives are currently at risk. The criticality ranking surfaces the highest-value items first so steering attention compounds on outcomes that matter most.`}
                  reasoning="Criticality = max(|value impact|, $1M floor) × status weight (at-risk 2.5×, on-track 1×, complete 0.4×) × user pressure (1× to 3× based on impacted users)."
                  sources={[{ label: 'Initiative status × value impact', caption: `${initiatives.length} initiatives` }]}
                  confidence={0.72}
                  compact
                  className="mt-3"
                />
              </AgentWidgetCard>
            </div>

            <GenerativeWidget
              endpoint="/api/agent/widget"
              prompt={`Compose a chart that ranks the top change initiatives by absolute value impact (revenue + cost savings), colored by status (complete / on-track / at-risk). Use a bar chart. Limit to 8 bars. Include a 1-2 sentence TMO Agent commentary on the value concentration.`}
              context={{ mode: 'vro', dataMode, companyName, initiativeCount: initiatives.length }}
              id={`gen-widget-tmo-${dataMode}`}
              initialTitle="Composing initiative-value chart…"
              testId="generative-widget-tmo"
            />

            <AgentWidgetCard
              title="Cross-Agent Activity"
              subtitle="Recent collaboration across TMO, FinOps, OCM, and Governance agents"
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
