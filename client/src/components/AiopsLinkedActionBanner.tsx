import { Link } from 'wouter';
import { ArrowLeft, Sparkles } from 'lucide-react';
import {
  useActionHighlight,
  useActionParam,
  useFromParam,
  useSignalParam,
  useSrcParam,
} from '@/hooks/useActionHighlight';

// Task #35 — Section ids that the AIOps page exposes as scroll anchors.
const AIOPS_SECTIONS = new Set([
  'resource-allocation',
  'automation',
  'value-management',
  'governance',
]);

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
  const fromLabel = useFromParam();
  const signalTitle = useSignalParam();
  const src = useSrcParam();
  useActionHighlight(actionId);

  if (!actionId) return null;

  // Prefer the AIOps-authored label (`?from=...`) over the slugified action id
  // so users see "FinOps: reserve-shortfall intervention" instead of
  // "Finops Reserve Shortfall Svc 123".
  const humanLabel = fromLabel ?? actionId
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  // Preserve the originating AIOps tab/section in the back link via a hash
  // anchor that matches the section's `id` on AiopsObservabilityPage.
  const backHref = src && AIOPS_SECTIONS.has(src)
    ? `/aiops-observability#section-${src}`
    : '/aiops-observability';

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
        {signalTitle ? (
          <div
            className="text-sm text-slate-700 truncate"
            title={`${signalTitle} → ${humanLabel}`}
            data-testid="text-aiops-linked-label"
          >
            <span className="text-slate-500">you were sent here from </span>
            <span
              className="font-medium text-slate-800"
              data-testid="text-aiops-linked-signal"
            >
              {signalTitle}
            </span>
            <span className="text-slate-500"> → </span>
            <span data-testid="text-aiops-linked-action">{humanLabel}</span>
          </div>
        ) : (
          <div
            className="text-sm text-slate-700 truncate"
            title={fromLabel ?? actionId}
            data-testid="text-aiops-linked-label"
          >
            {humanLabel}
          </div>
        )}
      </div>
      <Link
        href={backHref}
        className="text-xs text-[var(--color-brand-primary)] hover:underline inline-flex items-center gap-1 shrink-0"
        data-testid="link-back-to-aiops"
      >
        <ArrowLeft className="h-3 w-3" /> Back to AIOps
      </Link>
    </div>
  );
}

export default AiopsLinkedActionBanner;
