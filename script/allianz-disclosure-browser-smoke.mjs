// Read-only UI acceptance with intercepted disclosure API responses.
// The live server's authentication remains unchanged; no accounts or data are created.
// SKIP_STRATEGY_RESEARCH=1 TSX_TSCONFIG_PATH=tsconfig.test.json node --import tsx script/allianz-disclosure-browser-smoke.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { browserHarness } from "./browser-harness.mjs";
import { buildAllianzReportOkrRows, ALLIANZ_REPORT_CONFIG_ID as tenant } from "../server/allianzReportOkrs.ts";
import { buildReportUpdatePreview } from "../server/allianzReportUpdateStore.ts";

const origin = `https://${process.env.REPLIT_DEV_DOMAIN}`, base = "/api/allianz/report-okr-updates";
const live = await (await fetch(origin + base, { headers: { "x-config-id": tenant } })).json();
assert.equal(live.canEdit, false); assert.equal(live.sources.length, 14);
const denied = await fetch(origin + base + "/preview", { method: "POST", headers: { "x-config-id": tenant, "Content-Type": "application/json" }, body: "{}" });
assert.ok([401, 403].includes(denied.status), "Live anonymous writes remain denied");
const browser = await browserHarness(), row = buildAllianzReportOkrRows()[0], records = [];
let preview, intercepted = 0;
try {
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  browser.onEvent(async message => {
    if (message.method !== "Fetch.requestPaused") return;
    intercepted++;
    const { request, requestId } = message.params, path = new URL(request.url).pathname;
    const body = request.postData ? JSON.parse(request.postData) : null;
    let response;
    if (request.method === "GET") response = { ...live, canEdit: true, records };
    else if (path.endsWith("/preview")) response = preview = buildReportUpdatePreview(body, row.results[0], row.objective, null);
    else if (path.endsWith("/decision")) {
      const record = records.find(r => r.id === path.split("/").at(-2)); assert.ok(record);
      record.status = body.decision === "approve" ? "approved" : "rejected";
      record.decision = { actor: "browser-test-owner", notes: body.notes, at: new Date().toISOString() }; response = record;
    } else {
      assert.equal(body.expectedHash, preview.hash);
      response = { id: body.id || randomUUID(), configId: tenant, status: "pending", submittedBy: "browser-test-owner",
        submittedAt: new Date().toISOString(), preview, decision: null };
      records.unshift(response);
    }
    await browser.send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
      body: Buffer.from(JSON.stringify(response)).toString("base64") });
  });
  await browser.send("Fetch.enable", { patterns: [{ urlPattern: "*" + base + "*" }] });
  await browser.send("Page.navigate", { url: `${origin}/dashboard/okr?tenant=${tenant}` });
  const root = `[data-testid="allianz-report-updates"]`;
  const button = text => `[...document.querySelectorAll('${root} button')].find(e=>e.textContent===${JSON.stringify(text)})`;
  await browser.wait(`!!document.querySelector('${root}')`, "disclosure controls");
  await browser.click(button("Review disclosures"));
  await browser.wait(`!!document.querySelector('${root} select')`, "owner editor");
  await browser.setInput("Source report key result", row.results[0].id);
  await browser.setInput("Reporting year", 2026);
  await browser.setInput("Reporting window", 1);
  await browser.setInput("Measurement / disclosure date", "2026-03-31");
  await browser.setInput("Measured result", 4.2);
  await browser.setInput("Target for this reporting window", 4);
  await browser.setInput("Comparable baseline", 3.9);
  await browser.setInput("Baseline period", "FY2025 Q1");
  await browser.setInput("Source URLs — one per line", "https://example.test/q1.pdf");
  await browser.setInput("Update rationale and source context", "Owner-reviewed browser acceptance disclosure");
  await browser.click(button("Preview changes"));
  await browser.wait(`!!document.querySelector('[data-testid="report-update-preview"]')`, "frozen preview");
  assert.ok(await browser.evaluate(`document.querySelector('[data-testid="report-update-preview"]').textContent.includes('100%')`));
  await browser.click(button("Submit for owner review"));
  await browser.wait(`!!document.querySelector('${root} details summary')`, "pending disclosure");
  await browser.click(`document.querySelector('${root} details summary')`);
  await browser.setInput("Decision reason", "Quarterly source and baseline reviewed");
  await browser.click(button("Approve disclosure"));
  await browser.wait(`document.querySelector('${root} details summary')?.textContent.includes('approved')`, "approved review");
  await browser.wait(`!(${button("Preview changes")}).disabled`, "approval refresh complete");
  await browser.setInput("Disclosure type", "guidance");
  assert.equal(await browser.evaluate(`!![...document.querySelectorAll('${root} label')].find(e=>e.firstChild?.textContent==='Measured result')`), false);
  await browser.setInput("Target for this reporting window", 4.5);
  await browser.click(button("Preview changes"));
  await browser.wait(`!!document.querySelector('[data-testid="report-update-preview"]')`, "target-only preview");
  assert.equal(preview.next.currentValue, null);
  await browser.click(button("Submit for owner review"));
  await browser.wait(`document.querySelector('${root} details summary')?.textContent.includes('pending')`, "pending guidance");
  await browser.click(`document.querySelector('${root} details summary')`);
  await browser.setInput("Decision reason", "Request another source for this guidance");
  await browser.click(button("Reject disclosure"));
  await browser.wait(`document.querySelector('${root} details summary')?.textContent.includes('rejected')`, "rejected guidance");
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const bounds = await browser.evaluate(`(() => {const r=document.querySelector('${root}').getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth}})()`);
  assert.ok(bounds.left >= 0 && bounds.right <= bounds.width + 1, JSON.stringify(bounds));
  assert.deepEqual(browser.errors, []);
  console.log(JSON.stringify({ passed: true, mode: "intercepted disclosure API; unchanged live authentication", intercepted,
    verified: ["live anonymous write denied", "owner editor", "preview", "submit", "approve", "guidance has no actual", "reject", "mobile bounds"], runtimeErrors: browser.errors }));
} finally { await browser.close(); }
