import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { countProjectStatuses, SegmentProjectIndex, SegmentProjectStatusTiles, focusProjectCard, projectCardId } from "../client/src/components/segment/SegmentProjectIndex";

const projects = Array.from({ length: 8 }, (_, index) => ({
  id: `project-${index}`, name: `Reinsurance project ${index + 1}`,
  status: index < 3 ? "active" : "planning",
  safeStage: index < 3 ? "implementing" : "funnel",
}));

test("all eight projects reconcile as three on track and five planning", () => {
  const counts = countProjectStatuses(projects);
  assert.equal(counts.find(c => c.key === "on-track")?.count, 3);
  assert.equal(counts.find(c => c.key === "planning")?.count, 5);
  assert.equal(counts.reduce((sum, c) => sum + c.count, 0), 8);
  const html = renderToStaticMarkup(React.createElement(SegmentProjectStatusTiles, { projects }));
  assert.match(html, /data-testid="kpi-planning"/);
  assert.match(html, /data-testid="kpi-at-risk"/);
  assert.match(html, /data-testid="kpi-delayed"/);
  assert.match(html, /data-testid="kpi-critical"/);
  assert.match(html, />0<\/div>/);
  assert.match(html, />5<\/div>/);
});

test("index lists all eight names and matching card targets, not only the first row", () => {
  const html = renderToStaticMarkup(React.createElement(SegmentProjectIndex, { projects, total: 8 }));
  const doc = new JSDOM(html).window.document;
  assert.match(doc.body.textContent!, /Showing 8 of 8 projects/);
  assert.equal(doc.querySelectorAll("button").length, 8);
  for (const project of projects) {
    assert.match(doc.body.textContent!, new RegExp(project.name));
    assert.ok(doc.querySelector(`[aria-controls="${projectCardId(project.id)}"]`));
  }
});

test("stage selection reconciles both visible index and status summary", () => {
  const filtered = projects.filter(p => p.safeStage === "funnel");
  assert.equal(countProjectStatuses(filtered).reduce((sum, c) => sum + c.count, 0), 5);
  assert.equal(countProjectStatuses(filtered).find(c => c.key === "on-track")?.count, 0);
  const html = renderToStaticMarkup(React.createElement(SegmentProjectIndex, { projects: filtered, total: 8 }));
  const doc = new JSDOM(html).window.document;
  assert.match(doc.body.textContent!, /Showing 5 of 8 projects/);
  assert.equal(doc.querySelectorAll("button").length, 5);
  const empty = renderToStaticMarkup(React.createElement(SegmentProjectIndex, { projects: [], total: 8 }));
  assert.match(new JSDOM(empty).window.document.body.textContent!, /Showing 0 of 8 projects/);
});

test("blocked, completed, on hold, cancelled and unknown statuses are never omitted", () => {
  const records = ["blocked", "done", "paused", "cancelled", "unexpected", null].map(status => ({ status }));
  const counts = countProjectStatuses(records);
  assert.equal(counts.reduce((sum, c) => sum + c.count, 0), records.length);
  assert.equal(counts.find(c => c.key === "unknown")?.count, 2);
  assert.equal(counts.find(c => c.key === "completed")?.count, 1);
});

test("project navigation scrolls and focuses the corresponding full card", () => {
  const dom = new JSDOM(`<div id="${projectCardId("last")}" tabindex="-1"></div>`);
  const doc = dom.window.document;
  const card = doc.getElementById(projectCardId("last"))!;
  let scrolled = false;
  card.scrollIntoView = () => { scrolled = true; };
  focusProjectCard("last", doc);
  assert.equal(scrolled, true);
  assert.equal(doc.activeElement, card);
  assert.doesNotThrow(() => focusProjectCard("missing", doc));
  dom.window.close();
});