// Browser smoke/regression checks. Uses the installed Chromium and ws dependency.
// No credentials are inspected; write endpoints and paid AI endpoints are blocked.
// Run while the application's managed workflow is already serving.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import WebSocket from "ws";

const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
if (!process.env.REPLIT_DEV_DOMAIN) throw new Error("REPLIT_DEV_DOMAIN is required.");
const port = 9337;
const profile = await mkdtemp(path.join(tmpdir(), "app-audit-browser-"));
const chromium = spawn("/repl/tools/bin/chromium", [
  "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
  "--ignore-certificate-errors",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
let counter = 0;
const pending = new Map();
const consoleErrors = [];
const badResponses = [];
const blocked = [];
let currentPath = "";
let allowReviewedInsights = false;
const checks = [];
function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++counter;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timed out: ${method}`));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
}
async function waitUntil(expression, timeout = 20000) {
  const deadline = Date.now() + timeout;
  do {
    if (await evaluate(expression)) return;
    await sleep(250);
  } while (Date.now() < deadline);
  const diagnostic = await evaluate("({url:location.href,title:document.title,text:document.body?.innerText?.slice(0,600),dialog:document.querySelector('[role=dialog]')?.innerText?.slice(0,1200),state:document.readyState})");
  throw new Error(`Browser condition not met on ${currentPath}: ${expression}\n${JSON.stringify({diagnostic,consoleErrors,badResponses})}`);
}
async function navigate(route) {
  currentPath = route;
  await call("Page.navigate", { url: `${base}${route}` });
  await waitUntil("document.readyState === 'complete' && !!document.querySelector('#root')?.textContent?.trim()");
  await sleep(1000);
}
async function clickText(selector, text) {
  const rect = await evaluate(`(async () => {
    const e = Array.from(document.querySelectorAll(${JSON.stringify(selector)}))
      .find(e => e.textContent.includes(${JSON.stringify(text)}));
    if (!e) return null;
    for (let p = e; p; p = p.parentElement) {
      await Promise.all(p.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));
    }
    e.scrollIntoView({block:'center',behavior:'instant'});
    const r=e.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  })()`);
  assert.ok(rect, `Clickable ${text} must exist on ${currentPath}`);
  await call("Input.dispatchMouseEvent", { type: "mousePressed", ...rect, button: "left", clickCount: 1 });
  await call("Input.dispatchMouseEvent", { type: "mouseReleased", ...rect, button: "left", clickCount: 1 });
}
try {
  let pages;
  for (let i = 0; i < 60; i++) {
    try { pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; }
    catch { await sleep(200); }
  }
  const pageTarget = pages?.find(page => page.type === "page" && page.url === "about:blank")
    ?? pages?.find(page => page.type === "page" && !page.url.startsWith("chrome-extension:"));
  assert.ok(pageTarget?.webSocketDebuggerUrl, "Chromium must expose a page target, not an extension background target");
  ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
  ws.on("message", async raw => {
    const message = JSON.parse(raw.toString());
    if (message.id) {
      const entry = pending.get(message.id);
      if (entry) {
        clearTimeout(entry.timer);
        pending.delete(message.id);
        message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result);
      }
    } else if (message.method === "Runtime.exceptionThrown") {
      consoleErrors.push({ path: currentPath, text: message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text });
    } else if (message.method === "Network.responseReceived") {
      const r = message.params.response;
      if (r.status >= 500 && r.url.startsWith(base)) badResponses.push({ path: currentPath, status: r.status, url: new URL(r.url).pathname });
    } else if (message.method === "Fetch.requestPaused") {
      const { requestId, request } = message.params;
      // A page view can generate executive insights. Keep this test credit-free.
      const url = new URL(request.url);
      const isGeneration = url.pathname === "/api/insights/executive" && !allowReviewedInsights;
      const isWrite = !["GET", "HEAD", "OPTIONS"].includes(request.method);
      try {
        if (isGeneration || isWrite) {
          blocked.push({ method: request.method, path: url.pathname });
          await call("Fetch.fulfillRequest", {
            requestId, responseCode: 503,
            responseHeaders: [{ name: "Content-Type", value: "application/json" }],
            body: Buffer.from(JSON.stringify({ error: "Disabled in non-destructive browser audit." })).toString("base64"),
          });
        } else await call("Fetch.continueRequest", { requestId });
      } catch (error) { consoleErrors.push({ path: currentPath, text: `Audit interception: ${error.message}` }); }
    }
  });
  await Promise.all([call("Page.enable"), call("Runtime.enable"), call("Network.enable")]);
  await call("Fetch.enable", { patterns: [{ urlPattern: `${base}/api/*` }] });

  // These endpoints were inspected: both only read recorded project data.
  const [projects, metrics] = await Promise.all(
    ["/api/projects/enriched", "/api/portfolio/metrics"].map(async endpoint => {
      const response = await fetch(base + endpoint);
      assert.equal(response.status, 200, endpoint);
      return response.json();
    }),
  );
  const summary = metrics.summary;
  assert.equal(summary.totalProjects, projects.length);
  // Green is a health band, not just an active lifecycle: completed projects
  // also count as green under the canonical project-status presentation.
  assert.equal(summary.projectsByStatus.green, projects.filter(p => ["green", "active", "on-track", "in-progress", "completed", "complete", "done"].includes(p.status)).length);
  assert.equal(summary.projectsByStatus.red, projects.filter(p => ["red", "critical", "blocked"].includes(p.status)).length);
  checks.push("Live portfolio status totals agree with recorded projects.");
  // A reviewed Re brief proves this tenant has deterministic source cards.
  // Its executive GET is evidence-only/cached and never refreshes a provider.
  const reviewed = await fetch(`${base}/api/insights/reinsurance-strategy`);
  if (reviewed.ok) allowReviewedInsights = !!(await reviewed.json()).brief;
  const project = projects.find(p => p.divisionId);
  assert.ok(project, "Need a recorded project for navigation checks.");
  await navigate(`/projects/${encodeURIComponent(project.id)}`);
  await waitUntil(`location.pathname === ${JSON.stringify(`/project/${project.id}`)}`);
  await waitUntil(`document.body.innerText.includes(${JSON.stringify(project.name)})`);
  checks.push("Legacy plural project URL opens the selected project, preserving its identity.");
  await navigate(`/segment/${encodeURIComponent(project.divisionId)}`);
  await waitUntil("!!Array.from(document.querySelectorAll('[role=tab]')).find(e=>e.textContent.includes('Projects'))");
  await clickText("[role=tab]", "Projects");
  await waitUntil("!!document.querySelector('[data-testid=segment-project-index]') && document.querySelectorAll('[data-testid^=project-index-]').length > 0");
  const counts = await evaluate("({index:document.querySelectorAll('[data-testid^=project-index-]').length,cards:document.querySelectorAll('[data-testid^=project-card-]').length})");
  assert.equal(counts.index, counts.cards);
  await clickText("[data-testid^=project-index-]", project.name);
  await waitUntil(`document.activeElement?.id === ${JSON.stringify(`segment-project-${project.id}`)}`);
  checks.push("Segment project index matches all rendered cards and jump-to-card focuses its destination.");
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert.ok(await evaluate("document.querySelector('[data-testid=segment-project-index]').getBoundingClientRect().width <= 390"), "Project index fits mobile viewport.");
  checks.push("Project index fits a 390px mobile viewport.");
  await call("Emulation.clearDeviceMetricsOverride");
  for (const route of ["/dashboard", "/dashboard/tmo", "/dashboard/okr", "/dashboard/risk", "/dashboard/governance", "/dashboard/finops", "/sustainability", "/operational-health"]) {
    await navigate(route);
    if (route === "/dashboard") {
      const outcomes = [
        ["business-benefits", "Benefits Realization"],
        ["business-return", "Investment Return"],
        ["business-goals", "Strategic Goal Progress"],
        ["business-customer-impact", "Customer Impact"],
      ];
      await waitUntil("document.querySelectorAll('[data-testid^=\"business-outcome-business-\"]').length === 4");
      assert.ok(await evaluate("!!document.querySelector('[data-testid=delivery-risk-widget]') && !!document.querySelector('[data-testid=delivery-budget-widget]')"), "Original risk and budget cards remain.");
      assert.equal(await evaluate("document.querySelectorAll('[data-testid^=\"metric-card-dash-\"]').length"), 0, "Default business view replaces operational cards.");
      for (const [id, title] of outcomes) {
        await clickText(`[data-testid="button-${id}-details"]`, "");
        await waitUntil(`!!document.querySelector('[role=dialog]')?.innerText.includes(${JSON.stringify(title)})`);
        assert.ok(await evaluate("!!document.querySelector('[data-testid=business-outcome-detail-list]')"), `Working detail drawer for ${title}`);
        await waitUntil("!!document.querySelector('[data-testid=business-outcome-calculation]')");
        assert.ok(await evaluate("document.querySelector('[data-testid=business-outcome-calculation] dl')?.children.length > 0"), `${title} exposes calculation inputs.`);
        await clickText('[data-testid^="button-expand-business-outcome-row-"][aria-expanded="false"]', "");
        await waitUntil("document.querySelectorAll('[data-testid=business-outcome-calculation]').length >= 2");
        await clickText('[data-testid^="button-expand-business-outcome-row-"][aria-expanded="false"]', "");
        await waitUntil("document.querySelectorAll('[data-testid=business-outcome-calculation]').length >= 3");
        assert.ok(await evaluate("!!document.querySelector('[data-testid=business-outcome-detail-list] a[href]')"), `${title} links to its supporting records.`);
        await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        assert.ok(await evaluate("(() => { const el = document.querySelector('[data-testid=business-outcome-detail-sheet]'); return el.scrollWidth <= el.clientWidth + 1; })()"), `${title} calculation details fit mobile.`);
        await call("Emulation.clearDeviceMetricsOverride");
        await call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
        await waitUntil("!document.querySelector('[role=dialog]')");
      }
      checks.push("All four business drawers expose headline calculations, expandable project/objective inputs and driver/key-result math, with source links and mobile fit; risk/budget remain unchanged.");
      await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      assert.ok(await evaluate("Array.from(document.querySelectorAll('[data-testid^=\"business-outcome-business-\"]')).every(e=>e.getBoundingClientRect().width <= 390)"), "Business cards fit the mobile viewport.");
      await call("Emulation.clearDeviceMetricsOverride");
    }
    if (route === "/dashboard" && allowReviewedInsights) {
      await waitUntil("!!document.querySelector('[data-testid=accordion-ai-insights-header]')");
      await clickText("[data-testid=accordion-ai-insights-header]", "AI Executive");
      await waitUntil("document.body.innerText.toLowerCase().includes('benefits growth and service capacity') && document.body.innerText.toLowerCase().includes('repeatable jumbo prt execution')");
      checks.push("Both reviewed Executive risk/opportunity cards render without provider generation.");
    }
    const body = await evaluate("document.body.innerText");
    assert.ok(body.trim().length > 80, `Rendered content on ${route}`);
    assert.ok(!/404 Page Not Found|Something went wrong|Cannot read properties of (null|undefined)/i.test(body), `No fatal error on ${route}`);
    assert.ok(!/\bNaN\b|\bInfinity\b/.test(body), `No invalid numeric display on ${route}`);
    checks.push(`Rendered ${route}`);
  }
  // Deliberately intercepted generation requests are not application failures.
  const actualErrors = badResponses.filter(r => r.url !== "/api/insights/executive" && !blocked.some(b => b.path === r.url));
  assert.deepEqual(consoleErrors, [], "No uncaught browser exceptions.");
  assert.deepEqual(actualErrors, [], "No unexpected server errors.");
  console.log(JSON.stringify({ checks, paidGenerationAndWritesBlocked: [...new Set(blocked.map(r => `${r.method} ${r.path}`))], uncaughtErrors: consoleErrors, serverErrors: actualErrors }, null, 2));
} finally {
  ws?.close();
  for (const p of pending.values()) clearTimeout(p.timer);
  chromium.kill("SIGTERM");
  await sleep(400);
  await rm(profile, { recursive: true, force: true });
}