import assert from "node:assert/strict";
import { test } from "node:test";
import { isValueNavActive, splitNavigation, visibleNavItems } from "../client/src/components/AgentSidebar";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

test("Bupa preserves its full legacy navigation instead of hiding destinations in More", () => {
  const items = visibleNavItems("bupa-global");
  const { primary, more } = splitNavigation(items, "bupa-global");
  assert.deepEqual(primary, items);
  assert.equal(more.length, 0);
  for (const id of ["overview", "portfolios", "business-cases", "agent-command", "operational-health"]) {
    assert.ok(primary.some(item => item.id === id));
  }
});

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

test("Allianz leads with the approved value lifecycle while preserving other destinations", () => {
  const { primary, more } = splitNavigation(visibleNavItems("allianz", ALLIANZ_VRO_CONFIG_ID));
  assert.deepEqual(primary.map(item => item.id), [
    "value-realization", "value-inbox", "value-projects", "kpi-tracking", "value-pmo",
    "value-skills", "value-agents", "portfolios",
  ]);
  assert.equal(primary.find(item => item.id === "value-projects")?.label, "Product Management");
  for (const id of ["mna", "vro-framework", "value-notifications"]) {
    assert.ok(more.some(item => item.id === id), `${id} stays available in More`);
  }
  assert.equal(primary.some(item => item.id === "business-cases"), false, "case creation is grouped under Value Realization");
  assert.ok(more.some(item => item.id === "vro-agent"));
  assert.ok(more.some(item => item.id === "aiops-observability"));
});

test("value navigation respects each operational tab and same-dashboard query navigation", () => {
  assert.ok(isValueNavActive("value-skills", "/value-operations", "?tab=skills"));
  assert.equal(isValueNavActive("value-inbox", "/value-operations", "?tab=skills"), false);
  assert.ok(isValueNavActive("value-inbox", "/value-operations", "?tab=inbox&case=case-1"));
  assert.ok(isValueNavActive("value-agents", "/value-operations", ""));
  assert.ok(isValueNavActive("value-pmo", "/dashboard", "?tab=pmo"));
  assert.equal(isValueNavActive("value-pmo", "/dashboard", "?tab=overview"), false);
  assert.ok(isValueNavActive("value-projects", "/product-management", ""));
  assert.ok(isValueNavActive("create-opportunity", "/dashboard", "?tab=opportunities&create=opportunity"));
  assert.ok(isValueNavActive("create-business-case", "/dashboard", "?tab=business-cases&view=value-pipeline&create=business-case"));
  assert.ok(isValueNavActive("overview", "/dashboard", ""));
  assert.equal(isValueNavActive("overview", "/dashboard", "?tab=business-cases"), false);
  assert.ok(isValueNavActive("business-cases", "/dashboard", "?tab=business-cases"));
});

test("a company name alone never exposes the Allianz operational VRO Agent", () => {
  for (const [slug, id] of [["allianz", "other-company"], ["nextera", "ece0a1df-c7de-4401-85b6-b967cc1d7fd2"]]) {
    assert.ok(!visibleNavItems(slug, id).some(item => item.id === "vro-agent"));
  }
});

test("Bupa exposes its saved OKRs directly without changing Allianz navigation", () => {
  for (const slug of ["bupa-global", "bupa-group"]) {
    const { primary } = splitNavigation(visibleNavItems(slug), slug);
    assert.equal(primary.find(item => item.id === "bupa-okrs")?.label, "OKRs");
  }
  assert.ok(isValueNavActive("bupa-okrs", "/dashboard/okr", ""));
  assert.equal(isValueNavActive("bupa-okrs", "/dashboard", ""), false);
  assert.equal(visibleNavItems("allianz", ALLIANZ_VRO_CONFIG_ID).some(item => item.id === "bupa-okrs"), false);
  assert.equal(visibleNavItems("axa").some(item => item.id === "bupa-okrs"), false);
});

test("Bupa OCM, Risk, and Governance screens are directly reachable on desktop and mobile", () => {
  for (const slug of ["bupa-global", "bupa-group"]) {
    const { primary, more } = splitNavigation(visibleNavItems(slug), slug);
    for (const [id, path] of [["bupa-ocm", "/dashboard/ocm"], ["bupa-risk", "/dashboard/risk"], ["bupa-governance", "/dashboard/governance"]]) {
      assert.ok(primary.some(item => item.id === id));
      assert.ok(isValueNavActive(id, path, ""));
      assert.equal(visibleNavItems("allianz", ALLIANZ_VRO_CONFIG_ID).some(item => item.id === id), false);
    }
    assert.equal(more.length, 0);
  }
});

test("Bupa Business Segments has a direct, distinct destination", () => {
  for (const slug of ["bupa-global", "bupa-group"]) {
    const { primary } = splitNavigation(visibleNavItems(slug), slug);
    assert.equal(primary.find(item => item.id === "bupa-segments")?.label, "Business Segments");
  }
  assert.ok(isValueNavActive("bupa-segments", "/dashboard", "?tab=segments&tenant=bupa"));
  assert.equal(isValueNavActive("bupa-segments", "/dashboard", "?tab=portfolios"), false);
  assert.equal(isValueNavActive("portfolios", "/dashboard", "?tab=segments"), false);
  for (const slug of ["axa", "allianz"]) assert.ok(!visibleNavItems(slug).some(item => item.id === "bupa-segments"));
});

test("MetLife shows the Bupa-style full menu with segments, OCM, risk and governance", () => {
  const items = visibleNavItems("metlife-inc");
  const { primary, more } = splitNavigation(items, "metlife-inc");
  assert.equal(more.length, 0);
  for (const id of ["overview", "portfolios", "business-cases", "metlife-segments", "bupa-okrs", "bupa-ocm", "bupa-risk", "bupa-governance"]) {
    assert.ok(primary.some(item => item.id === id), id);
  }
});
