test("the Allianz PMO workspace never redirects to project ingestion", () => {
  assert.equal(shouldRedirectLegacyPmo("/dashboard/pmo", "", true), false);
  assert.equal(shouldRedirectLegacyPmo("/dashboard/pmo", "?action=one", true), false);
});
// Task #30 — PMO route preserves AIOps deep-links.
//
// `client/src/pages/dashboard.tsx` historically redirected `/dashboard/pmo`
// straight to `/ingestion`. AIOps PMO handoff badges deep-link to
// `/dashboard/pmo?action=<id>` (see `server/aiopsSimulator.ts` `handoff()`),
// so the legacy redirect would silently drop the deep link and the user
// would never land on the PMO dashboard where the linked-action banner +
// `useActionHighlight` hook live.
//
// `shouldRedirectLegacyPmo()` is the predicate the dashboard's redirect
// effect calls. This test locks the carve-out: redirect when there's no
// `?action=` param, stay put when there is.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldRedirectLegacyPmo } from '../client/src/lib/legacyRoutes';

test('shouldRedirectLegacyPmo: redirects bare /dashboard/pmo to /ingestion', () => {
  assert.equal(shouldRedirectLegacyPmo('/dashboard/pmo', ''), true);
  assert.equal(shouldRedirectLegacyPmo('/dashboard/pmo', '?'), true);
  assert.equal(shouldRedirectLegacyPmo('/dashboard/pmo', '?foo=bar'), true);
});

test('shouldRedirectLegacyPmo: keeps user on /dashboard/pmo when AIOps deep-link is present', () => {
  // This is the core carve-out. Both leading-? and bare query-string forms
  // must work (window.location.search includes the ?, but URLSearchParams
  // also accepts the bare form).
  assert.equal(
    shouldRedirectLegacyPmo('/dashboard/pmo', '?action=pmo-cost-savings-svc-123'),
    false,
    'AIOps PMO deep-link must NOT bounce to /ingestion',
  );
  assert.equal(
    shouldRedirectLegacyPmo('/dashboard/pmo', 'action=pmo-blocker-svc-9'),
    false,
  );
  assert.equal(
    shouldRedirectLegacyPmo('/dashboard/pmo', '?other=x&action=pmo-scope-change-proj-1'),
    false,
  );
});

test('shouldRedirectLegacyPmo: empty action value still redirects (treated as no deep-link)', () => {
  assert.equal(shouldRedirectLegacyPmo('/dashboard/pmo', '?action='), true);
  assert.equal(shouldRedirectLegacyPmo('/dashboard/pmo', '?action=%20%20'), true);
});

test('shouldRedirectLegacyPmo: returns false for any non-PMO route', () => {
  assert.equal(shouldRedirectLegacyPmo('/dashboard', '?action=x'), false);
  assert.equal(shouldRedirectLegacyPmo('/dashboard/finops', '?action=x'), false);
  assert.equal(shouldRedirectLegacyPmo('/ingestion', ''), false);
  assert.equal(shouldRedirectLegacyPmo('/', ''), false);
});
