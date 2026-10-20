// Temporary, unauthenticated Chromium profile: only device state is modified.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import WebSocket from "ws";

const origin = process.env.VRO_TEST_ORIGIN || `https://${process.env.REPLIT_DEV_DOMAIN}`;
const tenant = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
const profile = await mkdtemp(join(tmpdir(), "vro-portfolio-browser-"));
const browser = spawn("/repl/tools/bin/chromium", ["--headless", "--no-sandbox", "--disable-dev-shm-usage",
  "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
let socket, seq = 0;
const pending = new Map(), errors = [];
try {
  let port;
  for (let n = 0; n < 100; n++) {
    try { port = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; break; }
    catch { await pause(100); }
  }
  assert.ok(port);
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { socket.once("open", r); socket.once("error", j); });
  socket.on("message", raw => {
    const m = JSON.parse(String(raw));
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    const p = pending.get(m.id);
    if (p) { clearTimeout(p.timer); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq, timer = setTimeout(() => reject(new Error(`CDP timeout: ${method}`)), 40000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const wait = async expression => {
    for (let n = 0; n < 120; n++) { if (await evaluate(`document.body && (${expression})`)) return; await pause(125); }
    throw new Error(`Not ready: ${expression}`);
  };
  const click = async expression => {
    const point = await evaluate(`(()=>{const e=${expression};if(!e||e.disabled)throw Error('Unavailable click target');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
  };
  const button = name => `[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(name)})`;
  const set = async (expression, value) => evaluate(`(()=>{const e=${expression};if(!e)throw Error('Input missing');const p=e.tagName==='SELECT'?HTMLSelectElement.prototype:e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  const local = `JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('vro-portfolio:v1:')))||'null')`;
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  const home = `${origin}/dashboard/vro?tenant=${tenant}`;
  await send("Page.navigate", { url: home });
  await wait(`document.body?.innerText.includes('Value streams & initiatives') && document.querySelector('select[aria-label="Select existing project to adopt benefit"]')?.options.length>1`);
  const projectId = await evaluate(`document.querySelector('select[aria-label="Select existing project to adopt benefit"]').options[1].value`);
  await click(`[...document.querySelectorAll('button')].find(e=>e.innerText.includes('projects ·'))`);
  await wait(`/contributing projects \\(/i.test(document.body.innerText)`);
  assert.ok(await evaluate(`/Contributing projects \\([1-9]/i.test(document.body.innerText)`), "Selected value stream has real contributing projects");
  await set(`document.querySelector('select[aria-label="Select existing project to adopt benefit"]')`, projectId);
  await click(button("Adopt benefit"));
  await wait(`${local}?.benefits[0].adopted===true`);
  assert.ok(await evaluate(`document.body.innerText.includes('€1.8M')`));
  await send("Page.navigate", { url: home });
  await wait(`document.body.innerText.includes('Already adopted')`);
  console.log("PASS shared stream drill-down and explicit benefit adoption survive reload");
  await click(button("Run deterministic validation"));
  await wait(`${local}?.skillRuns.length===1`);
  assert.equal(await evaluate(`${local}.skillRuns[0].runtime`), "application-validation");
  await click(button("Draft a revision"));
  const field = label => `[...document.querySelectorAll('label')].find(e=>e.textContent.includes(${JSON.stringify(label)}))?.querySelector('input,textarea,select')`;
  await set(field("Control threshold"), 3000000);
  await click(button("Save draft version"));
  await wait(`${local}?.skills.some(s=>s.skill==='policy-review'&&s.version===2)`);
  await click(button("Run deterministic validation"));
  await wait(`${local}?.skillRuns.length===2`);
  await click(button("Activate tested version"));
  await wait(`${local}?.skills.some(s=>s.skill==='policy-review'&&s.version===2&&s.active)`);
  console.log("PASS skill tests, immutable draft revision and explicit activation");
  await set(`document.querySelector('select[aria-label="Project for new benefit"]')`, projectId);
  await click(button("Add benefit"));
  await wait(`${local}?.benefits.length===2`);
  const count = await evaluate(`${local}.events.length`);
  await click(button("Accept"));
  await wait(`${local}?.events.length>${count}`);
  console.log("PASS company-wide benefit creation and persisted recommendation decisions");
  await send("Emulation.setDeviceMetricsOverride", { width: 402, height: 874, deviceScaleFactor: 1, mobile: true });
  await pause(400);
  assert.ok(await evaluate(`document.documentElement.scrollWidth<=innerWidth+1`), "No horizontal phone overflow");
  assert.deepEqual(errors, []);
  console.log("PASS responsive phone width and no browser runtime exceptions");
} finally {
  for (const p of pending.values()) clearTimeout(p.timer);
  socket?.close(); browser.kill("SIGTERM"); await pause(300); await rm(profile, { recursive: true, force: true });
}
