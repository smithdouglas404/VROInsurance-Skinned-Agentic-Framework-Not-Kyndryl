import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const storageSource = readFileSync(path.resolve(here, '../server/storage.ts'), 'utf8');
const routesSource = readFileSync(path.resolve(here, '../server/routes.ts'), 'utf8');

function methodBody(source: string, signature: string, nextSignature: string): string {
  const start = source.indexOf(signature);
  const end = source.indexOf(nextSignature, start + signature.length);
  assert.notEqual(start, -1, `missing ${signature}`);
  assert.notEqual(end, -1, `missing boundary ${nextSignature}`);
  return source.slice(start, end);
}

test('project child storage reads select by both project and optional request config', () => {
  const methods = [
    ['async getFeatures(', 'async createFeature(', 'features'],
    ['async getStoriesByProject(', 'async createStory(', 'stories'],
    ['async getTasksByProject(', 'async createTask(', 'tasks'],
    ['async getResources(', 'async createResource(', 'resources'],
    ['async getMilestones(', 'async createMilestone(', 'milestones'],
    ['async getRisks(', 'async createRisk(', 'risks'],
  ] as const;

  for (const [signature, nextSignature, table] of methods) {
    const body = methodBody(storageSource, signature, nextSignature);
    assert.match(body, /configId\?: string/, `${signature} must preserve legacy callers`);
    assert.match(body, /configId \?\? await getActiveConfigId\(\)/, `${signature} must only use active config as its default`);
    assert.match(body, new RegExp(`eq\\(${table}\\.projectId, projectId\\)`));
    assert.match(body, new RegExp(`eq\\(${table}\\.configId, cfgId\\)`));
  }
});

test('audited project child routes resolve and pass the request config', () => {
  for (const resource of ['features', 'stories', 'tasks', 'resources', 'milestones', 'risks']) {
    const route = methodBody(
      routesSource,
      `app.get("/api/projects/:id/${resource}"`,
      resource === 'risks'
        ? '// All projects with counts and full related data'
        : `// ${resource === 'features' ? 'Stories' : resource === 'stories' ? 'Tasks' : resource === 'tasks' ? 'Resources' : resource === 'resources' ? 'Milestones' : 'Risks'} endpoints`,
    );
    assert.match(route, /getRequestConfigId\(req\)/);
    assert.match(route, /req\.params\.id, cfgId/);
  }
});

test('enriched hierarchy and enterprise risk routes pass request config to every audited getter', () => {
  const enriched = methodBody(
    routesSource,
    'app.get("/api/projects/enriched"',
    'app.get("/api/projects/by-division/:divisionId"',
  );
  for (const call of [
    'getPortfolios(cfgId)',
    'getValueStreams(undefined, cfgId)',
    'getArts(undefined, cfgId)',
    'getTeams(undefined, cfgId)',
    'getProgramIncrements(undefined, cfgId)',
  ]) {
    assert.ok(enriched.includes(`storage.${call}`), `enriched route must call storage.${call}`);
  }

  const riskRoutes = methodBody(
    routesSource,
    'app.get("/api/enterprise-risks/categories"',
    '// MCP SYNC JOBS API',
  );
  assert.equal((riskRoutes.match(/getRequestConfigId\(req\)/g) ?? []).length, 3);
  assert.ok(riskRoutes.includes('getEnterpriseRiskCategories(cfgId)'));
  assert.ok(riskRoutes.includes('getEnterpriseRisks(categoryId, cfgId)'));
  assert.ok(riskRoutes.includes('getFullEnterpriseRiskProfile(cfgId)'));
});