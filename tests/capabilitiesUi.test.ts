import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
  url: "http://localhost/dashboard",
  pretendToBeVisual: true,
});
const globals = globalThis as unknown as Record<string, unknown>;
for (const key of [
  "window", "document", "navigator", "localStorage", "sessionStorage", "HTMLElement",
  "HTMLAnchorElement", "Node", "Element", "Event", "CustomEvent", "MutationObserver",
  "getComputedStyle", "location", "history",
]) {
  globals[key] = (dom.window as unknown as Record<string, unknown>)[key];
}
globals.IS_REACT_ACT_ENVIRONMENT = true;
globals.addEventListener = dom.window.addEventListener.bind(dom.window);
globals.removeEventListener = dom.window.removeEventListener.bind(dom.window);
globals.dispatchEvent = dom.window.dispatchEvent.bind(dom.window);
globals.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
dom.window.matchMedia = () => ({
  matches: false, media: "", onchange: null,
  addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
  dispatchEvent: () => false,
});
globals.matchMedia = dom.window.matchMedia;
globals.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globals.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);

const company = (id: string) => ({
  id,
  companyName: id,
  primaryColor: "#123456",
  secondaryColor: "#456789",
  accentColor: "#900000",
  currency: "USD",
  divisionsData: [],
  projectsData: [],
  autonomyMode: "hitl",
});

const capability = (configId: string, role: "admin" | "editor" | "viewer" | null) => ({
  isAuthenticated: role !== null,
  role,
  canEdit: role === "admin" || role === "editor",
  canAdmin: role === "admin",
  canManagePlatform: false,
  permissions: role === "admin" || role === "editor" ? ["tenant:edit"] : [],
  configId,
});

test("wizard gate preserves unsaved files and draft without a job id across access loss", async () => {
  const React = await import("react");
  globals.React = React;
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { EditAccessGate }] = await Promise.all([
    import("react-dom/client"), import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"), import("../client/src/components/AuthAccessNotice"),
  ]);
  dom.window.history.replaceState({}, "", "/white-label");
  document.body.innerHTML = "<div id='root'></div>";
  let allowed = true;
  let mounts = 0;
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    assert.equal(init?.method || "GET", "GET");
    calls.push(String(input));
    if (String(input) === "/api/white-label/active") return Response.json(company("tenant-a"));
    if (String(input) === "/api/auth/capabilities") return Response.json({
      ...capability("tenant-a", allowed ? "admin" : null), canManagePlatform: allowed,
    });
    throw new Error(`Unexpected request: ${input}`);
  };
  function Draft() {
    const [draft] = React.useState(() => {
      mounts++;
      return { name: "Unsaved company", file: new File(["report"], "annual.pdf"), jobId: null };
    });
    return React.createElement("div", { "data-testid": "preserved-draft" }, `${draft.name}: ${draft.file.name}`);
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const root = createRoot(document.getElementById("root")!);
  try {
    await React.act(async () => root.render(
      React.createElement(QueryClientProvider, { client },
        React.createElement(CompanyConfigProvider, null,
          React.createElement(EditAccessGate, { platform: true, children: React.createElement(Draft) }))),
    ));
    await waitFor(React, () => mounts === 1, "wizard was not admitted");
    const draft = document.querySelector("[data-testid='preserved-draft']")!;
    allowed = false;
    await React.act(async () => { await client.refetchQueries({ queryKey: ["/api/auth/capabilities"] }); });
    await waitFor(React, () => !!document.querySelector("[data-testid='edit-access-gate']"), "gate did not close");
    assert.equal(draft.parentElement?.hidden, true, "mutations must be inaccessible while access is lost");
    assert.ok(document.querySelector("[data-testid='edit-access-gate']"));
    assert.equal(document.querySelector("a[href='/api/login']")?.getAttribute("target"), "_blank");
    allowed = true;
    const reconnect = Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Reconnect access")!;
    await React.act(async () => { reconnect.click(); await new Promise(resolve => setTimeout(resolve, 50)); });
    await waitFor(React, () => !draft.parentElement?.hidden, "access did not recover");
    assert.equal(mounts, 1, "draft and File objects must never be remounted");
    assert.equal(document.querySelector("[data-testid='preserved-draft']"), draft);
    assert.ok(calls.every(url => ["/api/white-label/active", "/api/auth/capabilities"].includes(url)));
  } finally {
    await React.act(async () => root.unmount());
    client.clear();
    globalThis.fetch = originalFetch;
    dom.window.history.replaceState({}, "", "/dashboard");
  }
});

async function waitFor(React: typeof import("react"), predicate: () => boolean, message: string) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (predicate()) return;
    await React.act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  }
  assert.fail(message);
}

test("access notice fails closed for loading, anonymous, viewer, and errors, then hides for editors", async () => {
  const React = await import("react");
  globals.React = React;
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { AuthAccessNotice }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"),
    import("../client/src/components/AuthAccessNotice"),
  ]);

  for (const scenario of ["loading", "anonymous", "viewer", "failure", "editor"] as const) {
    document.body.innerHTML = "<div id='root'></div>";
    let resolveActive: ((response: Response) => void) | undefined;
    const activeResponse = scenario === "loading"
      ? new Promise<Response>((resolve) => { resolveActive = resolve; })
      : Promise.resolve(Response.json(company("tenant-a")));
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url === "/api/white-label/active") return activeResponse;
      if (url === "/api/auth/capabilities") {
        if (scenario === "failure") return new Response("unavailable", { status: 503 });
        return Response.json(capability("tenant-a", scenario === "editor" ? "editor" : scenario === "viewer" ? "viewer" : null));
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const root = createRoot(document.getElementById("root")!);
    try {
      await React.act(async () => root.render(
        React.createElement(QueryClientProvider, { client },
          React.createElement(CompanyConfigProvider, null, React.createElement(AuthAccessNotice))),
      ));
      if (scenario === "loading") {
        assert.match(document.body.textContent!, /Checking edit access/);
        assert.equal(document.querySelector("[data-testid='link-sign-in']"), null);
        await React.act(async () => resolveActive!(Response.json(company("tenant-a"))));
      } else if (scenario === "editor") {
        await waitFor(React, () => document.querySelector("[data-testid='auth-access-notice']") === null, "editor notice remained visible");
      } else {
        await waitFor(
          React,
          () => scenario === "viewer"
            ? document.body.textContent?.includes("view-only access") === true
            : !!document.querySelector("[data-testid='link-sign-in']"),
          `${scenario} final notice missing`,
        );
        assert.equal(document.body.textContent?.includes("Add project KPI"), false);
        if (scenario === "viewer") {
          assert.match(document.body.textContent!, /view-only access/);
          assert.equal(document.querySelector("[data-testid='link-sign-in']"), null);
        } else {
          assert.ok(document.querySelector("[data-testid='link-sign-in']"), `${scenario} should offer sign in`);
        }
      }
    } finally {
      await React.act(async () => root.unmount());
      client.clear();
      globalThis.fetch = originalFetch;
    }
  }
});

test("platform pages use the platform gate, not the tenant view-only banner", async () => {
  const React = await import("react");
  globals.React = React;
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { AuthAccessNotice, EditAccessGate }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"),
    import("../client/src/components/AuthAccessNotice"),
  ]);
  const originalFetch = globalThis.fetch;
  try {
    for (const platformAdmin of [true, false]) {
      dom.window.history.replaceState(null, "", "/white-label");
      document.body.innerHTML = "<div id='root'></div>";
      globalThis.fetch = async input => {
        if (String(input) === "/api/white-label/active") return Response.json(company("tenant-a"));
        if (String(input) === "/api/auth/capabilities") return Response.json({
          ...capability("tenant-a", "viewer"), canManagePlatform: platformAdmin,
        });
        throw new Error(`Unexpected request ${input}`);
      };
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
      const root = createRoot(document.getElementById("root")!);
      try {
        await React.act(async () => root.render(React.createElement(QueryClientProvider, { client },
          React.createElement(CompanyConfigProvider, null,
            React.createElement(AuthAccessNotice),
            React.createElement(EditAccessGate, { platform: true, children: React.createElement("button", { "data-testid": "wizard-action" }, "Build company") })))));
        await waitFor(React, () => platformAdmin
          ? !!document.querySelector("[data-testid='wizard-action']")
          : document.body.textContent!.includes("separate platform administrator access"), "platform gate did not settle");
        assert.equal(document.querySelector("[data-testid='auth-access-notice']"), null);
        assert.equal(!!document.querySelector("[data-testid='wizard-action']"), platformAdmin);
      } finally {
        await React.act(async () => root.unmount());
        client.clear();
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
    dom.window.history.replaceState(null, "", "/dashboard");
  }
});

test("capabilities close immediately on tenant switch and after a failed refetch", async () => {
  document.body.innerHTML = "<div id='root'></div>";
  const React = await import("react");
  globals.React = React;
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider }, { AuthAccessNotice }, { useCapabilities }] = await Promise.all([
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("../client/src/lib/company-config-context"),
    import("../client/src/components/AuthAccessNotice"),
    import("../client/src/hooks/use-capabilities"),
  ]);
  let tenant = "tenant-a";
  let failA = false;
  let resolveTenantB: ((response: Response) => void) | undefined;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/white-label/active") return Response.json(company(tenant));
    if (url === "/api/auth/capabilities") {
      if (tenant === "tenant-a") {
        if (failA) return new Response("unavailable", { status: 503 });
        return Response.json(capability("tenant-a", "editor"));
      }
      return new Promise<Response>((resolve) => { resolveTenantB = resolve; });
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };
  function Probe() {
    const access = useCapabilities();
    return React.createElement("div", { "data-testid": "can-edit" }, String(access.canEdit));
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const root = createRoot(document.getElementById("root")!);
  try {
    await React.act(async () => root.render(
      React.createElement(QueryClientProvider, { client },
        React.createElement(CompanyConfigProvider, null,
          React.createElement(React.Fragment, null, React.createElement(AuthAccessNotice), React.createElement(Probe)))),
    ));
    await waitFor(React, () => document.querySelector("[data-testid='can-edit']")?.textContent === "true", "editor capability did not load");

    failA = true;
    await React.act(async () => { await client.refetchQueries({ queryKey: ["/api/auth/capabilities", "tenant-a"] }); });
    await waitFor(React, () => document.querySelector("[data-testid='can-edit']")?.textContent === "false", "failed refetch retained edit access");

    failA = false;
    await React.act(async () => { await client.refetchQueries({ queryKey: ["/api/auth/capabilities", "tenant-a"] }); });
    await waitFor(React, () => document.querySelector("[data-testid='can-edit']")?.textContent === "true", "editor access did not recover");

    tenant = "tenant-b";
    await React.act(async () => { await client.invalidateQueries({ queryKey: ["/api/white-label/active"] }); });
    await waitFor(React, () => !!resolveTenantB, "new tenant capability request did not start");
    assert.equal(document.querySelector("[data-testid='can-edit']")?.textContent, "false", "previous tenant permission leaked during switch");
    await React.act(async () => resolveTenantB!(Response.json(capability("tenant-b", "viewer"))));
    await waitFor(React, () => document.body.textContent?.includes("view-only access") === true, "viewer capability did not settle");
    assert.equal(document.querySelector("[data-testid='can-edit']")?.textContent, "false");
    assert.match(document.body.textContent!, /view-only access/);
  } finally {
    await React.act(async () => root.unmount());
    client.clear();
    globalThis.fetch = originalFetch;
  }
});