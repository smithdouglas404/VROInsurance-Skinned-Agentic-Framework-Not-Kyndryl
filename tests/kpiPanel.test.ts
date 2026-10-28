import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import type { KpiCoverage } from "../shared/kpiCoverage";

const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
  url: "http://localhost/dashboard?kpiView=metrics",
  pretendToBeVisual: true,
});
const globals = globalThis as unknown as Record<string, unknown>;
for (const key of [
  "window", "document", "navigator", "localStorage", "sessionStorage", "HTMLElement",
  "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLAnchorElement",
  "Node", "NodeFilter", "Element", "Event", "CustomEvent",
  "MutationObserver", "getComputedStyle", "location", "history",
]) {
  globals[key] = (dom.window as unknown as Record<string, unknown>)[key];
}
globals.IS_REACT_ACT_ENVIRONMENT = true;
globals.PointerEvent = dom.window.MouseEvent;
globals.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.defineProperty(dom.window.HTMLElement.prototype, "hasPointerCapture", { value: () => false });
Object.defineProperty(dom.window.HTMLElement.prototype, "setPointerCapture", { value: () => {} });
Object.defineProperty(dom.window.HTMLElement.prototype, "releasePointerCapture", { value: () => {} });
Object.defineProperty(dom.window.HTMLElement.prototype, "scrollIntoView", { value: () => {} });
dom.window.matchMedia = () => ({
  matches: false,
  media: "",
  onchange: null,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent: () => false,
});
globals.matchMedia = dom.window.matchMedia;
globals.addEventListener = dom.window.addEventListener.bind(dom.window);
globals.removeEventListener = dom.window.removeEventListener.bind(dom.window);
globals.dispatchEvent = dom.window.dispatchEvent.bind(dom.window);
globals.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globals.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);

const activeCompany = {
  id: "tenant-a",
  companyName: "Tenant Co",
  primaryColor: "#123456",
  secondaryColor: "#456789",
  accentColor: "#900000",
  currency: "USD",
  divisionsData: [],
  projectsData: [],
  autonomyMode: "hitl",
};

function capabilities(role: "editor" | "viewer" | null, isAuthenticated = role !== null) {
  return {
    isAuthenticated,
    role,
    canEdit: role === "editor",
    canAdmin: false,
    canManagePlatform: false,
    permissions: role === "editor" ? ["tenant:edit"] : [],
    configId: "tenant-a",
  };
}

type DbKpi = {
  id: string;
  entryOrigin?: string | null;
  projectId: string | null;
  businessUnitId: string | null;
  reportingPeriod: string | null;
  improvementDirection: string | null;
  name: string;
  description: string | null;
  category: string | null;
  currentValue: string | null;
  targetValue: string | null;
  baselineValue: string | null;
  unit: string | null;
  trend: string | null;
  dataSource: string | null;
  dataSourceUrl: string | null;
  dataSourceDate: string | null;
  measurementFrequency: string | null;
  lastMeasuredDate: string | null;
};

const ownedInitial: DbKpi = {
  id: "owned-kpi",
  entryOrigin: "owner_entered",
  projectId: "project-a",
  businessUnitId: "division-a",
  reportingPeriod: "FY2025 Q4",
  improvementDirection: "higher",
  name: "Defect delta",
  description: null,
  category: "Delivery",
  currentValue: "5",
  targetValue: "3",
  baselineValue: null,
  unit: "defects",
  trend: null,
  dataSource: "Initial QA register",
  dataSourceUrl: "https://example.org/initial",
  dataSourceDate: null,
  measurementFrequency: null,
  lastMeasuredDate: null,
};

const businessContext: DbKpi = {
  ...ownedInitial,
  id: "business-kpi",
  entryOrigin: "source_fed",
  projectId: null,
  businessUnitId: null,
  name: "Company revenue context",
  currentValue: "100",
  targetValue: "120",
  unit: "USDm",
};

const scenarioKpi: DbKpi = {
  ...businessContext,
  id: "scenario-kpi",
  name: "Milestone completion (modeled)",
  dataSource: "Modeled synthetic delivery planning records — not reported actuals.",
};

function response(kpis: DbKpi[], canEdit: boolean, refreshed = false, canViewHistory = false) {
  const coverage: KpiCoverage = {
    summary: {
      totalMetrics: kpis.length,
      measurable: kpis.length,
      onTrack: refreshed ? 1 : 0,
      atRisk: refreshed ? 0 : 1,
      offTrack: 0,
      notMeasured: 0,
      directProjectMetrics: 1,
      relatedProjects: 1,
      totalProjects: 1,
      projectsWithoutDirectMetrics: 0,
      unmappedMetrics: 1,
    },
    projects: [{
      projectId: "project-a",
      projectName: "Project A",
      divisionId: "division-a",
      divisionName: "Division A",
      deliveryStatus: "active",
      directMetricIds: ["owned-kpi"],
      relatedMetricIds: [],
      measurableMetricIds: ["owned-kpi"],
      gaps: [],
    }],
    metrics: kpis.map((kpi) => kpi.id === "owned-kpi" ? {
      metricId: kpi.id,
      scope: { type: "project", id: "project-a", name: "Project A" },
      status: refreshed ? "on-track" : "at-risk",
      statusReason: refreshed ? "Fresh coverage after save" : "Initial coverage",
      projectLinks: [{ projectId: "project-a", projectName: "Project A", basis: "direct", reason: "Explicit ownership" }],
      warnings: [],
    } : {
      metricId: kpi.id,
      scope: { type: "company", id: "tenant-a", name: "Tenant Co" },
      status: "on-track",
      statusReason: "Reported business context",
      projectLinks: [],
      warnings: [],
    }),
  };
  return { kpis, coverage, canEdit, canViewHistory };
}

async function waitFor(React: typeof import("react"), predicate: () => boolean, message: string) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (predicate()) return;
    await React.act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  assert.fail(message);
}

test("full KPI panel saves an owned edit, refreshes coverage, and exports the refreshed values", async () => {
  const React = await import("react");
  globals.React = React;
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { KPIAttributionPanel }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"),
    import("../client/src/components/KPIAttributionPanel"),
  ]);
  const refreshed: DbKpi = {
    ...ownedInitial,
    currentValue: "-2.50",
    targetValue: "0",
    reportingPeriod: "FY2026 Q1",
    improvementDirection: "lower",
    dataSource: "Verified QA register",
    dataSourceUrl: "https://example.org/qa-latest",
  };
  let kpiGets = 0;
  let historyGets = 0;
  let patchBody: Record<string, unknown> | undefined;
  const originalFetch = globalThis.fetch;
  let exportedBlob: Blob | undefined;
  const originalCreateObjectUrl = dom.window.URL.createObjectURL;
  const originalRevokeObjectUrl = dom.window.URL.revokeObjectURL;
  const originalAnchorClick = dom.window.HTMLAnchorElement.prototype.click;
  dom.window.URL.createObjectURL = ((blob: Blob) => {
    exportedBlob = blob;
    return "blob:kpi-export";
  }) as typeof URL.createObjectURL;
  dom.window.URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
  dom.window.HTMLAnchorElement.prototype.click = () => {};
  globals.URL = dom.window.URL;
  globalThis.fetch = async (url, init) => {
    if (String(url) === "/api/white-label/active") return Response.json(activeCompany);
    if (String(url) === "/api/auth/capabilities") return Response.json(capabilities("editor"));
    if (String(url) === "/api/kpis" && (!init?.method || init.method === "GET")) {
      kpiGets++;
      return Response.json(kpiGets === 1
        ? response([ownedInitial, businessContext], true, false, true)
        : response([refreshed, businessContext], true, true, true));
    }
    if (String(url) === "/api/kpis/owned-kpi" && init?.method === "PATCH") {
      patchBody = JSON.parse(String(init.body));
      return Response.json({}, { status: 200 });
    }
    if (String(url) === "/api/kpis/owned-kpi/history") {
      historyGets++;
      return Response.json({ history: [{
        id: "history-edit",
        configId: "tenant-a",
        kpiId: "owned-kpi",
        changeKind: "target_and_result_change",
        before: ownedInitial,
        after: refreshed,
        actorId: "editor-user",
        changeReason: "Validated against the FY2026 QA register",
        createdAt: "2026-01-15T12:00:00.000Z",
      }] });
    }
    throw new Error(`Unexpected fetch: ${init?.method ?? "GET"} ${String(url)}`);
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const root = createRoot(dom.window.document.getElementById("root")!);
  try {
    await React.act(async () => root.render(
      React.createElement(QueryClientProvider, { client: queryClient },
        React.createElement(CompanyConfigProvider, null, React.createElement(KPIAttributionPanel))),
    ));
    await waitFor(React, () => document.body.textContent?.includes("Defect delta") === true, "KPI panel did not load");
    const addButton = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("Add KPI"));
    assert.ok(addButton, "editors receive direct Add KPI");
    await React.act(async () => addButton!.click());
    await waitFor(React, () => !!document.getElementById("kpi-scope"), "direct Add KPI form did not open");
    assert.equal((document.getElementById("kpi-scope") as HTMLSelectElement).value, "organization");
    assert.deepEqual(Array.from((document.getElementById("kpi-scope") as HTMLSelectElement).options).slice(1).map(option => option.value),
      ["business-segment", "project"]);
    await React.act(async () => (Array.from(document.querySelectorAll("button")).find((button) => button.textContent === "Cancel")!).click());
    const editButtons = Array.from(document.querySelectorAll("button")).filter((button) => button.textContent?.includes("Edit KPI"));
    assert.equal(editButtons.length, 1, "business context must not receive an edit button");
    await React.act(async () => editButtons[0].click());
    await waitFor(React, () => !!document.getElementById("kpi-actual"), "edit dialog did not open");

    const setField = (id: string, value: string) => {
      const field = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      const prototype = field instanceof dom.window.HTMLInputElement
        ? dom.window.HTMLInputElement.prototype
        : field instanceof dom.window.HTMLSelectElement
          ? dom.window.HTMLSelectElement.prototype
          : dom.window.HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      field.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    };
    await React.act(async () => {
      setField("kpi-actual", "-2.50");
      setField("kpi-target", "0");
      setField("kpi-period", "FY2026 Q1");
      setField("kpi-direction", "lower");
      setField("kpi-evidence", "Verified QA register");
      setField("kpi-evidence-url", "https://example.org/qa-latest");
      setField("kpi-change-reason", "Validated against the FY2026 QA register");
    });
    await React.act(async () => {
      document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    });
    await waitFor(React, () => kpiGets === 2 && document.body.textContent?.includes("Fresh coverage after save") === true, "saved KPI coverage was not refreshed");
    assert.equal(patchBody?.currentValue, "-2.50");
    assert.equal(patchBody?.targetValue, "0");
    assert.equal(patchBody?.reportingPeriod, "FY2026 Q1");
    assert.equal(patchBody?.improvementDirection, "lower");
    assert.equal(patchBody?.dataSourceUrl, "https://example.org/qa-latest");
    assert.equal(patchBody?.changeReason, "Validated against the FY2026 QA register");
    assert.match(document.body.textContent!, /FY2026 Q1/);
    assert.match(document.body.textContent!, /lower is better/);
    assert.equal(document.querySelector('a[href="https://example.org/qa-latest"]')?.textContent, "View evidence source");

    const ownedCard = document.querySelector('[data-testid="kpi-status-owned-kpi"]')!.closest(".border-l-4")!;
    const expandButton = ownedCard.querySelector('button[aria-expanded="false"]') as HTMLButtonElement;
    await React.act(async () => expandButton.click());
    await waitFor(React, () => document.body.textContent?.includes("Validated against the FY2026 QA register") === true,
      "saved KPI audit history did not render");
    assert.equal(historyGets, 1);
    assert.match(ownedCard.textContent!, /Previous/);
    assert.match(ownedCard.textContent!, /New/);
    assert.match(ownedCard.textContent!, /Initial QA register/);
    assert.match(ownedCard.textContent!, /Verified QA register/);

    const exportButton = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("Export CSV"));
    await React.act(async () => exportButton!.click());
    assert.ok(exportedBlob, "CSV export did not create a Blob");
    const csv = await exportedBlob.text();
    const lines = csv.split("\n");
    const header = lines[0].split(",");
    const row = lines.find((line) => line.startsWith("owned-kpi,"))!.split(",");
    const value = (name: string) => row[header.indexOf(name)];
    assert.equal(value("Current"), "-2.50");
    assert.equal(value("Target"), "0");
    assert.equal(value("Reporting period"), "FY2026 Q1");
    assert.equal(value("Improvement direction"), "lower");
    assert.equal(value("Evidence URL"), "https://example.org/qa-latest");
  } finally {
    await React.act(async () => root.unmount());
    queryClient.clear();
    globalThis.fetch = originalFetch;
    dom.window.URL.createObjectURL = originalCreateObjectUrl;
    dom.window.URL.revokeObjectURL = originalRevokeObjectUrl;
    dom.window.HTMLAnchorElement.prototype.click = originalAnchorClick;
    document.body.innerHTML = "<div id='root'></div>";
  }
});

test("anonymous and non-member panels keep public KPI demo visible without fetching audit history", async () => {
  const React = await import("react");
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { KPIAttributionPanel }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"),
    import("../client/src/components/KPIAttributionPanel"),
  ]);
  const originalFetch = globalThis.fetch;
  try {
    for (const access of [
      { name: "anonymous", value: capabilities(null, false) },
      { name: "authenticated outsider", value: capabilities(null, true) },
    ]) {
      let historyGets = 0;
      globalThis.fetch = async (url) => {
        if (String(url) === "/api/white-label/active") return Response.json(activeCompany);
        if (String(url) === "/api/auth/capabilities") return Response.json(access.value);
        if (String(url) === "/api/kpis") {
          return Response.json(response([ownedInitial, businessContext], false, false, true));
        }
        if (String(url).endsWith("/history")) {
          historyGets++;
          return Response.json({ history: [] });
        }
        throw new Error(`Unexpected fetch: ${String(url)}`);
      };
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
      const root = createRoot(document.getElementById("root")!);
      await React.act(async () => root.render(
        React.createElement(QueryClientProvider, { client: queryClient },
          React.createElement(CompanyConfigProvider, null, React.createElement(KPIAttributionPanel))),
      ));
      await waitFor(React, () => document.body.textContent?.includes("Company revenue context") === true,
        `${access.name} public KPI demo did not load`);
      const ownedCard = document.querySelector('[data-testid="kpi-status-owned-kpi"]')!.closest(".border-l-4")!;
      await React.act(async () => (ownedCard.querySelector('button[aria-expanded="false"]') as HTMLButtonElement).click());
      await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
      assert.equal(historyGets, 0, `${access.name} must not fetch history`);
      assert.equal(document.querySelector('[data-testid="kpi-history-owned-kpi"]'), null,
        `${access.name} must not render history`);
      await React.act(async () => root.unmount());
      queryClient.clear();
      document.body.innerHTML = "<div id='root'></div>";
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("workbench KPI panel uses the approved V2 presentation and keeps live editing controls", async () => {
  const React = await import("react");
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { KPIAttributionPanel }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"),
    import("../client/src/components/KPIAttributionPanel"),
  ]);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url) === "/api/white-label/active") return Response.json(activeCompany);
    if (String(url) === "/api/auth/capabilities") return Response.json(capabilities("editor"));
    if (String(url) === "/api/kpis") return Response.json(response([ownedInitial, businessContext], true, false, true));
    throw new Error(`Unexpected fetch: ${String(url)}`);
  };
  dom.window.history.replaceState({}, "", "/value-office?tab=kpis");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const root = createRoot(document.getElementById("root")!);
  try {
    await React.act(async () => root.render(
      React.createElement(QueryClientProvider, { client: queryClient },
        React.createElement(CompanyConfigProvider, null, React.createElement(KPIAttributionPanel, { workbench: true }))),
    ));
    await waitFor(React, () => document.querySelector(".uv2-kpi-screen-card") !== null, "V2 KPI screen did not load");
    assert.ok(document.querySelector(".uv2-screen-view[data-testid='kpi-section']"), "live KPI view must use the approved workbench surface");
    assert.ok(document.querySelector(".uv2-kpi-mapped"), "live KPI view must show mapped project context");
    assert.equal(document.querySelector("[data-testid='kpi-summary-strip']"), null, "legacy summary strip must not render inside V2");
    assert.ok(document.body.textContent?.includes("Company revenue context"));
    assert.ok(document.body.textContent?.includes("Project A"));

    const addButton = Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Add KPI");
    assert.ok(addButton, "the V2 view must preserve the authorized Add KPI action");
    await React.act(async () => addButton!.click());
    await waitFor(React, () => document.getElementById("kpi-scope") !== null, "V2 Add KPI action did not open the existing owner form");

    await React.act(async () => (Array.from(document.querySelectorAll('[role="tab"]')).find((tab) => tab.textContent?.includes("Project mapping")) as HTMLButtonElement).click());
    assert.equal(new URL(dom.window.location.href).searchParams.get("tab"), "kpis", "V2 KPI subviews must keep the Unified Workbench route");
    assert.equal(new URL(dom.window.location.href).searchParams.get("kpiView"), "projects");
  } finally {
    await React.act(async () => root.unmount());
    queryClient.clear();
    globalThis.fetch = originalFetch;
    dom.window.history.replaceState({}, "", "/dashboard?kpiView=metrics");
    document.body.innerHTML = "<div id='root'></div>";
  }
});

test("read-only tenant viewer sees audit history but omits create and edit controls", async () => {
  const React = await import("react");
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { KPIAttributionPanel }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"),
    import("../client/src/components/KPIAttributionPanel"),
  ]);
  const originalFetch = globalThis.fetch;
  let historyGets = 0;
  globalThis.fetch = async (url) => {
    if (String(url) === "/api/white-label/active") return Response.json(activeCompany);
    if (String(url) === "/api/auth/capabilities") return Response.json(capabilities("viewer"));
    if (String(url) === "/api/kpis") return Response.json(response([ownedInitial, businessContext, scenarioKpi], false, false, true));
    if (String(url) === "/api/kpis/owned-kpi/history") {
      historyGets++;
      return Response.json({ history: [{
        id: "history-created",
        configId: "tenant-a",
        kpiId: "owned-kpi",
        changeKind: "created",
        before: null,
        after: ownedInitial,
        actorId: "editor-user",
        changeReason: "Initial project KPI recorded",
        createdAt: "2025-12-01T12:00:00.000Z",
      }] });
    }
    throw new Error(`Unexpected fetch: ${String(url)}`);
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const root = createRoot(document.getElementById("root")!);
  try {
    await React.act(async () => root.render(
      React.createElement(QueryClientProvider, { client: queryClient },
        React.createElement(CompanyConfigProvider, null, React.createElement(KPIAttributionPanel))),
    ));
    await waitFor(React, () => document.body.textContent?.includes("Defect delta") === true, "read-only panel did not load");
    assert.equal(document.querySelector('[data-testid="kpi-origin-scenario-kpi"]')?.textContent?.trim(), "Scenario data · read-only");
    assert.equal(document.body.textContent?.includes("Milestone completion (modeled)"), false);
    assert.equal(document.body.textContent?.includes("Milestone completion"), true);
    assert.equal(document.body.textContent?.includes("Add KPI"), false);
    assert.equal(document.body.textContent?.includes("Edit KPI"), false);
    assert.ok(document.body.textContent?.includes("Export CSV"), "read-only users retain export access");
    const ownedCard = document.querySelector('[data-testid="kpi-status-owned-kpi"]')!.closest(".border-l-4")!;
    await React.act(async () => (ownedCard.querySelector('button[aria-expanded="false"]') as HTMLButtonElement).click());
    await waitFor(React, () => document.body.textContent?.includes("Initial project KPI recorded") === true,
      "viewer audit history did not load");
    assert.equal(historyGets, 1);
    assert.match(ownedCard.textContent!, /New/);
    assert.match(ownedCard.textContent!, /Unavailable — this is the initial recorded version/);
  } finally {
    await React.act(async () => root.unmount());
    queryClient.clear();
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});