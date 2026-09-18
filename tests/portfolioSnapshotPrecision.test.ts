import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAgentTools } from '../server/agentTools';
import { storage } from '../server/storage';
import type { Project } from '../shared/schema';

test('portfolio totals omit floating-point noise and preserve small fractional units', async (t) => {
  const configId = 'snapshot-precision-test';
  t.mock.method(storage, 'getProjects', async (requestedId: string) => {
    assert.equal(requestedId, configId);
    return [
      { id: 'a', budgetTotal: '0.1', budgetSpent: '0.00000001', budgetUnit: 'USD units', status: 'active' },
      { id: 'b', budgetTotal: '0.2', budgetSpent: '0.00000002', budgetUnit: 'USD units', status: 'at-risk' },
    ] as Project[];
  });
  const tool = buildAgentTools(configId, {}, { currencySymbol: async () => '$' }).fetchPortfolioSnapshot;
  const result = await tool.execute!(
    { limit: 1, statusFilter: 'all' },
    { toolCallId: 'precision-test', messages: [] },
  ) as { portfolioBudget: number; portfolioSpent: number; totalProjects: number; projects: unknown[] };
  assert.equal(result.portfolioBudget, 0.3);
  assert.equal(result.portfolioSpent, 0.00000003);
  assert.equal(result.totalProjects, 2);
  assert.equal(result.projects.length, 1, 'totals must not be limited to displayed projects');
});