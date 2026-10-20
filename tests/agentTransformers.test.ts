// VRO/PMO metric computation regression tests for client/src/lib/agentDataTransformers.ts.
//
// The transformer module turns the raw `/api/agent-dashboard-data` payload
// into the per-card props the dashboard renders. The same input data is
// rendered TWICE — once in VRO ("AI agent" mode, optimistic multipliers) and
// once in PMO ("traditional" mode, slower / more pessimistic). The
// VRO-vs-PMO diff is the entire selling point of the dashboard, so any
// regression that collapses them (or flips the sign) ruins the demo.
//
// These tests lock in the structural invariants:
//   1. Multipliers differ between modes in the right direction.
//   2. Cost forecasts and savings change between modes for the same input.
//   3. Risk metric scoring stays in [0, 100] and obeys the VRO > PMO ordering.
//   4. Company aggregates don't double-count divisions.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  getMultipliers,
  getCostCategoriesFromDivisions,
  getSavingsOpportunitiesFromProjects,
  getRiskMetricsFromDivisions,
  getInitiativesFromDivisions,
  getAdoptionMetricsFromDivisions,
  getCompanyMetrics,
  getEnterpriseOkrs,
  type AgentDashboardData,
} from '../client/src/lib/agentDataTransformers.ts';

function makeData(overrides: Partial<AgentDashboardData> = {}): AgentDashboardData {
  return {
    divisions: [
      {
        id: 'd1', name: 'North', profit2024: 200, color: '#000', ceo: 'Alice',
        kpis: [{ id: 'k1', name: 'NPS', value: 60 }] as any,
        okrs: [],
        risks: [
          { type: 'ops', level: 'high', description: '', mitigation: '' },
          { type: 'mkt', level: 'medium', description: '', mitigation: '' },
        ],
        projectCount: 2,
      },
      {
        id: 'd2', name: 'South', profit2024: 120, color: '#111', ceo: 'Bob',
        kpis: [], okrs: [],
        risks: [{ type: 'reg', level: 'low', description: '', mitigation: '' }],
        projectCount: 1,
      },
    ],
    projects: [
      {
        id: 'p1', name: 'Alpha', status: 'green', priority: 'high',
        description: 'Strategic transformation initiative description text',
        division: 'North',
        budget: { spent: 30, total: 50 },
        expectedROI: '20%', progress: 60,
      },
      {
        id: 'p2', name: 'Beta', status: 'amber', priority: 'medium',
        description: 'Operational efficiency program', division: 'North',
        budget: { spent: 8, total: 20 },
        expectedROI: '12%', progress: 40,
      },
      {
        id: 'p3', name: 'Gamma', status: 'red', priority: 'low',
        description: 'Compliance project', division: 'South',
        budget: { spent: 4, total: 10 },
        expectedROI: '8%', progress: 20,
      },
    ],
    milestones: [],
    risks: [
      { id: 'r1', severity: 'high', title: '', description: '', mitigation: '' } as any,
      { id: 'r2', severity: 'critical', title: '', description: '', mitigation: '' } as any,
      { id: 'r3', severity: 'medium', title: '', description: '', mitigation: '' } as any,
    ],
    financials: [],
    companyOverview: {
      companyName: 'Acme', employees: 5000, ceo: 'Alice', cfo: 'Carl', cro: 'Rita',
      adjustedOperatingProfit: 300, assetsUnderManagement: 1000,
    },
    projectMetrics: [],
    okrs: [],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1. getMultipliers — direction invariants between VRO and PMO
// ---------------------------------------------------------------------------

test('getMultipliers: VRO is more efficient than PMO on cost forecasts', () => {
  const vro = getMultipliers('VRO');
  const pmo = getMultipliers('PMO');
  // VRO multiplier <1 = lower forecast = AI saves money. PMO >1 = overspend.
  assert.ok(vro.forecastEfficiency < 1, `VRO forecastEfficiency must <1, got ${vro.forecastEfficiency}`);
  assert.ok(pmo.forecastEfficiency >= 1, `PMO forecastEfficiency must >=1, got ${pmo.forecastEfficiency}`);
  assert.ok(vro.forecastEfficiency < pmo.forecastEfficiency, 'VRO forecast must beat PMO');
});

test('getMultipliers: VRO produces higher savings than PMO', () => {
  const vro = getMultipliers('VRO');
  const pmo = getMultipliers('PMO');
  assert.ok(vro.savingsRate > pmo.savingsRate, 'VRO savingsRate must beat PMO');
  assert.ok(vro.confidenceBoost >= pmo.confidenceBoost);
  assert.ok(vro.completionBoost >= pmo.completionBoost);
  assert.ok(vro.adoptionBoost >= pmo.adoptionBoost);
});

// ---------------------------------------------------------------------------
// 2. Cost-category mapper produces *different* numbers for VRO vs PMO.
//    If a refactor accidentally collapses them, the dashboard's whole point
//    (showing AI improvement) is gone.
// ---------------------------------------------------------------------------

test('getCostCategoriesFromDivisions: neither mode invents forecasts or savings', () => {
  const data = makeData();
  const vro = getCostCategoriesFromDivisions('VRO', data);
  const pmo = getCostCategoriesFromDivisions('PMO', data);
  assert.equal(vro.length, pmo.length);
  for (let i = 0; i < vro.length; i++) {
    assert.equal(vro[i].forecast, null);
    assert.equal(pmo[i].forecast, null);
    assert.equal(vro[i].savings, null);
    assert.equal(pmo[i].savings, null);
  }
});

test('getCostCategoriesFromDivisions: modes report the same recorded financial evidence', () => {
  const data = makeData();
  const [vroFirst] = getCostCategoriesFromDivisions('VRO', data);
  const [pmoFirst] = getCostCategoriesFromDivisions('PMO', data);
  assert.equal(vroFirst.aiInsight, pmoFirst.aiInsight);
  assert.match(vroFirst.aiInsight, /Forecast and savings figures are synthetic planning scenarios/);
  assert.match(vroFirst.aiInsight, /excluded or incomplete/);
});

// ---------------------------------------------------------------------------
// 3. Savings opportunities — VRO confidence is boosted, PMO is muted.
// ---------------------------------------------------------------------------

test('getSavingsOpportunitiesFromProjects: VRO confidence >= PMO for same input', () => {
  const data = makeData();
  const vro = getSavingsOpportunitiesFromProjects('VRO', data);
  const pmo = getSavingsOpportunitiesFromProjects('PMO', data);
  assert.equal(vro.length, pmo.length);
  for (let i = 0; i < vro.length; i++) {
    assert.ok(
      vro[i].confidence >= pmo[i].confidence,
      `project ${vro[i].area}: VRO confidence ${vro[i].confidence} should >= PMO ${pmo[i].confidence}`,
    );
  }
});

test('getSavingsOpportunitiesFromProjects: confidence is bounded to [0,100]', () => {
  const data = makeData();
  for (const opp of getSavingsOpportunitiesFromProjects('VRO', data)) {
    assert.ok(opp.confidence >= 0 && opp.confidence <= 100, `confidence out of range: ${opp.confidence}`);
  }
});

test('getSavingsOpportunitiesFromProjects: PMO always reports "pending" status', () => {
  const data = makeData();
  for (const opp of getSavingsOpportunitiesFromProjects('PMO', data)) {
    assert.equal(opp.status, 'pending');
  }
});

// ---------------------------------------------------------------------------
// 4. Risk metrics — totals must reconcile, scores must stay in [0,100]
// ---------------------------------------------------------------------------

test('getRiskMetricsFromDivisions: high+medium+low === total', () => {
  const data = makeData();
  for (const mode of ['VRO', 'PMO'] as const) {
    const m = getRiskMetricsFromDivisions(mode, data);
    assert.equal(m.high + m.medium + m.low, m.total, `${mode}: severity buckets must sum to total`);
  }
});

test('getRiskMetricsFromDivisions: unassessed divisions are not counted as low-risk findings', () => {
  const data = makeData();
  const baseline = getRiskMetricsFromDivisions('VRO', data);
  data.divisions[0].risks.push({
    type: 'Division risk assessment disclosure',
    level: 'not-assessed',
    description: 'No division-specific assessment was located.',
    mitigation: 'Request an owner review.',
  });

  const metrics = getRiskMetricsFromDivisions('VRO', data);
  assert.equal(metrics.total, baseline.total);
  assert.equal(metrics.low, baseline.low);
  assert.equal(metrics.unassessed, 1);
});

test('getRiskMetricsFromDivisions: complianceScore stays in [0,100]', () => {
  const data = makeData();
  for (const mode of ['VRO', 'PMO'] as const) {
    const m = getRiskMetricsFromDivisions(mode, data);
    assert.ok(m.complianceScore >= 0 && m.complianceScore <= 100,
      `${mode}: complianceScore ${m.complianceScore} out of [0,100]`);
  }
});

test('getRiskMetricsFromDivisions: VRO compliance > PMO compliance for same risks', () => {
  const data = makeData();
  const vro = getRiskMetricsFromDivisions('VRO', data);
  const pmo = getRiskMetricsFromDivisions('PMO', data);
  assert.ok(vro.complianceScore > pmo.complianceScore,
    `VRO compliance ${vro.complianceScore} should beat PMO ${pmo.complianceScore}`);
  assert.equal(vro.trend, 'improving');
  assert.equal(pmo.trend, 'stable');
});

// ---------------------------------------------------------------------------
// 5. Initiatives — empty input must NOT crash the page
// ---------------------------------------------------------------------------

test('getInitiativesFromDivisions: empty divisions/projects → empty array', () => {
  const data = makeData({ divisions: [], projects: [] });
  for (const mode of ['VRO', 'PMO'] as const) {
    assert.deepEqual(getInitiativesFromDivisions(mode, data), []);
  }
});

// ---------------------------------------------------------------------------
// 6. Company metrics — no double-counting, identity properties
// ---------------------------------------------------------------------------

test('getCompanyMetrics: totalProfit is the sum of division profits', () => {
  const data = makeData();
  const metrics = getCompanyMetrics(data);
  assert.equal(metrics.totalProfit, 200 + 120);
  assert.equal(metrics.divisions, 2);
  assert.equal(metrics.totalEmployees, 5000);
  assert.equal(metrics.aum, 1000);
  assert.equal(metrics.ceo, 'Alice');
  assert.equal(metrics.cfo, 'Carl');
  assert.equal(metrics.cro, 'Rita');
});

// ---------------------------------------------------------------------------
// getAdoptionMetricsFromDivisions: parent-segment filter + employee rollup.
// Regression guard for the May-2026 fix: previously every division (parent +
// child) was rendered as a flat sibling row, double-counting headcount.
// ---------------------------------------------------------------------------

test('getAdoptionMetricsFromDivisions: only level=segment rows are returned when present', () => {
  const data = makeData({
    divisions: [
      { id: 's1', name: 'HWC', level: 'segment', parentId: null, profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 's2', name: 'R&B', level: 'segment', parentId: null, profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'd1', name: 'Talent & Rewards', level: 'division', parentId: 's1', profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'd2', name: 'Health & Benefits', level: 'division', parentId: 's1', profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'd3', name: 'Reinsurance', level: 'division', parentId: 's2', profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
    ],
    companyOverview: { companyName: 'WTW', employees: 48900, ceo: '', cfo: '', cro: '', adjustedOperatingProfit: 0, assetsUnderManagement: 0 },
  });
  const rows = getAdoptionMetricsFromDivisions('VRO', data);
  assert.equal(rows.length, 2, 'parents only — no child divisions');
  assert.deepEqual(rows.map(r => r.division).sort(), ['HWC', 'R&B']);
});

test('getAdoptionMetricsFromDivisions: employees roll up by child count and sum to total', () => {
  const data = makeData({
    divisions: [
      { id: 's1', name: 'HWC', level: 'segment', parentId: null, profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 's2', name: 'R&B', level: 'segment', parentId: null, profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'd1', name: 'A', level: 'division', parentId: 's1', profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'd2', name: 'B', level: 'division', parentId: 's1', profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'd3', name: 'C', level: 'division', parentId: 's1', profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'd4', name: 'D', level: 'division', parentId: 's2', profit2024: 0, color: '#000', ceo: '', kpis: [], okrs: [], risks: [], projectCount: 0 },
    ],
    companyOverview: { companyName: 'WTW', employees: 48900, ceo: '', cfo: '', cro: '', adjustedOperatingProfit: 0, assetsUnderManagement: 0 },
  });
  const rows = getAdoptionMetricsFromDivisions('VRO', data);
  const total = rows.reduce((sum, r) => sum + r.users, 0);
  assert.ok(Math.abs(total - 48900) <= rows.length, `employees should sum to ~total, got ${total}`);
  const hwc = rows.find(r => r.division === 'HWC')!;
  const rb = rows.find(r => r.division === 'R&B')!;
  assert.ok(hwc.users > rb.users, 'HWC has 3 children, R&B has 1 — HWC should have more employees');
});

test('getAdoptionMetricsFromDivisions: falls back to all divisions when no segment-level rows exist', () => {
  const data = makeData(); // 2 divisions, neither has level set
  const rows = getAdoptionMetricsFromDivisions('VRO', data);
  assert.equal(rows.length, 2, 'fallback to all divisions for legacy configs');
});

test('getAdoptionMetricsFromDivisions: aiInsight is empty (no fake template)', () => {
  const data = makeData();
  const rows = getAdoptionMetricsFromDivisions('VRO', data);
  for (const r of rows) {
    assert.equal(r.aiInsight, '', 'aiInsight must be empty until real telemetry exists');
  }
});

test('getCompanyMetrics: handles divisions with null profit2024', () => {
  const data = makeData({
    divisions: [
      { id: 'a', name: 'A', profit2024: null as any, color: '#000', ceo: 'X',
        kpis: [], okrs: [], risks: [], projectCount: 0 },
      { id: 'b', name: 'B', profit2024: 100, color: '#000', ceo: 'Y',
        kpis: [], okrs: [], risks: [], projectCount: 0 },
    ],
  });
  const metrics = getCompanyMetrics(data);
  assert.equal(metrics.totalProfit, 100, 'null profit2024 must be treated as 0');
});

// ---------------------------------------------------------------------------
// getEnterpriseOkrs — QBR theme mapping (Task: show deck themes on OKR cards)
// ---------------------------------------------------------------------------

test('getEnterpriseOkrs: QBR theme owners map to theme + isNorthStar', () => {
  const data = makeData({
    okrs: [
      { id: 'o1', name: 'Win markets', description: 'critical', owner: 'Commercial & Individual', keyResults: [] },
      { id: 'o2', name: 'Operating model', description: 'critical', owner: 'North Star', keyResults: [] },
    ],
  });
  const okrs = getEnterpriseOkrs('VRO', data);
  assert.equal(okrs[0].theme, 'Commercial & Individual');
  assert.equal(okrs[0].isNorthStar, false);
  assert.equal(okrs[1].theme, 'North Star');
  assert.equal(okrs[1].isNorthStar, true);
});

test('getEnterpriseOkrs: non-QBR owners (person names / missing) yield null theme', () => {
  const data = makeData({
    okrs: [
      { id: 'o1', name: 'X', description: '', owner: 'Jane Smith', keyResults: [] },
      { id: 'o2', name: 'Y', description: '', keyResults: [] },
      { id: 'o3', name: 'Z', description: '', owner: 'IT Strategy QBR', keyResults: [] },
    ],
  });
  const okrs = getEnterpriseOkrs('VRO', data);
  for (const o of okrs) {
    assert.equal(o.theme, null);
    assert.equal(o.isNorthStar, false);
  }
});

test('getEnterpriseOkrs: measured progress is authoritative and never receives VRO simulation boosts', () => {
  const data = makeData({
    okrs: [{
      id: 'allianz-fy26',
      name: 'Grow resilient portfolios',
      description: 'Annual-report-linked objective',
      usesMeasuredResults: true,
      fiscalYear: 'FY2026',
      keyResults: [
        { id: 'reported', name: 'Reported result', currentValue: 25, targetValue: 100, unit: 'EUR bn', status: 'on-track', progress: 37, lastMeasuredDate: '2026-03-31' },
        { id: 'actual-only', name: 'Supporting actual', currentValue: 18, targetValue: null, unit: 'EUR bn', status: 'on-track', progress: 82, lastMeasuredDate: '2026-03-31' },
        { id: 'future-target', name: 'FY2026 target', currentValue: null, targetValue: 50, unit: 'EUR bn', status: 'at-risk', progress: 0, lastMeasuredDate: null },
      ],
    }],
  });

  const [okr] = getEnterpriseOkrs('VRO', data);
  assert.equal(okr.keyResults[0].progress, 37, 'stored attainment must beat the 25% actual/target ratio and VRO boost');
  assert.equal(okr.overallProgress, 37, 'only KRs with an actual and positive target contribute to overall progress');
  assert.equal(okr.hasMeasuredProgress, true);
  assert.equal(okr.fiscalYear, 'FY2026');
  assert.equal(okr.keyResults[1].currentValue, 18);
  assert.equal(okr.keyResults[1].targetValue, null);
  assert.equal(okr.keyResults[1].hasMeasuredProgress, false);
  assert.equal(okr.keyResults[2].currentValue, null, 'a target-only goal must retain a null actual');
  assert.equal(okr.keyResults[2].progress, 0);
  assert.equal(okr.keyResults[2].hasMeasuredProgress, false);
});

test('getEnterpriseOkrs: target-only measured OKRs have no fabricated objective progress or status', () => {
  const data = makeData({
    okrs: [{
      id: 'future-only',
      name: 'Future-year target',
      description: '',
      usesMeasuredResults: true,
      fiscalYear: 'FY2026',
      keyResults: [
        { id: 'target', name: 'Target', currentValue: null, targetValue: 50, unit: 'EUR bn', status: 'at-risk', progress: 0, lastMeasuredDate: null },
      ],
    }],
  });

  const [okr] = getEnterpriseOkrs('VRO', data);
  assert.equal(okr.overallProgress, 0);
  assert.equal(okr.hasMeasuredProgress, false);
  assert.equal(okr.status, null);
  assert.equal(okr.keyResults[0].currentValue, null);
  assert.equal(okr.keyResults[0].hasMeasuredProgress, false);
  assert.equal(okr.fiscalYear, 'FY2026');
});
