import { useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, ChevronDown, ChevronUp, Lightbulb, Loader2, Sparkles, Target, Wrench, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { interventionTokens, motionTokens } from '@/lib/designTokens';
import { AutonomyBadge, type AutonomyBadgeInput } from '@/components/AutonomyBadge';
import { useCompanyConfig } from '@/lib/company-config-context';
import { useCapabilities } from '@/hooks/use-capabilities';

export type ToolCallStatus = 'pending' | 'approved' | 'executing' | 'dismissed' | 'failed';

export interface ToolCallInterventionProps {
  /** Tool name (e.g. `proposeIntervention`). */
  toolName: string;
  /** Human-readable headline (the agent's short reason for the call). */
  headline: string;
  /** Longer description shown in the card. */
  description?: ReactNode;
  /** Structured tool input — shown collapsed under the headline. */
  input?: Record<string, unknown>;
  /** Structured tool result (after execution). */
  output?: ReactNode;
  /** Current status of the call. */
  status: ToolCallStatus;
  /** Severity hint passed through from the underlying intervention. */
  severity?: 'critical' | 'high' | 'medium' | 'low';
  /** Confidence in 0..1. */
  confidence?: number;
  /** Project name (optional) for context badges. */
  projectName?: string;
  /** Optional click handler for the project name (turns it into a link). */
  onProjectClick?: () => void;
  /** Agent that originated the call. */
  agentSource?: string;
  /**
   * HITL/HOOTL Phase 1 — when supplied, renders the canonical autonomy badge
   * (agent-self-approved / agent→agent / autonomous-pending-human / approved
   * / dismissed) with the policy explainer tooltip. Pass through fields from
   * the underlying intervention row.
   */
  autonomy?: AutonomyBadgeInput;
  /** Approve handler — disable to hide button. */
  onApprove?: () => void | Promise<void>;
  /** Dismiss handler — disable to hide button. */
  onDismiss?: () => void | Promise<void>;
  className?: string;
  testId?: string;
  /**
   * AIOps deep-link target id (Task #30). When set, the card carries a
   * `data-action-id` attribute so `useActionHighlight` can scroll/pulse this
   * exact row when the user arrives via `?action=<id>` from an AIOps badge.
   */
  actionId?: string;
  /**
   * Additional AIOps handoff action-ids that this row should match (Task #34).
   * The card emits them as a space-separated `data-action-ids` attribute and
   * the highlight hook uses a `~=` selector to find the row from any of them.
   * Useful when a single intervention row maps to several handoff families
   * (e.g. an OKR row on project X matches `okr-realign-X`).
   */
  actionIds?: string[];
  /**
   * Presentation variant. `'tool'` (default) keeps the developer-facing tool
   * log look (mono `toolName()` label + raw-JSON input). `'decision'` reframes
   * the card as an executive decision brief: it hides the function-name label
   * and renders the collapsible context as a readable list instead of JSON.
   */
  variant?: 'tool' | 'decision';
  /** Business recommendation — rendered as a readable "Suggested action" line. */
  suggestedAction?: string;
  /** Expected impact — rendered as a readable "Expected impact" line. */
  impact?: string;
  /** Label for the collapsible context toggle. Defaults to "Tool input". */
  detailsLabel?: string;
}

const SEVERITY_LABEL: Record<NonNullable<ToolCallInterventionProps['severity']>, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const SEVERITY_COLOR: Record<NonNullable<ToolCallInterventionProps['severity']>, string> = {
  critical: 'bg-red-100 text-red-700 border-red-200',
  high: 'bg-orange-100 text-orange-700 border-orange-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  low: 'bg-blue-100 text-blue-700 border-blue-200',
};

/**
 * `<ToolCallIntervention>` — renders an agent's `tool()` invocation as an
 * interactive card. Surfaces interventions proposed by `proposeIntervention`
 * and lets a human approve/dismiss them. State coverage: pending, approved,
 * executing, dismissed, and failed all have distinct styling.
 */
export function ToolCallIntervention({
  toolName,
  headline,
  description,
  input,
  output,
  status,
  severity,
  confidence,
  projectName,
  onProjectClick,
  agentSource,
  autonomy,
  onApprove,
  onDismiss,
  className,
  testId = 'tool-call-intervention',
  actionId,
  actionIds,
  variant = 'tool',
  suggestedAction,
  impact,
  detailsLabel = 'Tool input',
}: ToolCallInterventionProps) {
  const { autonomyMode } = useCompanyConfig();
  const { canEdit } = useCapabilities();
  const isDecision = variant === 'decision';
  const [showInput, setShowInput] = useState(false);
  const [working, setWorking] = useState<'approve' | 'dismiss' | null>(null);

  const tone = interventionTokens[status] ?? interventionTokens.pending;
  const isPending = status === 'pending';
  const isExecuting = status === 'executing';

  const handle = async (action: 'approve' | 'dismiss') => {
    setWorking(action);
    try {
      if (action === 'approve') await onApprove?.();
      else await onDismiss?.();
    } finally {
      setWorking(null);
    }
  };

  const inputJson = input ? JSON.stringify(input, null, 2) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={motionTokens.fadeIn}
      className={cn('rounded-xl border bg-white overflow-hidden shadow-sm', className)}
      style={{ borderColor: tone.border }}
      data-testid={testId}
      data-action-id={actionId}
      data-action-ids={actionIds && actionIds.length > 0 ? actionIds.join(' ') : undefined}
    >
      {/* Top accent strip */}
      <div className="h-1" style={{ background: tone.accent }} />

      <div className="p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div
            className="h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: tone.bg, color: tone.fg }}
          >
            {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wrench className="h-4 w-4" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {!isDecision && (
                <span className="text-[11px] font-mono text-gray-500" data-testid={`${testId}-tool-name`}>
                  {toolName}()
                </span>
              )}
              <Badge variant="outline" className="text-[10px] capitalize" style={{ background: tone.bg, color: tone.fg, borderColor: tone.border }}>
                {status}
              </Badge>
              {severity && (
                <Badge variant="outline" className={cn('text-[10px] uppercase tracking-wide', SEVERITY_COLOR[severity])}>
                  {SEVERITY_LABEL[severity]}
                </Badge>
              )}
              {typeof confidence === 'number' && !autonomy && (
                <Badge
                  variant="outline"
                  className="text-[10px] border-0"
                  style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#4338CA' }}
                >
                  <Sparkles className="h-2.5 w-2.5 mr-1" />
                  {Math.round(confidence * 100)}% confidence
                </Badge>
              )}
              {autonomy && (
                <AutonomyBadge
                  intervention={autonomy}
                  mode={autonomyMode}
                  testId={`${testId}-autonomy`}
                />
              )}
            </div>
            <h4 className="text-[15px] font-semibold text-gray-900 mt-1" data-testid={`${testId}-headline`}>
              {headline}
            </h4>
            {(projectName || agentSource) && (
              <p className="text-xs text-gray-500 mt-0.5">
                {agentSource && <span className="font-medium text-gray-700">{agentSource}</span>}
                {agentSource && projectName && <span className="mx-1.5">·</span>}
                {projectName && (
                  onProjectClick ? (
                    <button
                      type="button"
                      onClick={onProjectClick}
                      className="text-indigo-600 hover:text-indigo-800 hover:underline font-medium"
                      data-testid={`${testId}-project-link`}
                    >
                      {projectName}
                    </button>
                  ) : (
                    <span>{projectName}</span>
                  )
                )}
              </p>
            )}
          </div>
        </div>

        {description && <div className="text-sm text-gray-700 leading-relaxed">{description}</div>}

        {(suggestedAction || impact) && (
          <div className="space-y-2">
            {suggestedAction && (
              <div
                className="flex items-start gap-2 p-2.5 rounded-md bg-blue-50 border border-blue-100"
                data-testid={`${testId}-suggested-action`}
              >
                <Lightbulb className="h-3.5 w-3.5 text-blue-500 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-blue-700 uppercase tracking-wide">Suggested action</p>
                  <p className="text-sm text-blue-900 mt-0.5">{suggestedAction}</p>
                </div>
              </div>
            )}
            {impact && (
              <div
                className="flex items-start gap-2 p-2.5 rounded-md bg-purple-50 border border-purple-100"
                data-testid={`${testId}-impact`}
              >
                <Target className="h-3.5 w-3.5 text-purple-500 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-purple-700 uppercase tracking-wide">Expected impact</p>
                  <p className="text-sm text-purple-900 mt-0.5">{impact}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {output && (
          <div className="rounded-md p-3 text-sm" style={{ background: tone.bg, color: tone.fg, border: `1px solid ${tone.border}` }}>
            <div className="text-[11px] uppercase tracking-wide font-semibold mb-1 opacity-80">Result</div>
            {output}
          </div>
        )}

        {inputJson && (
          <div>
            <button
              type="button"
              onClick={() => setShowInput((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 hover:text-gray-800 transition-colors"
              data-testid={`${testId}-toggle-input`}
            >
              {showInput ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              {detailsLabel}
            </button>
            <AnimatePresence initial={false}>
              {showInput && (
                isDecision ? (
                  <motion.dl
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={motionTokens.slideIn}
                    className="overflow-hidden mt-2 p-2.5 rounded-md bg-gray-50 border border-gray-200 space-y-1"
                    data-testid={`${testId}-input`}
                  >
                    {Object.entries(input ?? {})
                      .filter(([, v]) => v !== undefined && v !== null && v !== '')
                      .map(([k, v]) => (
                        <div key={k} className="flex items-baseline gap-2 text-[11px]">
                          <dt className="text-gray-500 shrink-0">{k}</dt>
                          <dd className="text-gray-800 font-medium break-words min-w-0">{String(v)}</dd>
                        </div>
                      ))}
                  </motion.dl>
                ) : (
                  <motion.pre
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={motionTokens.slideIn}
                    className="overflow-hidden mt-2 p-2.5 rounded-md bg-gray-50 border border-gray-200 text-[11px] font-mono text-gray-700 whitespace-pre-wrap break-words"
                    data-testid={`${testId}-input`}
                  >
                    {inputJson}
                  </motion.pre>
                )
              )}
            </AnimatePresence>
          </div>
        )}

        {canEdit && (isPending || isExecuting) && (onApprove || onDismiss) && (
          <div className="flex gap-2 pt-1">
            {onDismiss && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handle('dismiss')}
                disabled={!isPending || working !== null}
                className="flex-1"
                data-testid={`${testId}-dismiss`}
              >
                {working === 'dismiss' ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <X className="h-3.5 w-3.5 mr-1" />}
                Dismiss
              </Button>
            )}
            {onApprove && (
              <Button
                size="sm"
                onClick={() => handle('approve')}
                disabled={!isPending || working !== null}
                className="flex-1 text-white"
                style={{ background: tone.accent }}
                data-testid={`${testId}-approve`}
              >
                {working === 'approve' || isExecuting ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                )}
                {isExecuting ? 'Executing…' : 'Approve & execute'}
              </Button>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default ToolCallIntervention;
