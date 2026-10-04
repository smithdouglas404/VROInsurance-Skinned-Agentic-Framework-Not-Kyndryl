import { test } from "node:test";
import assert from "node:assert/strict";
import { checkpointGroundingWindow, settleGroundingGroups, type GroundingCheckpoints } from "../server/groundingCheckpoints";
import { splitGroundingText } from "../server/documentGrounding";

test("schema recovery splits long windows with an overlapping boundary", () => {
  const source = Array.from({ length: 30000 }, (_, index) => `line-${index}\n`).join("");
  const parts = splitGroundingText(source);
  assert.ok(parts);
  const [left, right] = parts!;
  assert.ok(left.length > source.length / 2);
  assert.ok(right.length > source.length / 2);
  assert.equal(left.slice(-4000), right.slice(0, 4000));
  assert.equal(left, source.slice(0, left.length));
  assert.equal(right, source.slice(source.length - right.length));
});

test("grounding retry reuses saved windows, including valid empty results", async () => {
  const saved = new Map<string, unknown>();
  const checkpoints: GroundingCheckpoints = {
    loadCheckpoint: async key => saved.get(key),
    saveCheckpoint: async (key, value) => { saved.set(key, value); },
  };
  let calls = 0;
  const extract = async () => { calls++; return { facts: [] }; };
  const validate = (value: unknown) => value as { facts: unknown[] };
  await checkpointGroundingWindow(checkpoints, "profile:0", extract, validate);
  await checkpointGroundingWindow(checkpoints, "profile:0", extract, validate);
  assert.equal(calls, 1);
  assert.deepEqual(saved.get("profile:0"), { facts: [] });
  await assert.rejects(checkpointGroundingWindow(checkpoints, "financial:0", async () => {
    throw new Error("provider timeout");
  }, validate), /provider timeout/);
  assert.equal(saved.has("financial:0"), false);
  await checkpointGroundingWindow(checkpoints, "financial:0", extract, validate);
  assert.equal(calls, 2);
});

test("a checkpoint write failure does not repeat the provider request", async () => {
  let calls = 0;
  await assert.rejects(checkpointGroundingWindow({
    loadCheckpoint: async () => undefined,
    saveCheckpoint: async () => { throw new Error("storage unavailable"); },
  }, "profile:0", async () => { calls++; return {}; }, value => value), /storage unavailable/);
  assert.equal(calls, 1);
});

test("failure waits for other grounding calls to settle before retry is safe", async () => {
  let finish!: () => void;
  let exited = false;
  const pending = new Promise<string>(resolve => { finish = () => resolve("saved"); });
  const result = settleGroundingGroups([Promise.reject(new Error("timeout")), pending])
    .catch(error => { exited = true; throw error; });
  const rejection = assert.rejects(result, /timeout/);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(exited, false);
  finish();
  await rejection;
  assert.equal(exited, true);
});