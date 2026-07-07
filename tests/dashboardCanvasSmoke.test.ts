//
// Smoke / render tests for the agent-first dashboard canvas.
//
// Why this exists
// ---------------
// `/dashboard/okr`, `/dashboard/risk` and `/dashboard/tmo` were rebuilt on top
// of a shared agent-first canvas:
//
//   <DashboardShell>
//     hero    -> <GenerativeWidget … hero />
//     actions -> mode toggle (btn-realtime / btn-snapshot)
//     titleSlot -> live + mode badges
//     children -> headline <AgentCommentary> + KPI strip + widgets
//     sidecar -> <PendingInterventionsSidecar />
//
// All three pages share the same primitives (`DashboardShell`,
// `GenerativeWidget`, `AgentCommentary`, `PendingInterventionsSidecar`), so a
// well-meaning refactor to one of those primitives can silently delete a slot
// from every dashboard at once. We have already had near-misses where the
// `hero` slot was removed in a refactor and nobody noticed until QA.
//
// These tests render each dashboard with a pre-seeded query cache (so the
// loading skeleton is bypassed) and assert that the slots that the
// agent-first canvas is supposed to wire up are all present in the rendered
// markup. We use `react-dom/server.renderToStaticMarkup` so the assertion
// runs without a browser, jsdom event loop, or network calls — `useEffect`
// never fires, which means none of the heavy descendants (intervention
// fetcher, action items, AI recommendations, etc.) try to talk to the
// network during the smoke test.

// jsdom must be installed before any client module that touches `localStorage`
// at import time is loaded. We set up a minimal DOM up front.
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});

// Expose the jsdom globals before importing React or any client module.
const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.navigator = dom.window.navigator;
g.localStorage = dom.window.localStorage;
g.sessionStorage = dom.window.sessionStorage;
g.HTMLElement = dom.window.HTMLElement;
g.HTMLAnchorElement = dom.window.HTMLAnchorElement;
g.Node = dom.window.Node;
g.Element = dom.window.Element;
// wouter probes the global `location` (and `history`) through
// `useSyncExternalStore` — without these it throws on first render.
g.location = dom.window.location;
g.history = dom.window.history;
// Some libraries probe for matchMedia and ResizeObserver at module-eval time;
// jsdom does not implement them.
(dom.window as unknown as { matchMedia?: unknown }).matchMedia ??= () => ({
  matches: false,
  media: '',
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
});
class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(dom.window as unknown as { ResizeObserver?: unknown }).ResizeObserver ??= NoopResizeObserver;
g.ResizeObserver = (dom.window as unknown as { ResizeObserver: unknown }).ResizeObserver;
g.matchMedia = (dom.window as unknown as { matchMedia: unknown }).matchMedia;
// Fail loudly if anything tries to fetch during the smoke render — we don't
// want a network-shaped surprise in CI.
g.fetch = (() => {
  throw new Error('fetch() should not be called from renderToStaticMarkup');
}) as unknown;

import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { SimulationProvider } from '../client/src/contexts/SimulationContext';
import { SidebarProvider } from '../client/src/hooks/useSidebar';
import { CompanyConfigProvider } from '../client/src/lib/company-config-context';
import OKRDashboard from '../client/src/pages/dashboard-okr';
import RiskDashboard from '../client/src/pages/dashboard-risk';
import TMODashboard from '../client/src/pages/dashboard-tmo';
import type { AgentDashboardData } from '../client/src/lib/agentDataTransformers';

// ---------- Mock data shapes -------------------------------------------------

// Just enough fields to satisfy the transformers in
// `agentDataTransformers.ts`. The transformers tolerate empty arrays for
// risks / kpis / okrs / financials etc., so a one-division / one-project
// payload is the minimum viable fixture.
const mockAgentDashboardData: AgentDashboardData = {
  divisions: [
    {
      id: 'div-1',
      name: 'Division One',
      profit2024: 100_000_000,
      color: '#0ea5e9',
      ceo: 'Jane Doe',
      kpis: [],
      okrs: [
        {
          id: 'div-okr-1',
          objective: 'Grow profitable book',
          keyResults: [
            { id: 'kr-1', result: 'Combined ratio improvement', progress: 60, target: '95', unit: '%' },
          ],
        },
      ],
      risks: [],
      projectCount: 1,
    },
  ],
  projects: [
    {
      id: 'proj-1',
      name: 'Pricing modernisation',
      status: 'green',
      priority: 'high',
      description: 'Reprice the personal lines book',
      division: 'Division One',
      budget: { spent: 1_000_000, total: 2_000_000 },
      expectedROI: '$5M',
      progress: 50,
    },
  ],
  milestones: [
    {
      id: 'm-1',
      name: 'Phase 1 live',
      projectId: 'proj-1',
      status: 'on-track',
      targetDate: '2026-06-30',
      deliverables: ['Phase 1 rollout'],
    },
  ],
  risks: [
    {
      id: 'r-1',
      name: 'Model risk',
      projectId: 'proj-1',
      severity: 'medium',
      status: 'open',
      description: 'Model drift on new segments',
      mitigation: 'Quarterly recalibration',
    },
  ],
  financials: [
    {
      projectId: 'proj-1',
      totalBudget: 2_000_000,
      spent: 1_000_000,
      npv: 3_000_000,
      irr: 0.18,
      paybackMonths: 24,
    },
  ],
  companyOverview: {
    companyName: 'Demo Insurance Group',
    employees: 10_000,
    ceo: 'Jane Doe',
    cfo: 'John Smith',
    cro: 'Alex Chen',
    adjustedOperatingProfit: 500_000_000,
    assetsUnderManagement: 10_000_000_000,
  },
  projectMetrics: [],
  okrs: [
    {
      id: 'ent-okr-1',
      name: 'Become #1 in customer NPS',
      description: 'Top of the leaderboard by 2027',
      keyResults: [
        { id: 'ent-kr-1', name: 'NPS score', currentValue: 45, targetValue: 60, unit: 'pts', status: 'on-track' },
      ],
    },
  ],
};

const mockRiskData = {
  // Risk-register columns rendered by both the dashboard KPI strip and the
  // embedded `<RiskCenter />` widget. The latter walks `subRisks`,
  // `climateRiskCategories[].examples`, etc., so each leaf shape needs at
  // least an empty array to keep `.map` happy during render.
  categories: [
    {
      id: 'risk-cat-1',
      name: 'Operational risk',
      description: 'Operational disruptions',
      subRisks: [
        { id: 'sr-1', name: 'Cyber incident', severity: 'high', description: '', mitigation: '' },
        { id: 'sr-2', name: 'Process failure', severity: 'medium', description: '', mitigation: '' },
      ],
    },
    {
      id: 'risk-cat-2',
      name: 'Financial risk',
      description: 'Financial exposure',
      subRisks: [{ id: 'sr-3', name: 'Liquidity squeeze', severity: 'low', description: '', mitigation: '' }],
    },
  ],
  threeLinesOfDefence: [],
  emergingRisks: { keyEmergingRisks: [{ name: 'GenAI mis-use', description: '', likelihood: 'medium', impact: 'medium' }] },
  climateRiskCategories: [
    { type: 'Physical Risk', description: 'Severe-weather exposure', examples: ['Coastal flooding'] },
  ],
  aiAlerts: [],
  policyLibrary: [],
  climateOverview: { statement: '', metrics: [] },
};

const mockSegments = [{ id: 'div-1', name: 'Division One' }];

// PortfolioData has a deep, optional shape; `useAgentData` only reads
// pmoProjects/vroPrograms/riskIssues/buPortfolios and tolerates undefined.
const mockPortfolioData = {
  pmoProjects: [],
  vroPrograms: [],
  riskIssues: [],
  buPortfolios: [],
};

// ---------- Test harness -----------------------------------------------------

function freshClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, staleTime: Infinity },
    },
  });
  // Pre-seed every query the three dashboards consult so each `useQuery`
  // returns immediately with `data` and the loading branch is skipped.
  qc.setQueryData(['/api/agent-dashboard-data'], mockAgentDashboardData);
  qc.setQueryData(['/api/risk-data'], mockRiskData);
  qc.setQueryData(['/api/segments'], mockSegments);
  qc.setQueryData(['/api/portfolio-data'], mockPortfolioData);
  // Render as a white-label tenant (not the default demo). The
  // PendingInterventionsSidecar only mounts for non-default tenants, so the
  // CompanyConfigProvider needs an active config to keep that slot present.
  qc.setQueryData(['/api/white-label/active'], { id: 'wl-test', companyName: 'Test Tenant' });
  return qc;
}

function renderDashboard(Page: React.ComponentType): string {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: freshClient() },
      React.createElement(
        CompanyConfigProvider,
        null,
        React.createElement(
          SimulationProvider,
          null,
          React.createElement(SidebarProvider, null, React.createElement(Page)),
        ),
      ),
    ),
  );
}

// Helper: assert an HTML string contains an element with `data-testid="x"`.
// We match either single- or double-quoted attribute values to stay agnostic
// to react-dom's serialiser preferences.
function assertTestId(html: string, testId: string, ctx: string) {
  const re = new RegExp(`data-testid=["']${testId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`);
  assert.ok(
    re.test(html),
    `[${ctx}] expected rendered output to contain data-testid="${testId}"`,
  );
}

// ---------- Specs ------------------------------------------------------------

const SPECS = [
  {
    name: 'OKR',
    Page: OKRDashboard,
    shellTestId: 'dashboard-okr',
    heroTestId: 'generative-widget-okr-hero',
    sidecarTestId: 'pending-interventions-okr',
    headlineCommentaryTestId: 'agent-commentary-okr-headline',
  },
  {
    name: 'Risk',
    Page: RiskDashboard,
    shellTestId: 'dashboard-risk',
    heroTestId: 'generative-widget-risk-hero',
    sidecarTestId: 'pending-interventions-risk',
    headlineCommentaryTestId: 'agent-commentary-risk-headline',
  },
  {
    name: 'TMO',
    Page: TMODashboard,
    shellTestId: 'dashboard-tmo',
    heroTestId: 'generative-widget-tmo-hero',
    // TMO's right-hand pending-interventions panel was intentionally removed
    // ("Remove the right-hand panel with recommended actions from the TMO
    // dashboard"), so no sidecar is expected for this page.
    sidecarTestId: null,
    headlineCommentaryTestId: 'agent-commentary-tmo-headline',
  },
] as const;

for (const spec of SPECS) {
  test(`${spec.name} dashboard renders the agent-first canvas with all expected slots`, () => {
    const html = renderDashboard(spec.Page);

    // 1. The DashboardShell itself, with its title row.
    assertTestId(html, spec.shellTestId, spec.name);
    assertTestId(html, `${spec.shellTestId}-title`, spec.name);

    // 2. Title-row badges. Every dashboard puts at least the "Live" badge and
    // a "<dataMode> Mode" badge into the title slot. Asserting the literal
    // "Live" text inside the title block proves the slot was wired up and
    // populated rather than just rendered empty.
    assert.ok(
      html.includes('Live'),
      `[${spec.name}] expected title-row "Live" badge in rendered output`,
    );
    assert.ok(
      html.includes('VRO Mode'),
      `[${spec.name}] expected title-row "VRO Mode" badge in rendered output`,
    );

    // 3. Mode toggle (real-time / historical-trend) — driven by the actions
    // slot of DashboardShell.
    assertTestId(html, `${spec.shellTestId}-actions`, spec.name);
    assertTestId(html, 'btn-realtime', spec.name);
    assertTestId(html, 'btn-snapshot', spec.name);

    // 4. GenerativeWidget hero — the streaming executive summary slot.
    assertTestId(html, `${spec.shellTestId}-hero`, spec.name);
    assertTestId(html, spec.heroTestId, spec.name);

    // 5. PendingInterventionsSidecar (pages with sidecarTestId: null have
    // intentionally dropped the right-hand panel).
    if (spec.sidecarTestId) {
      assertTestId(html, `${spec.shellTestId}-sidecar`, spec.name);
      assertTestId(html, spec.sidecarTestId, spec.name);
    }

    // 6. Headline AgentCommentary — the one *immediately* below the KPI strip.
    // Its `-text` testId is rendered by AgentCommentary's body, so checking
    // both the wrapper id and the body id confirms the commentary actually
    // mounted (and wasn't reduced to a stub by a refactor).
    assertTestId(html, spec.headlineCommentaryTestId, spec.name);
    assertTestId(html, `${spec.headlineCommentaryTestId}-text`, spec.name);
  });
}
