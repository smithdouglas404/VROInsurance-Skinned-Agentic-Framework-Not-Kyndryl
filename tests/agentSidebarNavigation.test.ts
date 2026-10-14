import assert from "node:assert/strict";
import { test } from "node:test";
import { splitNavigation, visibleNavItems } from "../client/src/components/AgentSidebar";

test("M&A, KPIs, VRO Framework, and Portfolios are the ordered primary destinations", () => {
  const { primary, more } = splitNavigation(visibleNavItems(""));

  assert.deepEqual(primary.map((item) => item.id), [
    "mna",
    "kpi-tracking",
    "vro-framework",
    "portfolios",
  ]);
  assert.equal(more.some((item) => primary.some((primaryItem) => primaryItem.id === item.id)), false);
});

test("all remaining tenant-visible feature destinations stay in More", () => {
  const { more } = splitNavigation(visibleNavItems("guidewell"));
  const moreIds = more.map((item) => item.id);

  assert.ok(moreIds.includes("overview"));
  assert.ok(moreIds.includes("business-cases"));
  assert.ok(moreIds.includes("agent-command"));
  assert.ok(!moreIds.includes("operational-health"));
  assert.ok(!moreIds.includes("aiops-observability"));
});

test("tenant-specific destinations remain available in More", () => {
  const { primary, more } = splitNavigation(visibleNavItems("intact"));

  assert.equal(primary.some((item) => item.id === "delivery-executive"), false);
  assert.ok(more.some((item) => item.id === "delivery-executive"));
});
