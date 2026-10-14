import assert from "node:assert/strict";
import test from "node:test";
import { apiRequest, readTenantOverride, setActiveConfigIdHeader } from "../client/src/lib/queryClient";
import { uploadWhiteLabelDocuments } from "../client/src/lib/documentUpload";

type CapturedRequest = {
  url: string;
  init: RequestInit;
};

function captureFetch(responseBody: unknown = {}) {
  const requests: CapturedRequest[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
    requests.push({ url: String(url), init });
    return new Response(JSON.stringify(responseBody), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  return {
    requests,
    restore() {
      globalThis.fetch = originalFetch;
      setActiveConfigIdHeader(null);
    },
  };
}

test("apiRequest sends the selected tenant on JSON writes", async () => {
  const capture = captureFetch();
  try {
    setActiveConfigIdHeader("selected-tenant");
    await apiRequest("PATCH", "/api/white-label/config/selected-tenant", { name: "Acme" });

    assert.equal(capture.requests.length, 1);
    const request = capture.requests[0];
    assert.equal(request.url, "/api/white-label/config/selected-tenant");
    assert.equal(request.init.method, "PATCH");
    assert.equal(new Headers(request.init.headers).get("x-config-id"), "selected-tenant");
    assert.equal(new Headers(request.init.headers).get("content-type"), "application/json");
  } finally {
    capture.restore();
  }
});

test("document upload preserves FormData while sending the selected tenant", async () => {
  const capture = captureFetch({ job: { id: "job-1" } });
  try {
    setActiveConfigIdHeader("selected-tenant");
    const document = Object.assign(new Blob(["report"], { type: "application/pdf" }), {
      name: "report.pdf",
    }) as File;

    await uploadWhiteLabelDocuments([document], "selected-tenant");

    assert.equal(capture.requests.length, 1);
    const request = capture.requests[0];
    const headers = new Headers(request.init.headers);
    assert.equal(request.url, "/api/white-label/upload-documents");
    assert.equal(request.init.method, "POST");
    assert.equal(headers.get("x-config-id"), "selected-tenant");
    assert.equal(headers.has("content-type"), false);
    assert.ok(request.init.body instanceof FormData);
  } finally {
    capture.restore();
  }
});

test("a legacy cross-tab tenant pin cannot override the currently active company", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const capture = captureFetch();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { search: "" },
      localStorage: { getItem: () => "old-allianz-pin" },
      sessionStorage: { getItem: () => null, setItem: () => undefined },
    },
  });
  try {
    setActiveConfigIdHeader("active-nextera");
    assert.equal(readTenantOverride(), null);
    await apiRequest("GET", "/api/divisions");
    assert.equal(new Headers(capture.requests[0].init.headers).get("x-config-id"), "active-nextera");
  } finally {
    capture.restore();
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete (globalThis as typeof globalThis & { window?: Window }).window;
  }
});

test("an explicit URL tenant pin stays in session storage, not cross-tab local storage", () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const values = new Map<string, string>();
  let localStorageWrites = 0;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { search: "?tenant=explicit-tenant" },
      localStorage: { getItem: () => null, setItem: () => { localStorageWrites += 1; } },
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
      },
    },
  });
  try {
    assert.equal(readTenantOverride(), "explicit-tenant");
    assert.equal(values.get("tenantOverride"), "explicit-tenant");
    assert.equal(localStorageWrites, 0);
    (window as unknown as { location: { search: string } }).location.search = "";
    assert.equal(readTenantOverride(), "explicit-tenant");
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete (globalThis as typeof globalThis & { window?: Window }).window;
  }
});