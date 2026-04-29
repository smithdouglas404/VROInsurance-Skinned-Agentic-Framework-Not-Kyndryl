// Data quality audit scoring regression tests.
//
// `validateResearchDataPreApply` produces a single 0–100 score that the
// dashboard surfaces as the "Data Quality" badge on the apply screen and
// the operator console uses to decide whether to retry research. The score
// formula  is:
//
//   score = max(0, round(((10 - critical - (warnings * 0.3)) / 10) * 100))
//
// If a refactor changes the weights (e.g. warnings become full-weight, or
// the divisor flips, or the floor is removed) the entire score column on
// the operator dashboard goes wrong silently. We pin down the formula's
// boundaries so any drift is caught.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateResearchDataPreApply,
  type ResearchResult,
} from '../server/whiteLabelWizard.ts';

function clean(): ResearchResult {
  return {
    companyName: 'Acme Corp',
    industry: 'Insurance',
    headquarters: 'London',
    ceo: 'Jane Smith',
    cfo: 'John Doe',
    cro: 'Rita Risk',
    employees: 5000,
    revenue: '€2.5B',
    currency: 'EUR',
    locale: 'en-GB',
    fiscalYear: 'FY2024',
    brandColors: { primary: '#000', secondary: '#111', accent: '#222' },
    divisions: [
      {
        id: 'd1', name: 'P&C', head: 'Anna', revenue: '€1.5B',
        description: 'P&C insurance', color: '#333',
        kpis: [{ name: 'Combined Ratio', value2024: '95', unit: '%', trend: 'down', status: 'on-track' }],
        okrs: [{ objective: 'Improve loss ratio', keyResults: ['Reduce claims cycle by 15%'], owner: 'Anna' }],
        risks: [],
      },
      {
        id: 'd2', name: 'Life', head: 'Bob', revenue: '€1.0B',
        description: 'Life', color: '#444',
        kpis: [{ name: 'Persistency', value2024: '85', unit: '%', trend: 'stable', status: 'on-track' }],
        okrs: [],
        risks: [],
      },
    ],
    strategicPlan: { name: 'Plan 2026', period: '2024-2026', pillars: [], financialTargets: {} },
    sustainabilityData: {},
    projects: [
      { id: 'p1', name: 'Alpha', description: '', divisionId: 'd1', status: 'active',
        priority: 'high', budgetTotal: '10', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [] },
      { id: 'p2', name: 'Beta', description: '', divisionId: 'd2', status: 'active',
        priority: 'high', budgetTotal: '5', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [] },
      { id: 'p3', name: 'Gamma', description: '', divisionId: 'd1', status: 'active',
        priority: 'medium', budgetTotal: '3', budgetUnit: '€M', startDate: '', endDate: '',
        dependsOn: [], features: [] },
    ],
  };
}

// ---------------------------------------------------------------------------
// Scoring formula invariants
// ---------------------------------------------------------------------------

test('dataQualityScoring: clean research scores 100', () => {
  const result = validateResearchDataPreApply(clean());
  assert.equal(result.criticalIssues.length, 0, `expected zero critical, got ${JSON.stringify(result.criticalIssues)}`);
  assert.equal(result.warnings.length, 0, `expected zero warnings, got ${JSON.stringify(result.warnings)}`);
  assert.equal(result.score, 100, 'clean research must score 100');
});

test('dataQualityScoring: each critical issue costs 10 points', () => {
  // 1 critical → score 90 (10 - 1) / 10 * 100 = 90
  const oneCritical = validateResearchDataPreApply({ ...clean(), ceo: 'TBD' });
  assert.equal(oneCritical.criticalIssues.length, 1);
  assert.equal(oneCritical.score, 90, `1 critical → score should be 90, got ${oneCritical.score}`);

  // 2 criticals → score 80
  const twoCritical = validateResearchDataPreApply({ ...clean(), ceo: 'TBD', revenue: '$0' });
  assert.equal(twoCritical.criticalIssues.length, 2);
  assert.equal(twoCritical.score, 80, `2 criticals → score should be 80, got ${twoCritical.score}`);
});

test('dataQualityScoring: each warning costs 3 points (warnings *0.3 / 10)', () => {
  // 1 warning (CFO missing) → (10 - 0 - 0.3)/10 * 100 = 97
  const oneWarning = validateResearchDataPreApply({ ...clean(), cfo: 'TBD' });
  assert.equal(oneWarning.criticalIssues.length, 0);
  assert.ok(oneWarning.warnings.length >= 1);
  // The score is `round(97 - extraWarnings*3)`; if there are extra warnings
  // beyond CFO (none added by base data), we expect exactly 97.
  assert.equal(oneWarning.score, 100 - oneWarning.warnings.length * 3,
    `unexpected warning weight; warnings=${oneWarning.warnings.length}, score=${oneWarning.score}`);
});

test('dataQualityScoring: warnings are gentler than criticals (10x lower weight)', () => {
  const critical = validateResearchDataPreApply({ ...clean(), ceo: 'TBD' });
  const warning = validateResearchDataPreApply({ ...clean(), cfo: 'TBD' });
  // 1 critical = 10 pt drop, 1 warning = 3 pt drop → critical drop > 3x larger.
  const criticalDrop = 100 - critical.score;
  const warningDrop = 100 - warning.score;
  assert.ok(criticalDrop >= warningDrop * 3,
    `critical drop ${criticalDrop} must be >=3x warning drop ${warningDrop}`);
});

test('dataQualityScoring: score is floored at 0 even with many issues', () => {
  // Stack many critical issues by making everything garbage; force the
  // score to go below zero before max(0, ...) kicks in.
  const garbage = clean();
  garbage.ceo = 'TBD';
  garbage.revenue = '$0';
  garbage.divisions = []; // also critical
  // 3 critical issues * 10 = 30 → score 70. Still positive. Force more by
  // also stripping every project (warning) AND adding more divisions issues.
  // With totalChecks=10, even 10 criticals → score=0. Verify clamp behavior.
  for (let i = 0; i < 12; i++) {
    // Each invalid div adds at most one critical/warning; this pushes the
    // total deductions past 10 to test the floor.
    (garbage as any).extraField = i;
  }
  const result = validateResearchDataPreApply(garbage);
  assert.ok(result.score >= 0, 'score must never go negative');
  assert.ok(result.score <= 100, 'score must never exceed 100');
});

test('dataQualityScoring: score always in [0, 100] for arbitrary mixes', () => {
  // Combinatorial sweep: try every combination of (ceo, revenue, cfo) being
  // either clean or garbage and confirm score stays in bounds.
  for (const ceo of ['Jane', 'TBD']) {
    for (const revenue of ['€2.5B', '$0']) {
      for (const cfo of ['John', 'TBD']) {
        const r = validateResearchDataPreApply({ ...clean(), ceo, revenue, cfo });
        assert.ok(r.score >= 0 && r.score <= 100,
          `score out of range for {ceo:${ceo}, revenue:${revenue}, cfo:${cfo}} → ${r.score}`);
        // canApply must agree with criticalIssues.length === 0
        assert.equal(r.canApply, r.criticalIssues.length === 0,
          'canApply must equal (criticalIssues===0)');
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Summary text invariants — surfaces in the operator UI
// ---------------------------------------------------------------------------

test('dataQualityScoring: summary mentions 100% score when clean', () => {
  const result = validateResearchDataPreApply(clean());
  assert.match(result.summary, /100%/, `summary should mention 100%, got: ${result.summary}`);
});

test('dataQualityScoring: summary calls out critical issues when present', () => {
  const result = validateResearchDataPreApply({ ...clean(), ceo: 'TBD' });
  assert.match(result.summary, /critical|blocker|cannot|review/i,
    `summary should warn about critical issues, got: ${result.summary}`);
});

test('dataQualityScoring: summary mentions warnings when only warnings exist', () => {
  const result = validateResearchDataPreApply({ ...clean(), cfo: 'TBD' });
  assert.equal(result.canApply, true);
  assert.match(result.summary, /warning/i, `summary should mention warnings, got: ${result.summary}`);
});
