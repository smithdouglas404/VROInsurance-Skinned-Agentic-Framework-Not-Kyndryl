import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { SegmentStrategyBrief } from "../shared/segmentStrategyBrief";
import { SourceBackedStrategyPanel } from "../client/src/components/segment/SegmentStrategyOverview";

const serverDom = new JSDOM("<!doctype html>", { url: "http://localhost/segments/retirement" });
const serverGlobals = globalThis as unknown as Record<string, unknown>;
Object.assign(serverGlobals, {
  window: serverDom.window,
  document: serverDom.window.document,
  location: serverDom.window.location,
  history: serverDom.window.history,
  addEventListener: serverDom.window.addEventListener.bind(serverDom.window),
  removeEventListener: serverDom.window.removeEventListener.bind(serverDom.window),
});

const brief: SegmentStrategyBrief = {
  segmentName: "Retirement Solutions",
  purpose: "Provide retirement income security through disciplined capital deployment.",
  title: "Retirement Solutions strategy",
  summary: "Reviewed disclosures separate reported performance from planning recommendations.",
  disclosure: "Reported evidence is dated FY2025. Actions are proposals, not company commitments.",
  proofPoints: [{ name: "Adjusted operating income", value: "$842m", period: "FY2025", source: { title: "2025 annual report", url: "https://example.test/annual", period: "FY2025" } }],
  priorities: [{
    id: "income",
    title: "Broaden retirement income access",
    reportedFact: "FY2025 sales grew in protected-income products.",
    proposedAction: "Prioritize distribution readiness in selected channels.",
    discussionQuestion: "Where does distribution capacity constrain adoption?",
    linkedProjectId: "project-income",
    linkedProjectName: "Income distribution readiness",
    sources: [{ title: "Investor update", url: "https://example.test/investor", period: "FY2025" }],
  }],
};

function fallback(forStrategyDetail = false) {
  return React.createElement("section", null,
    !forStrategyDetail && React.createElement("h2", null, "Reportable Segment Overview"),
    React.createElement("p", null, "Legacy KPI: $615m reported in FY2024; target comparison remains available."),
  );
}

test("loaded source-backed strategy separates evidence, proposals, source periods, and retains old KPI detail without duplicate overview heading", () => {
  const html = renderToStaticMarkup(React.createElement(SourceBackedStrategyPanel, {
    brief,
    reportedDetails: fallback(true),
  }));
  assert.match(html, /Source-backed Strategy/);
  assert.match(html, /Segment purpose:/);
  assert.match(html, /Reported evidence/);
  assert.match(html, /Proposed action/);
  assert.match(html, /FY2025/);
  assert.match(html, /href="https:\/\/example\.test\/annual"/);
  assert.match(html, /Legacy KPI: \$615m reported in FY2024/);
  assert.doesNotMatch(html, /Reportable Segment Overview/);
  assert.match(html, /Income distribution readiness/);
});

test("an unlinked priority is explicit and never creates a malformed project link", () => {
  const unlinked: SegmentStrategyBrief = {
    ...brief,
    priorities: [{ ...brief.priorities[0], linkedProjectId: undefined, linkedProjectName: undefined }],
  };
  const html = renderToStaticMarkup(React.createElement(SourceBackedStrategyPanel, { brief: unlinked }));
  assert.match(html, /Planning workstream not linked/);
  assert.doesNotMatch(html, /href="\/project\/undefined"/);
});

test("wrapper keeps overview during loading, error, and null responses; a loaded brief replaces it and project navigation works", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/segments/retirement" });
  const globals = globalThis as unknown as Record<string, unknown>;
  const original = { window: globals.window, document: globals.document, navigator: globals.navigator, location: globals.location, history: globals.history, HTMLElement: globals.HTMLElement, Event: globals.Event, addEventListener: globals.addEventListener, removeEventListener: globals.removeEventListener, IS_REACT_ACT_ENVIRONMENT: globals.IS_REACT_ACT_ENVIRONMENT, fetch: globalThis.fetch };
  Object.assign(globals, { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, location: dom.window.location, history: dom.window.history, HTMLElement: dom.window.HTMLElement, Event: dom.window.Event, addEventListener: dom.window.addEventListener.bind(dom.window), removeEventListener: dom.window.removeEventListener.bind(dom.window), IS_REACT_ACT_ENVIRONMENT: true });
  const ReactRuntime = await import("react");
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { SegmentStrategyOverview }] = await Promise.all([
    import("react-dom/client"), import("@tanstack/react-query"), import("../client/src/lib/company-config-context"), import("../client/src/components/segment/SegmentStrategyOverview"),
  ]);
  let mode: "loading" | "error" | "null" | "loaded" = "loading";
  globalThis.fetch = async (url) => {
    if (String(url) === "/api/white-label/active") return Response.json({ id: "pacific", companyName: "Pacific Life", currency: "USD", divisionsData: [], projectsData: [] });
    if (String(url).includes("/api/insights/segment-strategy/")) {
      if (mode === "loading") return new Promise(() => {});
      if (mode === "error") return new Response("unavailable", { status: 500 });
      return Response.json({ brief: mode === "loaded" ? brief : null });
    }
    throw new Error(`Unexpected request ${String(url)}`);
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRoot(dom.window.document.getElementById("root")!);
  const render = async () => ReactRuntime.act(async () => root.render(React.createElement(QueryClientProvider, { client }, React.createElement(CompanyConfigProvider, null, React.createElement(SegmentStrategyOverview, { divisionId: "retirement", fallback })))));
  const waitFor = async (check: () => boolean) => {
    for (let index = 0; index < 50; index++) {
      if (check()) return;
      await ReactRuntime.act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
    }
    assert.fail("expected strategy state did not render");
  };
  try {
    await render();
    await waitFor(() => document.body.textContent?.includes("Checking reviewed strategy sources") === true);
    assert.match(document.body.textContent!, /Reportable Segment Overview/);
    client.clear(); mode = "error"; await render();
    await waitFor(() => document.body.textContent?.includes("could not be loaded") === true);
    assert.match(document.body.textContent!, /Reportable Segment Overview/);
    client.clear(); mode = "null"; await render();
    await waitFor(() => document.body.textContent?.includes("Reportable Segment Overview") === true);
    client.clear(); mode = "loaded"; await render();
    await waitFor(() => document.body.textContent?.includes("Source-backed Strategy") === true);
    assert.equal(document.body.textContent?.includes("Reportable Segment Overview"), false);
    await ReactRuntime.act(async () => (Array.from(document.querySelectorAll("button")).find(button => button.textContent?.includes("Income distribution readiness"))!).click());
    assert.equal(dom.window.location.pathname, "/project/project-income");
  } finally {
    await ReactRuntime.act(async () => root.unmount());
    client.clear();
    globalThis.fetch = original.fetch;
    dom.window.close();
    Object.assign(globals, original);
  }
});