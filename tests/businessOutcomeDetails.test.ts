import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Root } from "react-dom/client";

const h = React.createElement;
const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
Object.assign(globalThis, {
  React,
  window: dom.window,
  document: dom.window.document,
  navigator: dom.window.navigator,
  location: dom.window.location,
  history: dom.window.history,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLSelectElement: dom.window.HTMLSelectElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  HTMLButtonElement: dom.window.HTMLButtonElement,
  Node: dom.window.Node,
  NodeFilter: dom.window.NodeFilter,
  Event: dom.window.Event,
  CustomEvent: dom.window.CustomEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  addEventListener: dom.window.addEventListener.bind(dom.window),
  removeEventListener: dom.window.removeEventListener.bind(dom.window),
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { createRoot } = await import("react-dom/client");
const { BusinessOutcomeWidgets } = await import("../client/src/components/BusinessOutcomeWidgets");
const { CompanyConfigProvider, DEFAULT_COMPANY_CONFIG } = await import("../client/src/lib/company-config-context");

const outcomes = {
  configId: DEFAULT_COMPANY_CONFIG.id,
  asOf: "2025-02-01",
  cards: [{
    id: "business-return" as const, title: "Business return", value: "3.4×", valueLabel: "return", breakdown: [],
    detail: "Return from approved project cases.", actionLabel: "Inspect assumptions",
    comparison: { period: "Five-year projection", baseline: "0% break-even", target: "Required-return hurdle pending", current: "Projected return", variance: "-14 pp vs break-even", varianceTone: "negative" as const },
    calculation: { formula: "Benefits ÷ investment", substitution: "$3.4m ÷ $1m", inputs: [{ label: "Realized benefits", value: "$3.4m" }] },
    rows: [{
      id: "project-alpha", title: "Project Alpha", value: "-14%", href: "/project/alpha",
      comparison: { period: "Five-year projection", baseline: "0% break-even", target: "Required-return hurdle pending", current: "-14% projected", variance: "-14 pp vs break-even", varianceTone: "negative" as const },
      source: { label: "Project model", href: "/project/alpha/model" },
      calculation: { formula: "Benefits ÷ spend", inputs: [{ label: "Spend", value: "$400k" }] },
      children: [{ id: "kr-1", title: "KR: automate intake", value: "$180k", source: { label: "Operating assumptions" } }],
    }],
  }, {
    id: "business-goals" as const, title: "Strategic goals", value: "Awaiting entry", valueLabel: "progress",
    breakdown: [{ label: "tracked goals", value: "Not recorded" }], detail: "Planning only — progress not reported.",
    actionLabel: "Review goals",
    comparison: { period: "FY2026", baseline: "Not reported (not used for target attainment)", target: "Awaiting entry", current: "Awaiting entry", variance: "Not reported" },
    rows: [{
      id: "missing-okr", title: "Improve claims response", value: "Awaiting entry", target: "Not recorded", status: "not-set",
      comparison: { period: "FY2026", baseline: "Not reported", target: "Awaiting entry", current: "Awaiting entry", variance: "Not reported" },
    }],
  }],
};

const response = (payload: unknown) => ({ ok: true, json: async () => payload }) as Response;
const records = { configId: DEFAULT_COMPANY_CONFIG.id, canEdit: false, subjects: [], records: [] };

function change(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof dom.window.HTMLSelectElement
    ? dom.window.HTMLSelectElement.prototype
    : element instanceof dom.window.HTMLTextAreaElement
      ? dom.window.HTMLTextAreaElement.prototype
      : dom.window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
  element.dispatchEvent(new dom.window.Event(element instanceof dom.window.HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

async function waitFor(selector: string) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const element = document.querySelector(selector);
    if (element) return element as HTMLElement;
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); });
  }
  throw new Error(`Missing ${selector}`);
}

function renderWidget(client: QueryClient) {
  return h(QueryClientProvider, { client },
    h(CompanyConfigProvider, null, h(BusinessOutcomeWidgets)),
  );
}

test("business outcome details open, expand distinct formulas and child drivers, and close", { concurrency: false }, async () => {
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    const path = String(url);
    if (path.includes("business-outcome-records")) return response(records);
    return response(path.includes("business-outcomes") ? outcomes : DEFAULT_COMPANY_CONFIG);
  }) as typeof fetch;
  const root: Root = createRoot(document.getElementById("root")!);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { root.render(renderWidget(client)); });

  const detailButton = await waitFor("[data-testid='button-business-return-details']");
  const cardComparison = await waitFor("[data-testid='business-outcome-comparison']");
  assert.match(cardComparison.textContent ?? "", /0% break-even/);
  assert.match(cardComparison.textContent ?? "", /Required-return hurdle pending/);
  assert.ok(cardComparison.querySelector("dd.text-red-700"));
  await act(async () => { detailButton.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })); });
  await waitFor("[data-testid='business-outcome-calculation']");
  assert.match(document.body.textContent ?? "", /How this is calculated/);
  assert.match(document.body.textContent ?? "", /Benefits ÷ investment/);

  const expander = document.querySelector("[data-testid='button-expand-business-outcome-row-project-alpha']") as HTMLButtonElement;
  assert.equal(expander.getAttribute("aria-expanded"), "false");
  await act(async () => { expander.click(); });
  assert.equal(expander.getAttribute("aria-expanded"), "true");
  assert.match(document.body.textContent ?? "", /Benefits ÷ spend/);
  const projectRow = document.querySelector("[data-testid='business-outcome-row-project-alpha']")!;
  assert.ok(projectRow.querySelector("p.text-red-700"));
  assert.match(projectRow.querySelector("[data-testid='business-outcome-comparison']")?.textContent ?? "", /-14 pp vs break-even/);
  assert.ok(document.querySelector("[data-testid='business-outcome-children-project-alpha']"));
  assert.equal(document.querySelector("[data-testid='business-outcome-source-link']")?.getAttribute("href"), "/project/alpha/model");

  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  assert.equal(document.querySelector("[data-testid='business-outcome-detail-sheet']"), null);
  await act(async () => { root.unmount(); });
});

test("business outcome screens omit internal missing-data labels while keeping the measure name", { concurrency: false }, async () => {
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    const path = String(url);
    if (path.includes("business-outcome-records")) return response(records);
    return response(path.includes("business-outcomes") ? outcomes : DEFAULT_COMPANY_CONFIG);
  }) as typeof fetch;
  const root: Root = createRoot(document.getElementById("root")!);
  await act(async () => { root.render(renderWidget(new QueryClient({ defaultOptions: { queries: { retry: false } } }))); });

  const openDetails = await waitFor("[data-testid='button-business-goals-details']");
  assert.doesNotMatch(document.body.textContent ?? "", /Awaiting entry|Not reported|Not recorded|Planning only/i);
  await act(async () => { openDetails.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })); });
  await waitFor("[data-testid='business-outcome-row-missing-okr']");
  assert.match(document.body.textContent ?? "", /Improve claims response/);
  assert.doesNotMatch(document.body.textContent ?? "", /Awaiting entry|Not reported|Not recorded|Planning only/i);

  await act(async () => { root.unmount(); });
});

test("business outcome widget renders its empty and retryable error states", { concurrency: false }, async () => {
  const rootElement = document.getElementById("root")!;
  let fail = false;
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    const path = String(url);
    if (path.includes("business-outcome-records")) return response(records);
    return path.includes("business-outcomes")
      ? (fail ? ({ ok: false } as Response) : response({ ...outcomes, cards: [] }))
      : response(DEFAULT_COMPANY_CONFIG);
  }) as typeof fetch;
  const root: Root = createRoot(rootElement);
  await act(async () => { root.render(renderWidget(new QueryClient({ defaultOptions: { queries: { retry: false } } }))); });
  await waitFor("[data-testid='business-outcomes-empty']");
  await act(async () => { root.unmount(); });

  fail = true;
  const errorRoot: Root = createRoot(rootElement);
  await act(async () => { errorRoot.render(renderWidget(new QueryClient({ defaultOptions: { queries: { retry: false } } }))); });
  const retry = await waitFor("[data-testid='business-outcomes-error'] button");
  assert.equal(retry.textContent, "Retry");
  await act(async () => { errorRoot.unmount(); });
});

test("read-only outcome values remain local to the tenant cache and never issue writes", { concurrency: false }, async () => {
  const methods: string[] = [];
  const benefits = {
    configId: DEFAULT_COMPANY_CONFIG.id,
    asOf: "2025-02-01",
    cards: [{
      id: "business-benefits" as const,
      title: "Benefits",
      value: "$10",
      valueLabel: "model",
      breakdown: [],
      detail: "Model benefits",
      actionLabel: "Details",
      rows: [],
    }],
  };
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    methods.push(init?.method ?? "GET");
    const path = String(url);
    if (path.includes("business-outcome-records")) return response({
      configId: DEFAULT_COMPANY_CONFIG.id,
      canEdit: false,
      subjects: [{ kind: "benefits", id: "benefits-total", name: "Benefits", unit: "USD", direction: "higher" }],
      records: [],
    });
    return response(path.includes("business-outcomes") ? benefits : DEFAULT_COMPANY_CONFIG);
  }) as typeof fetch;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => root.render(renderWidget(client)));
  await waitFor("[data-testid='outcome-records-controls']");
  const localButton = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Try local values")) as HTMLButtonElement;
  await act(async () => localButton.click());
  for (const [selector, value] of [
    ["#outcome-period-start", "2025-01-01"],
    ["#outcome-period-end", "2025-03-31"],
    ["#outcome-baseline", "0"],
    ["#outcome-target", "20"],
    ["#outcome-actual", "15"],
    ["#outcome-evidence", "Local quarterly review"],
  ]) await act(async () => change(container.querySelector(selector)!, value));
  await act(async () => (container.querySelector("form") as HTMLFormElement).dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));

  const local = client.getQueryData<any[]>(["business-outcome-local-records", DEFAULT_COMPANY_CONFIG.id]);
  assert.equal(local?.length, 1);
  assert.equal(local?.[0].actual, 15);
  assert.ok(methods.every((method) => method === "GET"), `read-only editor made a remote write: ${methods.join(", ")}`);
  assert.match(container.querySelector("[data-testid='business-outcome-business-benefits']")?.textContent ?? "", /\$15/);
  assert.equal(client.getQueryData(["business-outcome-local-records", "other-tenant"]), undefined);
  await act(async () => root.unmount());
  container.remove();
});

test("authorized creates use the active tenant and invalidate both tenant queries", { concurrency: false }, async () => {
  let outcomeGets = 0;
  let recordGets = 0;
  let postedTenant: string | null = null;
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url);
    if (path.includes("business-outcome-records")) {
      if (init?.method === "POST") {
        postedTenant = new Headers(init.headers).get("x-config-id");
        return response({ record: {} });
      }
      recordGets += 1;
      return response({
        configId: DEFAULT_COMPANY_CONFIG.id,
        canEdit: true,
        subjects: [{ kind: "benefits", id: "benefits-total", name: "Benefits", unit: "USD", direction: "higher" }],
        records: [],
      });
    }
    if (path.includes("business-outcomes")) {
      outcomeGets += 1;
      return response({
        configId: DEFAULT_COMPANY_CONFIG.id,
        asOf: "2025-02-01",
        cards: [{ id: "business-benefits", title: "Benefits", value: "$10", valueLabel: "model", breakdown: [], detail: "Model benefits", actionLabel: "Details", rows: [] }],
      });
    }
    return response(DEFAULT_COMPANY_CONFIG);
  }) as typeof fetch;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => root.render(renderWidget(client)));
  await waitFor("[data-testid='outcome-records-controls']");
  const manage = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Manage outcome records")) as HTMLButtonElement;
  await act(async () => manage.click());
  for (const [selector, value] of [
    ["#outcome-period-start", "2025-01-01"],
    ["#outcome-period-end", "2025-03-31"],
    ["#outcome-target", "20"],
    ["#outcome-actual", "15"],
    ["#outcome-evidence", "Signed finance review"],
  ]) await act(async () => change(container.querySelector(selector)!, value));
  await act(async () => (container.querySelector("form") as HTMLFormElement).dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(postedTenant, DEFAULT_COMPANY_CONFIG.id);
  assert.ok(recordGets >= 2, "record query should refetch after persistence");
  assert.ok(outcomeGets >= 2, "base outcome query should refetch after persistence");
  assert.equal(client.getQueryData<any[]>(["business-outcome-local-records", DEFAULT_COMPANY_CONFIG.id])?.length, 0);
  await act(async () => root.unmount());
  container.remove();
});