import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mapTenantProjectDependency } from '../server/tenantProjectReferences.ts';

test('maps both project dependency endpoints to tenant-scoped database IDs', () => {
  const projectIdMap = {
    'pgim-program': 'tenant-a-pgim-program',
    'pgim-sustainable-real-estate-investment-program': 'tenant-a-real-estate-program',
  };

  assert.deepEqual(
    mapTenantProjectDependency(
      projectIdMap,
      'pgim-program',
      'pgim-sustainable-real-estate-investment-program',
    ),
    {
      projectId: 'tenant-a-pgim-program',
      targetProjectId: 'tenant-a-real-estate-program',
    },
  );
});

test('skips dependencies when either endpoint is not owned by the tenant', () => {
  const projectIdMap = { 'pgim-program': 'tenant-a-pgim-program' };

  assert.equal(
    mapTenantProjectDependency(projectIdMap, 'missing-source', 'pgim-program'),
    null,
  );
  assert.equal(
    mapTenantProjectDependency(projectIdMap, 'pgim-program', 'foreign-project'),
    null,
  );
});