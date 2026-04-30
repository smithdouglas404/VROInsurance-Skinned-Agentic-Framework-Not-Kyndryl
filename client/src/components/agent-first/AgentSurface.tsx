import { useEffect } from 'react';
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
} from 'lucide-react';
import { agentFirstTokens } from '@/lib/designTokens';
import { componentSpecSchema, type ComponentBlock, type ComponentSpec } from './componentSpec';
import { AgentWidgetCard } from './AgentWidgetCard';

/**
 * Non-RSC equivalent of Vercel's `streamUI`: opens a `streamObject` stream
 * against `/api/agent/ui`, validates each delta against `componentSpecSchema`,
 * and renders blocks from a client-side allow-list. Same UX (incremental
 * block arrival) with no risk of arbitrary HTML/script injection.
 */
export interface AgentSurfaceProps {
  prompt: string;
  context?: { mode?: 'vro' | 'pmo'; focus?: string };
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
            <div className="text-2xl font-semibold">{block.value}</div>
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
      const data = block.series.map((s) => ({ name: s.label, value: s.value, fill: s.color }));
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
                <Bar dataKey="value" fill={agentFirstTokens.agent.accent} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      );
    }
    case 'LineChart': {
      const data = block.series.map((s) => ({ name: s.label, value: s.value }));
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
                <Line type="monotone" dataKey="value" stroke={agentFirstTokens.agent.accent} strokeWidth={2} dot={false} />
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
            {block.items.map((item, i) => (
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
            {block.items.map((item, i) => (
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
    default: {
      // Future schema additions: degrade silently rather than crash.
      const _exhaustive: never = block;
      void _exhaustive;
      return null;
    }
  }
}

export function AgentSurface({ prompt, context, title, className, endpoint = '/api/agent/ui' }: AgentSurfaceProps) {
  const { object, isLoading, error, submit, stop } = useObject({
    api: endpoint,
    schema: componentSpecSchema,
  });

  // Auto-fire when the prompt/context change. `useObject` is manual-trigger
  // by default, so we kick it from an effect (not render) and call `stop()`
  // on cleanup to abort the in-flight stream.
  useEffect(() => {
    submit({ prompt, context });
    return () => {
      stop();
    };
    // submit/stop intentionally omitted to avoid retrigger loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, prompt, context?.mode, context?.focus]);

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
