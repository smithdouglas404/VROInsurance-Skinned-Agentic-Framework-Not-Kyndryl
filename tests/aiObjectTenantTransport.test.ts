import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  setActiveConfigIdHeader,
  tenantStreamRequestOptions,
} from "../client/src/lib/queryClient";

const here = path.dirname(fileURLToPath(import.meta.url));

test("AI object transport preserves an explicit tenant and authenticated session options", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
    requests.push({ url: String(url), init });
    return Response.json({});
  }) as typeof fetch;

  try {
    setActiveConfigIdHeader("new-global-tenant");
    const options = tenantStreamRequestOptions("request-tenant");
    await options.fetch("/api/agent/insight", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
        "x-session-role": "editor",
      },
      credentials: options.credentials,
      body: JSON.stringify({ prompt: "Review", context: { configId: "request-tenant" } }),
    });

    assert.equal(requests.length, 1);
    const request = requests[0];
    const headers = new Headers(request.init.headers);
    assert.equal(headers.get("x-config-id"), "request-tenant");
    assert.equal(headers.get("x-session-role"), "editor", "unrelated role/session headers are preserved");
    assert.equal(request.init.credentials, "include");
    assert.deepEqual(JSON.parse(String(request.init.body)), {
      prompt: "Review",
      context: { configId: "request-tenant" },
    });
  } finally {
    globalThis.fetch = originalFetch;
    setActiveConfigIdHeader(null);
  }
});

test("every frontend useObject callsite is tenant scoped, resolution gated, and cancellable", () => {
  const files = [
    "client/src/components/agent-first/GenerativeWidget.tsx",
    "client/src/components/agent-first/AgentSurface.tsx",
    "client/src/components/agent-first/LayoutSurface.tsx",
    "client/src/components/agent-first/AgentCommandCenterRedesigned.tsx",
    "client/src/pages/dashboard-governance.tsx",
  ];

  for (const file of files) {
    const source = readFileSync(path.resolve(here, "..", file), "utf8");
    const callsites = source.match(/useObject\(\{[\s\S]*?\n\s*\}\);/g) ?? [];
    assert.ok(callsites.length > 0, `${file} must retain its useObject callsite`);
    for (const callsite of callsites) {
      assert.match(callsite, /tenantStreamRequestOptions\(/, `${file} useObject needs tenant transport`);
    }
    assert.match(source, /useCompanyConfigResolved/, `${file} must wait for company resolution`);
    assert.match(
      source,
      /if \([^)]*isConfigResolved[^)]*\) (?:return;|\{)/,
      `${file} must gate automatic submission`,
    );
    assert.match(source, /\.stop\(\)|stop[A-Za-z]*\(\)/, `${file} must cancel streams during cleanup`);
  }
});