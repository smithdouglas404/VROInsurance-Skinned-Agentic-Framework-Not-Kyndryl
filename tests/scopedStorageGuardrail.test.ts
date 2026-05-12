// Guardrail test for Task #123 — extended in Task #126.
//
// The six write methods listed in `SENSITIVE_METHODS` are now exposed on a
// tenant-scoped storage view (`storage.scoped(cfgId).foo(...)`) whose `cfgId`
// is mandatory at the type level. The original `IStorage.foo(..., configId?)`
// methods still exist for background jobs that legitimately have no request
// context, but ANY code that runs in a request context MUST go through the
// scoped view so the tenant id can never be silently dropped.
//
// Task #123 originally only scanned `server/routes.ts`. Task #126 extends the
// scan to every other request-entry file in `server/` — currently:
//
//   - `server/routes.ts`         (REST endpoints)
//   - `server/agentTools.ts`     (per-request agent tool callbacks; the
//                                 `buildAgentTools(cfgId)` factory closes
//                                 over the request's configId and the
//                                 tools execute inside `streamText` loops)
//   - `server/webhookHandler.ts` (HTTP webhook receivers — Jira et al.)
//   - `server/websocket.ts`      (WebSocket connection handlers)
//
// New leaks of the shape `storage.createProject(...)` (without `.scoped(...)`
// in front) in any of these files will fail this test in CI before they
// ship. When a NEW request-entry file is added (a new SSE endpoint, a new
// WebSocket route, a new agent-tool factory, …) it MUST be added to
// `REQUEST_ENTRY_FILES` below so the same guardrail applies.
//
// To extend the guardrail, add a method name to `SENSITIVE_METHODS` or a
// path to `REQUEST_ENTRY_FILES`. To grant a deliberate exception, add a
// comment trailing with `// scoped-exempt` on the offending line — the scan
// will skip it. Keep exemptions rare and justified; background jobs (the
// agent simulator, the sync scheduler, the reactive metric watcher's
// periodic loop, the integration adapter clients, …) do not live in any of
// the request-entry files above and so are not scanned by this guardrail.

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
  // Task #20 — Observability/AIOps demo writes.
  'createService',
  'createServiceDependency',
  'createIncident',
  'updateIncident',
  'createDeployGate',
  'createAgentMessage',
  'createSop',
] as const;

const here = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(here, '..', 'server');

// Inventory of every file in `server/` that runs inside a request context
// and could therefore plausibly perform tenant-scoped writes. Add new
// request-entry files here when they are introduced.
const REQUEST_ENTRY_FILES = [
  path.join(SERVER_DIR, 'routes.ts'),
  path.join(SERVER_DIR, 'agentTools.ts'),
  path.join(SERVER_DIR, 'webhookHandler.ts'),
  path.join(SERVER_DIR, 'websocket.ts'),
] as const;

function scanFile(filePath: string): string[] {
  const source = readFileSync(filePath, 'utf-8');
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
        violations.push(`  ${filePath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

for (const filePath of REQUEST_ENTRY_FILES) {
  const relPath = path.relative(path.resolve(here, '..'), filePath);
  test(`${relPath} only calls sensitive write methods through storage.scoped(...)`, () => {
    const violations = scanFile(filePath);
    assert.equal(
      violations.length,
      0,
      `Found ${violations.length} unscoped tenant-write call(s) in ${relPath}. ` +
        `Use storage.scoped(cfgId).<method>(...) instead so the tenant id is required ` +
        `at the type level (Task #123/#126). Offending lines:\n${violations.join('\n')}`,
    );
  });
}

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
