import assert from "node:assert/strict";
import test from "node:test";

import {
  createOutcomeRecord,
  loadOutcomeRecords,
  updateOutcomeRecord,
  deleteOutcomeRecord,
  listOutcomeSubjects,
  OutcomeRecordHttpError,
} from "../server/businessOutcomeRecordService.ts";
import { registerBusinessOutcomeRecordRoutes } from "../server/businessOutcomeRecordRoutes.ts";
import type { BusinessOutcomeRecordRepository } from "../server/businessOutcomeRecordStorage.ts";

const project = { id: "project-a", name: "Project A", configId: "tenant-a" };
const valid = {
  kind: "benefits" as const,
  subjectId: "project-a",
  periodStart: "2025-01-01",
  periodEnd: "2025-03-31",
  baseline: 10,
  target: 20,
  actual: 15,
  unit: "USD",
  direction: "higher" as const,
  evidence: "Approved Q1 finance report",
  evidenceUrl: null,
};

function repository(role: "admin" | "editor" | "viewer" = "editor"): BusinessOutcomeRecordRepository {
  const rows: any[] = [];
  return {
    async getTenantRole(configId, userId) {
      return userId === "user-a" && configId.startsWith("tenant-") ? role : undefined;
    },
    async listProjects(configId) { return configId === "tenant-a" ? [project as any] : []; },
    async listOkrs() { return []; },
    async list(configId) { return rows.filter((row) => row.configId === configId); },
    async get(configId, id) { return rows.find((row) => row.configId === configId && row.id === id); },
    async create(configId, userId, input) {
      if (rows.some((row) => row.configId === configId && row.kind === input.kind &&
        row.subjectId === input.subjectId && row.periodStart === input.periodStart && row.periodEnd === input.periodEnd)) {
        throw Object.assign(new Error("duplicate"), { code: "23505" });
      }
      const now = new Date("2025-04-01T00:00:00Z");
      const row = {
        id: `record-${rows.length + 1}`, configId, createdBy: userId,
        kind: input.kind, subjectId: input.subjectId, periodStart: input.periodStart,
        periodEnd: input.periodEnd, payload: input, createdAt: now, updatedAt: now,
      };
      rows.push(row);
      return row as any;
    },
    async update(configId, id, input) {
      const row = rows.find((candidate) => candidate.configId === configId && candidate.id === id);
      if (!row) return undefined;
      Object.assign(row, {
        periodStart: input.periodStart, periodEnd: input.periodEnd,
        payload: input, updatedAt: new Date("2025-04-02T00:00:00Z"),
      });
      return row;
    },
    async delete(configId, id) {
      const index = rows.findIndex((row) => row.configId === configId && row.id === id);
      if (index < 0) return false;
      rows.splice(index, 1);
      return true;
    },
  };
}

test("outcome records are tenant scoped and enriched with subject names", async () => {
  const repo = repository();
  const created = await createOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a", body: valid,
  });
  assert.equal(created.subjectName, "Project A");
  assert.equal((await loadOutcomeRecords(repo, {
    configId: "tenant-a", userId: "user-a",
  })).records.length, 1);
  assert.equal((await loadOutcomeRecords(repo, {
    configId: "tenant-b", userId: "user-a",
  })).records.length, 0);
});

test("viewer cannot persist and duplicate periods conflict", async () => {
  await assert.rejects(
    createOutcomeRecord(repository("viewer"), {
      configId: "tenant-a", userId: "user-a", body: valid,
    }),
    (error: any) => error instanceof OutcomeRecordHttpError && error.status === 403,
  );
  const repo = repository();
  await createOutcomeRecord(repo, { configId: "tenant-a", userId: "user-a", body: valid });
  await assert.rejects(
    createOutcomeRecord(repo, { configId: "tenant-a", userId: "user-a", body: valid }),
    (error: any) => error instanceof OutcomeRecordHttpError && error.status === 409,
  );
});

test("full replacement cannot move a record to another subject", async () => {
  const repo = repository();
  const created = await createOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a", body: valid,
  });
  await assert.rejects(
    updateOutcomeRecord(repo, {
      configId: "tenant-a", userId: "user-a", id: created.id,
      body: { ...valid, subjectId: "another-project" },
    }),
    (error: any) => error instanceof OutcomeRecordHttpError && error.status === 403,
  );
});

test("record edits and deletes remain scoped and preserve zero actuals", async () => {
  const repo = repository();
  const created = await createOutcomeRecord(repo, { configId: "tenant-a", userId: "user-a", body: valid });
  const updated = await updateOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a", id: created.id, body: { ...valid, actual: 0, target: 30 },
  });
  assert.equal(updated.actual, 0);
  assert.equal(updated.target, 30);
  await assert.rejects(deleteOutcomeRecord(repo, { configId: "tenant-b", userId: "user-a", id: created.id }),
    (error: any) => error.status === 404);
  assert.equal((await loadOutcomeRecords(repo, { configId: "tenant-a", userId: null })).canEdit, false);
  assert.equal((await loadOutcomeRecords(repo, { configId: "tenant-a", userId: null })).records.length, 1);
  await deleteOutcomeRecord(repo, { configId: "tenant-a", userId: "user-a", id: created.id });
  assert.equal((await loadOutcomeRecords(repo, { configId: "tenant-a", userId: "user-a" })).records.length, 0);
  await assert.rejects(deleteOutcomeRecord(repo, { configId: "tenant-a", userId: "user-a", id: created.id }),
    (error: any) => error.status === 404);
});

test("ROI hurdles can be entered unapproved but approval requires a non-break-even target and reference", async () => {
  const repo = repository();
  const proposed = await createOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a",
    body: { ...valid, kind: "roi", unit: "%", target: 12, targetApproved: false, targetApprovalReference: null },
  });
  assert.equal(proposed.targetApproved, false);
  const approved = await updateOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a", id: proposed.id,
    body: {
      ...valid, kind: "roi", unit: "%", target: 12,
      targetApproved: true, targetApprovalReference: "Investment committee minutes 14",
    },
  });
  assert.equal(approved.targetApproved, true);
  assert.equal(approved.targetApprovalReference, "Investment committee minutes 14");
  await assert.rejects(createOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a",
    body: {
      ...valid, kind: "roi", unit: "%", target: 0,
      targetApproved: true, targetApprovalReference: "Break-even",
    },
  }), (error: any) => error instanceof OutcomeRecordHttpError && error.status === 400);
});

test("non-editors cannot edit saved outcome records", async () => {
  const repo = repository();
  const created = await createOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a", body: valid,
  });
  await assert.rejects(updateOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-b", id: created.id, body: { ...valid, actual: 9 },
  }), (error: any) => error instanceof OutcomeRecordHttpError && error.status === 403);
});

test("goal direction follows the saved baseline/target and foreign subjects cannot be written", async () => {
  const repo = repository();
  repo.listOkrs = async () => [{
    id: "okr-a", keyResults: [{ id: "kr-a", metricName: "Days", description: "Days", unit: "days", baselineValue: "10", targetValue: "5" }],
  }] as any;
  const subjects = await listOutcomeSubjects(repo, "tenant-a");
  assert.equal(subjects.find((s) => s.id === "kr-a")!.direction, "lower");
  await assert.rejects(createOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a", body: { ...valid, subjectId: "foreign" },
  }), (error: any) => error.status === 404);
  await assert.rejects(createOutcomeRecord(repo, {
    configId: "tenant-a", userId: "user-a", body: { ...valid, kind: "goal", subjectId: "kr-a", unit: "days" },
  }), (error: any) => error.status === 400);
});

test("write routes reject anonymous and expired identities before repository reads", async () => {
  const handlers: Record<string, (req: any, res: any) => Promise<void>> = {};
  let reads = 0;
  const repo = repository();
  const wrapped = {
    ...repo,
    async getTenantRole(...args: [string, string]) { reads++; return repo.getTenantRole(...args); },
  };
  const app = {
    get(path: string, handler: any) { handlers[`GET ${path}`] = handler; },
    post(path: string, handler: any) { handlers[`POST ${path}`] = handler; },
    put(path: string, handler: any) { handlers[`PUT ${path}`] = handler; },
    delete(path: string, handler: any) { handlers[`DELETE ${path}`] = handler; },
  };
  await registerBusinessOutcomeRecordRoutes(app as any, wrapped, async () => "tenant-a");
  for (const req of [
    { user: { id: "anonymous" } },
    { user: { claims: { sub: "user-a", exp: 1 } } },
  ]) {
    let status = 200;
    const res = {
      status(value: number) { status = value; return res; },
      json() {},
    };
    await handlers["POST /api/business-outcome-records"](req, res);
    assert.equal(status, 401);
  }
  assert.equal(reads, 0);
});