// Run against a running app: node script/vro-browser-smoke.mjs
// Uses system Chromium and ws; browser state is temporary and no team data is written.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import WebSocket from "ws";

const tenant = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
const origin = process.env.VRO_TEST_ORIGIN || `https://${process.env.REPLIT_DEV_DOMAIN}`;
const profile = await mkdtemp(join(tmpdir(), "vro-browser-"));
const browser = spawn(process.env.CHROMIUM_BINARY || "/repl/tools/bin/chromium", [
  "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
  "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });
let socket;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
try {
  let port;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { port = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]; break; }
    catch { await pause(100); }
  }
  assert.ok(port, "Chromium must start");
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
  socket.on("message", raw => {
    const message = JSON.parse(raw.toString());
    if (message.method === "Runtime.exceptionThrown")
      runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject, timer } = pending.get(message.id);
      clearTimeout(timer);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 30000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async (expression, label) => {
    for (let n = 0; n < 100; n++) {
      if (await evaluate(expression)) return;
      await pause(150);
    }
    throw new Error(`UI did not settle: ${label}`);
  };
  const clickExpression = async expression => {
    const point = await evaluate(`(() => { const e = ${expression}; if (!e) throw Error('Click target missing'); if(e.disabled) throw Error('Click target disabled'); e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
  };
  const clickText = text => clickExpression(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)})`);
  const tab = text => clickExpression(`[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent.includes(${JSON.stringify(text)}))`);
  const setInput = async (selector, value) => evaluate(`(() => {
    const e=document.querySelector(${JSON.stringify(selector)}); if(!e) throw Error('Input missing');
    e.focus(); const prototype=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype,'value').set.call(e,${JSON.stringify(String(value))});
    e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  const stateExpression = `JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('vro-agent:v1:')))||'null')`;
  const saved = () => evaluate(stateExpression);
  const navigate = async url => {
    await send("Page.navigate", { url });
    await wait(`!!document.querySelector('input[aria-label="Annual policy volume"]')`, "Allianz workspace");
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await navigate(`${origin}/dashboard/vro/policy-amendment?tenant=${tenant}`);
  assert.ok(await evaluate(`!!document.querySelector('[data-testid="nav-vro-agent"]')`));
  if (!process.env.VRO_MOBILE_ONLY) {
  await setInput('input[aria-label="Annual policy volume"]', 2100000);
  await setInput("#cash-conversion", 75);
  await clickText("Save assumptions");
  await wait(`${stateExpression}?.scenarios.retail.inputs.volume===2100000`, "saved scenario");
  assert.equal((await saved()).scenarios.retail.inputs.cashConversionPct, 75);
  await setInput('input[aria-label="Annual policy volume"]', 2200000);
  await tab("Commercial");
  await wait(`document.querySelector('input[aria-label="Annual policy volume"]').value==='450000'`, "commercial preset");
  await tab("Retail Motor");
  assert.equal(await evaluate(`document.querySelector('input[aria-label="Annual policy volume"]').value`), "2200000");
  await navigate(`${origin}/dashboard/vro/policy-amendment?tenant=${tenant}`);
  await wait(`document.querySelector('input[aria-label="Annual policy volume"]').value==='2100000'`, "reload persistence");
  console.log("PASS scenario save/reload, cash slider and independent area drafts");

  await clickExpression(`[...document.querySelectorAll('button[aria-pressed]')].find(e=>e.textContent.includes('High risk'))`);
  await clickText("Run & open review memo");
  await wait(`!!document.querySelector('[role=dialog]')`, "underwriter memo");
  await setInput('[role=dialog] textarea', "Please provide eligibility evidence.");
  await clickText("Request supporting data");
  await wait(`!document.querySelector('[role=dialog]') && ${stateExpression}?.runs[0].status==='awaiting_data'`, "supporting-data request");
  await clickText("Review");
  await setInput('[role=dialog] textarea', "Eligibility and risk documents supplied for review.");
  await clickText("Submit supporting data");
  await wait(`!document.querySelector('[role=dialog]') && ${stateExpression}?.runs[0].status==='awaiting_review'`, "data submission");
  await clickText("Review");
  await setInput('input[aria-label="Surcharge percentage"]', 10);
  await clickText("Approve surcharge");
  await wait(`!document.querySelector('[role=dialog]') && ${stateExpression}?.runs[0].status==='completed'`, "underwriter approval");
  const approved = (await saved()).runs[0];
  assert.equal(approved.events.length, 4);
  assert.ok(approved.steps.every(step => step.status === "completed"));
  await clickText("Run & open review memo");
  await wait(`!!document.querySelector('[role=dialog]')`, "second request");
  await clickText("Decline endorsement");
  await wait(`!document.querySelector('[role=dialog]') && ${stateExpression}?.runs[0].status==='declined'`, "decline");
  assert.ok((await saved()).runs[0].steps.slice(2).every(step => step.status === "cancelled"));
  await clickExpression(`[...document.querySelectorAll('button[aria-pressed]')].find(e=>e.textContent.includes('Low risk'))`);
  await clickText("Run amendment");
  await wait(`${stateExpression}?.runs[0].risk==='low' && ${stateExpression}?.runs[0].status==='completed'`, "straight-through run");
  console.log("PASS human review, supporting data, approval, decline and STP");

  for (const [name, volume] of [["Commercial", 450000], ["Health", 1200000], ["Life", 600000]]) {
    await tab(name);
    assert.equal(Number(await evaluate(`document.querySelector('input[aria-label="Annual policy volume"]').value`)), volume);
  }
  await tab("Retail Motor");
  await setInput('input[aria-label="Implementation investment"]', 1000000);
  await setInput('input[aria-label="AI run cost / contained contact"]', 100);
  assert.ok(await evaluate(`document.body.innerText.includes('No payback')`));
  assert.ok(await evaluate(`document.body.innerText.includes('-€') || document.body.innerText.includes('−€')`));
  console.log("PASS all business-area presets and negative-value handling");
  }

  await send("Emulation.setDeviceMetricsOverride", { width: 402, height: 874, deviceScaleFactor: 1, mobile: true });
  await navigate(`${origin}/dashboard/vro/policy-amendment?tenant=${tenant}`);
  if (!await evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`))
    console.log("Mobile overflow:", await evaluate(`({width:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>document.documentElement.clientWidth+1&&getComputedStyle(e).position!=='fixed'}).slice(0,12).map(e=>({tag:e.tagName,classes:e.className,text:e.textContent.slice(0,80),right:e.getBoundingClientRect().right}))})`));
  assert.ok(await evaluate(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`), "mobile must not overflow");
  await clickExpression(`document.querySelector('[data-testid="button-mobile-menu"]')`);
  await wait(`[...document.querySelectorAll('button')].some(e=>e.textContent.trim()==='VRO Agent' && e.getBoundingClientRect().width>0)`, "mobile VRO navigation");
  console.log("PASS mobile layout and VRO Agent navigation");
  assert.deepEqual(runtimeErrors, [], "browser must not throw runtime exceptions");
  console.log("VRO browser smoke passed");
} finally {
  if (socket) socket.close();
  browser.kill("SIGTERM");
  await pause(250);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
