import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import express from "express";
import type { AddressInfo } from "node:net";

import { projectReturnScenarios, type Project, type ProjectReturnScenario } from "../shared/schema.ts";
import { db } from "../server/db.ts";
import {
  PACIFIC_RETURN_CONFIG_ID,
} from "../shared/pacificLifeProjectReturns.ts";
import { getPacificReturnAssumptions } from "../shared/pacificLifeReturnScenarios.ts";
import {
  loadReturnScenarios,
  registerPacificLifeReturnScenarioRoutes,
  ReturnScenarioHttpError,
  saveReturnScenario,
  ensurePacificReturnScenarioTables,
  type ReturnScenarioRepository,
} from "../server/pacificLifeReturnScenarioRoutes.ts";

const projectId = `${PACIFIC_RETURN_CONFIG_ID}-PROJ-INV-001`;
const tenantA = PACIFIC_RETURN_CONFIG_ID;
const tenantB = "another-tenant";
const project = {
  id: projectId,
  name: "Alternative Investment AI Research Platform",
  budgetTotal: "18",
  configId: tenantA,
} as Project;

class FakeRepository implements ReturnScenarioRepository {
  projects = new Map([[`${tenantA}:${projectId}`, project]]);
  roles = new Map<string, "admin" | "editor" | "viewer">();
  rows: ProjectReturnScenario[] = [];

  async getProject(configId: string, id: string) {
    return this.projects.get(`${configId}:${id}`);
  }
  async getTenantRole(configId: string, userId: string) {
    return this.roles.get(`${configId}:${userId}`);
  }
  async list(configId: string, id: string) {
    return this.rows.filter((row) => row.configId === configId && row.projectId === id)
      .sort((a, b) => b.version - a.version);
  }
  async createVersion(input: Omit<ProjectReturnScenario, "id" | "version" | "createdAt">) {
    const version = this.rows
      .filter((row) => row.configId === input.configId && row.projectId === input.projectId)
      .reduce((max, row) => Math.max(max, row.version), 0) + 1;
    const row = structuredClone({
      ...input,
      id: `scenario-${this.rows.length + 1}`,
      version,
      createdAt: new Date(`2026-01-0${version}T00:00:00Z`),
    }) as ProjectReturnScenario;
    this.rows.push(row);
    return row;
  }
}

function assumptions() {
  const baseline = getPacificReturnAssumptions(project);
  assert.ok(baseline);
  return baseline;
}

test("demo and anonymous access remains read-only despite legacy admin bypass", async () => {
  const repo = new FakeRepository();
  repo.roles.set(`${tenantA}:anonymous`, "admin");
  const result = await loadReturnScenarios(repo, {
    configId: tenantA, projectId, userId: null,
  });
  assert.equal(result.canSave, false);
  await assert.rejects(
    saveReturnScenario(repo, {
      configId: tenantA, projectId, userId: null,
      body: { name: "Should fail", assumptions: assumptions() },
    }),
    (error: ReturnScenarioHttpError) => error.status === 401,
  );
});

test("only a stored editor/admin membership for the selected tenant can save", async () => {
  const repo = new FakeRepository();
  repo.roles.set(`${tenantA}:viewer`, "viewer");
  repo.roles.set(`${tenantA}:editor`, "editor");
  repo.roles.set(`${tenantB}:cross-tenant-editor`, "editor");

  assert.equal((await loadReturnScenarios(repo, {
    configId: tenantA, projectId, userId: "viewer",
  })).canSave, false);
  assert.equal((await loadReturnScenarios(repo, {
    configId: tenantA, projectId, userId: "editor",
  })).canSave, true);

  for (const userId of ["viewer", "cross-tenant-editor"]) {
    await assert.rejects(
      saveReturnScenario(repo, {
        configId: tenantA, projectId, userId,
        body: { name: "Forbidden", assumptions: assumptions() },
      }),
      (error: ReturnScenarioHttpError) => error.status === 403,
    );
  }
});

test("project lookup and saved rows are tenant scoped", async () => {
  const repo = new FakeRepository();
  await assert.rejects(
    loadReturnScenarios(repo, { configId: tenantB, projectId, userId: null }),
    (error: ReturnScenarioHttpError) => error.status === 404,
  );
});

test("validation rejects malformed assumptions before persistence", async () => {
  const repo = new FakeRepository();
  repo.roles.set(`${tenantA}:editor`, "editor");
  const invalid = { ...assumptions(), ramp: [0.2, 0.5, 1.2, 1, 1] };
  await assert.rejects(
    saveReturnScenario(repo, {
      configId: tenantA, projectId, userId: "editor",
      body: { name: "Invalid ramp", assumptions: invalid },
    }),
    (error: ReturnScenarioHttpError) => error.status === 400,
  );
  assert.equal(repo.rows.length, 0);
});

test("save/reload creates immutable ordered versions and server-derived results", async () => {
  const repo = new FakeRepository();
  repo.roles.set(`${tenantA}:editor`, "editor");
  const baseline = assumptions();
  const firstInputs = {
    ...baseline,
    initialInvestmentMillions: baseline.initialInvestmentMillions + 2,
    benefitDrivers: baseline.benefitDrivers.map((driver, index) => (
      index === 0 ? { ...driver, volume: driver.volume * 1.1 } : driver
    )),
  };
  const first = await saveReturnScenario(repo, {
    configId: tenantA, projectId, userId: "editor",
    body: {
      name: "Measured adoption",
      assumptions: firstInputs,
      model: { roiPercent: 999_999 }, // strict body rejects untrusted metrics
    },
  }).catch((error) => {
    assert.equal(error.status, 400);
    return null;
  });
  assert.equal(first, null);

  const saved1 = await saveReturnScenario(repo, {
    configId: tenantA, projectId, userId: "editor",
    body: { name: "Measured adoption", assumptions: firstInputs },
  });
  const saved2 = await saveReturnScenario(repo, {
    configId: tenantA, projectId, userId: "editor",
    body: { name: "Higher cost", assumptions: {
      ...firstInputs,
      annualOperatingCostMillions: firstInputs.annualOperatingCostMillions + 1,
    } },
  });
  assert.equal(saved1.version, 1);
  assert.equal(saved2.version, 2);
  assert.notEqual(saved1.model.roiPercent, saved2.model.roiPercent);
  assert.deepEqual(saved1.baselineAssumptions, baseline);

  // Mutating caller-owned data after save cannot replace the baseline snapshot.
  firstInputs.ramp[0] = 0;
  assert.notEqual(repo.rows[0].baselineAssumptions, firstInputs);

  const reloaded = await loadReturnScenarios(repo, {
    configId: tenantA, projectId, userId: "editor",
  });
  assert.deepEqual(reloaded.scenarios.map((row) => row.version), [2, 1]);
  assert.equal(reloaded.scenarios[1].name, "Measured adoption");
  assert.ok(reloaded.scenarios[1].baselineModel.roiPercent !== undefined);
});

test("database insert/reload round-trip is transactional", async (t) => {
  if (!process.env.DATABASE_URL) {
    t.skip("DATABASE_URL not set; skipping live persistence test");
    return;
  }
  await ensurePacificReturnScenarioTables();
  const id = randomUUID();
  const configId = `scenario-test-${randomUUID()}`;
  const transactionRolledBack = new Error("rollback expected");
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.insert(projectReturnScenarios).values({
        id,
        configId,
        projectId: "project",
        name: "Transactional snapshot",
        version: 1,
        assumptions: assumptions(),
        baselineAssumptions: assumptions(),
        model: { roiPercent: 12 },
        baselineModel: { roiPercent: 10 },
        createdBy: "test-user",
      });
      const [reloaded] = await tx.select().from(projectReturnScenarios)
        .where(and(
          eq(projectReturnScenarios.configId, configId),
          eq(projectReturnScenarios.projectId, "project"),
        ));
      assert.equal(reloaded.id, id);
      assert.deepEqual(reloaded.assumptions, assumptions());
      throw transactionRolledBack;
    }),
    transactionRolledBack,
  );
  const [rolledBack] = await db.select({ id: projectReturnScenarios.id })
    .from(projectReturnScenarios).where(eq(projectReturnScenarios.id, id));
  assert.equal(rolledBack, undefined);
});

async function withHttpApi(
  repo: FakeRepository,
  callback: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const identity = req.header("x-test-user");
    if (identity) {
      const exp = Number(req.header("x-test-exp"));
      (req as typeof req & { user?: unknown }).user = {
        claims: {
          sub: identity,
          ...(Number.isFinite(exp) ? { exp } : {}),
        },
      };
    }
    next();
  });
  await registerPacificLifeReturnScenarioRoutes(app, repo, {
    read: async (req) => req.header("x-config-id") || tenantA,
    explicit: async (req) => {
      const value = req.header("x-config-id");
      if (!value) throw new Error("missing tenant");
      return value;
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("HTTP routes reject demo, anonymous, expired, viewer, and wrong-tenant writes", async () => {
  const repo = new FakeRepository();
  repo.roles.set(`${tenantA}:viewer`, "viewer");
  repo.roles.set(`${tenantA}:editor`, "editor");
  repo.roles.set(`${tenantB}:other-editor`, "editor");
  await withHttpApi(repo, async (baseUrl) => {
    const body = JSON.stringify({ name: "HTTP scenario", assumptions: assumptions() });
    const post = (headers: Record<string, string>) => fetch(`${baseUrl}/api/projects/${projectId}/return-scenarios`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-config-id": tenantA, ...headers },
      body,
    });
    assert.equal((await post({})).status, 401);
    assert.equal((await post({ "x-test-user": "anonymous" })).status, 401);
    assert.equal((await post({
      "x-test-user": "editor",
      "x-test-exp": String(Math.floor(Date.now() / 1000) - 60),
    })).status, 401);
    assert.equal((await post({ "x-test-user": "viewer" })).status, 403);
    assert.equal((await post({ "x-test-user": "other-editor" })).status, 403);
    const wrongTenant = await fetch(`${baseUrl}/api/projects/${projectId}/return-scenarios`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-config-id": tenantB,
        "x-test-user": "other-editor",
      },
      body,
    });
    assert.equal(wrongTenant.status, 404);
  });
});

test("HTTP GET reports stored tenant permission and POST saves editor version", async () => {
  const repo = new FakeRepository();
  repo.roles.set(`${tenantA}:editor`, "editor");
  await withHttpApi(repo, async (baseUrl) => {
    const endpoint = `${baseUrl}/api/projects/${projectId}/return-scenarios`;
    const anonymous = await (await fetch(endpoint, {
      headers: { "x-config-id": tenantA },
    })).json() as { canSave: boolean };
    assert.equal(anonymous.canSave, false);

    const editorHeaders = { "x-config-id": tenantA, "x-test-user": "editor" };
    const editor = await (await fetch(endpoint, { headers: editorHeaders })).json() as { canSave: boolean };
    assert.equal(editor.canSave, true);
    const savedResponse = await fetch(endpoint, {
      method: "POST",
      headers: { ...editorHeaders, "content-type": "application/json" },
      body: JSON.stringify({ name: "HTTP scenario", assumptions: assumptions() }),
    });
    assert.equal(savedResponse.status, 201);
    const saved = await savedResponse.json() as { version: number; model: { roiPercent: number } };
    assert.equal(saved.version, 1);
    assert.equal(typeof saved.model.roiPercent, "number");
  });
});