import { useEffect } from 'react';
import { formatFiniteNumber } from "@/lib/formatters";
import { motion } from 'framer-motion';
import { experimental_useObject as useObject } from '@ai-sdk/react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  Minus,
  Lightbulb,
  Sparkles,
  Loader2,
  Info,
  CircleDot,
  Calendar,
} from 'lucide-react';
import { componentSpecSchema, type ComponentBlock } from './componentSpec';
import { AgentWidgetCard } from './AgentWidgetCard';
import { FitText } from '@/components/FitText';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';
import { tenantStreamRequestOptions } from '@/lib/queryClient';

/**
 * Non-RSC equivalent of Vercel's `streamUI`: opens a `streamObject` stream
 * against `/api/agent/ui`, validates each delta against `componentSpecSchema`,
 * and renders blocks from a client-side allow-list. Same UX (incremental
 * block arrival) with no risk of arbitrary HTML/script injection.
 */
export interface AgentSurfaceProps {
  prompt: string;
  context?: { mode?: 'vro' | 'pmo'; focus?: string; configId?: string };
  title?: string;
  className?: string;
  /** Endpoint to call. Defaults to the canonical `/api/agent/ui` route. */
  endpoint?: string;
}

const motionVariant = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
};

function toneClasses(tone?: 'positive' | 'negative' | 'neutral') {
  if (tone === 'positive') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (tone === 'negative') return 'text-rose-700 bg-rose-50 border-rose-200';
  return 'text-slate-700 bg-slate-50 border-slate-200';
}

function severityIcon(sev: 'critical' | 'high' | 'medium' | 'low') {
  if (sev === 'critical') return <AlertTriangle className="h-4 w-4 text-rose-600" />;
  if (sev === 'high') return <AlertCircle className="h-4 w-4 text-amber-600" />;
  if (sev === 'medium') return <Info className="h-4 w-4 text-blue-600" />;
  return <CheckCircle2 className="h-4 w-4 text-slate-500" />;
}

function priorityBadgeClasses(priority: 'critical' | 'high' | 'medium' | 'low') {
  if (priority === 'critical') return 'bg-rose-100 text-rose-700 border-rose-200';
  if (priority === 'high') return 'bg-amber-100 text-amber-700 border-amber-200';
  if (priority === 'medium') return 'bg-blue-100 text-blue-700 border-blue-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function renderBlock(block: ComponentBlock, idx: number) {
  switch (block.component) {
    case 'KpiTile': {
      const tone = block.tone ?? 'neutral';
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={`rounded-lg border p-4 ${toneClasses(tone)}`}
          data-testid={`agent-surface-block-kpi-${idx}`}
        >
          <div className="text-xs font-medium uppercase tracking-wide opacity-80">{block.label}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <FitText className="font-semibold min-w-0 flex-1" maxFontSize={24}>{block.value}</FitText>
            {block.delta && (
              <div className="text-xs flex items-center gap-1 opacity-90">
                {block.direction === 'up' && <ChevronUp className="h-3 w-3" />}
                {block.direction === 'down' && <ChevronDown className="h-3 w-3" />}
                {block.direction === 'flat' && <Minus className="h-3 w-3" />}
                {block.delta}
              </div>
            )}
          </div>
          {block.caption && <div className="text-xs opacity-70 mt-2">{block.caption}</div>}
        </motion.div>
      );
    }
    case 'BarChart': {
      const data = (block.series ?? []).map((s) => ({ name: s.label, value: s.value, fill: s.color }));
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-bar-${idx}`}
        >
          <div className="text-sm font-medium text-slate-800 mb-2">
            {block.title}
            {block.unit && <span className="text-xs text-slate-500 ml-1">({block.unit})</span>}
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="value" fill="var(--color-brand-primary, #6366F1)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      );
    }
    case 'LineChart': {
      const data = (block.series ?? []).map((s) => ({ name: s.label, value: s.value }));
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-line-${idx}`}
        >
          <div className="text-sm font-medium text-slate-800 mb-2">
            {block.title}
            {block.unit && <span className="text-xs text-slate-500 ml-1">({block.unit})</span>}
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Line type="monotone" dataKey="value" stroke="var(--color-brand-primary, #6366F1)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      );
    }
    case 'AlertList': {
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-alerts-${idx}`}
        >
          <div className="text-sm font-medium text-slate-800 mb-3">{block.title}</div>
          <ul className="space-y-2">
            {(block.items ?? []).map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                {severityIcon(item.severity)}
                <div className="flex-1">
                  <div className="font-medium text-slate-800">{item.title}</div>
                  {item.detail && <div className="text-xs text-slate-600 mt-0.5">{item.detail}</div>}
                  {item.projectName && (
                    <div className="text-xs text-slate-500 mt-0.5">Project: {item.projectName}</div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </motion.div>
      );
    }
    case 'CommentaryBlock': {
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={`rounded-lg border p-4 ${toneClasses(block.tone)}`}
          data-testid={`agent-surface-block-commentary-${idx}`}
        >
          {block.title && (
            <div className="flex items-center gap-2 mb-1 text-xs font-semibold uppercase tracking-wide">
              <Sparkles className="h-3 w-3" />
              {block.title}
            </div>
          )}
          <p className="text-sm leading-relaxed">{block.body}</p>
          {block.confidence !== undefined && (
            <div className="text-xs opacity-70 mt-2">
              Confidence: {Math.round(block.confidence * 100)}%
            </div>
          )}
        </motion.div>
      );
    }
    case 'RecommendationList': {
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-recs-${idx}`}
        >
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800 mb-3">
            <Lightbulb className="h-4 w-4 text-amber-500" />
            {block.title}
          </div>
          <ul className="space-y-3">
            {(block.items ?? []).map((item, i) => (
              <li key={i} className="text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-800">{item.title}</span>
                  <span
                    className={`text-[10px] uppercase tracking-wide rounded px-1.5 py-0.5 border ${priorityBadgeClasses(item.priority)}`}
                  >
                    {item.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">{item.rationale}</p>
              </li>
            ))}
          </ul>
        </motion.div>
      );
    }
    case 'DataTable': {
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4 overflow-x-auto"
          data-testid={`agent-surface-block-table-${idx}`}
        >
          <div className="text-sm font-medium text-slate-800 mb-2">{block.title}</div>
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                {(block.columns ?? []).map((c, i) => (
                  <th key={i} className="text-left text-xs font-medium text-slate-500 uppercase tracking-wide py-1.5 pr-3">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(block.rows ?? []).map((row, ri) => (
                <tr key={ri} className="border-b border-slate-100 last:border-0">
                  {(row ?? []).map((cell, ci) => (
                    <td key={ci} className="py-1.5 pr-3 text-slate-700 whitespace-nowrap">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      );
    }
    case 'Timeline': {
      const dotClass = (s: 'done' | 'in-progress' | 'planned' | 'at-risk') => {
        if (s === 'done') return 'bg-emerald-500 border-emerald-500';
        if (s === 'in-progress') return 'border-[var(--color-brand-primary,#6366F1)] bg-[var(--color-brand-primary,#6366F1)]';
        if (s === 'at-risk') return 'bg-rose-500 border-rose-500';
        return 'bg-white border-slate-300';
      };
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-timeline-${idx}`}
        >
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800 mb-3">
            <Calendar className="h-4 w-4 text-slate-500" />
            {block.title}
          </div>
          <ol className="space-y-3 relative pl-5 before:content-[''] before:absolute before:left-1.5 before:top-1 before:bottom-1 before:w-px before:bg-slate-200">
            {(block.items ?? []).map((item, i) => (
              <li key={i} className="relative">
                <span
                  className={`absolute -left-[18px] top-1 inline-block h-3 w-3 rounded-full border-2 ${dotClass(item.status)}`}
                />
                <div className="text-xs text-slate-500 font-medium">{item.date}</div>
                <div className="text-sm text-slate-800 font-medium">{item.title}</div>
                {item.detail && <div className="text-xs text-slate-600 mt-0.5">{item.detail}</div>}
              </li>
            ))}
          </ol>
        </motion.div>
      );
    }
    case 'ComparisonGrid': {
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-comparison-${idx}`}
        >
          <div className="text-sm font-medium text-slate-800 mb-3">{block.title}</div>
          <div className="grid grid-cols-2 gap-px bg-slate-200 rounded-md overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              {block.leftLabel}
            </div>
            <div className="bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              {block.rightLabel}
            </div>
            {(block.rows ?? []).map((row, i) => (
              <div key={i} className="contents">
                <div className="bg-white px-3 py-2 text-sm text-slate-700">
                  {row.category && <div className="text-[10px] uppercase text-slate-400 mb-0.5">{row.category}</div>}
                  {row.left}
                </div>
                <div className="bg-white px-3 py-2 text-sm text-slate-700">
                  {row.category && <div className="text-[10px] uppercase text-slate-400 mb-0.5">&nbsp;</div>}
                  {row.right}
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      );
    }
    case 'FunnelChart': {
      const stages = block.stages ?? [];
      const max = Math.max(...stages.map((s) => s.value), 1);
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-funnel-${idx}`}
        >
          <div className="text-sm font-medium text-slate-800 mb-3">
            {block.title}
            {block.unit && <span className="text-xs text-slate-500 ml-1">({block.unit})</span>}
          </div>
          <div className="space-y-1.5">
            {stages.map((stage, i) => {
              const widthPct = Math.max(8, Math.round((stage.value / max) * 100));
              return (
                <div key={i} className="flex items-center gap-2">
                  <div className="w-24 shrink-0 text-xs text-slate-600">{stage.label}</div>
                  <div className="flex-1 bg-slate-100 rounded-sm h-7 relative overflow-hidden">
                    <div
                      className="h-full bg-[var(--color-brand-primary,#6366F1)] opacity-80 flex items-center justify-end pr-2"
                      style={{ width: `${widthPct}%` }}
                    >
                      <span className="text-xs font-semibold text-white">{formatFiniteNumber(stage.value)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      );
    }
    case 'ProjectCard': {
      const statusToneClass = (s: typeof block.status) => {
        if (s === 'on-track') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        if (s === 'at-risk') return 'bg-amber-50 text-amber-700 border-amber-200';
        if (s === 'off-track') return 'bg-rose-50 text-rose-700 border-rose-200';
        if (s === 'on-hold') return 'bg-slate-50 text-slate-600 border-slate-200';
        return 'bg-blue-50 text-blue-700 border-blue-200';
      };
      return (
        <motion.div
          key={idx}
          variants={motionVariant}
          initial="initial"
          animate="animate"
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-lg border border-slate-200 bg-white p-4"
          data-testid={`agent-surface-block-project-${idx}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CircleDot className="h-4 w-4 text-[var(--color-brand-primary,#6366F1)] shrink-0" />
              <div className="font-medium text-slate-800 truncate">{block.name}</div>
            </div>
            <span className={`text-[10px] uppercase tracking-wide rounded px-1.5 py-0.5 border ${statusToneClass(block.status)}`}>
              {block.status}
            </span>
          </div>
          {block.owner && <div className="text-xs text-slate-500 mt-1">Owner: {block.owner}</div>}
          {(block.budget || block.spent) && (
            <div className="text-xs text-slate-600 mt-2">
              {block.spent ? <span className="font-medium">{block.spent}</span> : null}
              {block.budget ? <span className="text-slate-400"> / {block.budget}</span> : null}
            </div>
          )}
          {block.progressPct !== undefined && (
            <div className="mt-2">
              <div className="flex justify-between text-[10px] text-slate-500 uppercase tracking-wide mb-0.5">
                <span>Progress</span>
                <span>{block.progressPct}%</span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--color-brand-primary,#6366F1)]"
                  style={{ width: `${block.progressPct}%` }}
                />
              </div>
            </div>
          )}
          {block.okrPct !== undefined && (
            <div className="mt-1.5">
              <div className="flex justify-between text-[10px] text-slate-500 uppercase tracking-wide mb-0.5">
                <span>OKR</span>
                <span>{block.okrPct}%</span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${block.okrPct}%` }} />
              </div>
            </div>
          )}
          {block.highlight && <div className="text-xs text-slate-600 mt-2 italic">{block.highlight}</div>}
        </motion.div>
      );
    }
    default: {
      // Future schema additions: degrade silently rather than crash.
      const _exhaustive: never = block;
      void _exhaustive;
      return null;
    }
  }
}

// Exported so the LayoutSurface (multi-section view) can reuse the exact
// same renderer for each section's blocks without duplicating render logic.
export function renderAgentBlock(block: ComponentBlock, idx: number) {
  return renderBlock(block, idx);
}

export function AgentSurface({ prompt, context, title, className, endpoint = '/api/agent/ui' }: AgentSurfaceProps) {
  const company = useCompanyConfig();
  const isConfigResolved = useCompanyConfigResolved();
  const requestConfigId = context?.configId || company.id;
  const { object, isLoading, error, submit, stop } = useObject({
    api: endpoint,
    schema: componentSpecSchema,
    id: `agent-surface:${endpoint}:${requestConfigId}`,
    ...tenantStreamRequestOptions(requestConfigId),
  });

  // Auto-fire when the prompt/context change. `useObject` is manual-trigger
  // by default, so we kick it from an effect (not render) and call `stop()`
  // on cleanup to abort the in-flight stream.
  useEffect(() => {
    if (!isConfigResolved) return;
    submit({ prompt, context });
    return () => {
      stop();
    };
    // submit/stop intentionally omitted to avoid retrigger loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, prompt, context?.mode, context?.focus, context?.configId, isConfigResolved, requestConfigId]);

  const blocks = (object?.blocks ?? []).filter(Boolean) as ComponentBlock[];
  const empty = !isLoading && !error && blocks.length === 0;

  return (
    <AgentWidgetCard
      title={title ?? 'Agent-composed surface'}
      subtitle={object?.intent ?? (isLoading ? 'Composing surface…' : undefined)}
      generative
      className={className}
      testId="agent-surface"
    >
      <div className="space-y-3">
        {error && (
          <div className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" data-testid="agent-surface-error">
            <div className="font-medium">Failed to compose surface.</div>
            <div className="text-xs opacity-80 mt-0.5">{(error as Error)?.message ?? String(error)}</div>
          </div>
        )}

        {isLoading && blocks.length === 0 && (
          <div className="flex items-center gap-2 text-sm text-slate-600" data-testid="agent-surface-loading">
            <Loader2 className="h-4 w-4 animate-spin" />
            Composing surface…
          </div>
        )}

        {empty && (
          <div className="text-sm text-slate-500" data-testid="agent-surface-empty">
            The agent did not return any blocks for this prompt.
          </div>
        )}

        {blocks.map((b, i) => renderBlock(b, i))}

        {object?.commentary && (
          <div className="text-xs text-slate-600 italic mt-2" data-testid="agent-surface-commentary">
            {object.commentary}
          </div>
        )}
      </div>
    </AgentWidgetCard>
  );
}
