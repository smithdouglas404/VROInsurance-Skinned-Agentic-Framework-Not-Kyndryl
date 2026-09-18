import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BlastRadiusSummary, blastPriority } from "../client/src/components/BlastRadiusSummary";
import type { BlastRadius } from "../server/observabilityAgent";

// Saved incidents may still contain obsolete synthetic financial figures.
function legacyBlast(): BlastRadius {
  return {
    rootServiceId: "root", rootServiceName: "Shared platform",
    affected: [
      { id: "a", name: "PolicyHub", tier: "tier-0", hops: 1, impactScore: 0.7, estUsers: 35000, estRevenuePerHour: 56000 },
      { id: "b", name: "Benefits", tier: "tier-1", hops: 2, impactScore: 0.42, estUsers: 12600, estRevenuePerHour: 20160 },
    ],
    totals: { services: 2, users: 142000, revenuePerHour: 227000, criticalCount: 2 },
  } as BlastRadius;
}

test("legacy financial estimates never appear as measured impact", () => {
  const html = renderToStaticMarkup(React.createElement(BlastRadiusSummary, { blast: legacyBlast() }));
  assert.match(html, /Modeled dependency exposure/);
  assert.match(html, /Not measured/);
  assert.match(html, /Downstream services/);
  assert.match(html, /Direct dependencies/);
  assert.match(html, /High.*priority/);
  assert.match(html, /Moderate.*priority/);
  assert.doesNotMatch(html, /142|227|35,000|56,000|\$|70%|42%/);
  assert.match(html, /not outage probabilities/);
});

test("empty topology is not claimed to mean zero business loss", () => {
  const blast = { ...legacyBlast(), affected: [] };
  const html = renderToStaticMarkup(React.createElement(BlastRadiusSummary, { blast }));
  assert.match(html, /does not establish zero business impact/);
  assert.match(html, /Not measured/);
  assert.doesNotMatch(html, /\$0|0 users/);
});

test("incident summary remains truthful with its list hidden", () => {
  const html = renderToStaticMarkup(React.createElement(BlastRadiusSummary, { blast: legacyBlast(), showAffected: false }));
  assert.match(html, /Modeled dependency exposure/);
  assert.doesNotMatch(html, /Highest modeled priority|PolicyHub|227/);
});

test("priority bands are explicit and reject invalid scores", () => {
  assert.equal(blastPriority(0.7), "High");
  assert.equal(blastPriority(0.6), "High");
  assert.equal(blastPriority(0.42), "Moderate");
  assert.equal(blastPriority(0.3), "Moderate");
  assert.equal(blastPriority(0.1), "Low");
  assert.equal(blastPriority(NaN), "Unavailable");
  assert.equal(blastPriority(-0.5), "Unavailable");
  assert.equal(blastPriority(2), "Unavailable");
});