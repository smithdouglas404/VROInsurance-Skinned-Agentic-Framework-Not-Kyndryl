import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { applyScenarioCommand, createValueSimulation } from "../shared/valueSimulation";

test("simulation panel reviews scenarios locally, records decisions and notifications, and resets its device run", async () => {
  const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "https://demo.test", pretendToBeVisual: true });
  const keys = ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "MutationObserver", "getComputedStyle", "localStorage", "requestAnimationFrame", "cancelAnimationFrame", "IS_REACT_ACT_ENVIRONMENT"];
  const descriptors = new Map(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const key of keys) Object.defineProperty(globalThis, key, { configurable: true, writable: true,
    value: key === "IS_REACT_ACT_ENVIRONMENT" ? true : ["getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"].includes(key) ? (dom.window as any)[key].bind(dom.window) : (dom.window as any)[key] });
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { default: Panel } = await import("../client/src/components/value/ValueSimulationPanel");
  const root = createRoot(dom.window.document.getElementById("root")!);
  const projects = [{ id: "p1", name: "Claims integration", status: "active" }];
  const key = "value-simulation:v1:company-test";
  const renderPanel = async (panelKey: string) => React.act(async () => {
    root.render(React.createElement(Panel, { key: panelKey, configId: "company-test", projects }));
  });
  const click = async (label: string) => {
    const button = [...dom.window.document.querySelectorAll("button")].find(b => b.textContent?.trim() === label);
    assert.ok(button, `Expected ${label}`);
    await React.act(async () => { button.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, button: 0 })); button.click(); });
  };
  const setReason = async (reason: string) => React.act(async () => {
    const input = dom.window.document.querySelector("textarea");
    assert.ok(input, "Expected a required decision reason field");
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!.set!.call(input, reason);
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  const findSeededReview = () => {
    let seeded = createValueSimulation("company-test", projects, 2026);
    while (!seeded.reviews.some(review => review.status === "pending")) seeded = applyScenarioCommand(seeded, { type: "step" });
    return seeded;
  };

  try {
    await renderPanel("initial");
    await click("Start random scenario");
    assert.match(dom.window.document.body.textContent!, /0\/500 actions/);
    assert.match(dom.window.document.body.textContent!, /Scenario reviews/);
    assert.match(dom.window.document.body.textContent!, /Decision history/);
    assert.match(dom.window.document.body.textContent!, /Scenario notifications/);
    assert.equal(dom.window.document.querySelectorAll('a[href*="value-operations"]').length, 0, "scenario counts must not link to global inboxes");
    await click("Generate one change");
    await click("Auto-run");
    assert.match(dom.window.document.body.textContent!, /Running/);
    await click("Pause");
    assert.match(dom.window.document.body.textContent!, /Paused/);
    const saved = JSON.parse(dom.window.localStorage.getItem(key)!);
    assert.equal(saved.commands.length, 1);
    await click("Replay saved run");
    assert.deepEqual(JSON.parse(dom.window.localStorage.getItem(key)!), saved);
    assert.match(dom.window.document.body.textContent!, /Replayed the saved changes/);

    dom.window.localStorage.setItem("value-simulation:v1:other", "untouched");
    await click("Reset");
    assert.equal(dom.window.localStorage.getItem(key), null);
    assert.equal(dom.window.localStorage.getItem("value-simulation:v1:other"), "untouched");

    const seeded = findSeededReview();
    dom.window.localStorage.setItem(key, JSON.stringify(seeded));
    await renderPanel("defer-review");
    const initialReview = seeded.reviews.find(review => review.status === "pending")!;
    const initialMetric = seeded.current[initialReview.projectId][initialReview.metric];
    for (const label of ["Approve", "Reject", "Return", "Defer"]) {
      const button = [...dom.window.document.querySelectorAll("button")].find(b => b.textContent?.trim() === label);
      assert.ok(button, `Expected ${label} review control`);
      assert.equal(button.disabled, true, "a reason is required before a decision");
    }
    assert.equal(dom.window.document.querySelectorAll('a[href*="value-operations"]').length, 0);
    await setReason("Keep this scenario for later");
    await click("Defer");
    const deferred = JSON.parse(dom.window.localStorage.getItem(key)!);
    assert.equal(deferred.reviews.find((review: any) => review.id === initialReview.id).status, "deferred");
    assert.equal(deferred.current[initialReview.projectId][initialReview.metric], initialMetric);
    assert.equal(deferred.notifications.find((notification: any) => notification.reviewId === initialReview.id).status, "waiting");
    assert.equal(deferred.notifications.at(-1).title, "Review deferred");
    assert.match(dom.window.document.body.textContent!, /deferred/);
    assert.match(dom.window.document.body.textContent!, /Review deferred/);

    await setReason("Return for another review");
    await click("Return");
    const returned = JSON.parse(dom.window.localStorage.getItem(key)!);
    assert.equal(returned.reviews.find((review: any) => review.id === initialReview.id).status, "returned");
    assert.equal(returned.current[initialReview.projectId][initialReview.metric], initialMetric);
    assert.equal(returned.notifications.find((notification: any) => notification.reviewId === initialReview.id).status, "completed");
    assert.equal(returned.notifications.at(-1).title, "Review returned");
    assert.match(dom.window.document.body.textContent!, /No reviews are waiting/);
    assert.match(dom.window.document.body.textContent!, /Return for another review/);

    const approvalRun = findSeededReview();
    const approvalReview = approvalRun.reviews.find(review => review.status === "pending")!;
    const metricBeforeApproval = approvalRun.current[approvalReview.projectId][approvalReview.metric];
    dom.window.localStorage.setItem(key, JSON.stringify(approvalRun));
    await renderPanel("approve-review");
    await setReason("Approve scenario recovery");
    await click("Approve");
    const approved = JSON.parse(dom.window.localStorage.getItem(key)!);
    const approvedReview = approved.reviews.find((review: any) => review.id === approvalReview.id);
    assert.equal(approvedReview.status, "approved");
    assert.equal(approvedReview.actor, "Device reviewer");
    assert.equal(approved.current[approvalReview.projectId][approvalReview.metric], approvalReview.proposedValue);
    assert.notEqual(approved.current[approvalReview.projectId][approvalReview.metric], metricBeforeApproval);
    assert.equal(approved.events.at(-1).causeId, approvalReview.eventId);
    assert.equal(approved.events.at(-1).kind, "approved-action");
    assert.equal(approved.events.at(-1).after, approvalReview.proposedValue);
    assert.equal(approved.notifications.find((notification: any) => notification.reviewId === approvalReview.id).status, "completed");
    assert.equal(approved.notifications.at(-1).title, "Review approved");
    assert.match(dom.window.document.body.textContent!, /Review approved/);
    assert.match(dom.window.document.body.textContent!, /Approve scenario recovery/);

    await click("Reset");
    assert.equal(dom.window.localStorage.getItem(key), null);
    assert.equal(dom.window.localStorage.getItem("value-simulation:v1:other"), "untouched");
    assert.match(dom.window.document.body.textContent!, /Start random scenario/);
    assert.doesNotMatch(dom.window.document.body.textContent!, /Review approved/);
  } finally {
    await React.act(async () => { root.unmount(); });
    dom.window.close();
    for (const [key, descriptor] of descriptors) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete (globalThis as any)[key];
  }
});
