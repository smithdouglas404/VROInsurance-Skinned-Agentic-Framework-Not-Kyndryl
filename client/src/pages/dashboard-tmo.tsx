import { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import {
  Repeat, Target, CheckCircle2, Flag,
  AlertTriangle, ChevronDown, ChevronRight, Bot,
  Calendar, Shield, Brain, AlertCircle, RefreshCw,
  Compass, Gauge, Sparkles, Activity,
  Layers, TrendingUp, Crown,
  Wallet, ShieldAlert, CalendarClock, HeartPulse,
} from 'lucide-react';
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
import { computeTmoScorecard, normalizeRiskSeverity, sanitizeResearchValue } from '@/lib/tmoScorecard';
import { useTMOData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { AiopsLinkedActionBanner } from "@/components/AiopsLinkedActionBanner";
import { formatValueInMillions, formatMoney, formatFiniteNumber, formatFinitePercent } from "@/lib/formatters";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";
import { agentColors } from '@/lib/designTokens';
import { cn } from '@/lib/utils';
import { FitText, FitTextGroup } from '@/components/FitText';
import { DashboardShell, DashboardSurface } from '@/components/agent-first/DashboardShell';
import { AgentWidgetCard } from '@/components/agent-first/AgentWidgetCard';
import { AgentCommentary } from '@/components/agent-first/AgentCommentary';
import { GenerativeWidget } from '@/components/agent-first/GenerativeWidget';
import { HitlAccordion } from '@/components/HitlAccordion';
import { CEOPrioritiesPanel } from '@/components/CEOPrioritiesPanel';
import {
  prioritiesByPillar,
  normalizeCeoPriority,
  type PriorityForPillar,
} from '@/lib/ceoPriorityLinks';
import { projectDetailPath } from '@/lib/projectNavigation';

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
  if (![current, target, width, height].every(Number.isFinite)) {
    return { d: "", todayX: 0, todayY: 0 };
  }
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
  const measured = Number.isFinite(metric.adoption) && Number.isFinite(metric.target);
  const onTrack = measured && metric.adoption / Math.max(1, metric.target) >= 0.85;
  const statusLabel = !measured ? "Not measured" : onTrack ? "On track" : "Behind";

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
            aria-label={`${metric.division} adoption trajectory: ${formatFinitePercent(metric.adoption, 0)} of ${formatFinitePercent(metric.target, 0)} target — ${statusLabel}`}
          >
            <title>{`${metric.division}: ${formatFinitePercent(metric.adoption, 0)} / ${formatFinitePercent(metric.target, 0)} target (${statusLabel})`}</title>
            <path d={path} fill="none" stroke={metric.color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
            {/* Target line at 100% of target */}
            <line x1={0} y1={H - (metric.target / 100) * H} x2={W} y2={H - (metric.target / 100) * H} stroke="#cbd5e1" strokeDasharray="2 3" strokeWidth={0.75} />
            {/* Today marker — color is decorative; status is conveyed via the
                aria-label above and the textual badge below so it's not color-only. */}
            {measured && <circle cx={todayX} cy={todayY} r={3} fill={onTrack ? '#16a34a' : '#dc2626'} />}
          </svg>
          <div className="flex flex-col items-end shrink-0">
            <span className={`text-base font-bold ${!measured ? 'text-gray-500' : onTrack ? 'text-teal-600' : 'text-amber-600'}`} data-testid={`adoption-pct-${metric.division.toLowerCase().replace(/\s+/g, '-')}`}>{formatFinitePercent(metric.adoption, 0)}</span>
            <span className="text-[10px] text-gray-400">target {formatFinitePercent(metric.target, 0)}</span>
            {/* Non-color textual status indicator paired with the sparkline marker. */}
            <span
              className={`text-[9px] font-medium uppercase tracking-wide ${!measured ? 'text-gray-500' : onTrack ? 'text-green-600' : 'text-red-600'}`}
              data-testid={`adoption-status-${metric.division.toLowerCase().replace(/\s+/g, '-')}`}
            >
              {statusLabel}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1.5 ml-7">
          <span>{formatFiniteNumber(metric.users)} employees</span>
          <span className={metric.trend.startsWith('+') ? 'text-green-600 font-medium' : 'text-red-600'}>{metric.trend}</span>
        </div>
      </div>

      <AnimatePresence>
        {expanded && metric.aiInsight && (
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
          <span>{formatFiniteNumber(initiative.impactedUsers)} users</span>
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
              
              <div className={`mb-4 grid grid-cols-1 gap-4 ${initiative.valueImpact.costSavings != null || initiative.valueImpact.revenueImpact != null ? 'md:grid-cols-3' : 'md:grid-cols-1'}`}>
                {initiative.valueImpact.costSavings != null && (
                  <div className="rounded-lg border bg-white p-3">
                    <p className="mb-1 text-xs text-gray-500">Cost Savings</p>
                    <p className="text-lg font-bold text-green-600">{formatValueInMillions(initiative.valueImpact.costSavings)}</p>
                  </div>
                )}
                {initiative.valueImpact.revenueImpact != null && (
                  <div className="rounded-lg border bg-white p-3">
                    <p className="mb-1 text-xs text-gray-500">Revenue Impact</p>
                    <p className="text-lg font-bold text-blue-600">{formatValueInMillions(initiative.valueImpact.revenueImpact)}</p>
                  </div>
                )}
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
                        {okr.valueImpact && <p className="text-xs text-green-600 font-medium mt-2">{okr.valueImpact}</p>}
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

export default function TMODashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
  const [, navigate] = useLocation();
  const liveData = useAgentData('tmo');
  const { data: divisions = [] } = useSegments();
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownEntity, setDrillDownEntity] = useState({ type: '', id: '' });
  // Which pillar card + status bucket is expanded to reveal its projects.
  const [expandedPillarStatus, setExpandedPillarStatus] = useState<{ idx: number; status: 'complete' | 'on-track' | 'at-risk' } | null>(null);
  const companyConfig = useCompanyConfig();
  const { id: configId, companyName, ceo, strategicPlan, strategicPlanPeriod, isDefault } = companyConfig;
  // Guard against research placeholders (e.g. "Not found - <company> does not
  // publicly disclose …") leaking into the title/period. `sanitizeResearchValue`
  // returns undefined for such placeholders so we fall back to a clean label and
  // never parse the placeholder for dates. Unit-tested in tests/tmoScorecard.test.ts.
  const planName = sanitizeResearchValue(strategicPlan?.name) ?? 'Strategic Transformation Plan';
  const guardedPeriod = sanitizeResearchValue(strategicPlanPeriod);
  const planPeriodLabel = guardedPeriod ?? '—';
  const planPillars = strategicPlan?.pillars || [];
  const planFinancialTargets = strategicPlan?.financialTargets || {};
  const ceoPriorities = strategicPlan?.ceoPriorities || [];
  const planProgress = useMemo(() => computePlanProgress(guardedPeriod), [guardedPeriod]);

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
  
  const { adoptionMetrics, initiatives, companyMetrics, projects, milestones, risks, isLoading, error } = useTMOData();

  // TMO governance scorecard — genuine transformation-office measures computed
  // from REAL data only (schedule/milestones, cost/budget, benefits/ROI, RAID
  // risk). Undisclosed inputs surface as null so the UI renders "—" (never a
  // misleading zero). Unit-tested in tests/tmoScorecard.test.ts.
  const scorecard = useMemo(
    () => computeTmoScorecard({ projects, milestones, risks }),
    [projects, milestones, risks],
  );
  const projectNameById = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects],
  );

  // Milestone rows for the Schedule panel, ordered overdue → due-soon → future
  // → complete, then by target date. Uses the same overdue/due-soon definition
  // as the scorecard helper.
  const milestoneRows = useMemo(() => {
    const now = Date.now();
    const soon = now + 30 * 24 * 60 * 60 * 1000;
    return milestones
      .map((m) => {
        const done = /^(completed|complete|done)$/i.test(m.status || '');
        const t = m.targetDate ? new Date(m.targetDate).getTime() : NaN;
        const hasDate = !isNaN(t);
        const overdue = !done && hasDate && t < now;
        const dueSoon = !done && hasDate && t >= now && t <= soon;
        const bucket = done ? 3 : overdue ? 0 : dueSoon ? 1 : 2;
        return { m, done, overdue, dueSoon, bucket, t: hasDate ? t : Infinity };
      })
      .sort((a, b) => a.bucket - b.bucket || a.t - b.t);
  }, [milestones]);

  // Open RAID risks ordered by severity (critical → high → medium → low).
  const riskRows = useMemo(() => {
    const rank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    return risks
      .filter((r) => !/clos|resolv|mitigat|accept|complete|done/i.test(r.status || ''))
      .map((r) => ({ r, sev: normalizeRiskSeverity(r.severity) }))
      .sort((a, b) => rank[a.sev] - rank[b.sev]);
  }, [risks]);

  // Derived metrics & sorted/grouped collections.
  // IMPORTANT: declare all hooks before any early `return` so React's hook
  // ordering remains stable across renders (otherwise the loading→loaded
  // transition triggers "rendered more hooks than previous render").
  // Value at Stake represents financial *exposure*, so we sum absolute values:
  // a -€50M cost overrun is just as much "at stake" as a +€50M revenue upside.
  // Without abs(), negative impacts would mask exposure and undercount risk.
  const valueAtStakeM = useMemo(
    () => null,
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

  // Inverse of CEOPrioritiesPanel's per-priority resolution: for each strategy
  // pillar, the CEO priorities that point at it. Both surfaces share
  // `resolvePriorityPillarIndex` (via prioritiesByPillar) so a priority shows
  // the same tagged/inferred status in both panels.
  const prioritiesByPillarIdx = useMemo(
    () => prioritiesByPillar(ceoPriorities, planPillars),
    [ceoPriorities, planPillars],
  );

  // Scroll the matching CEO Priorities row into view and highlight it briefly.
  // The CEO Priorities panel keys its rows by the same `originalIndex` we pass
  // through PriorityForPillar.originalIndex (data-testid="ceo-priority-{idx}").
  const jumpToCeoPriority = (originalIndex: number) => {
    if (typeof document === 'undefined') return;
    const el = document.querySelector(`[data-testid="ceo-priority-${originalIndex}"]`);
    if (!(el instanceof HTMLElement)) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // Brief amber ring so the user can locate the row after the scroll lands.
    const HIGHLIGHT_CLASSES = ['ring-2', 'ring-amber-400', 'ring-offset-2'];
    el.classList.add(...HIGHLIGHT_CLASSES);
    window.setTimeout(() => el.classList.remove(...HIGHLIGHT_CLASSES), 1600);
  };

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
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[1,2,3,4,5,6].map(i => (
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
  // Programme health (RAG): share of initiatives that are on-track or complete.
  const programmeHealthPct = initiatives.length > 0
    ? Math.round(((onTrackInitiatives + completeInitiatives) / initiatives.length) * 100)
    : 0;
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
        {planPeriodLabel}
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
              <GenerativeWidget
                id={`tmo-hero-${dataMode}`}
                endpoint="/api/agent/widget"
                prompt={heroPrompt}
                context={{
                  mode: 'vro',
                  agent: 'TMO',
                  dataMode,
                  companyName,
                  planName,
                  kpis: {
                    valueAtStakeM,
                    programmeHealthPct,
                    atRiskInitiatives,
                    totalInitiatives: initiatives.length,
                    milestonesTotal: scorecard.milestones.total,
                    milestonesOverdue: scorecard.milestones.overdue,
                    milestonesDueSoon: scorecard.milestones.dueSoon,
                    budgetUtilizationPct: scorecard.budget.utilizationPct,
                    avgExpectedRoiPct: scorecard.roi.avgExpectedPct,
                    openRisks: scorecard.risks.open,
                    highCriticalRisks: scorecard.risks.highOpen,
                    planProgressPct: planProgress.percent,
                    planProgressLabel: planProgress.label,
                    avgAdoption,
                    segmentCount,
                  },
                }}
                initialTitle={`"${planName}" — execution snapshot`}
                testId="generative-widget-tmo-hero"
              />
            }
            testId="dashboard-tmo"
          >
            <HitlAccordion agent="TMO" onNavigateToProject={(id) => navigate(projectDetailPath(id))} />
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

            <AiopsLinkedActionBanner />

            {/* Plan timeline — schedule position against the multi-year plan */}
            <DashboardSurface compact testId="tmo-plan-progress">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold">Plan timeline</p>
                  <p className="text-sm font-medium text-gray-800" data-testid="text-plan-progress-label">{planProgress.label}</p>
                </div>
                <div className="w-full sm:max-w-sm">
                  <div className="flex items-center justify-between text-[11px] text-gray-500 mb-1">
                    <span data-testid="text-plan-period">{planPeriodLabel}</span>
                    <span className="font-semibold text-gray-800" data-testid="text-plan-progress-pct">{planProgress.percent}%</span>
                  </div>
                  <Progress value={planProgress.percent} className="h-1.5" />
                </div>
              </div>
            </DashboardSurface>

            {/* TMO scorecard — the governance measures a transformation office
                actually runs on: health (RAG), schedule, cost, benefits, risk,
                and change adoption. Every value is real or renders "—". */}
            <FitTextGroup>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3" data-testid="tmo-kpi-strip">
                <AgentKpiTile
                  label="Programme Health"
                  value={initiatives.length > 0 ? `${programmeHealthPct}%` : '—'}
                  caption={initiatives.length > 0
                    ? `${onTrackInitiatives} on track · ${completeInitiatives} done · ${atRiskInitiatives} at risk`
                    : 'No active initiatives'}
                  tone={initiatives.length === 0 ? 'neutral' : programmeHealthPct >= 70 ? 'positive' : programmeHealthPct >= 40 ? 'warning' : 'negative'}
                  icon={<HeartPulse className="h-7 w-7" />}
                  testId="metric-programme-health"
                />
                <AgentKpiTile
                  label="Milestone Adherence"
                  value={scorecard.milestones.total > 0 ? `${scorecard.milestones.completed}/${scorecard.milestones.total}` : '—'}
                  caption={scorecard.milestones.total > 0
                    ? `${scorecard.milestones.overdue} overdue · ${scorecard.milestones.dueSoon} due ≤30d`
                    : 'No milestones recorded'}
                  tone={scorecard.milestones.total === 0 ? 'neutral' : scorecard.milestones.overdue > 0 ? 'negative' : 'positive'}
                  icon={<CalendarClock className="h-7 w-7" />}
                  testId="metric-milestone-adherence"
                />
                <AgentKpiTile
                  label="Budget Utilization"
                  value={scorecard.budget.utilizationPct !== null ? `${scorecard.budget.utilizationPct}%` : '—'}
                  caption={scorecard.budget.utilizationPct !== null
                    ? `Unweighted average project spent/budget · ${scorecard.budget.disclosed}/${scorecard.budget.totalProjects} complete pairs`
                    : 'Budget not disclosed'}
                  tone={scorecard.budget.utilizationPct !== null && scorecard.budget.utilizationPct > 90 ? 'warning' : 'neutral'}
                  icon={<Wallet className="h-7 w-7" />}
                  testId="metric-budget-utilization"
                />
                <AgentKpiTile
                  label="Expected ROI"
                  value={scorecard.roi.avgExpectedPct !== null ? `${scorecard.roi.avgExpectedPct}%` : '—'}
                  caption={scorecard.roi.avgExpectedPct !== null
                    ? `avg · ${scorecard.roi.disclosed}/${scorecard.roi.totalProjects} disclosed`
                    : 'ROI not disclosed'}
                  tone={scorecard.roi.avgExpectedPct !== null ? 'positive' : 'neutral'}
                  icon={<TrendingUp className="h-7 w-7" />}
                  testId="metric-expected-roi"
                />
                <AgentKpiTile
                  label="Open Risks (RAID)"
                  value={String(scorecard.risks.open)}
                  caption={scorecard.risks.total > 0
                    ? `${scorecard.risks.highOpen} high/critical · ${scorecard.risks.total} logged`
                    : 'No risks logged'}
                  tone={scorecard.risks.highOpen > 0 ? 'negative' : scorecard.risks.open > 0 ? 'warning' : 'positive'}
                  icon={<ShieldAlert className="h-7 w-7" />}
                  testId="metric-open-risks"
                />
                <AgentKpiTile
                  label="Change Adoption"
                  value={adoptionMetrics.length > 0 ? `${avgAdoption}%` : '—'}
                  caption={adoptionMetrics.length > 0
                    ? `${formatFiniteNumber(totalUsers)} users · ${segmentCount} segments`
                    : 'No adoption data'}
                  tone="neutral"
                  icon={<Gauge className="h-7 w-7" />}
                  testId="metric-change-adoption"
                />
              </div>
            </FitTextGroup>

            <AgentCommentary
              agentName="TMO Agent"
              commentary={
                atRiskInitiatives > 0
                  ? `Programme health is ${programmeHealthPct}% (${atRiskInitiatives} of ${initiatives.length} initiatives at risk) against ${planProgress.percent}% plan progress (${planProgress.label}). Schedule is the pressure point: ${scorecard.milestones.overdue} milestones are overdue and ${scorecard.milestones.dueSoon} fall due within 30 days, and ${scorecard.risks.highOpen} high/critical risks are open. I would clear the overdue milestones and high-severity risks before the next steering review.`
                  : `Programme health is ${programmeHealthPct}% with no at-risk initiatives, tracking ${planProgress.percent}% plan progress (${planProgress.label}). ${scorecard.milestones.overdue} milestones are overdue and ${scorecard.risks.highOpen} high/critical risks are open. With adoption at ${avgAdoption}% across ${segmentCount} segments, headroom exists to accelerate the next pillar's stretch initiatives.`
              }
              reasoning={`Value at stake aggregates the value impact across all ${initiatives.length} initiatives in "${planName}". At-risk count uses the canonical \`countInitiativesByStatus\` invariant (tested in tests/initiativeCounts.test.ts) so this number reconciles with the KPI strip and the Pillars widget.`}
              sources={[
                { label: 'Initiative portfolio', caption: `${initiatives.length} initiatives · ${planName}` },
                { label: 'Adoption metrics', caption: `${segmentCount} segments · ${formatFiniteNumber(totalUsers)} users` },
              ]}
              confidence={atRiskInitiatives > 0 ? 0.81 : 0.74}
              testId="agent-commentary-tmo-headline"
            />

            {/* CEO Priorities — strategic agenda visible alongside the pillars */}
            {ceoPriorities.length > 0 && (
              <CEOPrioritiesPanel
                ceo={ceo}
                ceoPriorities={ceoPriorities}
                pillars={planPillars}
                configId={configId}
              />
            )}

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
                    // Synthetic "Cross-cutting" bucket sits at index === planPillars.length
                    // and never carries CEO priorities (priorities with no pillar match are
                    // already surfaced inside the CEOPrioritiesPanel above).
                    const linkedPriorities: PriorityForPillar[] =
                      idx < planPillars.length ? prioritiesByPillarIdx[idx] : [];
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
                          {([
                            { status: 'complete' as const, count: complete, label: 'done', active: 'text-green-600', idle: 'text-gray-400', dot: 'bg-green-500' },
                            { status: 'on-track' as const, count: onTrack, label: 'on track', active: 'text-blue-600', idle: 'text-gray-400', dot: 'bg-blue-500' },
                            { status: 'at-risk' as const, count: atRisk, label: 'at risk', active: 'text-red-600', idle: 'text-gray-400', dot: 'bg-red-500' },
                          ]).map(({ status, count, label, active, idle }) => {
                            const isOpen = expandedPillarStatus?.idx === idx && expandedPillarStatus?.status === status;
                            return (
                              <button
                                key={status}
                                type="button"
                                disabled={count === 0}
                                onClick={() => setExpandedPillarStatus(isOpen ? null : { idx, status })}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded px-1 py-0.5 transition-colors',
                                  count > 0 ? `${active} hover:bg-slate-100 cursor-pointer` : `${idle} cursor-default`,
                                  isOpen && 'bg-slate-100 ring-1 ring-slate-300',
                                )}
                                aria-expanded={isOpen}
                                aria-controls={isOpen ? `pillar-status-region-${idx}` : undefined}
                                title={count > 0 ? `Show the ${count} ${label} project${count === 1 ? '' : 's'}` : `No ${label} projects`}
                                data-testid={`pillar-status-${idx}-${status}`}
                              >
                                ● {count} {label}
                              </button>
                            );
                          })}
                        </div>
                        <Progress value={healthPct} className="h-1 mt-2" />
                        {expandedPillarStatus?.idx === idx && (() => {
                          const status = expandedPillarStatus.status;
                          const matches = bucket.items.filter((i) => i.status === status);
                          const statusLabel = status === 'complete' ? 'done' : status === 'on-track' ? 'on track' : 'at risk';
                          const dotClass = status === 'complete' ? 'bg-green-500' : status === 'on-track' ? 'bg-blue-500' : 'bg-red-500';
                          return (
                            <div id={`pillar-status-region-${idx}`} className="mt-2 pt-2 border-t border-slate-200" data-testid={`pillar-status-list-${idx}`}>
                              <div className="text-[9px] uppercase tracking-wide text-gray-500 mb-1">
                                {matches.length} {statusLabel} · click a project to open
                              </div>
                              <div className="space-y-1">
                                {matches.map((item) => (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => navigate(projectDetailPath(item.id))}
                                    className="w-full flex items-center gap-1.5 text-left text-[11px] rounded px-1.5 py-1 hover:bg-slate-100 transition-colors"
                                    title={`Open "${item.name}" (${item.division})`}
                                    data-testid={`pillar-status-project-${idx}-${item.id}`}
                                  >
                                    <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClass)} />
                                    <span className="truncate text-gray-800">{item.name}</span>
                                    <span className="ml-auto shrink-0 text-[9px] text-gray-400 truncate max-w-[40%]">{item.division}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                        {linkedPriorities.length > 0 && (
                          <div
                            className="mt-3 pt-3 border-t border-slate-200"
                            data-testid={`pillar-priorities-${idx}`}
                          >
                            <div className="text-[9px] uppercase tracking-wide text-gray-500 flex items-center gap-1 mb-1.5">
                              <Crown className="h-2.5 w-2.5 text-amber-600" />
                              <span>CEO priorities · {linkedPriorities.length}</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {linkedPriorities.map(({ priority, originalIndex, source }) => {
                                const text = normalizeCeoPriority(priority).text;
                                const explicit = source === 'explicit';
                                return (
                                  <button
                                    key={originalIndex}
                                    type="button"
                                    onClick={() => jumpToCeoPriority(originalIndex)}
                                    className={cn(
                                      'inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border bg-white transition-colors max-w-full',
                                      explicit
                                        ? 'border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50'
                                        : 'border-slate-200 hover:border-amber-400 hover:bg-amber-50',
                                    )}
                                    title={`Jump to "${text}" in CEO Priorities (${explicit ? 'CEO-tagged' : 'inferred from keyword overlap'})`}
                                    data-testid={`pillar-priority-${idx}-${originalIndex}`}
                                  >
                                    <span className="line-clamp-1 max-w-[160px] text-gray-800">{text}</span>
                                    {explicit ? (
                                      <span
                                        className="inline-flex items-center text-emerald-700 text-[8px] uppercase tracking-wide shrink-0"
                                        data-testid={`pillar-priority-source-${idx}-${originalIndex}`}
                                      >
                                        <Sparkles className="h-2 w-2 mr-0.5" /> tagged
                                      </span>
                                    ) : (
                                      <span
                                        className="text-gray-400 text-[8px] uppercase tracking-wide shrink-0"
                                        data-testid={`pillar-priority-source-${idx}-${originalIndex}`}
                                      >
                                        inferred
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </AgentWidgetCard>
            )}

            <AIRecommendations agentType="tmo" />

            {/* TMO governance artefacts — Schedule/milestones and RAID risk
                register, both built from real portfolio rows. */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <AgentWidgetCard
                title="Schedule & Milestone Adherence"
                subtitle="Real milestone dates and delivery status across the portfolio"
                icon={<CalendarClock className="h-4 w-4" />}
                badges={
                  <Badge
                    variant="outline"
                    className={cn('text-[10px]', scorecard.milestones.overdue > 0 && 'border-red-300 text-red-600')}
                    data-testid="badge-milestones-overdue"
                  >
                    {scorecard.milestones.overdue} overdue
                  </Badge>
                }
                testId="card-milestone-adherence"
              >
                {milestoneRows.length === 0 ? (
                  <p className="text-sm text-gray-500 py-6 text-center" data-testid="milestones-empty">
                    No milestones recorded for this portfolio.
                  </p>
                ) : (
                  <div className="space-y-1.5" data-testid="milestone-list">
                    {milestoneRows.slice(0, 8).map(({ m, done, overdue, dueSoon }) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                        data-testid={`milestone-row-${m.id}`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{m.name}</p>
                          <p className="text-[11px] text-gray-500 truncate">{projectNameById.get(m.projectId) || '—'}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-gray-500 tabular-nums">
                            {m.targetDate ? new Date(m.targetDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px]',
                              done ? 'border-emerald-300 text-emerald-600'
                                : overdue ? 'border-red-300 text-red-600'
                                : dueSoon ? 'border-amber-300 text-amber-600'
                                : 'text-gray-500',
                            )}
                          >
                            {done ? 'Complete' : overdue ? 'Overdue' : dueSoon ? 'Due soon' : 'On track'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <AgentCommentary
                  agentName="TMO Agent"
                  commentary={scorecard.milestones.total > 0
                    ? `${scorecard.milestones.completed} of ${scorecard.milestones.total} milestones are complete; ${scorecard.milestones.overdue} are past their target date and ${scorecard.milestones.dueSoon} fall due within 30 days. Overdue milestones are the earliest signal of slippage — I would confirm a recovery plan for each before the next steering review.`
                    : `No milestones are recorded for this portfolio yet, so schedule adherence cannot be assessed. Establishing milestone baselines is the first governance step for a TMO.`}
                  reasoning="Overdue = target date in the past with status not complete; due-soon = target date within the next 30 days. Computed from real milestone dates on agent-dashboard-data (tests/tmoScorecard.test.ts)."
                  sources={[{ label: 'Portfolio milestones', caption: `${scorecard.milestones.total} milestones · ${projects.length} projects` }]}
                  confidence={scorecard.milestones.total > 0 ? 0.8 : 0.5}
                  compact
                  className="mt-3"
                />
              </AgentWidgetCard>

              <AgentWidgetCard
                title="RAID / Risk Register"
                subtitle="Open risks across the portfolio, ranked by severity"
                icon={<ShieldAlert className="h-4 w-4" />}
                badges={
                  <Badge
                    variant="outline"
                    className={cn('text-[10px]', scorecard.risks.highOpen > 0 && 'border-red-300 text-red-600')}
                    data-testid="badge-risks-high"
                  >
                    {scorecard.risks.highOpen} high/critical
                  </Badge>
                }
                testId="card-risk-register"
              >
                {riskRows.length === 0 ? (
                  <p className="text-sm text-gray-500 py-6 text-center" data-testid="risks-empty">
                    No open risks logged for this portfolio.
                  </p>
                ) : (
                  <div className="space-y-1.5" data-testid="risk-list">
                    {riskRows.slice(0, 10).map(({ r, sev }) => (
                      <div
                        key={r.id}
                        className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2"
                        data-testid={`risk-row-${r.id}`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{r.name || r.description}</p>
                          <p className="text-[11px] text-gray-500 truncate">
                            {projectNameById.get(r.projectId) || '—'}
                            {r.mitigation ? ` · ${r.mitigation}` : ''}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] shrink-0 capitalize',
                            sev === 'critical' || sev === 'high' ? 'border-red-300 text-red-600'
                              : sev === 'medium' ? 'border-amber-300 text-amber-600'
                              : 'text-gray-500',
                          )}
                        >
                          {sev}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
                <AgentCommentary
                  agentName="TMO Agent"
                  commentary={scorecard.risks.total > 0
                    ? `${scorecard.risks.open} of ${scorecard.risks.total} logged risks are open, ${scorecard.risks.highOpen} at high or critical severity. High/critical items should carry a named owner and a mitigation with a due date before the next risk review.`
                    : `No risks are logged for this portfolio. An empty risk register is itself a governance flag — a live transformation of this size should be surfacing risks.`}
                  reasoning="Severity is derived from each risk's impact rating (critical/high/medium/low); a risk counts as open unless its status is closed, resolved, mitigated, or accepted."
                  sources={[{ label: 'RAID risk register', caption: `${scorecard.risks.total} risks logged` }]}
                  confidence={scorecard.risks.total > 0 ? 0.78 : 0.5}
                  compact
                  className="mt-3"
                />
              </AgentWidgetCard>
            </div>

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
