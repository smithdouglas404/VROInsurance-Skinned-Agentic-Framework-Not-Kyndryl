import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const integrationUi = readFileSync("client/src/pages/MondayVroIntegrationPage.tsx", "utf8");

test("Monday admin distinguishes readable boards from verified account identity", () => {
  assert.match(integrationUi, /Monday boards readable/,
    "the initial boards query is not presented as account identity verification");
  assert.match(integrationUi, /\/api\/vro\/monday-integration\/verify-connection/);
  assert.match(integrationUi, /data-testid="button-verify-monday-account"/);
  assert.match(integrationUi, /data-testid="monday-account-verified"/);
  assert.doesNotMatch(integrationUi, /Monday API connected/,
    "the UI must not claim identity verification before the explicit read-back");
});
