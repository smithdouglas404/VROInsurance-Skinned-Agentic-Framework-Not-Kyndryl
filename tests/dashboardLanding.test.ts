import assert from "node:assert/strict";
import test from "node:test";
import { dashboardEntryPath, isUnifiedWorkbenchV2Screen } from "../client/src/lib/dashboardLanding";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

test("Allianz enters the agreed workbench route while other companies keep their dashboard", () => {
  assert.equal(dashboardEntryPath(ALLIANZ_VRO_CONFIG_ID), "/value-office");
  assert.equal(dashboardEntryPath("another-company"), "/dashboard");
});

test("the workbench owns only /value-office; /dashboard remains the legacy dashboard", () => {
  assert.equal(isUnifiedWorkbenchV2Screen("/value-office"), true);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard"), false);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard/pmo"), false);
});
