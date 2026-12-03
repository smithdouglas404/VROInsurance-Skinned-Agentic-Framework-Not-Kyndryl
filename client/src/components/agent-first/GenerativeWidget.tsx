import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { z } from 'zod';
import { experimental_useObject as useObject } from '@ai-sdk/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Loader2, Sparkles } from 'lucide-react';
import { AgentWidgetCard } from './AgentWidgetCard';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { formatReportedMetricValue, isUnavailableMetricValue } from "@shared/reportedMetricValue";
import { FitText } from '@/components/FitText';
import { useCompanyConfig, useCompanyConfigResolved } from '@/lib/company-config-context';
import { tenantStreamRequestOptions } from '@/lib/queryClient';

// Inline `**bold**` → <strong> formatter so AI-emitted bullets like
// "**Portfolio health:** 25 of 64 initiatives at-risk…" render with the
// label bolded instead of showing literal asterisks. Kept tiny on purpose:
// no link/heading/code support — those belong in <MarkdownRenderer>.
function renderInlineBold(text: string): ReactNode {
  if (!text || !text.includes('**')) return text;
  const out: ReactNode[] = [];
  let remaining = text;
  let key = 0;
  while (remaining.length > 0) {
    const m = remaining.match(/\*\*(.+?)\*\*/);
    if (!m || m.index === undefined) {
      out.push(<span key={`t${key++}`}>{remaining}</span>);
      break;
    }
    if (m.index > 0) out.push(<span key={`p${key++}`}>{remaining.slice(0, m.index)}</span>);
    out.push(<strong key={`b${key++}`} className="font-semibold text-gray-900">{m[1]}</strong>);
    remaining = remaining.slice(m.index + m[0].length);
  }
  return <>{out}</>;
}

/**
 * Schema mirrored on the server (`server/agentTools.ts`). Kept here only so
 * the client `useObject` call gets a real Zod parser — the streamed object is
 * incrementally validated as JSON deltas arrive.
 */
export const generativeWidgetSpec = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  chartType: z.enum(['bar', 'line', 'pie', 'kpi', 'list']),
  unit: z.string().optional(),
  series: z
    .array(
      z.object({
        label: z.string(),
        value: z.number(),
        color: z.string().optional(),
      }),
    )
    .max(24)
    .optional(),
  kpi: z
    .object({
      value: z.string(),
      delta: z.string().optional(),
      direction: z.enum(['up', 'down', 'flat']).optional(),
      caption: z.string().optional(),
    })
    .optional(),
  bullets: z.array(z.string()).max(8).optional(),
  commentary: z.string().optional(),
  reasoning: z.string().optional(),
  sources: z
    .array(z.object({ label: z.string(), href: z.string().optional(), caption: z.string().optional() }))
    .optional(),
  confidence: z.number().min(0).max(1).optional(),
});

export type GenerativeWidgetSpec = z.infer<typeof generativeWidgetSpec>;

const DEFAULT_PALETTE = ['#6366F1', '#10B981', '#F59E0B', '#EC4899', '#3B82F6', '#8B5CF6', '#14B8A6', '#F97316'];

interface GenerativeWidgetProps {
  /** Endpoint to POST `prompt` to. Returns a streamObject matching the schema. */
  endpoint: string;
  /** Question / prompt the agent should compose a widget for. */
  prompt: string;
  /** Tenant context (configId, currency, mode) included in every request. */
  context?: Record<string, unknown>;
  /** Optional widget id used by `useObject` to share state across mounts. */
  id?: string;
  /** Render the widget shell even if the agent has not yet responded. */
  initialTitle?: string;
  /** Auto-submit on mount (default true). */
  autoRun?: boolean;
  /** Slot rendered inside the body when there is no streamed object yet. */
  emptyState?: ReactNode;
  /** Disable the surrounding `AgentWidgetCard` to embed inside another card. */
  bare?: boolean;
  className?: string;
  testId?: string;
}

/**
 * `<GenerativeWidget>` — renders an agent-streamed widget specification using
 * `useObject` from `@ai-sdk/react`. The agent picks the chart shape and the
 * data; the client renders Recharts in the agent-first card. Loading, error
 * and empty states are all handled.
 */
export function GenerativeWidget({
  endpoint,
  prompt,
  context,
  id,
  initialTitle = 'Generating widget…',
  autoRun = true,
  emptyState,
  bare = false,
  className,
  testId = 'generative-widget',
}: GenerativeWidgetProps) {
  const company = useCompanyConfig();
  const isConfigResolved = useCompanyConfigResolved();
  const explicitConfigId = typeof context?.configId === 'string' ? context.configId : undefined;
  const requestConfigId = explicitConfigId || company.id;
  const { object, submit, isLoading, error, stop } = useObject({
    api: endpoint,
    schema: generativeWidgetSpec,
    id: `${id ?? endpoint}:${requestConfigId}`,
    ...tenantStreamRequestOptions(requestConfigId),
  });

  // Soft-fail timeout: if the streaming compose has neither errored nor
  // produced any partial object after this many ms, stop the request and
  // surface a graceful fallback so the spinner doesn't hang forever
  // (Anthropic rate-limit / provider hiccup / stalled stream).
  const COMPOSE_TIMEOUT_MS = 30_000;
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    setTimedOut(false);
    if (autoRun && isConfigResolved) {
      submit({ prompt, context });
    }
    return () => {
      stop();
    };
    // We deliberately do not include `submit`/`stop` to avoid retrigger loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, prompt, JSON.stringify(context ?? null), autoRun, isConfigResolved, requestConfigId]);

  useEffect(() => {
    if (!isLoading || object || error) return;
    const t = window.setTimeout(() => {
      setTimedOut(true);
      stop();
    }, COMPOSE_TIMEOUT_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, !!object, !!error]);

  const retry = () => {
    if (!isConfigResolved) return;
    setTimedOut(false);
    submit({ prompt, context });
  };

  const palette = (i: number) => DEFAULT_PALETTE[i % DEFAULT_PALETTE.length];

  const body = useMemo<ReactNode>(() => {
    if (error || timedOut) {
      const msg = error?.message ?? 'The agent took too long to respond. The data above is still live — this is just the AI commentary widget.';
      return (
        <div
          className="flex items-start gap-2 p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-sm"
          data-testid={`${testId}-error`}
        >
          <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-medium">Couldn't compose this widget right now.</p>
            <p className="text-xs text-amber-700 mt-0.5">{msg}</p>
            <button
              onClick={retry}
              className="mt-2 text-xs font-medium underline hover:no-underline"
              data-testid={`${testId}-retry`}
            >
              Try again
            </button>
          </div>
        </div>
      );
    }

    if (!object || (!object.chartType && !object.series && !object.kpi && !object.bullets)) {
      return (
        <div
          className="flex flex-col items-center justify-center py-8 text-gray-400 text-sm gap-2"
          data-testid={`${testId}-empty`}
        >
          <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
          <span>{emptyState ?? 'Composing widget…'}</span>
        </div>
      );
    }

    const chartType = object.chartType;
    const series = (object.series ?? []).filter(
      (s): s is { label: string; value: number; color?: string } =>
        !!s && typeof s.label === 'string' && typeof s.value === 'number' && Number.isFinite(s.value),
    );

    if (chartType === 'kpi' && object.kpi) {
      const dir = object.kpi.direction;
      const rawKpiValue = typeof object.kpi.value === 'string' ? object.kpi.value.trim() : '';
      const kpiValue = rawKpiValue && !isUnavailableMetricValue(rawKpiValue)
        ? formatReportedMetricValue(rawKpiValue)
        : '';
      if (!kpiValue) {
        return (
          <div className="flex flex-col gap-1 py-2" data-testid={`${testId}-empty-kpi`}>
            {emptyState ?? (object.kpi.caption && <p className="text-sm text-gray-600">{object.kpi.caption}</p>)}
          </div>
        );
      }
      return (
        <div className="flex flex-col gap-1" data-testid={`${testId}-kpi`}>
          <FitText className="font-semibold text-gray-900 tracking-tight" maxFontSize={30}>
            {kpiValue}
          </FitText>
          {object.kpi.delta && (
            <div
              className={cn(
                'text-sm font-medium',
                dir === 'up' && 'text-emerald-600',
                dir === 'down' && 'text-red-600',
                dir === 'flat' && 'text-gray-500',
              )}
            >
              {dir === 'up' ? '▲' : dir === 'down' ? '▼' : '◆'} {object.kpi.delta}
            </div>
          )}
          {object.kpi.caption && <p className="text-xs text-gray-500 mt-1">{object.kpi.caption}</p>}
        </div>
      );
    }

    if (chartType === 'list' && (object.bullets?.length ?? 0) > 0) {
      return (
        <ul className="space-y-1.5" data-testid={`${testId}-list`}>
          {(object.bullets ?? []).filter((b): b is string => typeof b === 'string').map((b, i) => (
            <li key={i} className="text-sm text-gray-700 flex items-start gap-2">
              <span className="text-indigo-500 mt-0.5">•</span>
              <span>{renderInlineBold(b)}</span>
            </li>
          ))}
        </ul>
      );
    }

    if (series.length === 0) {
      return (
        <div className="flex flex-col items-center py-6 text-gray-400 text-sm gap-2" data-testid={`${testId}-streaming`}>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Streaming data…</span>
        </div>
      );
    }

    if (chartType === 'pie') {
      return (
        <div className="h-56" data-testid={`${testId}-pie`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={series}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={80}
                stroke="#fff"
                strokeWidth={2}
              >
                {series.map((s, i) => (
                  <Cell key={i} fill={s.color || palette(i)} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB', fontSize: 12 }}
                formatter={(v: number) => [`${v}${object.unit ?? ''}`, '']}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (chartType === 'line') {
      return (
        <div className="h-56" data-testid={`${testId}-line`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ top: 6, right: 6, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB', fontSize: 12 }} />
              <Line type="monotone" dataKey="value" stroke="#6366F1" strokeWidth={2} dot={{ fill: '#6366F1', r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      );
    }

    // bar (default)
    return (
      <div className="h-56" data-testid={`${testId}-bar`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 6, right: 6, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E5E7EB', fontSize: 12 }} />
            <Bar dataKey="value" radius={[6, 6, 0, 0]}>
              {series.map((s, i) => (
                <Cell key={i} fill={s.color || palette(i)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }, [object, error, timedOut, emptyState, testId]);

  const sources = (object?.sources ?? []).filter(
    (s): s is { label: string; href?: string; caption?: string } =>
      !!s && typeof s.label === 'string',
  );

  if (bare) {
    return (
      <div className={className} data-testid={testId}>
        {body}
      </div>
    );
  }

  return (
    <AgentWidgetCard
      title={object?.title || initialTitle}
      subtitle={object?.subtitle}
      icon={<Sparkles className="h-4 w-4" />}
      generative
      className={className}
      testId={testId}
      badges={
        isLoading && (
          <span className="text-[10px] font-medium text-indigo-600 inline-flex items-center gap-1">
            <Loader2 className="h-3 w-3 animate-spin" />
            Streaming
          </span>
        )
      }
      commentary={
        object?.commentary
          ? {
              commentary: object.commentary,
              reasoning: object.reasoning,
              confidence: object.confidence,
              sources: sources.length > 0 ? sources : undefined,
              streaming: isLoading,
              compact: true,
            }
          : undefined
      }
    >
      {body}
    </AgentWidgetCard>
  );
}

export default GenerativeWidget;
