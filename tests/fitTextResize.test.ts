import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import React, { act } from "react";

test("FitText ignores height feedback, defers width changes, preserves group sizes and cancels pending work", async () => {
  const dom = new JSDOM("<!doctype html><div id='root'></div>");
  const globals = globalThis as unknown as Record<string, unknown>;
  const keys = ["window", "document", "navigator", "HTMLElement", "ResizeObserver",
    "requestAnimationFrame", "cancelAnimationFrame", "IS_REACT_ACT_ENVIRONMENT"];
  const original = Object.fromEntries(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globals, key)]));
  let width = 120;
  let nextFrame = 0;
  const frames = new Map<number, FrameRequestCallback>();
  const observers: Observer[] = [];
  class Observer {
    target: Element | null = null;
    disconnected = false;
    constructor(readonly callback: ResizeObserverCallback) { observers.push(this); }
    observe(target: Element) { this.target = target; }
    disconnect() { this.disconnected = true; }
    unobserve() {}
    notify() { this.callback([], this as unknown as ResizeObserver); }
  }
  Object.defineProperty(dom.window.HTMLElement.prototype, "clientWidth", { get: () => width });
  Object.defineProperty(dom.window.HTMLElement.prototype, "scrollWidth", {
    get() { return Math.ceil((this.textContent?.length ?? 0) * parseFloat(this.style.fontSize || "24") * 0.6); },
  });
  const replacements: Record<string, unknown> = {
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, ResizeObserver: Observer,
    requestAnimationFrame: (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  for (const [key, value] of Object.entries(replacements)) {
    Object.defineProperty(globals, key, { configurable: true, writable: true, value });
  }
  const { createRoot } = await import("react-dom/client");
  const { FitText, FitTextGroup } = await import("../client/src/components/FitText");
  const root = createRoot(document.getElementById("root")!);
  const flushFrames = async () => act(async () => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach((callback) => callback(0));
  });
  try {
    await act(async () => root.render(React.createElement(FitTextGroup, null,
      React.createElement(FitText, null, "123456789012"),
      React.createElement(FitText, null, "123"),
    )));
    const spans = Array.from(document.querySelectorAll("span"));
    assert.equal(spans[0].style.fontSize, "16px");
    assert.equal(spans[1].style.fontSize, "16px");

    // Notifications caused only by changing font height must do nothing.
    observers.forEach((observer) => observer.notify());
    assert.equal(frames.size, 0);

    // Measuring a member whose own size stays at 24 must not overwrite
    // the group's rendered 16px size.
    width = 180;
    observers[1].notify();
    assert.equal(frames.size, 1);
    assert.equal(spans[1].style.fontSize, "16px");
    await flushFrames();
    assert.equal(spans[1].style.fontSize, "16px");

    observers[0].notify();
    await flushFrames();
    assert.equal(spans[0].style.fontSize, "24px");
    assert.equal(spans[1].style.fontSize, "24px");
    observers.forEach((observer) => observer.notify());
    assert.equal(frames.size, 0);

    width = 80;
    observers.forEach((observer) => observer.notify());
    assert.equal(frames.size, 2);
    await act(async () => root.unmount());
    assert.equal(frames.size, 0);
    assert.ok(observers.every((observer) => observer.disconnected));
  } finally {
    if (document.getElementById("root")?.hasChildNodes()) await act(async () => root.unmount());
    dom.window.close();
    for (const key of keys) {
      const descriptor = original[key];
      if (descriptor) Object.defineProperty(globals, key, descriptor);
      else delete globals[key];
    }
  }
});
