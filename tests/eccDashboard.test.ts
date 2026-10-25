import assert from "node:assert/strict";
import { test } from "node:test";
import { renderEccCapabilitiesDashboard } from "../server/eccDashboard";

test("ECC source dashboard renders its installed catalog UI", () => {
  const html = renderEccCapabilitiesDashboard();

  assert.match(html, /<title>ECC Capabilities<\/title>/);
  assert.match(html, /panel-skills/);
  assert.match(html, /panel-commands/);
  assert.ok(html.length > 100_000, "expected the full bundled capability catalog");
});
