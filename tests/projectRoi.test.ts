import assert from "node:assert/strict";
import test from "node:test";
import { averageExpectedRoi, buildProjectRoi, formatRoiPercent, parseRoiPercent } from "../shared/projectRoi";

test("ROI stays a percentage and retains decimals, zero and negative forecasts", () => {
  assert.equal(parseRoiPercent("16.9%"), 16.9);
  assert.equal(formatRoiPercent(16.9), "16.9%");
  assert.equal(parseRoiPercent("0%"), 0);
  assert.equal(parseRoiPercent("-8.25%"), -8.25);
  assert.equal(parseRoiPercent("32.2"), 32.2);
});

test("money, missing values and compound IRR/NPV narratives are not parsed as ROI", () => {
  for (const value of ["$16.9M", "€126m NPV · 28.7% IRR", "", "Not disclosed", "Infinity", null, undefined, Infinity]) {
    assert.equal(parseRoiPercent(value), null);
  }
});

test("analysis reads only the project's own financial estimates and never turns roiValue into money", () => {
  const result = buildProjectRoi(
    { id: "underwrite", expectedRoi: "38.2%" },
    { projectId: "underwrite", irr: "22.4%", paybackMonths: "18" },
  );
  assert.deepEqual(result, { expectedPercent: 38.2, expectedStatement: null, irrPercent: 22.4, paybackMonths: 18 });
  assert.ok(!("projected" in result));
  assert.ok(!("confidence" in result));
});

test("related projects cannot donate their IRR or payback and invalid durations stay missing", () => {
  const wrongProject = buildProjectRoi({ id: "one", expectedRoi: "20%" }, { projectId: "two", irr: "80%", paybackMonths: "1" });
  assert.equal(wrongProject.irrPercent, null);
  assert.equal(wrongProject.paybackMonths, null);
  for (const paybackMonths of ["", "unknown", "0", "-1", "Infinity"]) {
    assert.equal(buildProjectRoi({ id: "one" }, { projectId: "one", paybackMonths }).paybackMonths, null);
  }
});

test("segment summaries average available ROI percentages instead of summing them into currency", () => {
  assert.deepEqual(averageExpectedRoi(["10%", "20%", "30%", "Not disclosed"]), { value: 20, count: 3 });
  assert.deepEqual(averageExpectedRoi([]), { value: null, count: 0 });
  assert.equal(formatRoiPercent(null), "Awaiting entry");
});