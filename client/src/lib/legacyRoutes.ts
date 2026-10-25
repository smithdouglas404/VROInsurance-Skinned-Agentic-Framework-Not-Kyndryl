/**
 * Decide whether a legacy `/dashboard/pmo` URL should bounce to `/ingestion`.
 *
 * The PMO project list lives at `/ingestion` now, so most arrivals at
 * `/dashboard/pmo` should be redirected there. Task #30 carved out one
 * exception: when the URL carries `?action=<id>` (an AIOps deep-link), the
 * user must stay on the PMO dashboard so the linked-action banner and
 * `useActionHighlight` hook can scroll/pulse the matching recommendation row.
 */
export function shouldRedirectLegacyPmo(location: string, search: string, hasPmoWorkspace = false): boolean {
  if (hasPmoWorkspace) return false;
  if (location !== '/dashboard/pmo') return false;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    if (params.has('action') && (params.get('action') ?? '').trim()) return false;
  } catch {
    // If the search string is malformed, fall through to redirect (legacy behavior).
  }
  return true;
}
