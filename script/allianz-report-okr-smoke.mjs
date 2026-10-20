// Read-only browser acceptance: node script/allianz-report-okr-smoke.mjs
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import WebSocket from "ws";

const tenant = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
const origin = process.env.VRO_TEST_ORIGIN || `https://${process.env.REPLIT_DEV_DOMAIN}`;
const profile = await mkdtemp(join(tmpdir(), "allianz-report-browser-"));
const browser = spawn(process.env.CHROMIUM_BINARY || "/repl/tools/bin/chromium", [
  "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--remote-debugging-port=0",
  `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });
let socket, sequence = 0;
const pending = new Map(), errors = [];
try {
  let port;
  for (let n = 0; n < 100; n++) {
    try { port = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; break; }
    catch { await pause(100); }
  }
  assert.ok(port, "Chromium must start");
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
  socket.on("message", raw => {
    const message = JSON.parse(raw.toString());
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    const request = pending.get(message.id);
    if (request) { pending.delete(message.id); message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async (expression, label) => {
    for (let n = 0; n < 150; n++) { if (await evaluate(expression)) return; await pause(150); }
    throw new Error(`UI did not settle: ${label}; ${await evaluate("location.href")}; ${await evaluate("document.body.innerText.slice(0,1800)")}`);
  };
  const click = async expression => {
    await evaluate(`(() => {const e=${expression}; if(!e) throw Error('Click target missing'); e.scrollIntoView({block:'center',behavior:'instant'});})()`);
    await pause(500);
    const point = await evaluate(`(() => {const r=(${expression}).getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
  };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const data = await (await fetch(`${origin}/api/allianz/report-okr-links`, { headers: { "x-config-id": tenant } })).json();
  assert.ok(data.links?.length, "Live Allianz contribution links must exist");
  const link = data.links[0], objective = link.objectiveId;
  await send("Page.navigate", { url: `${origin}/dashboard/okr?tenant=${tenant}` });
  await wait(`!!document.querySelector('[data-testid="enterprise-okr-toggle-${objective}"]')`, "report objective");
  await click(`document.querySelector('[data-testid="enterprise-okr-toggle-${objective}"]')`);
  const panel = `[data-testid="okr-contributions-${objective}"]`;
  await wait(`!!document.querySelector('${panel} a[href^="/project/"]')`, "contributing initiatives");
  await click(`document.querySelector('${panel} a[href^="/project/"]')`);
  await wait(`!!document.querySelector('[data-testid="project-report-key-results"] a[href^="/dashboard/okr"]')`, "project backlinks");
  assert.ok(await evaluate(`location.pathname.includes(${JSON.stringify(link.projectId)})`));
  await click(`document.querySelector('[data-testid="project-report-key-results"] a[href^="/dashboard/okr"]')`);
  await wait(`!!document.getElementById('key-result-${link.keyResultId}')`, "returned and expanded key result");
  assert.equal(await evaluate(`new URLSearchParams(location.search).get('kr')`), link.keyResultId);
  await wait(`!!document.querySelector('${panel} a[href^="/dashboard/vro?stream="]')`, "stream link");
  await click(`document.querySelector('${panel} a[href^="/dashboard/vro?stream="]')`);
  await wait(`location.pathname==='/dashboard/vro' && new URLSearchParams(location.search).get('stream')===${JSON.stringify(link.valueStream.id)}`, "selected value stream");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: `${origin}/project/${encodeURIComponent(link.projectId)}?tenant=${tenant}` });
  await wait(`!!document.querySelector('[data-testid="project-report-key-results"]')`, "mobile contribution panel");
  const bounds = await evaluate(`(() => {const r=document.querySelector('[data-testid="project-report-key-results"]').getBoundingClientRect(); return {left:r.left,right:r.right,width:innerWidth};})()`);
  assert.ok(bounds.left >= 0 && bounds.right <= bounds.width + 1, JSON.stringify(bounds));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, objectives: new Set(data.links.map(l => l.objectiveId)).size,
    keyResults: new Set(data.links.map(l => l.keyResultId)).size, projects: new Set(data.links.map(l => l.projectId)).size,
    verified: ["expand OKR", "open contributing project", "return to highlighted key result", "open linked value stream", "mobile panel"], runtimeErrors: errors }));
} finally {
  socket?.close(); browser.kill("SIGTERM"); await pause(200); await rm(profile, { recursive: true, force: true });
}
