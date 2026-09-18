import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, ChevronDown, ChevronUp, ExternalLink, Loader2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { commentaryColors, motionTokens } from '@/lib/designTokens';
import { Badge } from '@/components/ui/badge';
import { safeExternalHref } from '@/lib/externalLinks';

export interface AgentCommentarySource {
  label: string;
  href?: string;
  /** Optional short caption (e.g. "Q3 board pack — pg. 4"). */
  caption?: string;
  /** Availability caveat supplied by the publisher/source review. */
  availabilityNote?: string;
}

export interface AgentCommentaryProps {
  /** Streamed agent commentary text. Plain string is the simplest case. */
  commentary?: ReactNode;
  /** Optional reasoning trace shown collapsed by default. */
  reasoning?: ReactNode;
  /** Optional citations / data sources powering the commentary. */
  sources?: AgentCommentarySource[];
  /** Confidence in 0..1. Renders a colored chip + label. */
  confidence?: number;
  /** Agent name (default "AI Agent"). */
  agentName?: string;
  /** Set true while the commentary is still streaming so we render a typing indicator. */
  streaming?: boolean;
  /** Compact variant tucks the commentary directly under a metric value. */
  compact?: boolean;
  className?: string;
  testId?: string;
}

function confidenceLabel(value: number): { label: string; color: string } {
  if (value >= 0.75) return { label: 'High confidence', color: commentaryColors.confidence.high };
  if (value >= 0.5) return { label: 'Medium confidence', color: commentaryColors.confidence.medium };
  return { label: 'Low confidence', color: commentaryColors.confidence.low };
}

/**
 * `<AgentCommentary>` — attaches an agent's reasoning, sources and confidence
 * to a widget. Used by the new dashboard primitives so every chart/metric can
 * carry agent context consistently. Lightdash-inspired: muted gradient surface,
 * the reasoning trace folds away by default.
 */
export function AgentCommentary({
  commentary,
  reasoning,
  sources,
  confidence,
  agentName = 'AI Agent',
  streaming = false,
  compact = false,
  className,
  testId = 'agent-commentary',
}: AgentCommentaryProps) {
  const [showReasoning, setShowReasoning] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const conf = typeof confidence === 'number' ? confidenceLabel(confidence) : null;

  const hasContent = commentary || reasoning || (sources && sources.length > 0) || streaming;
  if (!hasContent) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={motionTokens.fadeIn}
      className={cn(
        'rounded-lg border text-sm overflow-hidden',
        compact ? 'p-2.5' : 'p-3.5',
        className,
      )}
      style={{
        background: commentaryColors.bg,
        borderColor: commentaryColors.border,
      }}
      data-testid={testId}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="mt-0.5 h-6 w-6 flex items-center justify-center rounded-md flex-shrink-0"
          style={{ background: commentaryColors.bgSolid, border: `1px solid ${commentaryColors.border}` }}
        >
          {streaming ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: commentaryColors.reasoning }} />
          ) : (
            <Sparkles className="h-3.5 w-3.5" style={{ color: commentaryColors.reasoning }} />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-xs font-semibold tracking-wide uppercase" style={{ color: commentaryColors.reasoning }}>
              {agentName}
            </span>
            {conf && (
              <Badge
                variant="outline"
                className="text-[10px] font-medium border-0"
                style={{ background: `${conf.color}15`, color: conf.color }}
                data-testid={`${testId}-confidence`}
              >
                {Math.round((confidence ?? 0) * 100)}% — {conf.label}
              </Badge>
            )}
            {streaming && (
              <span className="text-[10px] text-gray-500 italic">streaming…</span>
            )}
          </div>
          {commentary && (
            <div
              className={cn('text-gray-700 leading-relaxed', compact ? 'text-xs' : 'text-[13px]')}
              data-testid={`${testId}-text`}
            >
              {commentary}
              {streaming && <span className="inline-block w-1.5 h-3.5 align-middle ml-0.5 bg-current animate-pulse" />}
            </div>
          )}

          {(reasoning || (sources && sources.length > 0)) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {reasoning && (
                <button
                  type="button"
                  onClick={() => setShowReasoning((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md hover:bg-white/60 transition-colors"
                  style={{ color: commentaryColors.reasoning }}
                  data-testid={`${testId}-toggle-reasoning`}
                >
                  {showReasoning ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  Reasoning
                </button>
              )}
              {sources && sources.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSources((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md hover:bg-white/60 transition-colors"
                  style={{ color: commentaryColors.source }}
                  data-testid={`${testId}-toggle-sources`}
                >
                  {showSources ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  {sources.length} {sources.length === 1 ? 'source' : 'sources'}
                </button>
              )}
            </div>
          )}

          <AnimatePresence initial={false}>
            {showReasoning && reasoning && (
              <motion.div
                key="reasoning"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={motionTokens.slideIn}
                className="overflow-hidden"
              >
                <div
                  className="mt-2 p-2.5 rounded-md text-[12px] text-gray-600 leading-relaxed border"
                  style={{ background: 'rgba(255,255,255,0.6)', borderColor: commentaryColors.border }}
                  data-testid={`${testId}-reasoning`}
                >
                  {reasoning}
                </div>
              </motion.div>
            )}
            {showSources && sources && sources.length > 0 && (
              <motion.div
                key="sources"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={motionTokens.slideIn}
                className="overflow-hidden"
              >
                <ul className="mt-2 space-y-1" data-testid={`${testId}-sources`}>
                  {sources.map((s, i) => {
                    const href = safeExternalHref(s.href);
                    return (
                    <li key={`${s.label}-${i}`} className="text-[11px] text-gray-700 flex items-start gap-1.5">
                      {href && <ExternalLink className="h-3 w-3 mt-0.5 flex-shrink-0" style={{ color: commentaryColors.source }} />}
                      <span className="min-w-0 flex-1">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium hover:underline"
                            style={{ color: commentaryColors.source }}
                            aria-label={`${s.label} (opens in a new tab)`}
                          >
                            {s.label}
                          </a>
                        ) : (
                          <span className="font-medium" style={{ color: commentaryColors.source }}>{s.label}</span>
                        )}
                        {s.caption && <span className="text-gray-500"> — {s.caption}</span>}
                        {s.availabilityNote && <span className="block text-gray-500">{s.availabilityNote}</span>}
                      </span>
                    </li>
                  )})}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

export default AgentCommentary;
