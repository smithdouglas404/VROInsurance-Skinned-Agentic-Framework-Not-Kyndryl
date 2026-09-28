import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAgentTools, buildPortfolioContextString } from '../server/agentTools';
import type { storage } from '../server/storage';
import { aggregateProjectBudgets } from '../shared/projectBudget';

const project = (id: string, budgetTotal: string | null, budgetSpent: string | null, budgetUnit: string | null) =>
  ({ id, name: id, status: 'active', budgetTotal, budgetSpent, budgetUnit });

const cases = [
  {
    name: 'explicit million and base units',
    projects: [project('million', '2', '1', 'USD million'), project('base', '1000000', '250000', 'USD base units')],
    total: 3000000, spent: 1250000, average: 37.5, coverage: 2,
    budgetText: /USD 3,000,000 \(2\/2 records\)/,
  },
  {
    name: 'mixed currencies',
    projects: [project('dollars', '2', '1', 'USD million'), project('euros', '4', '1', 'EUR million')],
    total: null, spent: null, average: 37.5, coverage: 2,
    budgetText: /USD 2,000,000 \(1\/2 records\); EUR 4,000,000 \(1\/2 records\)/,
  },
  {
    name: 'missing budgets and spending preserve zero',
    projects: [project('no-spend', '4', null, 'USD million'), project('no-budget', null, '2', 'USD million'), project('zero', '1', '0', 'USD million'), project('empty', null, null, null)],
    total: null, spent: null, average: 0, coverage: 1,
    budgetText: /USD 5,000,000 \(2\/4 records\)/,
  },
  {
    name: 'homogeneous portfolios',
    projects: [project('one', '10', '5', 'GBP units'), project('two', '30', '3', 'GBP units')],
    total: 40, spent: 8, average: 30, coverage: 2,
    budgetText: /GBP 40 \(2\/2 records\)/,
  },
  {
    name: 'legacy currency-only scales remain unknown',
    projects: [project('legacy', '10', '5', 'USD'), project('known', '2', '1', 'USD million')],
    total: null, spent: null, average: 50, coverage: 2,
    budgetText: /USD 2,000,000 \(1\/2 records\)/,
  },
  {
    name: 'empty portfolio',
    projects: [],
    total: null, spent: null, average: null, coverage: 0,
    budgetText: /Not recorded/,
  },
];

for (const scenario of cases) {
  test(`Ask PM snapshot and narrative: ${scenario.name}`, async () => {
    const before = JSON.stringify(scenario.projects);
    const calls: string[] = [];
    const fake = {
      getProjects: async (tenant: string) => { calls.push(tenant); return scenario.projects; },
      getInterventions: async (_status: string, tenant: string) => { calls.push(tenant); return []; },
    } as unknown as typeof storage;
    const deps = {
      storage: fake,
      currencySymbol: async (tenant: string) => { calls.push(tenant); return '¥'; },
    };
    const tools = buildAgentTools('tenant-budget', {}, deps);
    const snapshot = await tools.fetchPortfolioSnapshot.execute!(
      { limit: 1, statusFilter: 'blocked' }, { toolCallId: 'budget', messages: [] },
    ) as {
      portfolioBudget: number | null; portfolioSpent: number | null;
      portfolioUtilizationPct: number | null; budgetSummary: ReturnType<typeof aggregateProjectBudgets>;
      utilizationSummary: string;
    };
    assert.equal(snapshot.portfolioBudget, scenario.total);
    assert.equal(snapshot.portfolioSpent, scenario.spent);
    assert.equal(snapshot.budgetSummary.averageProjectUtilizationPct, scenario.average);
    assert.equal(snapshot.budgetSummary.utilizationProjectCount, scenario.coverage);
    assert.equal(snapshot.budgetSummary.totalRecords, scenario.projects.length);
    if (scenario.total === null) assert.equal(snapshot.portfolioUtilizationPct, null);
    if (scenario.name === 'homogeneous portfolios') assert.equal(snapshot.portfolioUtilizationPct, 20);
    const narrative = await buildPortfolioContextString('tenant-budget', {}, deps);
    assert.match(narrative, scenario.budgetText);
    assert.ok(narrative.includes(snapshot.utilizationSummary));
    assert.match(narrative, /normalized base units, not millions/);
    assert.match(narrative, /unweighted, not portfolio consumption/);
    assert.ok(calls.every(tenant => tenant === 'tenant-budget'));
    assert.equal(JSON.stringify(scenario.projects), before, 'saved budgets must not change');
  });
}