import assert from "node:assert/strict";
import { test } from "node:test";
import { splitNavigation, visibleNavItems } from "../client/src/components/AgentSidebar";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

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

test("Allianz gets a distinct operational VRO Agent without replacing the pitch or other primary links", () => {
  const { primary } = splitNavigation(visibleNavItems("allianz", ALLIANZ_VRO_CONFIG_ID));
  assert.deepEqual(primary.map(item => item.id), [
    "mna", "kpi-tracking", "vro-framework", "portfolios", "vro-agent",
  ]);
});

test("a company name alone never exposes the Allianz operational VRO Agent", () => {
  for (const [slug, id] of [["allianz", "other-company"], ["nextera", "ece0a1df-c7de-4401-85b6-b967cc1d7fd2"]]) {
    assert.ok(!visibleNavItems(slug, id).some(item => item.id === "vro-agent"));
  }
});
