import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

test("document-first onboarding reconnects to persisted analysis and advances only when completed", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/white-label",
    pretendToBeVisual: true,
  });
  const globals = globalThis as any;
  for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "Element", "Node", "location", "history", "SVGElement"]) {
    Object.defineProperty(globals, key, { configurable: true, value: (dom.window as any)[key], writable: true });
  }
  globals.requestAnimationFrame = (fn: any) => setTimeout(() => fn(Date.now()), 0);
  globals.cancelAnimationFrame = clearTimeout;
  globals.addEventListener = dom.window.addEventListener.bind(dom.window);
  globals.removeEventListener = dom.window.removeEventListener.bind(dom.window);
  globals.dispatchEvent = dom.window.dispatchEvent.bind(dom.window);
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const React = await import("react");
  globals.React = React;
  const { act } = React;
  const { createRoot } = await import("react-dom/client");
  const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
  const { default: Wizard } = await import("../client/src/pages/WhiteLabelWizardPage");
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  let statusChecks = 0;
  let uploadCalls = 0;
  let retried = false;
  const research = {
    companyName: "Pacific Life", industry: "Insurance", divisions: [], projects: [],
    questions: [], brandColors: {}, strategicPlan: {}, sources: [], employees: 0,
  };
  globals.fetch = async (url: string, options?: RequestInit) => {
    calls.push(url);
    if (url.endsWith("/document-draft")) {
      assert.equal(JSON.parse(options!.body as string).companyName, "Pacific Life");
      return Response.json({ configId: "document-test-config" });
    }
    if (url.endsWith("/search-company")) {
      return Response.json({ candidates: [{ name: "Unrelated Public Company", source: "FMP" }] });
    }
    if (url.endsWith("/upload-documents")) {
      uploadCalls++;
      const body = options!.body as FormData;
      assert.equal(body.get("configId"), "document-test-config");
      assert.equal(body.getAll("documents").length, 1);
      // Simulate a connection dropping after the server accepted and saved the
      // upload. The client must query status, not submit the files again.
      throw new TypeError("connection reset");
    }
    if (url.includes("/document-analysis/document-test-config")) {
      if (options?.method === "POST") {
        retried = true;
        return Response.json({ job: {
          id: "analysis-job-retry", configId: "document-test-config", status: "queued",
          phase: "Retry queued", progressPercent: 0, errorMessage: null, retryable: false,
        } });
      }
      if (uploadCalls === 0) return Response.json({ job: null });
      statusChecks++;
      const completed = retried;
      const failed = !retried && statusChecks >= 2;
      return Response.json({ job: {
        id: completed ? "analysis-job-retry" : "analysis-job", configId: "document-test-config",
        status: completed ? "completed" : failed ? "failed" : "running",
        phase: completed ? "Complete" : failed ? "Analysis interrupted" : "Extracting annual report",
        progressPercent: completed ? 100 : 45,
        errorMessage: failed ? "AI provider disconnected" : null, retryable: failed,
        ...(completed ? { result: { updatedResearch: research, newQuestions: [], uploadedFiles: ["annual.pdf"], totalFileCount: 1 } } : {}),
      } });
    }
    if (url.includes("/uploaded-files/")) return Response.json({ files: [] });
    return Response.json([]);
  };
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
  const root = createRoot(dom.window.document.getElementById("root")!);
  const pause = () => new Promise(resolve => setTimeout(resolve, 80));
  const find = (id: string) => dom.window.document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
  const click = async (id: string) => {
    assert.ok(find(id), `Expected ${id}`);
    await act(async () => { find(id).click(); await pause(); });
    await act(pause);
  };
  try {
    await act(async () => {
      root.render(React.createElement(QueryClientProvider, { client }, React.createElement(Wizard)));
      await pause();
    });
    await click("button-create-new");
    const input = find("input-company-search") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")!.set!.call(input, "Pacific Life");
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
      await pause();
    });
    assert.equal((find("button-upload-report-first") as HTMLButtonElement).disabled, false);
    await click("button-search-company");
    assert.ok(find("button-candidate-0"));
    assert.ok(find("button-proceed-not-found"), "Manual research stays available even with unrelated matches");
    await click("button-upload-report-first");
    assert.ok(find("text-step2-title"));
    assert.equal(calls.some(url => url.includes("research-jobs")), false, "No web research needed");
    assert.equal((find("button-step2-next") as HTMLButtonElement).disabled, true, "Cannot skip mandatory first report");
    const fileInput = find("input-document-upload");
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [new File(["%PDF-example"], "annual.pdf", { type: "application/pdf" })] });
      fileInput.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
      await pause();
    });
    assert.equal((find("button-step2-next") as HTMLButtonElement).disabled, false);
    await act(async () => {
      const submit = find("button-step2-next");
      submit.click();
      submit.click();
      await pause();
    });
    await act(pause);
    assert.ok(find("document-analysis-progress"), "Client reconnects to the accepted background job");
    assert.equal(uploadCalls, 1, "Synchronous double submit and disconnect never re-upload files");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1800)); });
    await act(pause);
    assert.ok(find("button-retry-document-analysis"), "A retryable failed job exposes saved-document retry");
    assert.ok(dom.window.document.body.textContent?.includes("AI provider disconnected"));
    await click("button-retry-document-analysis");
    assert.equal(uploadCalls, 1, "Retry starts analysis from saved documents without multipart upload");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1800)); });
    await act(pause);
    assert.ok(find("text-step3-title"), "Successful analysis advances to review");
    assert.equal(find("button-upload-docs-prompt"), null, "Saved report is recognized in review");
  } finally {
    await act(async () => root.unmount());
    client.clear();
    globals.fetch = originalFetch;
    dom.window.close();
  }
});