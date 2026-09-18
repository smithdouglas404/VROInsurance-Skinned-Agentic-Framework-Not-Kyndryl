// Log-volume regression guard (task: keep runaway logs from breaking publishing).
//
// Two real publish failures were caused by workflow logs growing to ~15 GB:
//   1. The demo simulator (`server/agentSimulation.ts`) logged several lines
//      every 12-second tick. Per-tick logs were removed; only startup logs and
//      `console.error` on failure remain.
//   2. The express request logger (`server/index.ts`) dumped the FULL JSON
//      response body of every /api call (~40 MB/min). It now truncates bodies
//      to 120 chars.
// The deployment layer push fails when the workflow-log volume is too large,
// so any logger regression silently breaks publishing days later.
//
// These are cheap source-level assertions: they fail loudly if the truncation
// is removed or a per-tick `console.log`/`log(...)` sneaks back into the
// simulator's tick path.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const indexSrc = readFileSync('server/index.ts', 'utf8');
const simSrc = readFileSync('server/agentSimulation.ts', 'utf8');

test('request logger truncates JSON response bodies', () => {
  // The exact mechanism may be refactored, but SOME length cap + slice must
  // exist between capturing the response body and logging it.
  assert.match(
    indexSrc,
    /body\.length\s*>\s*\d+/,
    'server/index.ts: response-body length check is gone — the request logger must truncate JSON bodies (full bodies grew logs ~40 MB/min and broke publishing)',
  );
  assert.match(
    indexSrc,
    /body\s*=\s*body\.slice\(\s*0\s*,/,
    'server/index.ts: response-body slice/truncation is gone — restore truncation before logging',
  );
  // The cap must stay small (< 1000 chars) so it actually protects log volume.
  const capMatch = indexSrc.match(/body\.length\s*>\s*(\d+)/);
  assert.ok(capMatch, 'could not read the truncation cap');
  const cap = Number(capMatch[1]);
  assert.ok(
    cap <= 1000,
    `server/index.ts: truncation cap is ${cap} chars — keep it ≤1000 or logs can regrow to publish-breaking size`,
  );
});

test('agent simulator tick path has no per-tick logging', () => {
  // Isolate the body of startAgentSimulation from the tick function onward:
  // everything from `const generateActivity` to the end of the file runs (or
  // is scheduled) every interval tick. `console.error` in catch blocks is
  // fine (errors are rare); `console.log` / `log(` per tick is not.
  const tickStart = simSrc.indexOf('const generateActivity');
  assert.ok(tickStart !== -1, 'could not locate generateActivity in server/agentSimulation.ts');
  const tickRegion = simSrc.slice(tickStart, simSrc.indexOf('simulationInterval = setInterval'));
  assert.ok(tickRegion.length > 0, 'could not isolate the tick region');
  assert.doesNotMatch(
    tickRegion,
    /console\.log|[^a-zA-Z.]log\(/,
    'server/agentSimulation.ts: per-tick logging detected in generateActivity — the simulator runs every 12s and per-tick logs previously grew workflow logs to 14 GB and broke publishing. Log only at startup or on error (console.error).',
  );

  // Also guard the per-tick helper functions the tick calls.
  const helpers = [
    'async function maybeCreateSelfApprovedIntervention',
    'async function maybeCreatePendingAlert',
    'async function updateDashboardMetrics',
    'async function rotateEnterpriseRisks',
    'async function driftClimateMetrics',
  ];
  for (const sig of helpers) {
    const start = simSrc.indexOf(sig);
    assert.ok(start !== -1, `helper not found: ${sig} (if renamed, update this test)`);
    // crude but effective: scan until the next top-level declaration
    const next = simSrc.indexOf('\nasync function', start + 1);
    const next2 = simSrc.indexOf('\nexport ', start + 1);
    const end = Math.min(...[next, next2, simSrc.length].filter(n => n !== -1));
    const body = simSrc.slice(start, end);
    assert.doesNotMatch(
      body,
      /console\.log/,
      `server/agentSimulation.ts: ${sig} runs on the tick path — no console.log allowed (use console.error only for failures)`,
    );
  }
});
