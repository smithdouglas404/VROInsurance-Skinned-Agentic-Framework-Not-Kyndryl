import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { registerAllianzReportOkrRoutes } from "../server/allianzReportOkrRoutes";
import { ALLIANZ_REPORT_CONFIG_ID, buildAllianzReportOkrRows } from "../server/allianzReportOkrs";

test("Allianz report links require an explicit tenant and reject foreign project reads before exposing records", async t => {
  const configId = ALLIANZ_REPORT_CONFIG_ID;
  let reads = 0;
  const projectId = `${configId}-modeled-work-direct-policy-self-service`;
  const app = express();
  registerAllianzReportOkrRoutes(app, {
    resolveTenant: async req => {
      const id = req.get("x-config-id");
      if (!id) throw new Error("A valid x-config-id tenant header is required");
      return id;
    },
    load: async () => { reads++; return {
      projects: [{ id: projectId, name: "Direct policy servicing", configId, valueStreamId: "existing-stream", divisionId: "existing-division", status: "active" }],
      streams: [{ id: "existing-stream", name: "Existing stream", configId }],
      objectives: buildAllianzReportOkrRows().map(row => ({ ...row.objective, keyResults: row.results })),
    }; },
  });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())));
  const url = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/api/allianz/report-okr-links`;
  assert.equal((await fetch(url)).status, 400);
  assert.equal((await fetch(url, { headers: { "x-config-id": "foreign" } })).status, 403);
  assert.equal(reads, 0);
  const response = await fetch(url + "?projectId=" + encodeURIComponent(projectId), { headers: { "x-config-id": configId } });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.ok(body.links.length);
  assert.ok(body.links.every((l: any) => l.projectId === projectId && l.valueStream.id === "existing-stream"));
  assert.equal((await fetch(url + "?projectId=foreign-project", { headers: { "x-config-id": configId } })).status, 404);
});
