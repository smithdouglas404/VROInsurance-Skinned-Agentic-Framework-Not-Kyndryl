import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAgentTools } from '../server/agentTools';
import type { storage } from '../server/storage';
import { toolEvidenceText, groundNarrativeText } from '../server/narrativeGrounding';
import { buildAIChatSystemPrompt, type PMContextStorage } from '../server/askPM';

test('tool reads thread explicit tenant; foreign project never triggers child reads; proposals are auth-gated and pending', async () => {
  const calls: string[] = [];
  const created: Record<string, unknown>[] = [];
  const fake = {
    getProjects: async (configId: string) => { calls.push(`projects:${configId}`); return []; },
    getProject: async (id: string, configId: string) => {
      calls.push(`project:${configId}:${id}`);
      return { id, name: 'Canonical project', configId: id === 'foreign' ? 'tenant-b' : configId, budgetTotal: '12.5', budgetSpent: '4', budgetUnit: '$M', status: 'active' };
    },
    getRisks: async (id: string, configId: string) => { calls.push(`risks:${configId}:${id}`); return []; },
    getProjectMetrics: async (id: string) => { calls.push(`metrics:${id}`); return []; },
    getInterventions: async (_status: string, configId: string) => { calls.push(`interventions:${configId}`); return [{ id: 'i1', configId, status: 'pending' }]; },
    scoped: (configId: string) => ({
      createIntervention: async (input: Record<string, unknown>) => { calls.push(`write:${configId}`); created.push(input); return { ...input, id: 'i2', configId }; },
    }),
  } as unknown as Pick<typeof storage, 'getProjects' | 'getProject' | 'getRisks' | 'getProjectMetrics' | 'getInterventions' | 'scoped'>;
  const deps = { storage: fake, currencySymbol: async (configId: string) => { calls.push(`currency:${configId}`); return '$'; }, broadcast: () => {} };
  const readOnly = buildAgentTools('tenant-a', {}, deps);
  assert.equal(readOnly.proposeIntervention, undefined);
  await readOnly.fetchPortfolioSnapshot.execute!({ limit: 8, statusFilter: 'all' }, { toolCallId: '1', messages: [] });
  await readOnly.fetchProjectDeepDive.execute!({ projectId: 'foreign' }, { toolCallId: '2', messages: [] });
  assert.ok(!calls.some(c => c.startsWith('risks:') || c.startsWith('metrics:')));
  await readOnly.fetchProjectDeepDive.execute!({ projectId: 'local' }, { toolCallId: '3', messages: [] });
  assert.ok(calls.includes('risks:tenant-a:local'));
  await readOnly.listOpenInterventions.execute!({ limit: 8 }, { toolCallId: '4', messages: [] });
  const recommendation = await readOnly.recommendInterventionDecision.execute!({ interventionId: 'i1', decision: 'approve', rationale: 'Requires human review', confidence: 0.7 }, { toolCallId: '5', messages: [] });
  assert.equal((recommendation as { requiresHumanApproval: boolean }).requiresHumanApproval, true);
  assert.equal(created.length, 0);
  const inquiry = buildAgentTools('tenant-a', { authenticatedUserId: 'alice', allowProposal: false }, deps);
  assert.equal(inquiry.proposeIntervention, undefined);
  const proposing = buildAgentTools('tenant-a', { authenticatedUserId: 'alice', allowProposal: true }, deps);
  const input = { title: 'Budget review', description: 'Review the recorded investment assumptions', type: 'budget' as const, severity: 'medium' as const, projectId: 'foreign', projectName: 'Spoofed name', suggestedAction: 'Review with the accountable owner', impact: 'Impact remains to be assessed', confidence: 0.7, agentSource: 'PM' };
  const denied = await proposing.proposeIntervention!.execute!(input, { toolCallId: '6', messages: [] });
  assert.equal((denied as { ok: boolean }).ok, false);
  assert.equal(created.length, 0);
  await proposing.proposeIntervention!.execute!({ ...input, projectId: 'local' }, { toolCallId: '7', messages: [] });
  assert.equal(created.length, 1);
  assert.equal(created[0].status, 'pending');
  assert.equal(created[0].projectName, 'Canonical project');
  assert.ok(calls.includes('write:tenant-a'));
  assert.ok(calls.filter(c => c.startsWith('currency:')).every(c => c === 'currency:tenant-a'));
});

test('dynamic evidence respects recorded monetary units and rejects error/proposal text as numeric support', () => {
  const evidence = toolEvidenceText({
    currencySymbol: '€',
    projects: [{ budgetTotal: 12.5, budgetSpent: 4, budgetUnit: '$M' }],
    metrics: [{ value: 17, unit: '%' }],
    totalProjects: 3,
  });
  assert.equal(groundNarrativeText('$12.5M and 17% across 3 projects', evidence).changed, false);
  assert.equal(groundNarrativeText('€12.5M', evidence).changed, true);
  assert.equal(toolEvidenceText({ error: 'Lookup failed despite 99% reported' }), '');
  assert.ok(!toolEvidenceText({ suggestedAction: 'Increase by 99%', confidence: 0.99 }).includes('99'));
});

test('every seeded PM context lookup uses request tenant, including SAFe hierarchy and company overview', async () => {
  const calls: { name: string; args: unknown[] }[] = [];
  const methods = ['getProjects', 'getStrategicThemes', 'getValueStreams', 'getEpics', 'getArts', 'getDivisions', 'getOkrsWithKeyResults', 'getKpis', 'getInterventions', 'getCompanyOverview'] as const;
  const fake = Object.fromEntries(methods.map(name => [name, async (...args: unknown[]) => {
    calls.push({ name, args });
    return name === 'getCompanyOverview' ? { companyName: `Company ${args[0]}` } : [];
  }])) as unknown as PMContextStorage;
  const deps = { storage: fake, currencySymbol: async (configId: string) => { assert.equal(configId, 'tenant-b'); return '£'; } };
  const prompt = await buildAIChatSystemPrompt(undefined, 'tenant-b', deps);
  assert.equal(calls.length, methods.length);
  for (const call of calls) assert.equal(call.args.at(-1), 'tenant-b', `${call.name} lost tenant scope`);
  assert.match(prompt, /Company tenant-b/);
  assert.match(prompt, /END DATABASE EVIDENCE/);
  assert.match(prompt, /not live external research/);
  await assert.rejects(buildAIChatSystemPrompt(undefined, undefined, deps), /explicit configId/);
});