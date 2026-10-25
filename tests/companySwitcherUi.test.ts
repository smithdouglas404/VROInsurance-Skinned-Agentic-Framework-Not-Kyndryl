import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

test("switch route validates access, then switches directly when a company is selected", async () => {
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
  globals.cancelAnimationFrame = clearTimeout;
  globals.addEventListener = dom.window.addEventListener.bind(dom.window);
  globals.removeEventListener = dom.window.removeEventListener.bind(dom.window);
  globals.dispatchEvent = dom.window.dispatchEvent.bind(dom.window);
  globals.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  dom.window.localStorage.setItem("white-label-wizard-document-config-id", "old-draft");
  const requests: Array<{ path: string; method: string }> = [];
  const previousFetch = globalThis.fetch;
  const previousSetInterval = globalThis.setInterval;
  globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
    const timer = previousSetInterval(...args);
    (timer as unknown as { unref?: () => void }).unref?.();
    return timer;
  }) as typeof setInterval;
  globalThis.fetch = async (url, init) => {
    const path = String(url);
    const method = init?.method ?? "GET";
    requests.push({ path, method });
    if (path === "/api/white-label/switch/access") {
      return new Response(JSON.stringify({ authorized: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify(path === "/api/white-label/switch/configs" ? [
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
  // JSDOM activates browser mutation-cache timers (five minutes by default).
  // Disabling only query GC leaves auth/switch mutations holding the Node worker open.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  const root = createRoot(dom.window.document.getElementById("root")!);
  try {
    await React.act(async () => {
      root.render(React.createElement(QueryClientProvider, { client }, React.createElement(Wizard)));
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
    assert.match(dom.window.document.body.textContent!, /Verify company-switch access/);
    assert.equal(dom.window.document.querySelector('[data-testid="text-step0-title"]'), null);
    assert.ok(dom.window.document.querySelector('[data-testid="input-company-switch-access-password"]'));
    assert.equal(requests.some(request => request.path.includes("/config/old-draft")), false);
    assert.equal(dom.window.document.querySelector('[data-testid="input-document-upload"]'), null);
    assert.equal(requests.some(request => request.path === "/api/white-label/switch/configs"), false);
    assert.equal(requests.some(request => request.path === "/api/white-label/switch/research-queue"), false);

    const passwordInput = dom.window.document.querySelector(
      '[data-testid="input-company-switch-access-password"]',
    ) as HTMLInputElement;
    const valueSetter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")?.set;
    assert.ok(valueSetter);
    await React.act(async () => {
      valueSetter.call(passwordInput, "test-only-passphrase");
      passwordInput.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    await React.act(async () => {
      (dom.window.document.querySelector(
        '[data-testid="button-authorize-company-switch"]',
      ) as HTMLButtonElement).click();
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    assert.match(dom.window.document.body.textContent!, /Client Dashboard Manager/);
    assert.equal(dom.window.document.querySelector('[data-testid="text-wizard-title"]')?.textContent, "Switch Company");
    assert.equal(requests.filter(request => request.path === "/api/white-label/switch/access").length, 1);
    assert.equal(requests.find(request => request.path === "/api/white-label/switch/access")?.method, "POST");
    assert.equal(requests.some(request => request.path === "/api/white-label/switch/configs"), true);
    assert.equal(requests.some(request => request.path === "/api/white-label/switch/research-queue"), true);
    assert.equal(dom.window.document.querySelector('[data-testid="input-company-switch-access-password"]'), null);
    assert.equal(dom.window.document.querySelector('[data-testid="input-document-upload"]'), null);
    assert.equal(requests.some(request => request.path === "/api/white-label/switch/ready-company"), false);
    assert.equal(dom.window.document.querySelector('[role="dialog"]'), null);

    await React.act(async () => {
      (dom.window.document.querySelector(
        '[data-testid="card-company-ready-company"]',
      ) as HTMLDivElement).click();
      await new Promise(resolve => setTimeout(resolve, 100));
    });

    assert.equal(
      requests.some(request =>
        request.path === "/api/white-label/switch/ready-company" && request.method === "POST",
      ),
      true,
    );
    assert.equal(dom.window.document.querySelector('[data-testid="button-confirm-company-switch"]'), null);
  } finally {
    await React.act(async () => root.unmount());
    client.clear();
    globalThis.fetch = previousFetch;
    globalThis.setInterval = previousSetInterval;
    dom.window.close();
  }
});
