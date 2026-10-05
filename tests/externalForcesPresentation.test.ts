import assert from "node:assert/strict";
import test from "node:test";
import { formatExternalForcesUpdate } from "../shared/externalForcesPresentation";
const now = Date.parse("2026-10-04T12:00:00Z");
test("a failed scan has no fictional update age", () => {
  for (const date of ["", "invalid", null, undefined, "2026-10-04T11:00:00Z"]) {
    assert.equal(formatExternalForcesUpdate(date, "unavailable", false, now), "No successful live scan");
  }
});
test("missing, invalid and future timestamps never produce NaN ages or just-now claims", () => {
  for (const date of ["", "invalid", null, undefined, "2026-10-05T12:00:00Z"])
    assert.equal(formatExternalForcesUpdate(date, "live", false, now), "Update time unavailable");
});
test("valid live and saved review dates remain separate and retain cache disclosure", () => {
  assert.equal(formatExternalForcesUpdate("2026-10-04T11:55:00Z", "live", false, now), "Updated 5m ago");
  assert.equal(formatExternalForcesUpdate("2026-10-03T12:00:00Z", "saved-research", true, now), "Source context reviewed 1d ago (cached)");
  assert.equal(formatExternalForcesUpdate("", "saved-research", true, now), "Source review time unavailable");
});