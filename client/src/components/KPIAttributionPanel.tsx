import { getActiveCurrencySymbol } from '../lib/utils';
import { formatMoney } from '../lib/formatters';
import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'wouter';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  Target, TrendingUp, TrendingDown, BarChart3, PieChart, CheckCircle2,
  AlertCircle, Sparkles, ChevronDown, ChevronUp,
  DollarSign, Users, FileText, BookOpen,
  AlertOctagon, RefreshCw, Leaf, UserCog, Activity, ShieldCheck, Minus,
  Wand2, Shield, Truck, Eye, Database, Scale
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCompanyConfig } from '@/lib/company-config-context';

function cs() { return getActiveCurrencySymbol(); }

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

const FINANCIAL    = { color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200' };
const OPERATIONAL  = { color: 'text-blue-700',    bg: 'bg-blue-50',    border: 'border-blue-200' };
const CUSTOMER     = { color: 'text-violet-700',  bg: 'bg-violet-50',  border: 'border-violet-200' };
const STRATEGIC    = { color: 'text-amber-700',   bg: 'bg-amber-50',   border: 'border-amber-200' };
const ESG          = { color: 'text-green-700',   bg: 'bg-green-50',   border: 'border-green-200' };
const PEOPLE       = { color: 'text-pink-700',    bg: 'bg-pink-50',    border: 'border-pink-200' };
const RISK         = { color: 'text-rose-700',    bg: 'bg-rose-50',    border: 'border-rose-200' };
const QUALITY      = { color: 'text-cyan-700',    bg: 'bg-cyan-50',    border: 'border-cyan-200' };
const SECURITY     = { color: 'text-indigo-700',  bg: 'bg-indigo-50',  border: 'border-indigo-200' };
const DELIVERY     = { color: 'text-sky-700',     bg: 'bg-sky-50',     border: 'border-sky-200' };
const DATA_AI      = { color: 'text-fuchsia-700', bg: 'bg-fuchsia-50', border: 'border-fuchsia-200' };
const OBSERVABILITY= { color: 'text-teal-700',    bg: 'bg-teal-50',    border: 'border-teal-200' };
const GOVERNANCE   = { color: 'text-slate-700',   bg: 'bg-slate-100',  border: 'border-slate-300' };
const OCM          = { color: 'text-orange-700',  bg: 'bg-orange-50',  border: 'border-orange-200' };
const BUSINESS     = { color: 'text-yellow-800',  bg: 'bg-yellow-50',  border: 'border-yellow-200' };

const CATEGORY_META: Record<string, { label: string; icon: React.ReactNode; color: string; bg: string; border: string }> = {
  financial:                   { label: 'Financial',                  icon: <DollarSign size={13} />, ...FINANCIAL },
  'financial / finops':        { label: 'Financial / FinOps',         icon: <DollarSign size={13} />, ...FINANCIAL },
  operational:                 { label: 'Operational',                icon: <Activity size={13} />,   ...OPERATIONAL },
  customer:                    { label: 'Customer',                   icon: <Users size={13} />,      ...CUSTOMER },
  strategic:                   { label: 'Strategic',                  icon: <Target size={13} />,     ...STRATEGIC },
  esg:                         { label: 'ESG',                        icon: <Leaf size={13} />,       ...ESG },
  people:                      { label: 'People',                     icon: <UserCog size={13} />,    ...PEOPLE },
  risk:                        { label: 'Risk',                       icon: <AlertCircle size={13} />, ...RISK },
  quality:                     { label: 'Quality',                    icon: <CheckCircle2 size={13} />, ...QUALITY },
  security:                    { label: 'Security',                   icon: <Shield size={13} />,     ...SECURITY },
  delivery:                    { label: 'Delivery',                   icon: <Truck size={13} />,      ...DELIVERY },
  'data / ai quality':         { label: 'Data / AI Quality',          icon: <Database size={13} />,   ...DATA_AI },
  'observability / reliability':{ label: 'Observability / Reliability', icon: <Eye size={13} />,      ...OBSERVABILITY },
  'governance / compliance':   { label: 'Governance / Compliance',    icon: <Scale size={13} />,      ...GOVERNANCE },
  'ocm / adoption':            { label: 'OCM / Adoption',             icon: <UserCog size={13} />,    ...OCM },
  'business outcome':          { label: 'Business Outcome',           icon: <TrendingUp size={13} />, ...BUSINESS },
};

function categoryMeta(cat: string | null) {
  const key = (cat || 'strategic').trim().toLowerCase();
  if (CATEGORY_META[key]) return CATEGORY_META[key];
  // Fall back: use the raw category string as the label so we never silently mislabel.
  return { label: cat || 'Strategic', icon: <Target size={13} />, ...STRATEGIC };
}

export function KPIAttributionPanel() {
  const [expandedKpi, setExpandedKpi] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('tracking');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [, navigate] = useLocation();
  const config = useCompanyConfig();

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

  const formatValueWithUnit = (value: string | null, unit: string | null): string => {
    if (!value) return '—';
    const u = unit || '';
    const numeric = Number(value);
    const isNum = !isNaN(numeric) && isFinite(numeric);
    if (isNum && (u === '€m' || u === '€M' || u === `${cs()}m` || u === `${cs()}M`)) {
      return formatMoney(numeric);
    }
    if (isNum && (u === '€bn' || u === '€B' || u === `${cs()}B`)) {
      return formatMoney(numeric * 1000);
    }
    if (u === '%') return `${value}%`;
    if (u === '€') return `€${value}`;
    if (u === '$') return `$${value}`;
    if (u === 'pts') return `${value} pts`;
    // Add a thin space between number and any non-symbol unit (NPS, Index, K/day, etc.)
    if (u && !/^[%€$£¥]/.test(u)) return `${value} ${u}`;
    return `${value}${u}`;
  };

  // Period-over-period delta vs the captured baseline. Returns the signed
  // numeric delta, the direction (improving / worsening / flat) so the UI can
  // color it correctly even when the KPI is "lower-is-better" (target < baseline),
  // and a formatted display string ("+7 NPS", "+13pp", etc.).
  const formatPoP = (kpi: DbKpi): { delta: number | null; direction: 'improving' | 'worsening' | 'flat' | 'unknown'; text: string } => {
    const cur = parseFloat(kpi.currentValue || '');
    const base = parseFloat(kpi.baselineValue || '');
    if (!isFinite(cur) || !isFinite(base)) return { delta: null, direction: 'unknown', text: '' };
    const delta = cur - base;
    if (delta === 0) return { delta: 0, direction: 'flat', text: 'no change vs baseline' };
    const sign = delta > 0 ? '+' : '−';
    const mag = Math.abs(delta);
    const u = (kpi.unit || '').trim();
    const pretty = Number.isInteger(mag) ? String(mag) : mag.toFixed(1);
    let suffix = '';
    if (u === '%') suffix = 'pp';
    else if (u && !/^[%€$£¥]/.test(u)) suffix = ` ${u}`;
    else suffix = u;

    // Direction-aware: an "improving" KPI moves toward its target, regardless
    // of whether the metric is up-good (CSAT) or down-good (Cycle Time).
    const target = parseFloat(kpi.targetValue || '');
    let direction: 'improving' | 'worsening' = delta > 0 ? 'improving' : 'worsening';
    if (isFinite(target)) {
      const span = target - base;
      if (span !== 0) {
        // delta and span same sign → moving toward target → improving.
        direction = (delta > 0) === (span > 0) ? 'improving' : 'worsening';
      }
    } else if (kpi.trend === 'down') {
      // No target reference but the KPI is declared "lower-is-better" → invert.
      direction = delta < 0 ? 'improving' : 'worsening';
    }

    return { delta, direction, text: `${sign}${pretty}${suffix} vs baseline` };
  };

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

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    dbKpis.forEach(k => set.add(k.category || 'strategic'));
    return Array.from(set);
  }, [dbKpis]);

  useEffect(() => {
    if (categoryFilter !== 'all' && !availableCategories.includes(categoryFilter)) {
      setCategoryFilter('all');
    }
  }, [availableCategories, categoryFilter]);

  // Dedupe at render so we never show the same KPI twice when multiple ARTs / teams
  // contribute the same canonical metric (e.g. "PI Predictability" seeded per ART).
  // Key is name + unit + normalized category to avoid collapsing semantically
  // different KPIs that just happen to share a label across domains.
  // Keep the first seen record; surface a count badge so the user knows how many sources rolled up.
  const dedupedKpis = useMemo(() => {
    const seen = new Map<string, DbKpi & { _sourceCount: number }>();
    for (const k of dbKpis) {
      const key = [
        (k.name || '').trim().toLowerCase(),
        (k.unit || '').trim().toLowerCase(),
        (k.category || '').trim().toLowerCase(),
      ].join('|');
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, { ...k, _sourceCount: 1 });
      } else {
        existing._sourceCount += 1;
      }
    }
    return Array.from(seen.values());
  }, [dbKpis]);

  const filteredKpis = useMemo(
    () => categoryFilter === 'all' ? dedupedKpis : dedupedKpis.filter(k => (k.category || 'strategic') === categoryFilter),
    [dedupedKpis, categoryFilter]
  );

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

  // Reusable empty-state pointing to the white-label wizard so absence is actionable.
  const EmptyStateNoKpis = ({ context }: { context: 'tracking' | 'attribution' | 'suggestions' }) => {
    const messages = {
      tracking:    `No KPIs yet for ${config.companyName}. Run the white-label wizard to populate company-grounded KPIs from the latest annual report.`,
      attribution: `Attribution analysis links initiative milestones to KPI movements. Once ${config.companyName}'s KPIs and projects are populated via the wizard, the agent will compute contribution and confidence here.`,
      suggestions: `AI-suggested KPIs are generated from ${config.companyName}'s strategic plan after the white-label wizard runs. None to show yet.`,
    };
    return (
      <div className="flex flex-col items-center justify-center text-center py-16 px-4 border-2 border-dashed border-gray-200 rounded-lg bg-gray-50/50" data-testid={`empty-kpis-${context}`}>
        <div className="rounded-full bg-[var(--color-brand-primary-light,#EEF2FF)] p-3 mb-4">
          <Wand2 className="h-6 w-6 text-[var(--color-brand-primary)]" />
        </div>
        <h3 className="text-base font-semibold text-gray-900 mb-1.5">No KPIs configured</h3>
        <p className="text-sm text-muted-foreground max-w-md leading-relaxed mb-4">
          {messages[context]}
        </p>
        <Button
          onClick={() => navigate('/white-label/new')}
          className="bg-[var(--color-brand-primary)] hover:bg-[var(--color-brand-primary-hover,#0f2a3f)] text-white gap-2"
          data-testid="btn-open-wizard-from-empty"
        >
          <Wand2 size={14} />
          Open white-label wizard
        </Button>
      </div>
    );
  };

  return (
    <div className="space-y-6" data-testid="kpi-section">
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
            <EmptyStateNoKpis context="tracking" />
          ) : filteredKpis.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center" data-testid="empty-kpis-filtered">
              <p className="text-sm text-muted-foreground">
                No KPIs match the <span className="font-medium">{categoryFilter}</span> category.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setCategoryFilter('all')}
                data-testid="button-clear-kpi-filter"
              >
                Clear filter
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredKpis.map((kpi) => {
                const status = getStatusFromValues(kpi);
                const meta = categoryMeta(kpi.category);
                const isExpanded = expandedKpi === kpi.id;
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
                      }`}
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
                        <div className="flex items-center justify-between mb-3">
                          <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.bg} ${meta.color} ${meta.border}`}>
                            {meta.icon}
                            {meta.label}
                          </div>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${stStyle.chip}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${stStyle.dot}`} />
                            {stStyle.label}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-2 mb-1">
                          <h3 className="font-semibold text-[15px] leading-tight">{kpi.name}</h3>
                          {(kpi as any)._sourceCount > 1 && (
                            <Badge
                              variant="outline"
                              className="text-[10px] shrink-0 whitespace-nowrap"
                              title={`Rolled up from ${(kpi as any)._sourceCount} sources (ARTs / teams) reporting the same KPI`}
                              data-testid={`kpi-rollup-${kpi.id}`}
                            >
                              ×{(kpi as any)._sourceCount} sources
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-baseline gap-2 mb-1">
                          <span className="text-2xl font-bold text-gray-900" data-testid={`kpi-current-${kpi.id}`}>
                            {formatValueWithUnit(kpi.currentValue, kpi.unit)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            / target {formatValueWithUnit(kpi.targetValue, kpi.unit)}
                          </span>
                          <span className="ml-auto">{trendIcon}</span>
                        </div>
                        {(() => {
                          const pop = formatPoP(kpi);
                          if (!pop.text) return null;
                          const tone =
                            pop.direction === 'improving' ? 'text-emerald-600' :
                            pop.direction === 'worsening' ? 'text-rose-600' :
                            'text-gray-500';
                          return (
                            <div className={`text-[11px] font-medium mb-3 ${tone}`} data-testid={`kpi-pop-${kpi.id}`}>
                              {pop.text}
                            </div>
                          );
                        })()}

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
          <EmptyStateNoKpis context="attribution" />
        </TabsContent>

        <TabsContent value="suggestions" className="mt-4">
          <EmptyStateNoKpis context="suggestions" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
