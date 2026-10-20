import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";

const capability = (role: "editor" | "viewer") => ({
  isAuthenticated: true,
  role,
  canEdit: role === "editor",
  canAdmin: false,
  canManagePlatform: false,
  permissions: role === "editor" ? ["tenant:edit"] : ["tenant:view"],
  configId: "tenant-a",
});

test("intervention UI scopes editor approve/dismiss requests and hides viewer actions", { concurrency: false }, async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/dashboard",
    pretendToBeVisual: true,
  });
  const globals = globalThis as unknown as Record<string, unknown>;
  for (const key of [
    "window", "document", "navigator", "HTMLElement", "HTMLButtonElement", "Element",
    "Node", "SVGElement", "MutationObserver", "CustomEvent", "Event", "MouseEvent",
    "NodeFilter", "DocumentFragment", "getComputedStyle", "localStorage", "location", "history",
  ]) {
    Object.defineProperty(globals, key, {
      configurable: true,
      value: (dom.window as unknown as Record<string, unknown>)[key],
      writable: true,
    });
  }
  globals.requestAnimationFrame = (callback: FrameRequestCallback) => setTimeout(() => callback(Date.now()), 0);
  globals.cancelAnimationFrame = clearTimeout;
  globals.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globals.IS_REACT_ACT_ENVIRONMENT = true;

  const React = await import("react");
  globals.React = React;
  const [{ createRoot }, { QueryClient, QueryClientProvider }, { CompanyConfigProvider, DEFAULT_COMPANY_CONFIG }, { PendingInterventionsSidecar }, { ToolCallIntervention }] =
    await Promise.all([
      import("react-dom/client"),
      import("@tanstack/react-query"),
      import("../client/src/lib/company-config-context"),
      import("../client/src/components/PendingInterventionsSidecar"),
      import("../client/src/components/agent-first/ToolCallIntervention"),
    ]);

  const intervention = {
    id: "iv-1",
    type: "budget",
    severity: "high",
    title: "Review budget variance",
    description: "A material variance requires review.",
    suggestedAction: "Approve the mitigation plan.",
    status: "pending",
    agentSource: "FinOps",
  };
  const posts: Array<{ url: string; tenant: string | null }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (init?.method === "POST") {
      posts.push({ url, tenant: new Headers(init.headers).get("x-config-id") });
      return Response.json({ success: true });
    }
    if (url.startsWith("/api/interventions")) return Response.json({ interventions: [intervention] });
    throw new Error(`Unexpected fetch: ${url}`);
  };

  try {
    for (const role of ["editor", "viewer"] as const) {
      document.body.innerHTML = "<div id='root'></div>";
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } },
      });
      client.setQueryData(["/api/white-label/active"], {
        ...DEFAULT_COMPANY_CONFIG,
        id: "tenant-a",
        companySlug: "tenant-a",
        isDefault: false,
      });
      client.setQueryData(["/api/auth/capabilities", "tenant-a"], capability(role));
      client.setQueryData(["pending-interventions", "tenant-a", "FinOps"], [intervention]);
      const root = createRoot(document.getElementById("root")!);
      try {
        await React.act(async () => {
          root.render(
            React.createElement(QueryClientProvider, { client },
              React.createElement(CompanyConfigProvider, null,
                React.createElement(React.Fragment, null,
                  React.createElement(PendingInterventionsSidecar, { agent: "FinOps" }),
                  React.createElement(ToolCallIntervention, {
                    toolName: "proposeIntervention",
                    headline: "Direct action card",
                    status: "pending",
                    onApprove: () => undefined,
                    onDismiss: () => undefined,
                    testId: "direct-intervention",
                  })))),
          );
          await new Promise((resolve) => setTimeout(resolve, 30));
        });

        const approve = document.querySelector("[data-testid='tool-intervention-iv-1-approve']") as HTMLButtonElement | null;
        const dismiss = document.querySelector("[data-testid='tool-intervention-iv-1-dismiss']") as HTMLButtonElement | null;
        const directApprove = document.querySelector("[data-testid='direct-intervention-approve']") as HTMLButtonElement | null;
        const directDismiss = document.querySelector("[data-testid='direct-intervention-dismiss']") as HTMLButtonElement | null;
        if (role === "viewer") {
          assert.equal(approve, null);
          assert.equal(dismiss, null);
          assert.equal(directApprove, null);
          assert.equal(directDismiss, null);
          assert.equal(posts.length, 2, "viewer rendered no shared mutation requests");
        } else {
          assert.ok(approve);
          assert.ok(dismiss);
          assert.ok(directApprove);
          assert.ok(directDismiss);
          await React.act(async () => {
            approve.click();
            await new Promise((resolve) => setTimeout(resolve, 30));
          });
          await React.act(async () => {
            (document.querySelector("[data-testid='tool-intervention-iv-1-dismiss']") as HTMLButtonElement).click();
            await new Promise((resolve) => setTimeout(resolve, 30));
          });
          assert.deepEqual(posts, [
            { url: "/api/interventions/approve", tenant: "tenant-a" },
            { url: "/api/interventions/dismiss", tenant: "tenant-a" },
          ]);
        }
      } finally {
        try {
          await React.act(async () => root.unmount());
        } finally {
          client.clear();
        }
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});