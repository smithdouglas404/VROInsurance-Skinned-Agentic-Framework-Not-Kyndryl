// Guardrail test for Task #123.
//
// The six write methods listed in `SENSITIVE_METHODS` are now exposed on a
// tenant-scoped storage view (`storage.scoped(cfgId).foo(...)`) whose `cfgId`
// is mandatory at the type level. The original `IStorage.foo(..., configId?)`
// methods still exist for background jobs that legitimately have no request
// context, but request handlers in `server/routes.ts` MUST go through the
// scoped view so the tenant id can never be silently dropped.
//
// This test scans `server/routes.ts` and asserts that no direct call to the
// sensitive methods on the bare `storage` symbol survives. New leaks of the
// shape `storage.createProject(...)` (without `.scoped(...)` in front) will
// fail this test in CI before they ship.
//
// To extend the guardrail, add a method name to `SENSITIVE_METHODS`. To grant
// a deliberate exception, add a comment trailing with `// scoped-exempt` on
// the offending line — the scan will skip it. Keep exemptions rare and
// justified; background jobs do not live in `server/routes.ts`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { storage } from '../server/storage.ts';

const SENSITIVE_METHODS = [
  // Task #123 — original six.
  'createProject',
  'createIntervention',
  'updateInterventionStatus',
  'createDiscussion',
  'createAlert',
  'updateAlertStatus',
  // Task #125 — the rest of the leak-prone tenant writes.
  'createPolicy',
  'createBusinessUnit',
  'createKpi',
  'updateKpi',
  'createOkr',
  'createKeyResult',
  'upsertProjectMetric',
  'createAuditTrail',
  'createChatMessage',
  'createConversation',
  'addMessage',
  'saveExecutiveInsight',
  'createDashboardLayout',
  'updateDashboardLayout',
] as const;

const here = path.dirname(fileURLToPath(import.meta.url));
const ROUTES_PATH = path.resolve(here, '..', 'server', 'routes.ts');

test('server/routes.ts only calls sensitive write methods through storage.scoped(...)', () => {
  const source = readFileSync(ROUTES_PATH, 'utf-8');
  const lines = source.split('\n');

  const violations: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes('// scoped-exempt')) continue;
    for (const method of SENSITIVE_METHODS) {
      // We want to flag `storage.<method>(` but allow `storage.scoped(...).<method>(`
      // and any locally-bound tenant view (`tenant.<method>(`, `seedTenant.<method>(`).
      const re = new RegExp(`\\bstorage\\.${method}\\(`);
      if (re.test(line)) {
        violations.push(`  ${ROUTES_PATH}:${i + 1}: ${line.trim()}`);
      }
    }
  }

  assert.equal(
    violations.length,
    0,
    `Found ${violations.length} unscoped tenant-write call(s) in server/routes.ts. ` +
      `Use storage.scoped(cfgId).<method>(...) instead so the tenant id is required ` +
      `at the type level (Task #123). Offending lines:\n${violations.join('\n')}`,
  );
});

test('storage.scoped(cfgId) returns a view with all sensitive methods bound', () => {
  const view = storage.scoped('default');
  assert.equal(view.configId, 'default');
  for (const method of SENSITIVE_METHODS) {
    assert.equal(
      typeof (view as any)[method],
      'function',
      `scoped view is missing ${method}`,
    );
  }
});

test('storage.scoped() rejects empty/missing configId', () => {
  assert.throws(() => storage.scoped(''), /requires a non-empty configId/);
  // @ts-expect-error — runtime check for callers that escape the type system
  assert.throws(() => storage.scoped(undefined), /requires a non-empty configId/);
  // @ts-expect-error — runtime check for callers that escape the type system
  assert.throws(() => storage.scoped(null), /requires a non-empty configId/);
});
