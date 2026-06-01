import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  serviceHref,
  incidentHref,
  deployGateHref,
  projectHref,
  OBSERVABILITY_DRILL_ROUTE,
} from '../server/businessCaseAiops.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_TSX = join(__dirname, '..', 'client', 'src', 'App.tsx');

// Extract every registered route path from <Route path="..."> / <Redirect to="..."> in App.tsx.
function registeredRoutes(): string[] {
  const src = readFileSync(APP_TSX, 'utf8');
  const out = new Set<string>();
  for (const m of src.matchAll(/<Route\s+path="([^"]+)"/g)) out.add(m[1]);
  // window.location.replace targets used as routes
  for (const m of src.matchAll(/replace\('([^']+)'\)/g)) out.add(m[1]);
  return [...out];
}

// Does a concrete pathname resolve to one of the registered (possibly param/splat) routes?
function resolves(pathname: string, routes: string[]): boolean {
  return routes.some((route) => {
    const pattern =
      '^' +
      route
        .replace(/[.*+?^${}()|[\]\\]/g, (c) => (c === '*' ? '___SPLAT___' : '\\' + c))
        .replace(/:[A-Za-z0-9_]+/g, '[^/]+')
        .replace(/___SPLAT___/g, '.*') +
      '$';
    return new RegExp(pattern).test(pathname);
  });
}

const pathOf = (href: string) => href.split('?')[0];

test('OBSERVABILITY_DRILL_ROUTE is a registered app route', () => {
  assert.ok(
    registeredRoutes().includes(OBSERVABILITY_DRILL_ROUTE),
    `${OBSERVABILITY_DRILL_ROUTE} is not registered in App.tsx`,
  );
});

test('AIOps citation drill links resolve to registered app routes (no /observability 404)', () => {
  const routes = registeredRoutes();
  const hrefs = [
    serviceHref('svc-1'),
    incidentHref('inc-1'),
    deployGateHref('gate-1'),
    projectHref('proj-1'),
  ];
  for (const href of hrefs) {
    assert.ok(!href.startsWith('/observability'), `stale /observability link: ${href}`);
    assert.ok(
      resolves(pathOf(href), routes),
      `citation href "${href}" does not resolve to any registered route`,
    );
  }
});

test('href builders encode their ids', () => {
  assert.equal(serviceHref('a b/c').includes('a%20b%2Fc'), true);
  assert.equal(projectHref('p/1').includes('p%2F1'), true);
});
