import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import type { OutcomeRecord, OutcomeRecordInput, OutcomeSubject } from "../shared/businessOutcomeRecords";

const h = React.createElement;
const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  navigator: dom.window.navigator,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLSelectElement: dom.window.HTMLSelectElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  Event: dom.window.Event,
  InputEvent: dom.window.InputEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { createRoot } = await import("react-dom/client");
const { OutcomeRecordsEditor } = await import("../client/src/components/OutcomeRecordsEditor");
const subjects: OutcomeSubject[] = [
  { kind: "benefits", id: "benefits-total", name: "Benefits", unit: "USD", direction: "higher" },
  { kind: "roi", id: "roi-total", name: "Return", unit: "%", direction: "higher" },
];

function record(overrides: Partial<OutcomeRecord> = {}): OutcomeRecord {
  return {
    id: "saved-1",
    configId: "tenant-a",
    kind: "benefits",
    subjectId: "benefits-total",
    periodStart: "2025-01-01",
    periodEnd: "2025-03-31",
    baseline: 10,
    target: 20,
    actual: 15,
    unit: "USD",
    direction: "higher",
    evidence: "Finance review",
    evidenceUrl: null,
    createdBy: "editor",
    createdAt: "2025-04-01T00:00:00.000Z",
    updatedAt: "2025-04-01T00:00:00.000Z",
    ...overrides,
  };
}

function change(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof dom.window.HTMLSelectElement
    ? dom.window.HTMLSelectElement.prototype
    : element instanceof dom.window.HTMLTextAreaElement
      ? dom.window.HTMLTextAreaElement.prototype
      : dom.window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value);
  element.dispatchEvent(new dom.window.Event(element instanceof dom.window.HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

test("local outcome editor labels unsaved values and preserves numeric zero", { concurrency: false }, async () => {
  let submitted: OutcomeRecordInput | undefined;
  const root = createRoot(document.getElementById("root")!);
  await act(async () => {
    root.render(h(OutcomeRecordsEditor, {
      configId: "tenant-a",
      canEdit: false,
      subjects,
      savedRecords: [],
      localRecords: [],
      onLocalRecordsChange: () => undefined,
      onPersist: async (input: OutcomeRecordInput) => { submitted = input; },
      onDelete: async () => undefined,
    }));
  });
  assert.match(document.body.textContent ?? "", /Try local values/);
  assert.match(document.body.textContent ?? "", /Local demo values—not saved/);
  await act(async () => {
    (document.querySelector("button") as HTMLButtonElement).click();
  });
  for (const [selector, value] of [
    ["#outcome-period-start", "2025-01-01"],
    ["#outcome-period-end", "2025-03-31"],
    ["#outcome-baseline", "0"],
    ["#outcome-target", "0"],
    ["#outcome-actual", "0"],
    ["#outcome-evidence", "Quarterly finance review"],
  ]) {
    await act(async () => change(document.querySelector(selector)!, value));
  }
  await act(async () => {
    (document.querySelector("form") as HTMLFormElement).dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.ok(submitted, document.body.textContent ?? "No submitted value");
  assert.equal(submitted.baseline, 0);
  assert.equal(submitted?.target, 0);
  assert.equal(submitted?.actual, 0);
  assert.equal(submitted?.unit, "USD");
  await act(async () => root.unmount());
});

test("saved rows keep their subject, edit with units, and delete only after confirmation", { concurrency: false }, async () => {
  let edited: { input: OutcomeRecordInput; id?: string } | undefined;
  let deletes = 0;
  let confirmDelete = false;
  dom.window.confirm = () => confirmDelete;
  const root = createRoot(document.getElementById("root")!);
  await act(async () => root.render(h(OutcomeRecordsEditor, {
    configId: "tenant-a",
    canEdit: true,
    subjects,
    savedRecords: [record()],
    localRecords: [],
    onLocalRecordsChange: () => undefined,
    onPersist: async (input: OutcomeRecordInput, id?: string) => { edited = { input, id }; },
    onDelete: async () => { deletes += 1; throw new Error("Delete blocked by a newer record"); },
  })));
  await act(async () => (document.querySelector("button") as HTMLButtonElement).click());
  await act(async () => (document.querySelector("[aria-label='Edit outcome record']") as HTMLButtonElement).click());
  const subject = document.querySelector("select") as HTMLSelectElement;
  assert.equal(subject.disabled, true);
  assert.match(document.body.textContent ?? "", /Baseline \(USD\)/);
  assert.match(document.body.textContent ?? "", /Current \/ actual \(USD\)/);
  await act(async () => change(document.querySelector("#outcome-actual")!, "18"));
  await act(async () => (document.querySelector("form") as HTMLFormElement).dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(edited?.id, "saved-1");
  assert.equal(edited?.input.actual, 18);

  const deleteButton = document.querySelector("[aria-label='Delete outcome record']") as HTMLButtonElement;
  await act(async () => deleteButton.click());
  assert.equal(deletes, 0);
  confirmDelete = true;
  await act(async () => deleteButton.click());
  assert.equal(deletes, 1);
  assert.match(document.querySelector("[role='alert']")?.textContent ?? "", /Delete blocked by a newer record/);
  await act(async () => root.unmount());
});

test("editor requires an explicit approved ROI target reference before comparison", { concurrency: false }, async () => {
  const root = createRoot(document.getElementById("root")!);
  await act(async () => root.render(h(OutcomeRecordsEditor, {
    configId: "tenant-a",
    canEdit: true,
    subjects: [subjects[1]],
    savedRecords: [],
    localRecords: [],
    onLocalRecordsChange: () => undefined,
    onPersist: async () => { throw new Error("Server rejected stale evidence"); },
    onDelete: async () => undefined,
  })));
  await act(async () => (document.querySelector("button") as HTMLButtonElement).click());
  assert.match(document.body.textContent ?? "", /ROI target \(%\)/);
  for (const [selector, value] of [
    ["#outcome-period-start", "2025-01-01"],
    ["#outcome-period-end", "2025-03-31"],
    ["#outcome-actual", "12"],
    ["#outcome-target", "15"],
    ["#outcome-evidence", "Approval pack"],
  ]) await act(async () => change(document.querySelector(selector)!, value));
  await act(async () => (document.querySelector("form") as HTMLFormElement).dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
  assert.match(document.querySelector("[role='alert']")?.textContent ?? "", /Server rejected stale evidence/);
  await act(async () => (document.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
  await act(async () => (document.querySelector("form") as HTMLFormElement).dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
  assert.match(document.querySelector("[role='alert']")?.textContent ?? "", /approval reference/i);
  await act(async () => change(document.querySelector("#outcome-roi-approval-reference")!, "Investment committee minutes 14"));
  await act(async () => (document.querySelector("form") as HTMLFormElement).dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
  assert.match(document.querySelector("[role='alert']")?.textContent ?? "", /Server rejected stale evidence/);
  await act(async () => root.unmount());
});