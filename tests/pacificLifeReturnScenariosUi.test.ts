import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { PACIFIC_RETURN_CONFIG_ID, getPacificLifeReturnModel } from "../shared/pacificLifeProjectReturns";
import { calculatePacificReturnScenario, getPacificReturnAssumptions, type PacificLifeReturnScenario } from "../shared/pacificLifeReturnScenarios";

test("scenario editor recalculates, validates, saves/reloads immutable versions, resets and enforces read-only UI", async () => {
  const dom = new JSDOM("<div id='root'></div>", { url: "http://localhost", pretendToBeVisual: true });
  const globals = globalThis as unknown as Record<string, unknown>;
  for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "Element", "Node", "SVGElement", "MutationObserver", "Event", "MouseEvent", "getComputedStyle"]) {
    Object.defineProperty(globals, key, { configurable: true, writable: true, value: (dom.window as unknown as Record<string, unknown>)[key] });
  }
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const React = await import("react");
  globals.React = React;
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { CompanyConfigProvider } = await import("../client/src/lib/company-config-context");
  const { ProjectReturnScenarios } = await import("../client/src/components/ProjectReturnScenarios");
  const project = { id: `${PACIFIC_RETURN_CONFIG_ID}-PROJ-INV-001`, budgetTotal: "18" };
  const baseline = getPacificReturnAssumptions(project)!;
  const baselineModel = getPacificLifeReturnModel(project)!;
  const rows: PacificLifeReturnScenario[] = [];
  const requests: { method: string; tenant: string | null; body?: any }[] = [];
  let canSave = true;
  let saveFails = false;
  let mount = 0;
  const client = new QueryClient({ defaultOptions: {
    queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
    mutations: { retry: false, gcTime: 0 },
  } });
  client.setQueryData(["/api/white-label/active"], {
    id: PACIFIC_RETURN_CONFIG_ID, companyName: "Pacific Life", isDefault: false,
  });
  client.setQueryData(["/api/auth/capabilities", PACIFIC_RETURN_CONFIG_ID], {
    isAuthenticated: true, role: "editor", canEdit: true, canAdmin: false,
    canManagePlatform: false, permissions: ["tenant:edit"], configId: PACIFIC_RETURN_CONFIG_ID,
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    assert.ok(url.endsWith("/return-scenarios"), `unexpected request ${url}`);
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ method, tenant: new Headers(init?.headers).get("x-config-id"), body });
    if (method === "POST") {
      if (saveFails) return Response.json({ error: "Tenant editor role required" }, { status: 403 });
      const row: PacificLifeReturnScenario = {
        id: `saved-${rows.length + 1}`, version: rows.length + 1,
        name: body.name, createdAt: "2026-09-18T12:00:00Z",
        assumptions: body.assumptions, baselineAssumptions: baseline, baselineModel,
        model: calculatePacificReturnScenario(project, body.assumptions),
      };
      rows.unshift(structuredClone(row));
      return Response.json(row, { status: 201 });
    }
    return Response.json({ canSave, scenarios: rows });
  };
  let confirm = true;
  let confirmations = 0;
  dom.window.confirm = () => { confirmations++; return confirm; };
  const root = createRoot(dom.window.document.getElementById("root")!);
  const pause = () => new Promise(resolve => setTimeout(resolve, 30));
  const flush = async () => { await act(async () => { await pause(); }); };
  const text = () => dom.window.document.body.textContent ?? "";
  const control = (label: string) => {
    const node = dom.window.document.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
    assert.ok(node, `missing ${label}`);
    return node;
  };
  const button = (label: string) => {
    const node = [...dom.window.document.querySelectorAll("button")].find(n => n.textContent?.includes(label));
    assert.ok(node, `missing button ${label}`);
    return node;
  };
  const click = async (label: string) => { await act(async () => { button(label).click(); await pause(); }); await flush(); };
  const input = async (label: string, value: string) => {
    await act(async () => {
      const node = control(label);
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")!.set!;
      setter.call(node, value);
      node.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      node.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      await pause();
    });
  };
  const select = async (value: string) => {
    await act(async () => {
      control("Scenario comparison version").value = value;
      control("Scenario comparison version").dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      await pause();
    });
  };
  const render = async () => {
    await act(async () => {
      root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(CompanyConfigProvider, null,
          React.createElement(ProjectReturnScenarios, { key: mount, project: { ...project }, baselineModel }))));
      await pause();
    });
    await flush();
  };
  try {
    await render();
    assert.equal(dom.window.document.querySelectorAll("input").length, 0, "editor is opt in");
    await click("Explore assumptions");
    await input("Volume 1", "30000");
    await input("Unit value 1", "150");
    await input("Annual operating cost (USD m)", "1.2");
    await input("Initial investment (USD m)", "20");
    await input("Year 1 ramp", "30");
    const expectedInputs = { ...baseline, initialInvestmentMillions: 20, annualOperatingCostMillions: 1.2,
      ramp: [.3, ...baseline.ramp.slice(1)],
      benefitDrivers: [{ volume: 30000, unitValueDollars: 150 }, ...baseline.benefitDrivers.slice(1)] };
    const expected = calculatePacificReturnScenario(project, expectedInputs);
    assert.ok(text().includes(`${expected.roiPercent.toFixed(1)}%`), "draft ROI is recalculated");
    await render();
    assert.equal(control("Volume 1").value, "30000", "equal project refresh does not discard draft");
    await input("Scenario name", "Reviewer case");
    await input("Initial investment (USD m)", "");
    assert.equal(button("Save immutable version").disabled, true, "blank investment is invalid, not zero");
    assert.ok(!text().includes(`${expected.roiPercent.toFixed(1)}%`), "invalid draft hides stale result");
    await input("Initial investment (USD m)", "20");
    await input("Year 1 ramp", "101");
    assert.equal(button("Save immutable version").disabled, true, "out-of-range ramp is rejected");
    await input("Year 1 ramp", "30");
    await click("Save immutable version");
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].assumptions, expectedInputs);
    assert.equal(rows[0].model.roiPercent, expected.roiPercent);
    assert.deepEqual(rows[0].baselineAssumptions, baseline);
    assert.equal(control("Scenario comparison version").value, "saved-1");
    assert.ok(!text().includes("Unsaved local draft"), "saved inputs are not labeled unsaved");
    assert.equal(requests.filter(r => r.method === "POST").length, 1);
    assert.ok(requests.every(r => r.tenant === PACIFIC_RETURN_CONFIG_ID), "requests are explicitly scoped");

    mount++;
    await render();
    await click("Explore assumptions");
    await select("saved-1");
    assert.equal(control("Volume 1").value, "30000", "saved assumptions reload after remount");
    await input("Volume 1", "31000");
    confirm = false;
    await click("Reset to baseline");
    assert.equal(control("Volume 1").value, "31000", "reset cancellation preserves draft");
    confirm = true;
    await click("Reset to baseline");
    assert.ok(confirmations > 0);
    assert.equal(control("Volume 1").value, String(baseline.benefitDrivers[0].volume));
    assert.equal(rows.length, 1, "reset does not delete saved versions");
    assert.deepEqual(getPacificReturnAssumptions(project), baseline, "baseline cannot be mutated");

    await input("Scenario name", "Permission changed");
    saveFails = true;
    await click("Save immutable version");
    assert.match(text(), /Tenant editor role required/);
    assert.equal(rows.length, 1);
    canSave = false;
    await act(async () => { await client.invalidateQueries({ queryKey: ["/api/projects"] }); });
    await flush();
    assert.equal(button("Save immutable version").disabled, true);
    await input("Volume 1", "40000");
    assert.equal(control("Volume 1").value, "40000", "read-only demo can still explore locally");
    assert.equal(requests.some(r => r.method === "PATCH" || r.method === "DELETE"), false);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});