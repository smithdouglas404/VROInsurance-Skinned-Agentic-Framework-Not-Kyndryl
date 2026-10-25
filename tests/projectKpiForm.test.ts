import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import type { KpiMetricCoverage, KpiProjectCoverage } from "../shared/kpiCoverage";
import {
  buildProjectKpiPayload,
  buildOwnerEnteredKpiPayload,
  createProjectKpiDraft,
  isEditableProjectKpi,
  saveProjectKpi,
  type EditableProjectKpi,
} from "../client/src/lib/projectKpiForm";

const projects: KpiProjectCoverage[] = [
  { projectId: "project-a", projectName: "Project A", divisionId: "division-a", divisionName: "Division A", deliveryStatus: "active", directMetricIds: ["kpi-a"], relatedMetricIds: [], measurableMetricIds: [], gaps: [] },
  { projectId: "project-b", projectName: "Project B", divisionId: null, divisionName: "No division", deliveryStatus: "active", directMetricIds: [], relatedMetricIds: [], measurableMetricIds: [], gaps: [] },
];
const record: EditableProjectKpi = {
  id: "kpi-a", entryOrigin: "owner_entered", projectId: "project-a", businessUnitId: "division-a", name: "Defect delta",
  currentValue: "-2.50", targetValue: "0", unit: "defects", reportingPeriod: "FY2026 Q1",
  dataSource: "Verified QA register; target approved by project sponsor", dataSourceUrl: "https://example.org/qa",
  improvementDirection: "lower",
};
const annotation: KpiMetricCoverage = {
  metricId: record.id, scope: { type: "project", id: "project-a", name: "Project A" },
  status: "not-measured", statusReason: "", warnings: [],
  projectLinks: [{ projectId: "project-a", projectName: "Project A", basis: "direct", reason: "Explicit ownership" }],
};

test("new draft contains no invented values, period, evidence, direction or unavailable observation", () => {
  const draft = createProjectKpiDraft();
  for (const value of Object.values(draft)) assert.ok(value === "" || value === false);
  assert.equal(createProjectKpiDraft(undefined, "project-a").projectId, "project-a");
});

test("edit draft uses saved project fields only; legacy period/direction stay blank", () => {
  const draft = createProjectKpiDraft(record);
  assert.equal(draft.currentValue, "-2.50");
  assert.equal(draft.targetValue, "0");
  assert.equal(draft.reportingPeriod, "FY2026 Q1");
  assert.equal(draft.dataSource, record.dataSource);
  assert.equal(draft.improvementDirection, "lower");
  const legacy = createProjectKpiDraft({ ...record, reportingPeriod: null, improvementDirection: null, currentValue: null });
  assert.equal(legacy.reportingPeriod, "");
  assert.equal(legacy.improvementDirection, "");
  assert.equal(legacy.actualUnavailable, true);
});

test("company, division, related, unresolved and foreign project records cannot be edited", () => {
  assert.equal(isEditableProjectKpi(record, annotation, projects), true);
  for (const type of ["company", "division", "unresolved"] as const) {
    assert.equal(isEditableProjectKpi(record, { ...annotation, scope: { type, id: "project-a", name: "Context" } }, projects), false);
  }
  assert.equal(isEditableProjectKpi({ ...record, projectId: null }, annotation, projects), false);
  assert.equal(isEditableProjectKpi(record, { ...annotation, projectLinks: [{ ...annotation.projectLinks[0], basis: "related" }] }, projects), false);
  assert.equal(isEditableProjectKpi(record, annotation, []), false);
});

test("payload preserves zero/negative decimals and derives exact division from selected tenant project", () => {
  const draft = createProjectKpiDraft(record);
  const payload = buildProjectKpiPayload(draft, projects);
  assert.equal(payload.currentValue, "-2.50");
  assert.equal(payload.targetValue, "0");
  assert.equal(payload.businessUnitId, "division-a");
  for (const value of ["+2.50", ".75", "-.25", "5."]) {
    const decimals = buildProjectKpiPayload({ ...draft, currentValue: value, targetValue: value }, projects);
    assert.equal(decimals.currentValue, value);
    assert.equal(decimals.targetValue, value);
  }
  assert.equal(buildProjectKpiPayload({ ...draft, projectId: "project-b", targetValue: "-10.75" }, projects).businessUnitId, null);
  assert.throws(() => buildProjectKpiPayload({ ...draft, projectId: "foreign-project" }, projects), /active company's coverage/);
});

test("owner-entered KPI payload validates organization and tenant business-segment scopes", () => {
  const draft = {
    ...createProjectKpiDraft(),
    name: "Business outcome",
    currentValue: "0",
    targetValue: "-3.25",
    unit: "points",
    reportingPeriod: "FY2026",
    dataSource: "Approved KPI register",
    improvementDirection: "higher",
  };
  const segments = [{ id: "division-a", name: "Division A" }];
  const organization = buildOwnerEnteredKpiPayload({ ...draft, scope: "organization" }, projects, segments);
  assert.equal(organization.scope, "organization");
  assert.equal(organization.projectId, null);
  assert.equal(organization.businessUnitId, null);
  const segment = buildOwnerEnteredKpiPayload({
    ...draft, scope: "business-segment", businessUnitId: "division-a",
  }, projects, segments);
  assert.equal(segment.scope, "business-segment");
  assert.equal(segment.businessUnitId, "division-a");
  assert.equal(segment.projectId, null);
  assert.throws(() => buildOwnerEnteredKpiPayload({
    ...draft, scope: "business-segment", businessUnitId: "foreign",
  }, projects, segments), /active company's tenant list/);
});

test("blank is never zero; unavailable actual requires explicit choice and verified evidence", () => {
  const draft = createProjectKpiDraft(record);
  assert.throws(() => buildProjectKpiPayload({ ...draft, currentValue: "" }, projects), /explicitly mark/);
  assert.equal(buildProjectKpiPayload({ ...draft, currentValue: "", actualUnavailable: true }, projects).currentValue, null);
  for (const field of ["name", "targetValue", "unit", "reportingPeriod", "dataSource", "improvementDirection"] as const) {
    assert.throws(() => buildProjectKpiPayload({ ...draft, [field]: "" }, projects));
  }
  for (const value of ["NaN", "Infinity", "1,000", "0x10", "1e3", "9".repeat(400)]) {
    assert.throws(() => buildProjectKpiPayload({ ...draft, targetValue: value }, projects), /finite decimal/);
  }
  assert.throws(() => buildProjectKpiPayload({ ...draft, dataSourceUrl: "javascript:alert(1)" }, projects), /HTTP or HTTPS/);
});

test("save pins tenant, validates edit reason, sends it only on PATCH, and blocks stale submit", async () => {
  const originalFetch = globalThis.fetch;
  const requests: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init: init! });
    return new Response("{}", { status: 201 });
  };
  try {
    const args = { configId: "tenant-a", isActive: () => true, draft: createProjectKpiDraft(record), projects };
    await saveProjectKpi(args);
    await assert.rejects(saveProjectKpi({ ...args, recordId: "kpi-a" }), /reason for this KPI change/);
    await assert.rejects(saveProjectKpi({
      ...args, recordId: "kpi-a", changeReason: "x".repeat(2001),
    }), /2,000 characters or fewer/);
    assert.equal(requests.length, 1, "invalid edit reasons fail before making a request");
    await saveProjectKpi({
      ...args, recordId: "kpi-a", changeReason: "  Corrected against signed register  ",
    });
    assert.equal(requests[0].url, "/api/kpis");
    assert.equal(requests[0].init.method, "POST");
    assert.equal(new Headers(requests[0].init.headers).get("x-config-id"), "tenant-a");
    assert.equal(requests[1].url, "/api/kpis/kpi-a");
    assert.equal(requests[1].init.method, "PATCH");
    assert.deepEqual(JSON.parse(String(requests[0].init.body)), buildProjectKpiPayload(args.draft, projects));
    assert.deepEqual(JSON.parse(String(requests[1].init.body)), {
      ...buildProjectKpiPayload(args.draft, projects),
      changeReason: "Corrected against signed register",
    });
    await assert.rejects(saveProjectKpi({ ...args, isActive: () => false }), /context changed/);
    assert.equal(requests.length, 2);
    globalThis.fetch = async () => new Response(JSON.stringify({ message: "Project is no longer available" }), { status: 400 });
    await assert.rejects(saveProjectKpi(args), /Project is no longer available/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("form interaction: fixed edit ownership, new project selection, unavailable actual, save and cancel", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost" });
  const globals = globalThis as unknown as Record<string, unknown>;
  for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "Node", "Element"]) {
    globals[key] = (dom.window as unknown as Record<string, unknown>)[key];
  }
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const React = await import("react");
  globals.React = React;
  const { createRoot } = await import("react-dom/client");
  const { ProjectKpiForm } = await import("../client/src/components/ProjectKpiForm");
  const root = createRoot(dom.window.document.getElementById("root")!);
  const originalFetch = globalThis.fetch;
  let saved = 0;
  let cancelled = 0;
  let sent: Record<string, unknown> | undefined;
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    return new Response("{}", { status: 200 });
  };
  const props = { configId: "tenant-a", projects, record, isActive: () => true, onSaved: async () => { saved++; }, onCancel: () => { cancelled++; } };
  try {
    await React.act(async () => root.render(React.createElement(ProjectKpiForm, props)));
    const input = (id: string) => dom.window.document.getElementById(id) as HTMLInputElement;
    assert.equal(input("kpi-name").value, record.name);
    assert.equal(input("kpi-actual").value, "-2.50");
    assert.equal(input("kpi-target").value, "0");
    assert.equal(input("kpi-evidence").value, record.dataSource);
    assert.equal(input("kpi-project").disabled, true, "existing KPI ownership cannot be reassigned");
    assert.match(dom.window.document.body.textContent!, /scope and ownership are fixed/);
    const enterReason = async (value: string) => {
      await React.act(async () => {
        const reason = input("kpi-change-reason");
        Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!
          .set!.call(reason, value);
        reason.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      });
    };
    assert.equal((dom.window.document.querySelector("button[type=submit]") as HTMLButtonElement).disabled, true);
    await enterReason("Actual withdrawn while evidence is reviewed");
    await React.act(async () => {
      (dom.window.document.querySelector("input[type=checkbox]") as HTMLInputElement).click();
    });
    assert.equal(input("kpi-actual").disabled, true);
    assert.match(dom.window.document.querySelector("[data-testid=kpi-owning-division]")!.textContent!, /Division A/);
    await React.act(async () => {
      dom.window.document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    });
    assert.equal(saved, 1);
    assert.equal(sent?.projectId, "project-a");
    assert.equal(sent?.businessUnitId, "division-a");
    assert.equal(sent?.currentValue, null);
    assert.equal(sent?.targetValue, "0");
    assert.equal(sent?.changeReason, "Actual withdrawn while evidence is reviewed");
    await React.act(async () => (Array.from(dom.window.document.querySelectorAll("button")).find((button) => button.textContent === "Cancel")!).click());
    assert.equal(cancelled, 1);

    await React.act(async () => root.render(React.createElement(ProjectKpiForm, { ...props, key: "new", record: undefined })));
    assert.equal(input("kpi-target").value, "");
    assert.equal(input("kpi-actual").value, "");
    assert.equal((dom.window.document.querySelector("input[type=checkbox]") as HTMLInputElement).checked, false);
    await React.act(async () => {
      dom.window.document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    });
    assert.match(dom.window.document.querySelector("[role=alert]")!.textContent!, /Select a project/);
    assert.equal(saved, 1);
    assert.equal(input("kpi-project").disabled, false, "new KPI owning project remains selectable");
    await React.act(async () => {
      input("kpi-project").value = "project-b";
      input("kpi-project").dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    assert.equal(input("kpi-project").value, "project-b");
    assert.match(dom.window.document.querySelector("[data-testid=kpi-owning-division]")!.textContent!, /No division/);

    globalThis.fetch = async () => new Response(JSON.stringify({ message: "Editing permission was revoked" }), { status: 403 });
    await React.act(async () => root.render(React.createElement(ProjectKpiForm, { ...props, key: "server-error" })));
    await enterReason("Attempt after review");
    await React.act(async () => {
      dom.window.document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    });
    assert.match(dom.window.document.querySelector("[role=alert]")!.textContent!, /Editing permission was revoked/);
    assert.equal(input("kpi-target").value, "0", "failed saves preserve draft values");
    assert.equal(saved, 1);

    let staleRequests = 0;
    globalThis.fetch = async () => { staleRequests++; return new Response("{}"); };
    await React.act(async () => root.render(React.createElement(ProjectKpiForm, { ...props, key: "stale", isActive: () => false })));
    await enterReason("Stale tenant attempt");
    await React.act(async () => {
      dom.window.document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    });
    assert.equal(staleRequests, 0, "tenant changes prevent stale submission before the fetch");

    let signal: AbortSignal | undefined;
    globalThis.fetch = async (_url, init) => {
      signal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => signal?.addEventListener("abort", () => reject(new Error("Aborted"))));
    };
    await React.act(async () => root.render(React.createElement(ProjectKpiForm, { ...props, key: "pending" })));
    await enterReason("Pending correction");
    await React.act(async () => {
      dom.window.document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    });
    assert.equal(signal?.aborted, false);
    await React.act(async () => root.render(React.createElement(ProjectKpiForm, { ...props, configId: "tenant-b", key: "tenant-b", record: undefined })));
    assert.equal(signal?.aborted, true, "switching tenants/unmounting aborts the pending request");
    assert.equal(input("kpi-target").value, "", "new tenant mounts a blank draft");
    assert.equal(saved, 1);
  } finally {
    await React.act(async () => root.unmount());
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});

test("direct KPI form offers organization, business-segment and project scopes with tenant segment choices", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost" });
  const globals = globalThis as unknown as Record<string, unknown>;
  for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "Node", "Element"]) {
    globals[key] = (dom.window as unknown as Record<string, unknown>)[key];
  }
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const React = await import("react");
  globals.React = React;
  const { createRoot } = await import("react-dom/client");
  const { ProjectKpiForm } = await import("../client/src/components/ProjectKpiForm");
  const root = createRoot(dom.window.document.getElementById("root")!);
  try {
    await React.act(async () => root.render(React.createElement(ProjectKpiForm, {
      configId: "tenant-a",
      projects,
      businessSegments: [{ id: "division-a", name: "Division A" }],
      initialScope: "organization",
      isActive: () => true,
      onSaved: async () => {},
      onCancel: () => {},
    })));
    const scope = dom.window.document.getElementById("kpi-scope") as HTMLSelectElement;
    assert.equal(scope.value, "organization");
    assert.deepEqual(Array.from(scope.options).slice(1).map((option) => option.value),
      ["business-segment", "project"]);
    assert.equal(dom.window.document.getElementById("kpi-name") instanceof dom.window.HTMLInputElement, true,
      "organization entries use the same KPI fields");
    await React.act(async () => {
      scope.value = "business-segment";
      scope.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    const segment = dom.window.document.getElementById("kpi-business-segment") as HTMLSelectElement;
    assert.equal(segment.options[1].value, "division-a");
    assert.equal(dom.window.document.getElementById("kpi-project"), null);
    await React.act(async () => {
      scope.value = "project";
      scope.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    assert.equal((dom.window.document.getElementById("kpi-project") as HTMLSelectElement).options.length, projects.length + 1);
  } finally {
    await React.act(async () => root.unmount());
    dom.window.close();
  }
});