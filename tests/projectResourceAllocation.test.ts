import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseResourceAllocation,
  summarizeResourceAllocations,
} from "../shared/projectResourceAllocation";

test("resource allocations preserve valid percentages, including zero", () => {
  assert.equal(parseResourceAllocation("75%"), 75);
  assert.equal(parseResourceAllocation(" 12.5 % "), 12.5);
  assert.equal(parseResourceAllocation(0), 0);
  assert.equal(parseResourceAllocation("0%"), 0);
});

test("missing and invalid resource allocations remain unspecified", () => {
  for (const value of [null, undefined, "", " ", "TBD", "-10%", "101%", Number.NaN]) {
    assert.equal(parseResourceAllocation(value), null);
  }
});

test("FTE totals include only recorded percentages and count unspecified allocations", () => {
  assert.deepEqual(
    summarizeResourceAllocations([
      { allocation: 100 },
      { allocation: 75 },
      { allocation: 0 },
      { allocation: null },
    ]),
    { assignedFte: 1.75, unspecifiedCount: 1 },
  );
});
