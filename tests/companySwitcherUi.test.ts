import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

test("company selector ignores a saved setup draft and opens the password prompt for a ready company", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/white-label/switch",
    pretendToBeVisual: true,
  });
  const globals = globalThis as unknown as Record<string, unknown>;
  for (const key of [
    "window", "document", "navigator", "HTMLElement", "HTMLInputElement", "HTMLButtonElement",
    "Element", "Node", "SVGElement", "MutationObserver", "CustomEvent", "Event", "MouseEvent",
    "NodeFilter", "DocumentFragment", "getComputedStyle", "localStorage", "location", "history",
  ]) {
    Object.defineProperty(globals, key, {
      configurable: true, writable: true,
      value: (dom.window as unknown as Record<string, unknown>)[key],
    });
  }
  globals.requestAnimationFrame = (callback: FrameRequestCallback) => setTimeout(() => callback(Date.now()), 0);
  globals.addEventListener = dom.window.addEventListener.bind(dom.window);
  globals.removeEventListener = dom.window.removeEventListener.bind(dom.window);
  globals.dispatchEvent = dom.window.dispatchEvent.bind(dom.window);
  globals.cancelAnimationFrame = clearTimeout;
  globals.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  dom.window.localStorage.setItem("white-label-wizard-document-config-id", "old-draft");
  const requests: string[] = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const path = String(url);
    requests.push(path);
    return new Response(JSON.stringify(path === "/api/white-label/configs" ? [
      { id: "ready-company", companyName: "Ready Company", status: "applied", appliedAt: null },
      { id: "current-company", companyName: "Current Company", status: "applied", appliedAt: "2026-10-01T00:00:00Z" },
    ] : []), { headers: { "Content-Type": "application/json" } });
  };
  const React = await import("react");
  globals.React = React;
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { default: Wizard }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/pages/WhiteLabelWizardPage"),
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const root = createRoot(dom.window.document.getElementById("root")!);
  try {
    await React.act(async () => {
      root.render(React.createElement(QueryClientProvider, { client }, React.createElement(Wizard)));
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
    assert.match(dom.window.document.body.textContent!, /Client Dashboard Manager/);
    assert.equal(dom.window.document.querySelector('[data-testid="text-wizard-title"]')?.textContent, "Switch Company");
    assert.equal(dom.window.document.querySelector('[data-testid="step-indicator-2"]'), null);
    assert.equal(requests.some(path => path.includes("/config/old-draft")), false);
    assert.equal(dom.window.document.querySelector('[data-testid="input-document-upload"]'), null);
    const readyButton = dom.window.document.querySelector('[data-testid="button-activate-ready-company"]');
    assert.ok(readyButton, "Ready company has a launch action");
    await React.act(async () => { readyButton.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })); });
    assert.ok(dom.window.document.querySelector('[data-testid="input-company-switch-password"]'));
    assert.match(dom.window.document.querySelector('[role="dialog"]')?.textContent || "", /Ready Company/);
  } finally {
    await React.act(async () => root.unmount());
    client.clear();
    globalThis.fetch = previousFetch;
    dom.window.close();
  }
});
