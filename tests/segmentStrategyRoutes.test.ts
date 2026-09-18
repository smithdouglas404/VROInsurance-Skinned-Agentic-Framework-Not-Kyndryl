import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { inArray } from "drizzle-orm";
import { db } from "../server/db";
import { whiteLabelConfigs, divisions } from "../shared/schema";
import { invalidateConfigCache } from "../server/storage";
import { registerSegmentStrategyRoutes } from "../server/segmentStrategyRoutes";

const available = Boolean(process.env.DATABASE_URL);
const tag = randomUUID();
const configs = [`wl-int-seg-strategy-a-${tag}`, `wl-int-seg-strategy-b-${tag}`];
const segmentIds = configs.map(id => `${id}-division`);
let server: Server | undefined;
let baseUrl = "";

before(async () => {
  if (!available) return;
  await db.insert(whiteLabelConfigs).values(configs.map(id => ({ id, companyName: "Strategy isolation test", status: "draft" })));
  await db.insert(divisions).values(configs.map((configId, i) => ({
    id: segmentIds[i], configId, name: "Consumer Markets", level: "division",
  })));
  invalidateConfigCache();
  const app = express();
  registerSegmentStrategyRoutes(app);
  server = createServer(app);
  await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
  if (!available) return;
  await db.delete(divisions).where(inArray(divisions.id, segmentIds));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, configs));
  invalidateConfigCache();
});

test("unsupported company returns null evidence, not another company's strategy", async t => {
  if (!available) return t.skip("no DATABASE_URL");
  const res = await fetch(`${baseUrl}/api/insights/segment-strategy/${segmentIds[0]}`, {
    headers: { "x-config-id": configs[0] },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { brief: null });
});

test("cross-company segment lookup is rejected without disclosing content", async t => {
  if (!available) return t.skip("no DATABASE_URL");
  const res = await fetch(`${baseUrl}/api/insights/segment-strategy/${segmentIds[1]}`, {
    headers: { "x-config-id": configs[0] },
  });
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: "Segment not found for this company" });
});

test("unknown segment lookup returns an explicit not-found response", async t => {
  if (!available) return t.skip("no DATABASE_URL");
  const res = await fetch(`${baseUrl}/api/insights/segment-strategy/unknown-${tag}`, {
    headers: { "x-config-id": configs[0] },
  });
  assert.equal(res.status, 404);
});