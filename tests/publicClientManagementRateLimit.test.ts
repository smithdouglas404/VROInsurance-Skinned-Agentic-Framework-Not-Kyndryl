import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { createPublicClientManagementRateLimiter } from "../server/publicClientManagementRateLimit";

test("public white-label management rate-limits AI starts without blocking normal dashboard edits", async t => {
  const app = express();
  app.set("trust proxy", 1);
  app.use("/api/white-label", createPublicClientManagementRateLimiter({
    generalLimit: 20,
    generalWindowMs: 60_000,
    mutationLimit: 3,
    mutationWindowMs: 60_000,
    aiLimit: 2,
    aiWindowMs: 60_000,
    now: () => 10_000,
  }));
  app.all("/api/white-label/:path", (_req, res) => res.json({ ok: true }));
  app.use("/api/white-label", (_req, res) => res.json({ ok: true }));

  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const request = (path: string, method: string, ip: string) =>
    fetch(`${base}${path}`, { method, headers: { "x-forwarded-for": ip } });

  const researchOne = await request("/api/white-label/research-jobs", "POST", "192.0.2.10");
  const researchTwo = await request("/api/white-label/upload-documents", "POST", "192.0.2.10");
  const researchThree = await request("/api/white-label/research", "POST", "192.0.2.10");
  const retry = await request("/api/white-label/document-analysis/config-id/retry", "POST", "192.0.2.30");
  const afterRetryOne = await request("/api/white-label/research", "POST", "192.0.2.30");
  const afterRetryTwo = await request("/api/white-label/research-jobs", "POST", "192.0.2.30");
  const afterRetryThree = await request("/api/white-label/upload-documents", "POST", "192.0.2.30");
  const editOne = await request("/api/white-label/configs", "PATCH", "192.0.2.20");
  const editTwo = await request("/api/white-label/configs", "DELETE", "192.0.2.20");
  const editThree = await request("/api/white-label/configs", "PATCH", "192.0.2.20");
  const editFour = await request("/api/white-label/configs", "DELETE", "192.0.2.20");

  assert.equal(researchOne.status, 200);
  assert.equal(researchTwo.status, 200);
  assert.equal(researchThree.status, 429);
  assert.ok(Number(researchThree.headers.get("retry-after")) > 0);
  assert.equal(retry.status, 200);
  assert.equal(afterRetryOne.status, 200);
  assert.equal(afterRetryTwo.status, 200);
  assert.equal(afterRetryThree.status, 429);
  assert.equal(editOne.status, 200);
  assert.equal(editTwo.status, 200);
  assert.equal(editThree.status, 200);
  assert.equal(editFour.status, 429);
});