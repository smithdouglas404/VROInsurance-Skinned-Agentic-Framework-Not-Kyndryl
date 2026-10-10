import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

function installDom() {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost",
    pretendToBeVisual: true,
  });
  const globals = globalThis as unknown as Record<string, unknown>;
  for (const key of [
    "window", "document", "navigator", "HTMLElement", "HTMLButtonElement",
    "HTMLInputElement", "Element", "Node", "SVGElement", "MutationObserver",
    "CustomEvent", "Event", "MouseEvent", "NodeFilter", "DocumentFragment", "getComputedStyle",
  ]) {
    Object.defineProperty(globals, key, {
      configurable: true,
      value: (dom.window as unknown as Record<string, unknown>)[key],
      writable: true,
    });
  }
  globals.requestAnimationFrame = (callback: FrameRequestCallback) =>
    setTimeout(() => callback(Date.now()), 0);
  globals.cancelAnimationFrame = clearTimeout;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  return dom;
}

const layout = (
  effectiveWidgets: string[] | null = ["delivery-risk", "delivery-budget", "dash-cycle-time"],
) => ({
  section: "delivery" as const,
  availableWidgets: ["delivery-risk", "delivery-budget", "dash-cycle-time"],
  defaultWidgets: ["delivery-risk", "delivery-budget", "dash-cycle-time"],
  effectiveWidgets,
  customized: effectiveWidgets !== null,
});

const capabilities = (configId: string, role: "admin" | "viewer" = "viewer") => ({
  isAuthenticated: true,
  role,
  canEdit: role === "admin",
  canAdmin: role === "admin",
  canManagePlatform: false,
  permissions: role === "admin" ? ["tenant:edit", "tenant:admin"] : ["tenant:view"],
  configId,
});

test("personal section dialog saves show/hide/order, cancels, resets, preserves empty layouts and reports errors", { concurrency: false }, async () => {
  const dom = installDom();
  const React = await import("react");
  (globalThis as unknown as Record<string, unknown>).React = React;
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { CompanyConfigProvider, DEFAULT_COMPANY_CONFIG } =
    await import("../client/src/lib/company-config-context");
  const { SectionLayoutControls } =
    await import("../client/src/components/SectionLayoutControls");

  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  const active = { ...DEFAULT_COMPANY_CONFIG, id: "tenant-a", companySlug: "tenant-a", isDefault: false };
  client.setQueryData(["/api/white-label/active"], active);
  client.setQueryData(["/api/auth/user"], { id: "user-a", email: "a@example.test" });
  client.setQueryData(["/api/auth/capabilities", "tenant-a"], capabilities("tenant-a"));
  const keyA = ["/api/layouts/sections", "delivery", "tenant-a", "user-a"];
  client.setQueryData(keyA, layout());

  const requests: Array<{ url: string; method: string; body?: unknown; tenant: string | null }> = [];
  let putResponse = layout(["dash-cycle-time", "delivery-budget"]);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    requests.push({
      url,
      method,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      tenant: new Headers(init?.headers).get("x-config-id"),
    });
    if (method === "PUT") return Response.json(putResponse);
    if (method === "DELETE") return Response.json(layout(null));
    return Response.json(layout());
  };

  const root = createRoot(dom.window.document.getElementById("root")!);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 25));
  const button = (text: string) =>
    Array.from(dom.window.document.querySelectorAll("button"))
      .find((item) => item.textContent?.trim().includes(text)) as HTMLButtonElement | undefined;
  const control = (label: string) =>
    dom.window.document.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement | null;
  const click = async (element: HTMLElement | undefined | null) => {
    assert.ok(element, "expected clickable control");
    await act(async () => {
      element.click();
      await pause();
    });
  };
  const render = async () => {
    await act(async () => {
      root.render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(
            CompanyConfigProvider,
            null,
            React.createElement(SectionLayoutControls, { section: "delivery" }),
          ),
        ),
      );
      await pause();
    });
  };

  try {
    await render();
    await click(button("Customize"));
    await click(control("Move Cycle Time up"));
    await click(control("Show Delivery Risk"));
    await click(button("Save my view"));
    assert.deepEqual(requests.at(-1), {
      url: "/api/layouts/sections/delivery",
      method: "PUT",
      body: { widgets: ["dash-cycle-time", "delivery-budget"] },
      tenant: "tenant-a",
    });

    await click(button("Customize"));
    await click(control("Show Delivery Budget"));
    await click(button("Cancel"));
    await click(button("Customize"));
    assert.equal(control("Show Delivery Budget")?.getAttribute("data-state"), "checked",
      "Cancel discards the unsaved hidden state");
    await click(button("Reset to company default"));
    assert.equal(requests.at(-1)?.method, "DELETE");
    assert.equal(requests.at(-1)?.tenant, "tenant-a");

    client.setQueryData(keyA, {
      ...layout([]),
      availableWidgets: [],
      defaultWidgets: [],
    });
    await click(button("Customize"));
    assert.equal(dom.window.document.querySelectorAll('[role="checkbox"]').length, 0,
      "an explicitly empty approved/personal layout does not resurrect the registry");
    putResponse = { ...layout([]), availableWidgets: [], defaultWidgets: [] };
    await click(button("Save my view"));
    assert.deepEqual(requests.at(-1)?.body, { widgets: [] });

    client.setQueryData(keyA, layout());
    globalThis.fetch = async (_input, init) => {
      if (init?.method === "PUT") {
        return Response.json({ error: "Layout permission was revoked" }, { status: 403 });
      }
      return Response.json(layout());
    };
    await click(button("Customize"));
    await click(button("Save my view"));
    assert.match(dom.window.document.querySelector("[role=alert]")?.textContent ?? "",
      /Layout permission was revoked/);
    assert.ok(button("Save my view"), "failed saves keep the draft dialog open");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});

test("a deferred personal save remains scoped after tenant and user identities switch", { concurrency: false }, async () => {
  const dom = installDom();
  const React = await import("react");
  (globalThis as unknown as Record<string, unknown>).React = React;
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { CompanyConfigProvider, DEFAULT_COMPANY_CONFIG } =
    await import("../client/src/lib/company-config-context");
  const { useSectionLayout } =
    await import("../client/src/hooks/useSectionLayout");
  function SaveHarness() {
    const sectionLayout = useSectionLayout("delivery");
    return React.createElement("button", {
      disabled: sectionLayout.isLoading || !sectionLayout.isAuthenticated,
      onClick: () => { void sectionLayout.save(["delivery-risk"]); },
    }, "Start deferred save");
  }
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  client.setQueryData(["/api/white-label/active"], {
    ...DEFAULT_COMPANY_CONFIG, id: "tenant-a", companySlug: "tenant-a", isDefault: false,
  });
  client.setQueryData(["/api/auth/user"], { id: "user-a" });
  client.setQueryData(["/api/auth/capabilities", "tenant-a"], capabilities("tenant-a"));
  client.setQueryData(["/api/auth/capabilities", "tenant-b"], capabilities("tenant-b"));
  const keyA = ["/api/layouts/sections", "delivery", "tenant-a", "user-a"];
  const keyB = ["/api/layouts/sections", "delivery", "tenant-b", "user-b"];
  client.setQueryData(keyA, layout());
  client.setQueryData(keyB, layout(["delivery-budget"]));
  let resolveSave!: (response: Response) => void;
  let deferredRequestTenant: string | null = null;
  let currentUser = { id: "user-a" };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === "/api/auth/user") return Response.json(currentUser);
    if (url === "/api/auth/capabilities") {
      const tenantId = currentUser.id === "user-b" ? "tenant-b" : "tenant-a";
      return Response.json(capabilities(tenantId));
    }
    if (url === "/api/white-label/active") {
      return Response.json({
        ...DEFAULT_COMPANY_CONFIG, id: "tenant-a", companySlug: "tenant-a", isDefault: false,
      });
    }
    if (init?.method === "PUT") {
      deferredRequestTenant = new Headers(init.headers).get("x-config-id");
      return new Promise((resolve) => { resolveSave = resolve; });
    }
    return Response.json(layout());
  };
  const root = createRoot(dom.window.document.getElementById("root")!);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 50));
  const findButton = (text: string) => Array.from(dom.window.document.querySelectorAll("button"))
    .find((item) => item.textContent?.includes(text)) as HTMLButtonElement;
  try {
    await act(async () => {
      root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(CompanyConfigProvider, null,
          React.createElement(SaveHarness))));
      await pause();
    });
    await act(async () => { await pause(); });
    assert.equal(findButton("Start deferred save").disabled, false, dom.window.document.body.textContent ?? "");
    await act(async () => { findButton("Start deferred save").click(); await pause(); });
    await act(async () => {
      currentUser = { id: "user-b" };
      client.setQueryData(["/api/auth/user"], { id: "user-b" });
      client.setQueryData(["/api/white-label/active"], {
        ...DEFAULT_COMPANY_CONFIG, id: "tenant-b", companySlug: "tenant-b", isDefault: false,
      });
      await pause();
    });
    assert.equal(deferredRequestTenant, "tenant-a");
    const userBDataBeforeOldResponse = client.getQueryData(keyB);
    resolveSave(Response.json(layout(["delivery-risk"])));
    await act(async () => { await pause(); });
    assert.deepEqual(client.getQueryData(keyB), userBDataBeforeOldResponse,
      "the old response never overwrites the new user's cache");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});

test("admin company policy disables unauthorized editing and surfaces save failures", { concurrency: false }, async () => {
  const dom = installDom();
  const React = await import("react");
  (globalThis as unknown as Record<string, unknown>).React = React;
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { CompanySectionPolicy } = await import("../client/src/pages/AdminWidgetGalleryPage");
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  const originalFetch = globalThis.fetch;
  let mode: "unauthorized" | "save-error" = "unauthorized";
  globalThis.fetch = async (_input, init) => {
    if (mode === "unauthorized") return new Response("", { status: 401 });
    if (init?.method === "PUT") {
      return Response.json({ error: "Only tenant admins may update the catalog" }, { status: 403 });
    }
    return Response.json(layout(null));
  };
  const root = createRoot(dom.window.document.getElementById("root")!);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 60));
  const save = () => Array.from(dom.window.document.querySelectorAll("button"))
    .find((item) => item.textContent?.includes("Save company default")) as HTMLButtonElement;
  try {
    await act(async () => {
      root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(CompanySectionPolicy, { section: "delivery", configId: "tenant-denied", canAdmin: false })));
      await pause();
    });
    await act(async () => { await pause(); });
    assert.match(dom.window.document.querySelector("[role=alert]")?.textContent ?? "",
      /Company policy management is unavailable in this public demo/);
    assert.equal(save().disabled, true);

    mode = "save-error";
    await act(async () => {
      root.render(React.createElement(QueryClientProvider, { client },
        React.createElement(CompanySectionPolicy, { key: "allowed", section: "delivery", configId: "tenant-allowed", canAdmin: true })));
      await pause();
    });
    await act(async () => { await pause(); });
    assert.equal(save().disabled, false, dom.window.document.body.textContent ?? "");
    await act(async () => { save().click(); await pause(); });
    assert.match(dom.window.document.querySelector("[role=alert]")?.textContent ?? "",
      /Only tenant admins may update the catalog/);
  } finally {
    await act(async () => root.unmount());
    client.clear();
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});