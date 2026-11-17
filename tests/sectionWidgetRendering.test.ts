import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { JSDOM } from "jsdom";
import { SECTION_WIDGETS, type SectionLayoutResponse } from "../shared/dashboardSectionLayouts";
import { aggregateProjectBudgets } from "../shared/projectBudget";
import { readFileSync } from "node:fs";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
const g = globalThis as unknown as Record<string, unknown>;
g.React = React;
for (const key of ["window", "document", "navigator", "HTMLElement", "Node", "Element", "location", "history"]) {
  g[key] = (dom.window as unknown as Record<string, unknown>)[key];
}
g.addEventListener = dom.window.addEventListener.bind(dom.window);
g.removeEventListener = dom.window.removeEventListener.bind(dom.window);
const { CompanyConfigProvider } = await import("../client/src/lib/company-config-context");
const { UnifiedMetricsSection } = await import("../client/src/components/UnifiedMetricsSection");
const { StreamCard } = await import("../client/src/components/ValueStreamsColumn");

const tenant = "render-tenant";
const user = "render-user";
const stream = {
  id: "stream-a", name: "Existing stream", type: "operational", owner: "Owner",
  description: null, valueProposition: null, health: "green" as const,
  stats: { projectCount: 2, totalBudgetMillions: 4, burnPct: 25, avgPredictability: 78, avgFlow: 50, atRiskCount: 0, onTrackCount: 2 },
  impactedMetrics: {
    vro: [{ id: "driver-a", name: "Existing driver", value: 78, target: 80, unit: "%", role: "primary" as const, domain: "VRO" as const }],
    pmo: [],
  },
  projects: {
    division: [{ id: "project-a", name: "Project A", status: "active" }],
    theme: [{ id: "project-b", name: "Project B", status: "at-risk" }],
  },
};

function cache() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
  client.setQueryData(["/api/white-label/active"], { id: tenant, companyName: "Render Company" });
  client.setQueryData(["/api/auth/user"], { id: user });
  client.setQueryData(["dashboard-metrics", tenant], {
    vro: [],
    pmo: SECTION_WIDGETS.delivery.filter(w => w.id.startsWith("dash-")).map(w => ({
      id: w.id, name: w.name, currentValue: 12, targetValue: 20, unit: "%", source: "Recorded source", lastUpdated: "2026-01-01",
    })),
    timestamp: "2026-01-01",
  });
  client.setQueryData(["value-streams-dashboard", tenant, "group-predictability-v3-scopes"], { valueStreams: [stream], timestamp: "2026-01-01", source: "Recorded source" });
  client.setQueryData(["delivery-quick-projects", tenant], [
    { id: "project-a", configId: tenant, name: "Project A", status: "active", budgetTotal: "100", budgetSpent: "25" },
  ]);
  client.setQueryData(["business-outcomes", tenant], {
    configId: tenant, asOf: "2026-01-01",
    cards: [
      { id: "business-benefits", title: "Benefits Realization", value: "72%", valueLabel: "realized", breakdown: [], detail: "Benefits detail", actionLabel: "View benefits", rows: [] },
      { id: "business-return", title: "Investment Return", value: "1.8x", valueLabel: "return", breakdown: [], detail: "Return detail", actionLabel: "View return", rows: [] },
      { id: "business-goals", title: "Strategic Goal Progress", value: "14", valueLabel: "goals", breakdown: [], detail: "Goal detail", actionLabel: "View goals", rows: [] },
      { id: "business-customer-impact", title: "Customer Impact", value: "8.4", valueLabel: "score", breakdown: [], detail: "Impact detail", actionLabel: "View impact", rows: [] },
    ],
  });
  client.setQueryData(["business-outcome-records", tenant], {
    configId: tenant,
    canEdit: false,
    subjects: [],
    records: [],
  });
  return client;
}

function render(client: QueryClient, component = React.createElement(UnifiedMetricsSection)) {
  return renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(CompanyConfigProvider, null, component)));
}

function setLayout(client: QueryClient, section: "delivery" | "value-streams", effectiveWidgets: string[] | null, identity = user, config = tenant) {
  const ids = SECTION_WIDGETS[section].map(w => w.id);
  client.setQueryData(["/api/layouts/sections", section, config, identity], {
    section, availableWidgets: ids, defaultWidgets: ids, effectiveWidgets, customized: effectiveWidgets !== null,
  } satisfies SectionLayoutResponse);
}

test("untouched dashboard keeps risk and budget unchanged, followed by business outcomes in order", () => {
  const client = cache();
  const html = render(client);
  assert.ok(!html.includes('data-testid="custom-delivery-widgets"'));
  const ids = ["delivery-risk-widget", "delivery-budget-widget", "business-outcome-business-benefits", "business-outcome-business-return", "business-outcome-business-goals", "business-outcome-business-customer-impact"];
  let previous = -1;
  for (const id of ids) {
    const position = html.indexOf(`data-testid="${id}"`);
    assert.ok(position > previous, `${id} should retain its legacy position`);
    previous = position;
  }
  assert.ok(html.includes("25%"));
  assert.ok(html.includes("View projects"));
  assert.ok(html.includes("View spend by project"));
  assert.ok(html.includes("Business Outcomes"));
  assert.ok(html.includes("vs-summary-stream-a"));
  assert.ok(html.includes("vs-drivers-stream-a"));
  setLayout(client, "delivery", null);
  setLayout(client, "value-streams", null);
  assert.equal(render(client), html, "no saved customization must render the same markup");
  client.clear();
});

test("missing stored delivery metrics never hide the tenant's streams and business outcomes", () => {
  const client = cache();
  client.setQueryData(["dashboard-metrics", tenant], {
    vro: [], pmo: [], timestamp: "2026-01-01",
  });
  const html = render(client);
  assert.ok(html.includes("Existing stream"));
  assert.ok(html.includes('data-testid="delivery-risk-widget"'));
  assert.ok(html.includes('data-testid="business-outcome-business-benefits"'));
  assert.ok(!html.includes('data-testid="stored-delivery-metrics"'));
  client.clear();
});

test("delivery view hides and reorders only requested cards without changing their values", () => {
  const client = cache();
  setLayout(client, "delivery", ["dash-throughput", "delivery-budget", "delivery-risk"]);
  const html = render(client);
  assert.ok(html.includes('data-testid="custom-delivery-widgets"'));
  assert.ok(html.indexOf("metric-card-dash-throughput") < html.indexOf("delivery-budget-widget"));
  assert.ok(html.indexOf("delivery-budget-widget") < html.indexOf("delivery-risk-widget"));
  assert.ok(!html.includes("metric-card-dash-cycle-time"));
  assert.ok(html.includes("25%"));
  assert.ok(html.includes("View spend by project"));
  setLayout(client, "delivery", []);
  assert.ok(render(client).includes("No widgets in your view."));
  assert.ok(!render(client).includes("delivery-risk-widget"));
  client.clear();
});

test("delivery customization supports business outcome cards while legacy operational cards remain available", () => {
  const client = cache();
  setLayout(client, "delivery", ["business-customer-impact", "dash-throughput", "business-benefits"]);
  const html = render(client);
  assert.ok(html.indexOf("business-outcome-business-customer-impact") < html.indexOf("metric-card-dash-throughput"));
  assert.ok(html.indexOf("metric-card-dash-throughput") < html.indexOf("business-outcome-business-benefits"));
  assert.ok(!html.includes("delivery-risk-widget"));
  client.clear();
});

test("preferences cached for another tenant or user never alter the default renderer", () => {
  const client = cache();
  const original = render(client);
  setLayout(client, "delivery", [], "other-user");
  setLayout(client, "value-streams", [], user, "other-tenant");
  assert.equal(render(client), original);
  client.clear();
});

test("value-stream default is unchanged; summary/driver reorder and hide retain grouping counts and drilldown shell", () => {
  const client = cache();
  const renderCard = (widgets: string[] | null, grouping: "division" | "theme" = "division") =>
    render(client, React.createElement(StreamCard, { vs: stream, grouping, widgets }));
  assert.equal(renderCard(null), renderCard(["stream-summary", "stream-drivers"]));
  const reversed = renderCard(["stream-drivers", "stream-summary"]);
  assert.ok(reversed.indexOf('data-testid="vs-drivers-stream-a"') < reversed.indexOf('data-testid="vs-summary-stream-a"'));
  const driversOnly = renderCard(["stream-drivers"]);
  assert.ok(!driversOnly.includes("vs-summary-stream-a"));
  assert.ok(driversOnly.includes("Existing stream"));
  assert.ok(driversOnly.includes('aria-expanded="false"'));
  const theme = renderCard(["stream-summary"], "theme");
  assert.match(theme, /data-testid="vs-project-count-stream-a">1<\/p>/);
  assert.doesNotMatch(theme, /stored project assignment|source verification is not established/);
  const verified = { ...stream, projects: { ...stream.projects, division: [
    { id: "project-a", name: "Project A", status: "active", streamAssociationEvidence: "verified" as const },
  ] } };
  assert.match(render(client, React.createElement(StreamCard, { vs: verified, grouping: "division", widgets: ["stream-summary"] })),
    /data-testid="vs-project-count-stream-a">1<\/p>/);
  assert.ok(!theme.includes("vs-drivers-stream-a"));
  assert.ok(renderCard([]).includes("value-stream-stream-a"));
  client.clear();
});

test("value-stream cards keep project counts and omit modeled/source-verification notices", () => {
  const client = cache();
  const html = render(client, React.createElement(StreamCard, { vs: stream, grouping: "division" }));
  assert.doesNotMatch(html, /Verified links/);
  assert.match(html, /On Track/);
  assert.doesNotMatch(html, /Modeled signal|Mixed evidence|Unverified signal/);
  assert.match(html, /data-testid="vs-project-count-stream-a">1<\/p>/);
  assert.doesNotMatch(html, /stored project assignment|source verification is not established|no reviewed source evidence attached|modeled theme matching/);
  const three = { ...stream, projects: { ...stream.projects, division: [
    { id: "modeled-a", name: "Model A", status: "planning", evidenceStatus: "modeled" as const },
    { id: "modeled-b", name: "Model B", status: "planning", evidenceStatus: "modeled" as const },
    { id: "modeled-c", name: "Model C", status: "planning", evidenceStatus: "modeled" as const },
  ] } };
  const modeledHtml = render(client, React.createElement(StreamCard, { vs: three, grouping: "division" }));
  assert.match(modeledHtml, /data-testid="vs-project-count-stream-a">3<\/p>/);
  assert.doesNotMatch(modeledHtml, /modeled planning examples|modeled theme matching|not reported actuals/);
  const modeledSignalHtml = render(client, React.createElement(StreamCard, {
    vs: { ...stream, signalEvidenceStatus: "modeled" as const },
    grouping: "division",
  }));
  assert.match(modeledSignalHtml, /On Track/);
  assert.doesNotMatch(modeledSignalHtml, /Modeled signal/);
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  const endpoint = routes.slice(routes.indexOf('app.get("/api/value-streams/dashboard"'), routes.indexOf('// Return ALL streams'));
  assert.match(endpoint, /streamAssociationEvidence,\s*\/\/ Kept for existing clients/);
  assert.match(endpoint, /project => projectSummary\(project, "unverified"\)/);
  assert.match(endpoint, /project => projectSummary\(project, "modeled"\)/);
  client.clear();
});

test("value-stream budgets exclude unknown scales, disclose coverage, and respect grouping and currencies", () => {
  const client = cache();
  const budgetSummary = aggregateProjectBudgets([
    { id: "unknown-scale", budgetTotal: 553, budgetUnit: "USD" },
    { id: "usd", budgetTotal: 434, budgetUnit: "$M" },
    { id: "eur", budgetTotal: 300, budgetUnit: "EUR K" },
  ], "total");
  const themeBudgetSummary = aggregateProjectBudgets([
    { id: "unknown-scale", budgetTotal: 553, budgetUnit: "USD" },
  ], "total");
  const vs = { ...stream, stats: { ...stream.stats, budgetSummary, themeBudgetSummary } };
  const division = render(client, React.createElement(StreamCard, { vs, grouping: "division" }));
  assert.match(division, /\$434M \(1\/3 records\)/);
  assert.match(division, /€300,000 \(1\/3 records\)/);
  assert.match(division, /1 records excluded or incomplete \(unknown units or amounts\)/);
  assert.doesNotMatch(division, /\$553|553\.0M/);
  const theme = render(client, React.createElement(StreamCard, { vs, grouping: "theme" }));
  assert.match(theme, /Awaiting entry; 1 records excluded/);
  assert.doesNotMatch(theme, /\$434M/);
  const legacy = render(client, React.createElement(StreamCard, { vs: stream, grouping: "division" }));
  assert.match(legacy, /Awaiting entry/);
  assert.doesNotMatch(legacy, /\$4\.0M/);
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  const endpoint = routes.slice(routes.indexOf('app.get("/api/value-streams/dashboard"'), routes.indexOf('// Return ALL streams'));
  assert.match(endpoint, /aggregateProjectBudgets\(streamProjects, "total"\)/);
  assert.match(endpoint, /aggregateProjectBudgets\(themeProjects, "total"\)/);
  assert.doesNotMatch(endpoint, /totalBudgetMillions|num\(p\.budgetTotal\)|num\(p\.budgetSpent\)/);
  client.clear();
});

test("stream predictability preserves decimals and follows the selected project grouping", () => {
  const client = cache();
  const vs = { ...stream, stats: { ...stream.stats, avgPredictability: 71.3, themeAvgPredictability: 65 as number | null } };
  const percentage = (grouping: "division" | "theme", value = vs) => {
    const html = render(client, React.createElement(StreamCard, { vs: value, grouping }));
    return new JSDOM(html).window.document.querySelector('[data-testid="vs-predictability-stream-a"]')?.textContent;
  };
  assert.equal(percentage("division"), "71.3%");
  assert.equal(percentage("theme"), "65.0%");
  assert.equal(percentage("theme", { ...vs, stats: { ...vs.stats, themeAvgPredictability: null } }), "—");
  const legacy = render(client, React.createElement(StreamCard, { vs: stream, grouping: "theme" }));
  assert.equal(new JSDOM(legacy).window.document.querySelector('[data-testid="vs-predictability-stream-a"]')?.textContent, "—");
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  const endpoint = routes.slice(routes.indexOf('app.get("/api/value-streams/dashboard"'), routes.indexOf('// Return ALL streams'));
  assert.match(endpoint, /averageProjectPredictability\(streamProjects\)/);
  assert.match(endpoint, /averageProjectPredictability\(themeProjects\)/);
  client.clear();
});

test("customized stream keeps project drilldowns and updates links for the selected grouping", async () => {
  const { createRoot } = await import("react-dom/client");
  g.IS_REACT_ACT_ENVIRONMENT = true;
  const client = cache();
  client.setQueryData(["aiops", "cross-page-summary"], { valueStreamHealth: [] });
  const container = dom.window.document.createElement("div");
  dom.window.document.body.append(container);
  const root = createRoot(container);
  const show = (grouping: "division" | "theme") => React.createElement(QueryClientProvider, { client },
    React.createElement(StreamCard, { vs: stream, widgets: ["stream-drivers"], grouping }));
  try {
    await React.act(async () => root.render(show("division")));
    const card = container.querySelector('[data-testid="value-stream-stream-a"]')!;
    await React.act(async () => card.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })));
    assert.equal(card.getAttribute("aria-expanded"), "true");
    assert.equal(container.querySelector('[data-testid="vs-project-link-project-a"]')?.getAttribute("href"), "/project/project-a");
    assert.doesNotMatch(container.textContent ?? "", /Link unverified/);
    assert.match(container.textContent ?? "", /Project A/);
    assert.match(container.textContent ?? "", /On Track/);
    await React.act(async () => root.render(show("theme")));
    assert.equal(container.querySelector('[data-testid="vs-project-link-project-b"]')?.getAttribute("href"), "/project/project-b");
    assert.equal(container.querySelector('[data-testid="vs-project-link-project-a"]'), null);
  } finally {
    await React.act(async () => root.unmount());
    container.remove();
    client.clear();
    g.IS_REACT_ACT_ENVIRONMENT = false;
  }
});