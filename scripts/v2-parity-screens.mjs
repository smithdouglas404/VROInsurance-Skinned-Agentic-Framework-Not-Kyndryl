// Interactive parity check: drives the approved V2 design and the live app through the same clicks
// with Chromium (DevTools protocol), screenshots each state, and pixel-compares them.
// Usage: node scripts/v2-parity-screens.mjs [appPath] [width] [height]
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import WebSocket from "ws";

const appPath = process.argv[2] ?? "/value-office";
const width = Number(process.argv[3] ?? 1440);
const height = Number(process.argv[4] ?? 1000);
const OUT = "generated-artifacts/parity/screens";
mkdirSync(OUT, { recursive: true });
const REF = "http://127.0.0.1:23636/__mockup/preview/allianz-value-v2/UniversalValueWorkspaceV2";
const APP = `http://127.0.0.1:5000${appPath}`;

// Each state is a list of [css selector, button text] clicks applied from a fresh load.
const states = {
  "overview": [],
  "menu-value-open": [[".uv2-bottom-item", "Value Realization"]],
  "menu-connected-open": [[".uv2-bottom-item", "Connected work"]],
  "opportunities": [[".uv2-bottom-item", "Value Realization"], [".uv2-bottom-section-items button", "Opportunities"]],
  "cases": [[".uv2-bottom-item", "Value Realization"], [".uv2-bottom-section-items button", "Business / Investment Cases"]],
  "explore": [[".uv2-bottom-item", "Value Realization"], [".uv2-bottom-section-items button", "Explore Portfolio"]],
  "projects": [[".uv2-bottom-item", "Connected work"], [".uv2-bottom-section-items button", "Projects"]],
  "kpis": [[".uv2-bottom-item", "Connected work"], [".uv2-bottom-section-items button", "KPIs"]],
  "program": [[".uv2-bottom-item", "Connected work"], [".uv2-bottom-section-items button", "Program Management"]],
  "skills": [[".uv2-bottom-item", "Connected work"], [".uv2-bottom-section-items button", "Skills Library"]],
  "inbox": [[".uv2-bottom-item", "Action Inbox"]],
  "agent-math": [["button", "Math"]],
  "agent-inbox": [["button", "Inbox"]],
  "customize-widgets": [["button", "Customize widgets"]],
  "new-opportunity": [["button", "Create Project"]],
  "stream-expanded": [[".uv2-stream-card button[aria-expanded], .uv2-stream-card button", ""]],
  "selected-project": [[".uv2-journey-list button", "Catastrophe claims"]],
};

const port = 9333;
const chrome = spawn("chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${port}`, "--force-device-scale-factor=1", `--window-size=${width},${height}`, "about:blank"],
  { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error("Chromium did not start");
}

const ws = new WebSocket(await target());
await new Promise((r) => ws.once("open", r));
let seq = 0;
const pending = new Map();
ws.on("message", (raw) => {
  const msg = JSON.parse(raw.toString());
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++seq; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params }));
});
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });

async function evaluate(expr) {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value;
}
async function load(url) {
  await send("Page.navigate", { url });
  for (let i = 0; i < 120; i++) {
    await sleep(250);
    if (await evaluate(`!!document.querySelector('.uv2-app') && document.readyState === 'complete'`)) break;
  }
  await evaluate(`document.fonts.ready.then(() => true)`);
  await sleep(600);
}
async function click(selector, text) {
  const ok = await evaluate(`(() => {
    const els = [...document.querySelectorAll(${JSON.stringify(selector)})];
    const el = els.find((e) => (e.textContent || '').trim().includes(${JSON.stringify(text)}));
    if (!el) return false; el.click(); return true; })()`);
  await sleep(400);
  return ok;
}
async function shot(file) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(file, Buffer.from(r.result.data, "base64"));
}

let failures = 0;
for (const [name, clicks] of Object.entries(states)) {
  const files = {};
  for (const [label, url] of [["ref", REF], ["app", APP]]) {
    await load(url);
    for (const [sel, text] of clicks) {
      if (!(await click(sel, text))) console.log(`  ${label}/${name}: click target not found: ${sel} "${text}"`);
    }
    files[label] = `${OUT}/${name}-${label}-${width}.png`;
    await shot(files[label]);
  }
  let diff = "?";
  try {
    execFileSync("magick", ["compare", "-metric", "AE", "-fuzz", "6%", files.ref, files.app, `${OUT}/${name}-diff-${width}.png`], { stdio: "pipe" });
    diff = "0";
  } catch (e) { diff = (e.stderr?.toString() || "").trim().split(" ")[0]; }
  const n = Number(diff);
  const pass = Number.isFinite(n) && n <= width * height * 0.0005;
  if (!pass) failures++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${name.padEnd(18)} differing pixels: ${diff}`);
}
ws.close();
chrome.kill();
process.exit(failures ? 1 : 0);
