import { test } from "node:test";
import assert from "node:assert/strict";
import { modeledValueStatus } from "../shared/projectStatus";

test("planning and completed demo projects do not get active-health labels", () => {
  assert.equal(modeledValueStatus("planning", 0.8), null);
  assert.equal(modeledValueStatus("completed", 1), null);
});

test("risk and delay remain distinct from positive progress bands", () => {
  assert.equal(modeledValueStatus("at-risk", 0.9), "at-risk");
  assert.equal(modeledValueStatus("delayed", 0.8), "behind");
});

test("active demo projects receive varied labels across progress bands", () => {
  assert.equal(modeledValueStatus("active", 0.42), "behind");
  assert.equal(modeledValueStatus("active", 0.6), "on-track");
  assert.equal(modeledValueStatus("active", 0.8), "accelerating");
});