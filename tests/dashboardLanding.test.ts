import assert from "node:assert/strict";
import test from "node:test";
import { dashboardEntryPath, isUnifiedWorkbenchV2Screen, rootEntryPath } from "../client/src/lib/dashboardLanding";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

test("Allianz enters the agreed workbench route while other companies keep their dashboard", () => {
  assert.equal(dashboardEntryPath(ALLIANZ_VRO_CONFIG_ID), "/value-office");
  assert.equal(dashboardEntryPath("another-company"), "/dashboard");
});

test("root entry opens Allianz V2 and preserves other tenants' home page", () => {
  assert.equal(rootEntryPath(ALLIANZ_VRO_CONFIG_ID), "/value-office");
  assert.equal(rootEntryPath("another-company"), "/home");
});

test("Allianz dashboard alias and /value-office suppress legacy overlays", () => {
  assert.equal(isUnifiedWorkbenchV2Screen("/value-office"), true);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard", ALLIANZ_VRO_CONFIG_ID), true);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard", "another-company"), false);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard/pmo", ALLIANZ_VRO_CONFIG_ID), false);
});
