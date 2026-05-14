import { Link } from 'wouter';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { useActionHighlight, useActionParam } from '@/hooks/useActionHighlight';

/**
 * Renders a "Linked from AIOps" callout at the top of an agent dashboard
 * whenever the URL carries `?action=<id>` (the deep-link convention used by
 * AIOps handoff badges — see `server/aiopsSimulator.ts` `handoff()`).
 *
 * The hook also looks for any pre-existing element on the page tagged with
 * `data-action-id="<id>"` and scrolls/pulses that. The banner itself carries
 * the same attribute so users always get a visible confirmation of where they
 * landed, even when the destination dashboard does not yet render the exact
 * recommendation row.
 */
export function AiopsLinkedActionBanner() {
  const actionId = useActionParam();
  useActionHighlight(actionId);

  if (!actionId) return null;

  const humanLabel = actionId
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div
      data-action-id={actionId}
      data-action-banner=""
      data-testid={`aiops-linked-action-${actionId}`}
      className="action-highlight-target mb-4 rounded-lg border border-[var(--color-brand-primary)]/30 bg-[var(--color-brand-primary)]/5 px-4 py-3 flex items-start gap-3"
    >
      <Sparkles className="h-4 w-4 mt-0.5 text-[var(--color-brand-primary)] shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-brand-primary)]">
          Linked recommendation from AIOps
        </div>
        <div className="text-sm text-slate-700 truncate" title={actionId}>
          {humanLabel}
        </div>
      </div>
      <Link
        href="/aiops"
        className="text-xs text-[var(--color-brand-primary)] hover:underline inline-flex items-center gap-1 shrink-0"
        data-testid="link-back-to-aiops"
      >
        <ArrowLeft className="h-3 w-3" /> Back to AIOps
      </Link>
    </div>
  );
}

export default AiopsLinkedActionBanner;
