import { test } from 'node:test';
import assert from 'node:assert/strict';

import { researchCompanyNamesMatch } from '../server/researchCompanyIdentity.ts';

test('matches a company name with or without its legal suffix', () => {
  assert.equal(
    researchCompanyNamesMatch('Prudential Financial', 'Prudential Financial, Inc.'),
    true,
  );
});

test('does not collapse distinct company names while removing legal suffixes', () => {
  assert.equal(
    researchCompanyNamesMatch('Prudential Financial', 'Prudential plc'),
    false,
  );
  assert.equal(
    researchCompanyNamesMatch('Prudential', 'Prudential Financial, Inc.'),
    false,
  );
});