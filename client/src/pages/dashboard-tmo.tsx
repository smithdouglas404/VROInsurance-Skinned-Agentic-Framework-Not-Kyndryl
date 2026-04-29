import { useState, useEffect, useMemo } from 'react';
import { Link } from 'wouter';
import { usePageContext } from "@/contexts/PageContext";
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Repeat, Users, Target, CheckCircle2, Flag,
  AlertTriangle, ChevronDown, ChevronRight, Bot,
  Building2, Calendar, Shield, Brain, AlertCircle, RefreshCw,
  Compass, Gauge, Sparkles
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
import { useTMOData } from '@/hooks/useAgentDashboardData';
import { AIRecommendations } from "@/components/AIRecommendations";
import { ActionItemsPanel } from "@/components/ActionItemsPanel";
import { formatValueInMillions, formatMoney } from "@/lib/formatters";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";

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

export default function TMODashboard() {
  const { dataMode, setDataMode, viewMode, setViewMode } = useSimulation();
  const { setPageContext } = usePageContext();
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

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <NavBar />
      <RouteBreadcrumb />
      
      <div className="flex">
        <AgentSidebar />
        
        <main className="flex-1 px-4 md:px-8 py-8 min-w-0">
          {/* Strategic narrative hero — anchored on the company's named transformation plan */}
          <div className="mb-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2 bg-gradient-to-br from-teal-500 to-blue-600 rounded-lg shrink-0">
                  <Compass className="h-6 w-6 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-2xl font-bold text-foreground" data-testid="text-tmo-plan-name">
                      "{planName}"
                    </h1>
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
                  </div>
                  <p className="text-muted-foreground text-sm mt-1">
                    {companyName}'s enterprise transformation plan — execution health, value delivery, and pillar progress.
                  </p>
                  {Object.keys(planFinancialTargets).length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs">
                      {Object.entries(planFinancialTargets).slice(0, 4).map(([k, v]) => (
                        <span key={k} className="text-gray-600" data-testid={`plan-target-${k}`}>
                          <span className="text-gray-400">{k}:</span> <span className="font-medium text-gray-800">{String(v)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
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
            </div>
          </div>

          <ActionItemsPanel title="Items Needing Attention" agentFilter="TMO" />

          {/* Strategic KPI strip — value-at-stake, plan-period progress, execution health, capacity */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8" data-testid="tmo-kpi-strip">
            <Card className="relative transition-shadow" data-testid="metric-adoption">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Plan Progress</p>
                    <p className="text-2xl font-bold text-blue-600" data-testid="metric-plan-progress">{planProgress.percent}%</p>
                  </div>
                  <Calendar className="h-8 w-8 text-blue-200" />
                </div>
                <Progress value={planProgress.percent} className="h-1.5 mt-2" />
                <p className="text-[10px] text-gray-500 mt-1">{planProgress.label}</p>
              </CardContent>
            </Card>
            <Card className="transition-shadow" data-testid="metric-value-at-stake">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Value at Stake</p>
                    <p className="text-2xl font-bold text-emerald-600" data-testid="value-at-stake">
                      {valueAtStakeM > 0 ? formatMoney(valueAtStakeM) : '—'}
                    </p>
                  </div>
                  <Sparkles className="h-8 w-8 text-emerald-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">across {initiatives.length} initiatives</p>
              </CardContent>
            </Card>
            <Card className="transition-shadow" data-testid="metric-initiatives">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Active Initiatives</p>
                    {/* Use initiatives.length (not liveData.metrics.totalProjects) so the
                        headline always reconciles with the complete/on-track/at-risk breakdown
                        beneath it — they must come from the same source of truth. */}
                    <p className="text-2xl font-bold text-purple-600">{initiatives.length}</p>
                  </div>
                  <Repeat className="h-8 w-8 text-purple-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  <span className="text-green-600 font-medium">{completeInitiatives} complete</span>
                  {' · '}
                  <span>{onTrackInitiatives} on track</span>
                </p>
              </CardContent>
            </Card>
            <Card className="relative transition-shadow" data-testid="metric-at-risk">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">At Risk</p>
                    <p className={`text-2xl font-bold ${atRiskInitiatives > 0 ? 'text-red-600' : 'text-green-600'}`} data-testid="value-at-risk">
                      {atRiskInitiatives}
                    </p>
                  </div>
                  <AlertTriangle className="h-8 w-8 text-red-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  {initiatives.length > 0
                    ? `${Math.round((atRiskInitiatives / initiatives.length) * 100)}% of portfolio`
                    : 'No active portfolio'}
                </p>
              </CardContent>
            </Card>
            <Card className="transition-shadow" data-testid="metric-capacity">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500">Capacity</p>
                    <p className="text-2xl font-bold text-teal-600" data-testid="value-capacity">{avgAdoption}%</p>
                  </div>
                  <Gauge className="h-8 w-8 text-teal-200" />
                </div>
                <p className="text-xs text-gray-500 mt-2">{totalUsers.toLocaleString()} users · {segmentCount} segments</p>
                {companyMetrics?.totalEmployees ? (
                  <p className="text-[10px] text-gray-400 italic mt-0.5">Workforce: {companyMetrics.totalEmployees.toLocaleString()}</p>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {/* Strategic Pillars — group initiatives under the named pillars of the plan */}
          {planPillars.length > 0 && (
            <Card className="mb-8" data-testid="card-strategic-pillars">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Flag className="h-5 w-5 text-blue-600" />
                    Strategic Pillars — "{planName}"
                  </span>
                  <Badge variant="outline" className="text-xs">{planPillars.length} pillars · {initiatives.length} initiatives</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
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
              </CardContent>
            </Card>
          )}

          <div className="mb-8">
            <AIRecommendations agentType="tmo" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Segment Adoption Rates</span>
                  <Badge variant="outline" className="text-xs">From {companyName} Business Units</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {adoptionMetrics.map((metric, i) => (
                    <AdoptionMetricCard key={i} metric={metric} mode={dataMode} />
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center justify-between">
                  <span>Active Change Initiatives</span>
                  <Badge variant="outline" className="text-xs">Sorted by criticality</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3" data-testid="initiative-list-sorted">
                  {initiativesByCriticality.map((initiative) => (
                    <InitiativeCard key={initiative.id} initiative={initiative} mode={dataMode} />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Brain className="h-5 w-5" />
                Cross-Agent Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              <CrossAgentActivityFeed maxItems={5} compact />
            </CardContent>
          </Card>

          <CrossAgentCollaboration />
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
