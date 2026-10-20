import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { applyScenarioCommand, createValueSimulation } from "../shared/valueSimulation";
import { ValueScenarioNotificationHistory, ValueScenarioReviewQueue } from "../client/src/components/value/ValueScenarioActivity";

test("simulation UI starts, commits changes, replays, exposes notifications, and resets only its device run", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "https://demo.test", pretendToBeVisual: true });
  const keys = ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "MutationObserver", "getComputedStyle", "localStorage", "requestAnimationFrame", "cancelAnimationFrame", "IS_REACT_ACT_ENVIRONMENT"];
  const descriptors = new Map(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const key of keys) Object.defineProperty(globalThis, key, { configurable: true, writable: true,
    value: key === "IS_REACT_ACT_ENVIRONMENT" ? true : ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"].includes(key) ? (dom.window as any)[key].bind(dom.window) : (dom.window as any)[key] });
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { default: Panel } = await import("../client/src/components/value/ValueSimulationPanel");
  const root = createRoot(dom.window.document.getElementById("root")!);
  const projects = [{ id: "p1", name: "Claims integration", status: "active" }];
  const click = async (label: string) => {
    const button = [...dom.window.document.querySelectorAll("button")].find(b => b.textContent?.trim() === label);
    assert.ok(button, `Expected ${label}`);
    await React.act(async () => { button.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, button: 0 })); button.click(); });
  };
  try {
    await React.act(async () => { root.render(React.createElement(Panel, { configId: "company-test", projects })); });
    await click("Start random scenario");
    assert.match(dom.window.document.body.textContent!, /0\/500 actions/);
    assert.match(dom.window.document.body.textContent!, /Action Inbox · 0 open/);
    assert.match(dom.window.document.body.textContent!, /Notification Center · 0/);
    await click("Generate one change");
    await click("Auto-run");
    assert.match(dom.window.document.body.textContent!, /Running/);
    await click("Pause");
    assert.match(dom.window.document.body.textContent!, /Paused/);
    const key = "value-simulation:v1:company-test";
    const saved = JSON.parse(dom.window.localStorage.getItem(key)!);
    assert.equal(saved.commands.length, 1);
    await click("Replay saved run");
    assert.deepEqual(JSON.parse(dom.window.localStorage.getItem(key)!), saved);
    assert.match(dom.window.document.body.textContent!, /Replayed the saved changes/);
    // An unrelated company's scenario is preserved by reset.
    dom.window.localStorage.setItem("value-simulation:v1:other", "untouched");
    await click("Reset");
    assert.equal(dom.window.localStorage.getItem(key), null);
    assert.equal(dom.window.localStorage.getItem("value-simulation:v1:other"), "untouched");
    assert.ok(dom.window.document.body.textContent!.includes("Start random scenario"));
    let seeded = createValueSimulation("company-test", projects, 2026);
    while (!seeded.reviews.some(r => r.status === "pending")) seeded = applyScenarioCommand(seeded, { type: "step" });
    dom.window.localStorage.setItem(key, JSON.stringify(seeded));
    await React.act(async () => { root.render(React.createElement(React.Fragment, null,
      React.createElement(Panel, { key: "saved-run", configId: "company-test", projects }),
      React.createElement(ValueScenarioReviewQueue, { configId: "company-test" }),
      React.createElement(ValueScenarioNotificationHistory, { configId: "company-test" }),
    )); });
    assert.match(dom.window.document.body.textContent!, /Scenario actions/);
    assert.match(dom.window.document.body.textContent!, /no email is sent/i);
    const input = dom.window.document.querySelector("textarea")!;
    assert.ok(input);
    const approveButton = [...dom.window.document.querySelectorAll("button")].find(b => b.textContent?.trim() === "approve");
    assert.ok(approveButton);
    assert.equal(approveButton.disabled, true, "a reason is required before a decision");
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!.set!.call(input, "Approve scenario recovery");
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    assert.equal(approveButton.disabled, false);
    await click("approve");
    const decided = JSON.parse(dom.window.localStorage.getItem(key)!);
    assert.equal(decided.reviews[0].status, "approved");
    assert.equal(decided.reviews[0].actor, "Device reviewer");
    assert.ok(Date.parse(decided.reviews[0].decisionAt));
    assert.equal(decided.events.at(-1).causeId, decided.reviews[0].eventId);
    assert.ok(Date.parse(decided.events.at(-1).at));
    assert.equal(decided.events.at(-1).kind, "approved-action");
    assert.match(dom.window.document.body.textContent!, /Review approved/);
    assert.match(dom.window.document.body.textContent!, /To Value owner/);
    assert.match(dom.window.document.body.textContent!, /To Value owner/);
  } finally {
    await React.act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, descriptor] of descriptors) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete (globalThis as any)[key];
  }
});
