import assert from "node:assert/strict";
import test from "node:test";
import {
  BUPA_GROUP_CONFIG_ID,
  BUPA_GROUP_ANNUAL_REPORT_2025,
  formatBupaAnnualReportContext,
} from "../shared/bupaGroupAnnualReport2025";
import { BUPA_GROUP_FY2025_PROFIT_SOURCE_MARKER, discloseRecordedProfits } from "../shared/dataProvenance";

test("Bupa annual-report context keeps composite and Group values separate from standalone Bupa Global", () => {
  const context = formatBupaAnnualReportContext(BUPA_GROUP_CONFIG_ID);

  assert.match(context, /Bupa Group/);
  assert.match(context, /REPORTABLE MARKET-UNIT RESULTS/);
  assert.match(context, /Bupa Asia Pacific/);
  assert.match(context, /COMPOSITE MARKET-UNIT RESULTS/);
  assert.match(context, /These figures do not describe standalone Bupa Global/);
  assert.match(context, /does not disclose standalone Bupa Global revenue, profit, or customer totals/);
  assert.match(context, /£5,756m/);
  assert.match(context, /£18,154m/);
  assert.match(context, /GROUP RISK CONTEXT/);
  assert.match(context, /£1,009m/);
  assert.match(context, /106,514/);
});

test("annual-report context is not exposed to another tenant", () => {
  assert.equal(formatBupaAnnualReportContext("allianz-config"), "");
});

test("profile boundary does not infer standalone values from the report", () => {
  assert.match(BUPA_GROUP_ANNUAL_REPORT_2025.profileBoundary, /stock ticker or headquarters address/);
});

test("Bupa Group market-unit profits carry the correct reporting basis and source", () => {
  const division = discloseRecordedProfits({
    description: `Official Bupa Group market unit. ${BUPA_GROUP_FY2025_PROFIT_SOURCE_MARKER}`,
  });
  assert.equal(division.profitProvenance.status, "verified");
  assert.match(division.profitProvenance.disclosure, /underlying profit \(non-GAAP\).*GBP millions/);
  assert.match(division.profitProvenance.source, /printed p\.15/);
});
