import assert from "node:assert/strict";
import { browserHarness } from "./browser-harness.mjs";

// Read-only: uses the existing public development view, never changes records or permissions.
const browser = await browserHarness();
try {
  const host = process.env.REPLIT_DEV_DOMAIN;
  if (!host) throw new Error("REPLIT_DEV_DOMAIN is required for the development browser check.");
  await browser.send("Page.navigate", { url: `https://${host}/dashboard` });
  await browser.wait("document.querySelectorAll('.av-investment-metric').length >= 6 && !document.querySelector('.av-investment-metric')?.innerText.includes('Loading')", "loaded portfolio measures");
  assert.equal(await browser.evaluate("document.body.dataset.valueOffice"), "allianz");
  console.log("Live portfolio measures and Allianz theme loaded.");
  await browser.click("document.querySelector('.av-number-explanation-trigger')");
  await browser.wait("Boolean(document.querySelector('[role=\"dialog\"] .av-number-drawer-fields'))", "number explanation drawer");
  const explanation = await browser.evaluate("document.querySelector('.av-number-drawer-fields').innerText");
  for (const field of ["Formula", "Sources", "Refreshed", "Baseline", "Assumptions",
    "Linked investments", "Observed value", "Attributed value", "Confidence",
    "Validation history", "Changes over time"]) {
    assert.ok(explanation.toLowerCase().includes(field.toLowerCase()), `Missing explanation: ${field}`);
  }
  assert.ok(await browser.evaluate("document.querySelectorAll('.av-number-drawer-fields a[href^=\"/project/\"]').length > 0"));
  await browser.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await browser.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await browser.wait("!document.querySelector('[role=\"dialog\"]')", "drawer closed");
  console.log("Number explanation fields and contributing-project links verified.");
  for (const [id, expected] of [
    ["opportunities", "Opportunities"], ["business-cases", "case"], ["kpi-tracking", "KPI"],
    ["value-pmo", "PMO"], ["value-inbox", "Action Inbox"],
    ["value-projects", "Draft"], ["value-skills", "Skills Library"],
  ]) {
    await browser.click(`document.querySelector('[data-testid="nav-${id}"]')`);
    await browser.wait(`document.querySelector('main')?.innerText.toLowerCase().includes(${JSON.stringify(expected.toLowerCase())})`, id);
    console.log(`${id}: ${await browser.evaluate("location.pathname + location.search")}`);
  }
  await browser.wait("Boolean(document.querySelector('iframe[src^=\"/ecc-dashboard\"]'))", "original ECC dashboard");
  await browser.click("document.querySelector('[data-testid=\"nav-value-map\"]')");
  await browser.wait("document.querySelector('.vo-graph-node') && !document.querySelector('.vo-loading')", "live portfolio graph");
  const projectCount = await browser.evaluate("document.querySelectorAll('.vo-graph-column:nth-child(2) .vo-graph-node').length");
  assert.ok(projectCount > 0 && projectCount <= 8, "Portfolio graph has a bounded project overview.");
  for (const tab of ["investments", "outcomes", "benefits", "evidence", "decisions", "governance", "portfolio"]) {
    await browser.click(`document.querySelectorAll('.vo-tabs button')[${["portfolio", "investments", "outcomes", "benefits", "evidence", "decisions", "governance"].indexOf(tab)}]`);
    await browser.wait(`location.search.includes('tab=${tab}') && Boolean(document.querySelector('.vo-view,.vo-embedded')) && !document.querySelector('.vo-loading')`, "cockpit " + tab);
    assert.equal(await browser.evaluate("document.querySelector('.vo-error')?.innerText || ''"), "", "Cockpit source load failed.");
    console.log("Live cockpit view: " + tab);
  }
  await browser.click("document.querySelector('.vo-explain')");
  await browser.wait("Boolean(document.querySelector('[role=\"dialog\"] .vo-explain-list'))", "cockpit metric explanation");
  await browser.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await browser.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await browser.wait("!document.querySelector('[role=\"dialog\"]')", "cockpit explanation closed");
  await browser.click("document.querySelector('[data-testid=\"nav-opportunities\"]')");
  await browser.wait("location.pathname === '/dashboard' && location.search.includes('tab=opportunities')", "cross-page opportunity route");
  await browser.send("Emulation.setDeviceMetricsOverride", { width: 402, height: 874, deviceScaleFactor: 1, mobile: true });
  await browser.click("document.querySelector('[data-testid=\"button-mobile-menu\"]')");
  await browser.wait("Boolean(document.querySelector('[data-testid=\"sidebar-mobile-overlay\"]'))", "mobile drawer");
  console.log("Original ECC destination, cross-page routing and phone navigation verified.");
  assert.equal(browser.errors.length, 0, browser.errors.join("\n"));
  console.log("Runtime exceptions: 0");
} finally {
  await browser.close();
}
