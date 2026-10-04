import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readSource = (relativePath: string) =>
  readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('background agent demos keep generated memories and patterns local-only', () => {
  const orchestrator = readSource('../client/src/lib/agentOrchestrator.ts');
  const continuousActivity = orchestrator.slice(
    orchestrator.indexOf('function runContinuousAgentActivity'),
    orchestrator.indexOf('let dataLoaded = false'),
  );
  const scenarioSimulator = readSource('../client/src/lib/scenarioSimulator.ts');
  const reactiveMonitor = readSource('../client/src/lib/reactiveMetricMonitor.ts');

  assert.equal(
    (continuousActivity.match(/persistToTenant: false/g) ?? []).length,
    4,
    'both generated memories and both generated patterns must opt out of persistence',
  );
  assert.match(
    scenarioSimulator,
    /recordMemory\([\s\S]*?persistToTenant: false/,
    'random scenario insights must stay in the browser',
  );
  assert.match(
    orchestrator,
    /if \(options\.persistToTenant !== false\) \{\s*tenantFetch\('\/api\/agents\/memory'/,
    'the memory writer must honor the local-only option',
  );
  assert.equal(
    (orchestrator.match(/if \(options\.persistToTenant !== false\)/g) ?? []).length,
    3,
    'both pattern persistence branches and the memory writer must honor the option',
  );
  assert.match(
    orchestrator,
    /memoryType === 'action'[\s\S]*?options\.persistToTenant !== false/,
    'local-only action memories must not invoke the action engine',
  );
  assert.doesNotMatch(
    continuousActivity,
    /executeAction\(|notifyAction\(/,
    'random background activity must not execute actions or issue action notifications',
  );
  assert.doesNotMatch(
    orchestrator,
    /maybeEmitAgentIntervention|emitAgentIntervention/,
    'random intervention scenarios must not be sent to the tenant API',
  );
  assert.doesNotMatch(
    reactiveMonitor,
    /emitAgentIntervention|executeAutonomousAction/,
    'random metric breaches must not persist interventions or execute actions',
  );
});

test('background demo simulation never persists random interventions', () => {
  const serverSimulation = readSource('../server/agentSimulation.ts');
  assert.doesNotMatch(
    serverSimulation,
    /\.createIntervention\(/,
    'simulated alerts and self-approved actions must not become tenant records',
  );
  assert.doesNotMatch(
    readSource('../server/index.ts'),
    /startAgentSimulation/,
    'the server must not start the tenant-mutating demo simulator automatically',
  );
  assert.doesNotMatch(
    readSource('../client/src/lib/backgroundAgentMonitor.ts'),
    /scenarioInterval|scheduleNextScenario/,
    'the monitor must not schedule fake scenarios with legacy project IDs',
  );
  assert.doesNotMatch(
    readSource('../client/src/pages/dashboard.tsx'),
    /startBackgroundMonitor\(/,
    'the dashboard must not auto-run demo metric breaches and actions',
  );
});

test('Vite HMR keeps its shared websocket path available beside application sockets', () => {
  const viteSetup = readSource('../server/vite.ts');
  const websocketSetup = readSource('../server/websocket.ts');
  assert.match(viteSetup, /hmr:\s*\{\s*server,\s*path:\s*"\/vite-hmr"\s*\}/);
  assert.match(websocketSetup, /new WebSocketServer\(\{\s*noServer:\s*true\s*\}\)/);
  assert.match(websocketSetup, /if \(pathname !== '\/ws' \|\| !wss\) return/);
});