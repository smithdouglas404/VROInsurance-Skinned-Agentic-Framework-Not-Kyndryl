import { test } from "node:test";
import assert from "node:assert/strict";
import { reportedKpiValue } from "../shared/reportedKpiPolicy";

test("missing reported history and targets are never estimated", () => {
  assert.equal(reportedKpiValue(undefined), "Not disclosed");
  assert.equal(reportedKpiValue(""), "Not disclosed");
  assert.equal(reportedKpiValue("prior year value"), "Not disclosed");
  assert.equal(reportedKpiValue("not specified in document"), "Not disclosed");
});
test("reported zero and magnitude are preserved exactly", () => {
  for (const value of ["$967B", "967000", "49", "0", "0%", "More than 85%"]) {
    assert.equal(reportedKpiValue(value), value);
  }
  assert.equal(reportedKpiValue(0), "0");
});