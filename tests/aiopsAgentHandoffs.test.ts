// Task #29 — Verify AIOps signals carry deep-link agent handoffs and the
// linkage round-trips deterministically per tenant.
//
// Per the task spec, every AIOps signal exposes
// `triggeredAgentActions: { agentId, actionId, href, label }[]` and clicking
// a badge takes the user to the specific recommendation queued in that
// agent's backlog (not the agent landing page). Two re-fetches for the same
// tenant must produce the SAME action IDs/hrefs (so the link is stable),
// and two different tenants must NOT share action IDs (so deep-links are
// tenant-scoped end-to-end).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';

import { db } from '../server/db.ts';
import {
  whiteLabelConfigs,
  projects,
  services as servicesTable,
  incidents as incidentsTable,
  aiopsTriggeredAgentActionSchema,
  aiopsAgentIdSchema,
} from '../shared/schema.ts';
import { invalidateConfigCache } from '../server/storage.ts';
import { aiopsSimulator } from '../server/aiopsSimulator.ts';

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = randomUUID().slice(0, 8);
const cfgIdA = `aiops-h-a-${tag}`;
const cfgIdB = `aiops-h-b-${tag}`;
const projectAId = `aiops-h-proj-a-${tag}`;
const projectBId = `aiops-h-proj-b-${tag}`;
const serviceAId = `aiops-h-svc-a-${tag}`;
const serviceBId = `aiops-h-svc-b-${tag}`;
const incidentAId = `aiops-h-inc-a-${tag}`;
const incidentBId = `aiops-h-inc-b-${tag}`;

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: cfgIdA, companyName: `AIOps Handoff A ${tag}`, status: 'draft' },
    { id: cfgIdB, companyName: `AIOps Handoff B ${tag}`, status: 'draft' },
  ]);
  await db.insert(projects).values([
    { id: projectAId, name: `H Proj A ${tag}`, configId: cfgIdA, status: 'critical' },
    { id: projectBId, name: `H Proj B ${tag}`, configId: cfgIdB, status: 'at-risk' },
  ]);
  // Force over-provisioned + degraded so we get scaling callouts and
  // incident-resolution signals to assert against.
  await db.insert(servicesTable).values([
    { id: serviceAId, configId: cfgIdA, name: `svc-h-${tag}`, slug: `svc-h-a-${tag}`, tier: 'tier-0', projectId: projectAId, status: 'degraded', slo: { availability: 0.999, latencyMs: 200, errorRate: 0.005 } },
    { id: serviceBId, configId: cfgIdB, name: `svc-h-${tag}`, slug: `svc-h-b-${tag}`, tier: 'tier-0', projectId: projectBId, status: 'degraded', slo: { availability: 0.999, latencyMs: 200, errorRate: 0.005 } },
  ]);
  await db.insert(incidentsTable).values([
    { id: incidentAId, configId: cfgIdA, serviceId: serviceAId, severity: 'sev1', status: 'open', title: `inc A ${tag}` },
    { id: incidentBId, configId: cfgIdB, serviceId: serviceBId, severity: 'sev1', status: 'open', title: `inc B ${tag}` },
  ]);
  invalidateConfigCache();
});

after(async () => {
  if (!dbAvailable) return;
  await db.delete(incidentsTable).where(inArray(incidentsTable.id, [incidentAId, incidentBId]));
  await db.delete(servicesTable).where(inArray(servicesTable.id, [serviceAId, serviceBId]));
  await db.delete(projects).where(inArray(projects.id, [projectAId, projectBId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [cfgIdA, cfgIdB]));
  invalidateConfigCache();
});

const KNOWN_AGENTS = new Set(aiopsAgentIdSchema.options);

function assertWellFormed(actions: unknown, where: string) {
  assert.ok(Array.isArray(actions), `${where} must expose triggeredAgentActions array`);
  for (const a of actions as unknown[]) {
    const parsed = aiopsTriggeredAgentActionSchema.parse(a);
    assert.ok(KNOWN_AGENTS.has(parsed.agentId), `${where}: unknown agentId ${parsed.agentId}`);
    // Deep-link convention: href must include the actionId so the landing
    // page can highlight the specific row, not the agent landing page.
    assert.ok(parsed.href.includes(encodeURIComponent(parsed.actionId)), `${where}: href ${parsed.href} must encode actionId ${parsed.actionId}`);
    // Agent landing pages live under /dashboard/<agent> or /vro-framework.
    assert.ok(/^\/(dashboard\/|vro-framework)/.test(parsed.href), `${where}: href ${parsed.href} must point at an agent dashboard`);
  }
}

test('AIOps signals expose well-formed triggeredAgentActions across every section', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const ra = await aiopsSimulator.getResourceAllocation(cfgIdA);
  for (const c of ra.callouts) assertWellFormed(c.triggeredAgentActions, `callout ${c.serviceId}`);

  const auto = await aiopsSimulator.getAutomation(cfgIdA);
  assert.ok(auto.tasks.length > 0);
  for (const t of auto.tasks) assertWellFormed(t.triggeredAgentActions, `task ${t.id}`);

  const vm = await aiopsSimulator.getValueManagement(cfgIdA);
  assert.ok(vm.decisions.adjustments.length > 0, 'seeded tenant should produce at least one decision adjustment');
  for (const a of vm.decisions.adjustments) assertWellFormed(a.triggeredAgentActions, `adjustment ${a.id}`);
  assert.ok(vm.incidentResolution.topRiskServices.length > 0, 'seeded tenant should expose top-risk services');
  for (const rs of vm.incidentResolution.topRiskServices) assertWellFormed(rs.triggeredAgentActions, `topRisk ${rs.serviceId}`);
  for (const vs of vm.strategicAlignment.valueStreams) assertWellFormed(vs.triggeredAgentActions, `vsm ${vs.valueStreamId}`);

  const gov = await aiopsSimulator.getGovernance(cfgIdA);
  assert.equal(gov.tiles.length, 4);
  for (const tile of gov.tiles) assertWellFormed(tile.triggeredAgentActions, `tile ${tile.key}`);
});

test('AIOps handoff IDs and hrefs round-trip deterministically per tenant', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const r1 = await aiopsSimulator.getResourceAllocation(cfgIdA);
  const r2 = await aiopsSimulator.getResourceAllocation(cfgIdA);
  const ids1 = r1.callouts.flatMap(c => c.triggeredAgentActions.map(a => `${a.agentId}:${a.actionId}:${a.href}`));
  const ids2 = r2.callouts.flatMap(c => c.triggeredAgentActions.map(a => `${a.agentId}:${a.actionId}:${a.href}`));
  assert.deepEqual(ids1, ids2, 'same tenant must produce byte-identical handoff IDs across calls (deep-links are stable)');
});

test('Scale-down callouts queue a FinOps reserve-shortfall action with the service ID baked in', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const ra = await aiopsSimulator.getResourceAllocation(cfgIdA);
  // Exact use-case named in the task brief: "AIOps detects 30% over-provisioned
  // compute → click FinOps Agent → land on the exact reserve-shortfall
  // intervention queued in the FinOps backlog."
  const scaleDowns = ra.callouts.filter(c => c.recommendation === 'scale-down');
  // Don't require scale-down to exist (depends on simulator's deterministic
  // CPU/memory draws); when it does, validate the FinOps deep-link contract.
  for (const c of scaleDowns) {
    const finops = c.triggeredAgentActions.find(a => a.agentId === 'finops');
    assert.ok(finops, `scale-down callout for ${c.serviceId} must hand off to FinOps`);
    assert.ok(finops!.actionId.includes(c.serviceId), 'FinOps actionId must reference the same service');
    assert.ok(finops!.href.startsWith('/dashboard/finops?action='), 'FinOps deep-link must target the FinOps dashboard with action query param');
  }
});

test('Handoff hrefs carry the plain-English label and originating section (Task #35)', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const ra = await aiopsSimulator.getResourceAllocation(cfgIdA);
  const auto = await aiopsSimulator.getAutomation(cfgIdA);
  const vm = await aiopsSimulator.getValueManagement(cfgIdA);
  const gov = await aiopsSimulator.getGovernance(cfgIdA);

  const groups: Array<{ section: string; actions: import('../shared/schema.ts').AiopsTriggeredAgentAction[] }> = [
    ...ra.callouts.map(c => ({ section: 'resource-allocation', actions: c.triggeredAgentActions })),
    ...auto.tasks.map(t => ({ section: 'automation', actions: t.triggeredAgentActions })),
    ...vm.decisions.adjustments.map(a => ({ section: 'value-management', actions: a.triggeredAgentActions })),
    ...vm.incidentResolution.topRiskServices.map(rs => ({ section: 'value-management', actions: rs.triggeredAgentActions })),
    ...vm.strategicAlignment.valueStreams.map(vs => ({ section: 'value-management', actions: vs.triggeredAgentActions })),
    ...gov.tiles.map(tile => ({ section: 'governance', actions: tile.triggeredAgentActions })),
  ];

  let asserted = 0;
  for (const { section, actions } of groups) {
    for (const a of actions) {
      const url = new URL(a.href, 'http://localhost');
      assert.equal(url.searchParams.get('action'), a.actionId, `action param must equal actionId for ${a.actionId}`);
      assert.equal(url.searchParams.get('from'), a.label, `from param must equal label for ${a.actionId}`);
      assert.equal(url.searchParams.get('src'), section, `src param must equal originating section for ${a.actionId}`);
      // Task #38 — every handoff must also carry the originating signal
      // title so the destination banner can show "<signal> → <action>".
      const signal = url.searchParams.get('signal');
      assert.ok(signal && signal.length > 0, `signal param must be present and non-empty for ${a.actionId}`);
      assert.notEqual(signal, a.label, `signal param must differ from agent action label for ${a.actionId} (it identifies the originating AIOps card, not the agent action)`);
      asserted++;
    }
  }
  assert.ok(asserted > 0, 'expected at least one handoff to assert against');
});

test('Two tenants never share an actionId — deep-links are tenant-scoped end-to-end', async (t) => {
  if (!dbAvailable) { t.skip('no DATABASE_URL'); return; }
  const a = await aiopsSimulator.getResourceAllocation(cfgIdA);
  const b = await aiopsSimulator.getResourceAllocation(cfgIdB);
  const idsA = new Set(a.callouts.flatMap(c => c.triggeredAgentActions.map(x => x.actionId)));
  const idsB = new Set(b.callouts.flatMap(c => c.triggeredAgentActions.map(x => x.actionId)));
  for (const id of idsA) assert.ok(!idsB.has(id), `actionId ${id} leaked across tenants`);

  const govA = await aiopsSimulator.getGovernance(cfgIdA);
  const govB = await aiopsSimulator.getGovernance(cfgIdB);
  const govIdsA = new Set(govA.tiles.flatMap(t => t.triggeredAgentActions.map(x => x.actionId)));
  const govIdsB = new Set(govB.tiles.flatMap(t => t.triggeredAgentActions.map(x => x.actionId)));
  for (const id of govIdsA) assert.ok(!govIdsB.has(id), `governance actionId ${id} leaked across tenants`);
});
