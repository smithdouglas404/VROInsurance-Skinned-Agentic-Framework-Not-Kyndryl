import assert from "node:assert/strict";
import test from "node:test";
import { isUnifiedWorkbenchDashboardLanding } from "../client/src/lib/dashboardLanding";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

test("Allianz dashboard opens Unified Workbench by default while retaining the existing dashboard tabs", () => {
  assert.equal(isUnifiedWorkbenchDashboardLanding(ALLIANZ_VRO_CONFIG_ID, ""), true);
  assert.equal(isUnifiedWorkbenchDashboardLanding(ALLIANZ_VRO_CONFIG_ID, "?tab=overview"), true);
  assert.equal(isUnifiedWorkbenchDashboardLanding(ALLIANZ_VRO_CONFIG_ID, "tab=portfolios"), false);
  assert.equal(isUnifiedWorkbenchDashboardLanding("another-company", ""), false);
});
