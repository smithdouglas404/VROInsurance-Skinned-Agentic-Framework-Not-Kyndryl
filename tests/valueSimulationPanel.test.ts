import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { applyScenarioCommand, createValueSimulation } from "../shared/valueSimulation";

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
    await click("Generate one change");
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
    await React.act(async () => { root.render(React.createElement(Panel, { key: "saved-run", configId: "company-test", projects })); });
    await click("Human review (1)");
    const input = dom.window.document.querySelector("input")!;
    assert.ok(input);
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")!.set!.call(input, "Approve scenario recovery");
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    await click("approve");
    const decided = JSON.parse(dom.window.localStorage.getItem(key)!);
    assert.equal(decided.reviews[0].status, "approved");
    assert.equal(decided.events.at(-1).kind, "approved-action");
    await click("Notification Center");
    assert.match(dom.window.document.body.textContent!, /Review approved/);
  } finally {
    await React.act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, descriptor] of descriptors) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete (globalThis as any)[key];
  }
});
