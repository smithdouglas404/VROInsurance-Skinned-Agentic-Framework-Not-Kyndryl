import assert from "node:assert/strict";
import test from "node:test";
import { dashboardEntryPath, isUnifiedWorkbenchV2Screen, nonAllianzValueOfficeRedirect, rootEntryPath } from "../client/src/lib/dashboardLanding";
import { ALLIANZ_VRO_CONFIG_ID } from "../shared/vroAgent";

test("Allianz enters the agreed workbench route while other companies keep their dashboard", () => {
  assert.equal(dashboardEntryPath(ALLIANZ_VRO_CONFIG_ID), "/value-office");
  assert.equal(dashboardEntryPath("another-company"), "/dashboard");
});

test("root entry opens Allianz V2 and preserves other tenants' home page", () => {
  assert.equal(rootEntryPath(ALLIANZ_VRO_CONFIG_ID), "/value-office");
  assert.equal(rootEntryPath("another-company"), "/home");
});

test("the direct V2 route redirects non-Allianz tenants without dropping tenant context", () => {
  assert.equal(nonAllianzValueOfficeRedirect(ALLIANZ_VRO_CONFIG_ID, "?tab=projects", ""), null);
  assert.equal(nonAllianzValueOfficeRedirect("metlife-config", "?tenant=metlife-config", "#projects"), "/dashboard?tenant=metlife-config#projects");
  assert.equal(isUnifiedWorkbenchV2Screen("/value-office", ALLIANZ_VRO_CONFIG_ID), true);
  assert.equal(isUnifiedWorkbenchV2Screen("/value-office", "metlife-config"), false);
  for (const configId of ["metlife-config", "bupa-config", "axa-config"]) {
    assert.equal(nonAllianzValueOfficeRedirect(configId, "", ""), "/dashboard");
    assert.equal(isUnifiedWorkbenchV2Screen("/value-office", configId), false);
    assert.equal(dashboardEntryPath(configId), "/dashboard");
  }
});

test("Allianz dashboard alias and V2 route suppress legacy overlays only for Allianz", () => {
  assert.equal(isUnifiedWorkbenchV2Screen("/value-office", ALLIANZ_VRO_CONFIG_ID), true);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard", ALLIANZ_VRO_CONFIG_ID), true);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard", "another-company"), false);
  assert.equal(isUnifiedWorkbenchV2Screen("/dashboard/pmo", ALLIANZ_VRO_CONFIG_ID), false);
});
