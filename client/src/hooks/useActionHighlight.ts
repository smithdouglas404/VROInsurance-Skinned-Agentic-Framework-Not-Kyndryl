import { useEffect, useState } from 'react';

/**
 * Reads `?action=<id>` from the current URL. AIOps handoff badges deep-link
 * each signal to a specific recommendation queued in the named agent's
 * dashboard via this query param (see `server/aiopsSimulator.ts` `handoff()`).
 */
export function useActionParam(): string | null {
  return useQueryParam('action');
}

/**
 * Task #35 — `?from=<label>` carries the AIOps signal's plain-English label
 * (e.g. "FinOps: reserve-shortfall intervention") so the destination banner
 * can show that instead of a slugified action id.
 */
export function useFromParam(): string | null {
  return useQueryParam('from');
}

/**
 * Task #35 — `?src=<section>` carries the originating AIOps section
 * (resource-allocation | automation | value-management | governance) so the
 * Back-to-AIOps link can scroll back to the right section anchor.
 */
export function useSrcParam(): string | null {
  return useQueryParam('src');
}

/**
 * Task #38 — `?signal=<title>` carries the originating AIOps signal title
 * (the card the user clicked from, e.g. "Over-provisioned compute on
 * payments-api") so the destination banner can show "<signal> → <action>".
 */
export function useSignalParam(): string | null {
  return useQueryParam('signal');
}

function useQueryParam(name: string): string | null {
  const [value, setValue] = useState<string | null>(() => readQueryParam(name));
  useEffect(() => {
    const update = () => setValue(readQueryParam(name));
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, [name]);
  return value;
}

function readQueryParam(name: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const v = new URLSearchParams(window.location.search).get(name);
    return v && v.trim() ? v : null;
  } catch {
    return null;
  }
}

/**
 * After the page paints, find the element tagged with `data-action-id="<id>"`,
 * scroll it into view, and apply a brief highlight pulse so the user sees
 * exactly where the AIOps badge dropped them.
 *
 * The element may mount asynchronously (data fetch, lazy section), so we poll
 * for up to ~3 seconds before giving up.
 */
export function useActionHighlight(actionId: string | null): void {
  useEffect(() => {
    if (!actionId) return;

    let cancelled = false;
    let attempts = 0;
    // 80 × 100ms = 8s — destination cards may use react-query and take a beat
    // to fetch their data, especially on first cold-load.
    const maxAttempts = 80;

    const tryHighlight = () => {
      if (cancelled) return;
      const escaped = actionId.replace(/"/g, '\\"');
      // Prefer a real recommendation row (e.g. ToolCallIntervention,
      // ActionItemsPanel row) over the AIOps banner. The banner is tagged
      // with `data-action-banner` so we can exclude it on the first pass and
      // fall back to it only when no real row mounts within the polling
      // window. Without this precedence, the banner — rendered at the top of
      // every dashboard — would always win and the user would never land on
      // the actual row they were sent to.
      // A row may carry either `data-action-id="<id>"` (single id) or
      // `data-action-ids="<id1> <id2> ..."` (space-separated list — used when
      // one row maps to multiple AIOps handoff targets, e.g. an AIOps callout
      // that triggers FinOps + PMO + Planning actions). The `~=` selector
      // picks the row out of the multi-id list.
      const el =
        document.querySelector<HTMLElement>(
          `[data-action-id="${escaped}"]:not([data-action-banner])`,
        ) ??
        document.querySelector<HTMLElement>(
          `[data-action-ids~="${escaped}"]:not([data-action-banner])`,
        ) ??
        (attempts >= maxAttempts - 1
          ? document.querySelector<HTMLElement>(`[data-action-id="${escaped}"]`)
          : null);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('action-highlight-pulse');
        window.setTimeout(() => el.classList.remove('action-highlight-pulse'), 2400);
        return;
      }
      if (++attempts < maxAttempts) {
        window.setTimeout(tryHighlight, 100);
      }
    };

    // Wait one frame so the destination dashboard has a chance to mount.
    const raf = window.requestAnimationFrame(tryHighlight);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
    };
  }, [actionId]);
}
