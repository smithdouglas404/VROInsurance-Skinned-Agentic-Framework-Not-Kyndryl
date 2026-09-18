import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot, type Root } from "react-dom/client";

const h = React.createElement;
const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  navigator: dom.window.navigator,
  location: dom.window.location,
  history: dom.window.history,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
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

const { BusinessOutcomeWidgets } = await import("../client/src/components/BusinessOutcomeWidgets");
const { CompanyConfigProvider, DEFAULT_COMPANY_CONFIG } = await import("../client/src/lib/company-config-context");

const outcomes = {
  configId: DEFAULT_COMPANY_CONFIG.id,
  asOf: "2025-02-01",
  cards: [{
    id: "business-return" as const, title: "Business return", value: "3.4×", valueLabel: "return", breakdown: [],
    detail: "Return from approved project cases.", actionLabel: "Inspect assumptions",
    calculation: { formula: "Benefits ÷ investment", substitution: "$3.4m ÷ $1m", inputs: [{ label: "Realized benefits", value: "$3.4m" }] },
    rows: [{
      id: "project-alpha", title: "Project Alpha", value: "2.8×", href: "/project/alpha",
      source: { label: "Project model", href: "/project/alpha/model" },
      calculation: { formula: "Benefits ÷ spend", inputs: [{ label: "Spend", value: "$400k" }] },
      children: [{ id: "kr-1", title: "KR: automate intake", value: "$180k", source: { label: "Operating assumptions" } }],
    }],
  }],
};

const response = (payload: unknown) => ({ ok: true, json: async () => payload }) as Response;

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
  globalThis.fetch = (async (url: RequestInfo | URL) => response(String(url).includes("business-outcomes") ? outcomes : DEFAULT_COMPANY_CONFIG)) as typeof fetch;
  const root: Root = createRoot(document.getElementById("root")!);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { root.render(renderWidget(client)); });

  const detailButton = await waitFor("[data-testid='button-business-return-details']");
  await act(async () => { detailButton.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })); });
  await waitFor("[data-testid='business-outcome-calculation']");
  assert.match(document.body.textContent ?? "", /How this is calculated/);
  assert.match(document.body.textContent ?? "", /Benefits ÷ investment/);

  const expander = document.querySelector("[data-testid='button-expand-business-outcome-row-project-alpha']") as HTMLButtonElement;
  assert.equal(expander.getAttribute("aria-expanded"), "false");
  await act(async () => { expander.click(); });
  assert.equal(expander.getAttribute("aria-expanded"), "true");
  assert.match(document.body.textContent ?? "", /Benefits ÷ spend/);
  assert.ok(document.querySelector("[data-testid='business-outcome-children-project-alpha']"));
  assert.equal(document.querySelector("[data-testid='business-outcome-source-link']")?.getAttribute("href"), "/project/alpha/model");

  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  assert.equal(document.querySelector("[data-testid='business-outcome-detail-sheet']"), null);
  await act(async () => { root.unmount(); });
});

test("business outcome widget renders its empty and retryable error states", { concurrency: false }, async () => {
  const rootElement = document.getElementById("root")!;
  let fail = false;
  globalThis.fetch = (async (url: RequestInfo | URL) => String(url).includes("business-outcomes")
    ? (fail ? ({ ok: false } as Response) : response({ ...outcomes, cards: [] }))
    : response(DEFAULT_COMPANY_CONFIG)) as typeof fetch;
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