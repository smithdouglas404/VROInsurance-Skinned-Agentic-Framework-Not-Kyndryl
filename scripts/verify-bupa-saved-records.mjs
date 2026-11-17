// Read-only browser verification. Start Chromium with remote debugging on 9222 first.
import assert from "node:assert/strict";
import WebSocket from "ws";

const target = await (await fetch("http://127.0.0.1:9222/json/new?about:blank", { method: "PUT" })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
let sequence = 0;
const pending = new Map();
function send(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
socket.on("message", message => {
  const data = JSON.parse(String(message));
  if (data.method === "Fetch.requestPaused") {
    const { requestId, request } = data.params;
    // Verification must not trigger AI generation, simulation, or any other writes.
    void send(["GET", "HEAD"].includes(request.method) ? "Fetch.continueRequest" : "Fetch.failRequest",
      ["GET", "HEAD"].includes(request.method) ? { requestId } : { requestId, errorReason: "BlockedByClient" });
  }
  const handler = pending.get(data.id);
  if (handler) {
    pending.delete(data.id);
    data.error ? handler.reject(new Error(JSON.stringify(data.error))) : handler.resolve(data.result);
  }
});
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function waitFor(expression) {
  const deadline = Date.now() + 45000;
  do {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 150));
  } while (Date.now() < deadline);
  throw new Error(`Timed out: ${expression}`);
}
async function click(selector) {
  const box = await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};})()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...box, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...box, button: "left", clickCount: 1 });
}
const bupa = "3fcab2c4-5700-4058-a7ab-1cb1fe6b828f";
const allianz = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const routes = [
  ["segments", "/dashboard?tab=segments", ["divisions", "business_units", "division_kpis", "division_okrs", "division_risks", "projects", "historical_sources"]],
  ["projects", "/dashboard?tab=portfolios", ["projects", "milestones", "resources", "dependencies", "portfolios", "value_streams", "strategic_themes", "epics", "capabilities", "features", "stories", "tasks", "arts", "teams", "program_increments", "sprints", "historical_sources"]],
  ["aiops", "/aiops-observability", ["services", "service_dependencies", "incidents", "deploy_gates", "interventions", "alerts", "project_metrics", "agent_messages"]],
  ["ocm", "/dashboard/ocm", ["ocmData", "project_metrics"]],
  ["okrs", "/dashboard/okr", ["okrs", "key_results", "division_okrs", "project_okrs", "historical_sources"]],
  ["risk", "/dashboard/risk", ["enterprise_risks", "enterprise_risk_categories", "division_risks", "risks"]],
  ["governance", "/dashboard/governance", ["governanceData", "policies", "deploy_gates", "sops", "historical_sources"]],
  ["business-cases", "/dashboard?tab=business-cases", ["business_cases", "project_financials"]],
  ["kpis", "/dashboard?tab=kpi-tracking", ["kpis", "division_kpis", "vro_metrics"]],
];
try {
  await send("Page.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
  for (const [module, path, groups] of routes) {
    await send("Page.navigate", { url: `${base}${path}${path.includes("?") ? "&" : "?"}tenant=${bupa}` });
    const selector = `[data-testid="saved-records-${module}"]`;
    await waitFor(`(() => { const panel=document.querySelector(${JSON.stringify(selector)}); return !!panel && !panel.querySelector('[role="status"]') && !!panel.querySelector('details'); })()`);
    for (const group of groups) assert.ok(await evaluate(`!!document.querySelector('[data-testid="saved-group-${group}"]')`), `${module}: ${group} missing`);
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector)}).querySelector('[role="alert"]')?.textContent ?? null`), null);
    if (module === "segments") {
      assert.equal(await evaluate(`document.querySelectorAll('[data-testid^="card-segment-"]').length`), 4);
      assert.equal(await evaluate(`!!document.querySelector('[data-testid="saved-records-projects"]')`), false, "Project inspector must not bury segment cards");
      await click(`[data-testid="card-segment-${bupa}-corporate-plans"]`);
      await waitFor(`document.querySelector('[data-testid="text-division-name"]')?.textContent === 'Corporate Plans' && document.querySelector('[data-testid="tab-projects"]')?.textContent.includes('Projects (4)')`);
      assert.ok(await evaluate(`location.search.includes('tenant=${bupa}') && location.search.includes('fromTab=segments')`));
      await click('[data-testid="tab-projects"]');
      const names = await evaluate(`fetch('/api/projects/enriched',{headers:{'x-config-id':'${bupa}'}}).then(r=>r.json()).then(rows=>rows.filter(p=>p.divisionId==='${bupa}-corporate-plans').map(p=>p.name))`);
      assert.equal(names.length, 4);
      for (const name of names) await waitFor(`Array.from(document.querySelectorAll('[role="tabpanel"][data-state="active"]')).some(panel=>panel.textContent.includes(${JSON.stringify(name)}))`);
      await click('[data-testid="button-back"]');
      await waitFor(`!!document.querySelector('[data-testid="saved-records-segments"] details') && location.search.includes('tab=segments') && location.search.includes('tenant=${bupa}')`);
      console.log("PASS segment drill-down: all four linked Corporate Plans projects rendered; Back preserved company and segment view");
    }
    if (module === "aiops") {
      await evaluate(`document.querySelector('[data-testid="saved-group-services"] details summary').click()`);
      assert.ok(await evaluate(`document.querySelector('[data-testid="saved-group-services"] details').open`));
      await evaluate(`Array.from(document.querySelector('[data-testid="saved-group-services"]').querySelectorAll('button')).find(b=>b.textContent==='Next').click()`);
      await waitFor(`document.querySelector('[data-testid="saved-group-services"]').textContent.includes('11–20 of 25')`);
      await evaluate(`(()=>{const input=document.querySelector('[data-testid="saved-group-services"] input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'MembersWorld');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      await waitFor(`!document.querySelector('[data-testid="saved-group-services"]').textContent.includes('11–20 of 25')`);
      assert.ok(await evaluate(`Array.from(document.querySelector('[data-testid="saved-group-services"]').querySelectorAll('details > summary')).some(s=>s.textContent.includes('MembersWorld'))`));
    }
    console.log(`PASS ${module}: all ${groups.length} expected saved-data sections rendered`);
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: `${base}/dashboard?tab=business-cases&tenant=${bupa}` });
  await waitFor(`!!document.querySelector('[data-testid="saved-group-business_cases"]')`);
  assert.ok(await evaluate(`document.documentElement.scrollWidth <= window.innerWidth`), "Mobile horizontal overflow");
  console.log("PASS mobile: saved business cases fit without horizontal overflow");
  const group = "25ceec90-c1a0-49ad-9a7c-8e141695a0ac";
  await send("Page.navigate", { url: `${base}/segment/${group}-bupa-apac?tenant=${group}&fromTab=segments` });
  await waitFor(`document.querySelector('[data-testid="text-division-name"]')?.textContent === 'Bupa Asia Pacific' && document.querySelector('[data-testid="tab-projects"]')?.textContent.includes('Projects (0)')`);
  console.log("PASS empty segment: Bupa Group region did not inherit unrelated projects");
  await send("Page.navigate", { url: `${base}/dashboard?tab=business-cases&tenant=${allianz}` });
  await waitFor(`/allianz/i.test(document.body?.textContent ?? '')`);
  assert.equal(await evaluate(`!!document.querySelector('[data-testid="saved-records-business-cases"]')`), false);
  console.log("PASS Allianz: Bupa saved-records panel not mounted");
} finally {
  socket.close();
  await fetch(`http://127.0.0.1:9222/json/close/${target.id}`);
}
