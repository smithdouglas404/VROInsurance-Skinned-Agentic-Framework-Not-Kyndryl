import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALLIANZ_FY2025_PROFIT_SOURCE_MARKER,
  discloseRecordedProfits,
} from "../shared/dataProvenance";

test("Allianz FY2025 source marker verifies reported segment profit", () => {
  const result = discloseRecordedProfits({
    description: `FY2024/FY2025 values from the official report. ${ALLIANZ_FY2025_PROFIT_SOURCE_MARKER}`,
  });
  assert.equal(result.profitProvenance.status, "verified");
  assert.match(result.profitProvenance.source, /Allianz Group Annual Report 2025/);
});

test("unmarked Allianz values remain unverified", () => {
  const result = discloseRecordedProfits({
    description: "Recorded segment profit; no reviewed source is attached.",
  });
  assert.equal(result.profitProvenance.status, "unverified");
});