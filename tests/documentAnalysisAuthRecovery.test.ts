import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

test("401/403 pause cached running-job polling; explicit reconnect performs GET only", async () => {
  const dom = new JSDOM("", { url: "https://example.test/white-label" });
  const globals = globalThis as any;
  const originalWindow = globals.window;
  const originalFetch = globals.fetch;
  globals.window = dom.window;
  const { QueryClient, QueryObserver, focusManager, onlineManager } = await import("@tanstack/react-query");
  const { documentAnalysisOptions } = await import("../client/src/lib/documentAnalysisPolling");
  const { isDocumentAnalysisAccessError } = await import("../client/src/lib/documentUpload");
  try {
    for (const status of [401, 403]) {
      const calls: Array<{ url: string; method: string }> = [];
      let restored = false;
      globals.fetch = async (url: string, init?: RequestInit) => {
        calls.push({ url, method: init?.method || "GET" });
        return restored
          ? Response.json({ job: { id: "saved-job", configId: "saved-draft", status: "completed", result: null } })
          : Response.json({ error: "Access required" }, { status });
      };
      const client = new QueryClient();
      client.mount();
      const options = documentAnalysisOptions("saved-draft");
      client.setQueryData(options.queryKey, {
        job: { id: "saved-job", configId: "saved-draft", status: "running", phase: "Analysing", progressPercent: 30 },
      });
      const observer = new QueryObserver(client, options);
      const unsubscribe = observer.subscribe(() => {});
      await observer.refetch();
      assert.equal(calls.length, 1, "auth failure must not retry");
      assert.ok(isDocumentAnalysisAccessError(observer.getCurrentResult().error));
      assert.equal(observer.getCurrentResult().data?.job?.id, "saved-job", "pending job survives");
      await client.invalidateQueries({ queryKey: options.queryKey });
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
      await new Promise(resolve => setTimeout(resolve, 3300));
      assert.equal(calls.length, 1, "no interval, focus, reconnect, or invalidation storm");
      await observer.refetch();
      assert.equal(calls.length, 2, "explicit unsuccessful reconnect checks just once");
      restored = true;
      await observer.refetch();
      assert.equal(calls.length, 3);
      assert.equal(observer.getCurrentResult().data?.job?.status, "completed");
      assert.equal(observer.getCurrentResult().error, null);
      assert.deepEqual(calls, Array.from({ length: 3 }, () => ({
        url: "/api/white-label/document-analysis/saved-draft", method: "GET",
      })), "no create, upload, retry, or paid analysis endpoint may be called");
      unsubscribe();
      client.unmount();
      client.clear();
    }
  } finally {
    globals.fetch = originalFetch;
    globals.window = originalWindow;
    dom.window.close();
  }
});