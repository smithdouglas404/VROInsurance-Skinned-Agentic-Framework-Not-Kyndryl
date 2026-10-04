import { test } from "node:test";
import assert from "node:assert/strict";
import { createGroundingProviderQueue, groundingRetryDelayMs, isGroundingRateLimit, shouldSplitGroundingWindow } from "../server/groundingProviderRecovery";

test("schema failures and request timeouts split rather than repeat the oversized window", () => {
  for (const error of [
    new Error("No object generated: response did not match schema."),
    new Error("This operation was aborted"),
    Object.assign(new Error("request cancelled"), { name: "AbortError" }),
    new Error("provider timeout"),
    Object.assign(new Error("invalid fields"), { name: "ZodError" }),
  ]) assert.equal(shouldSplitGroundingWindow(error), true);
  assert.equal(shouldSplitGroundingWindow(new Error("Too Many Requests")), false);
  assert.equal(shouldSplitGroundingWindow(new Error("database unavailable")), false);
});

test("rate limits have a meaningful minimum backoff and honor longer retry-after hints", () => {
  assert.equal(isGroundingRateLimit({ statusCode: 429 }), true);
  assert.equal(isGroundingRateLimit(new Error("Too Many Requests")), true);
  assert.equal(groundingRetryDelayMs({ responseHeaders: { "retry-after": "1" } }), 15000);
  assert.equal(groundingRetryDelayMs({ responseHeaders: { "retry-after": "45" } }), 45000);
  assert.equal(groundingRetryDelayMs({ responseHeaders: new Headers({ "retry-after": "60" }) }), 60000);
  assert.equal(groundingRetryDelayMs({}, 2), 30000);
  assert.equal(groundingRetryDelayMs({ responseHeaders: { "retry-after": new Date(60000).toUTCString() } }, 1, 0), 60000);
  assert.equal(groundingRetryDelayMs({ responseHeaders: { "retry-after": "invalid" } }), 15000);
});

test("a rate limit pauses other queued categories, not just the failed category", async () => {
  let clock = 0;
  const delays: number[] = [];
  const queue = createGroundingProviderQueue({
    now: () => clock,
    sleep: async milliseconds => { delays.push(milliseconds); clock += milliseconds; },
  });
  const first = queue(async () => { throw Object.assign(new Error("Too Many Requests"), { statusCode: 429 }); });
  const second = queue(async () => { assert.equal(clock, 15000); return "saved"; });
  await assert.rejects(first, /Too Many Requests/);
  assert.equal(await second, "saved");
  assert.deepEqual(delays, [15000]);
  assert.equal(await queue(async () => "next"), "next");
  assert.deepEqual(delays, [15000]);
});

test("provider requests stay serialized and a failure releases the queue", async () => {
  const queue = createGroundingProviderQueue();
  let finish!: () => void;
  let secondStarted = false;
  const first = queue(() => new Promise<void>(resolve => { finish = resolve; }));
  const second = queue(async () => { secondStarted = true; throw new Error("invalid schema"); });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(secondStarted, false);
  finish();
  await first;
  await assert.rejects(second, /invalid schema/);
  assert.equal(await queue(async () => "recovered"), "recovered");
});

test("a bounded provider queue runs independent direct-provider calls concurrently", async () => {
  const queue = createGroundingProviderQueue({ maxConcurrentRequests: 2 });
  let active = 0;
  let started = 0;
  const releases: Array<() => void> = [];
  const call = () => queue(async () => {
    active++;
    started++;
    await new Promise<void>(resolve => releases.push(resolve));
    active--;
  });
  const requests = [call(), call(), call()];
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(started, 2);
  assert.equal(active, 2);
  releases.shift()!();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(started, 3);
  releases.shift()!();
  releases.shift()!();
  await Promise.all(requests);
  assert.equal(active, 0);
});