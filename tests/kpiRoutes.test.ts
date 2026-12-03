import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express, { type Request } from "express";
import { createAccessPolicy, type Role } from "../server/accessPolicy";
import { registerKpiRoutes } from "../server/kpiRoutes";
import type { IStorage } from "../server/storage";

const valid = {
  projectId: "project-a", businessUnitId: "division-a", name: "Error rate",
  currentValue: "0", targetValue: "0", unit: "%", dataSource: "Project measurement register",
  improvementDirection: "lower", reportingPeriod: "Q2 2026",
};

// A deterministic storage boundary, not a reimplementation of the handlers:
// every assertion is an HTTP request to the production registerKpiRoutes.
async function fixture(t: TestContext) {
  const rows: any[] = [];
  const projects: any[] = [
    { id: "project-a", name: "Project A", configId: "a", divisionId: "division-a" },
    { id: "project-a2", name: "Project A2", configId: "a", divisionId: "division-a" },
    { id: "unassigned-a", name: "No division", configId: "a", divisionId: null, businessUnitId: null },
    { id: "broken-a", name: "Broken division", configId: "a", divisionId: "division-b" },
    { id: "project-b", name: "Project B", configId: "b", divisionId: "division-b" },
  ];
  const divisions: any[] = [
    { id: "division-a", name: "Division A", configId: "a" },
    { id: "division-b", name: "Division B", configId: "b" },
  ];
  const facts: any[] = [
    { id: "reported-a", configId: "a", divisionId: "division-a", name: "Reported revenue",
      value2024: "More than 5 billion", target2025: "Not disclosed", unit: "$", source: "Annual report" },
    { id: "reported-b", configId: "b", divisionId: "division-b", name: "Private revenue",
      value2024: "7 billion", source: "Other annual report" },
  ];
  const history: any[] = [];
  const storage = {
    async getKpis(projectId: string | undefined, businessUnitId: string | undefined, configId: string) {
      return rows.filter(row => row.configId === configId &&
        (!projectId || row.projectId === projectId) && (!businessUnitId || row.businessUnitId === businessUnitId));
    },
    async getProjects(configId: string) { return projects.filter(row => row.configId === configId); },
    async getProject(id: string, configId: string) {
      return projects.find(row => row.configId === configId && row.id === id);
    },
    async getDivisions(configId: string) { return divisions.filter(row => row.configId === configId); },
    async getDivisionKpisByConfig(configId: string) { return facts.filter(row => row.configId === configId); },
    async getCompanyOverview(configId: string) { return { companyName: `Tenant ${configId}` }; },
    scoped(configId: string) {
      return {
        async createKpiWithHistory(data: any, actor: any) {
          if (rows.some(row => row.id === data.id)) throw Object.assign(new Error("Duplicate"), { code: "23505" });
          const row = { ...data, configId };
          rows.push(row);
          history.push({ id: `history-${history.length}`, configId, kpiId: row.id, changeKind: "created",
            before: null, after: { ...row }, ...actor });
          return row;
        },
        async updateKpiWithHistory(id: string, data: any, actor: any) {
          const row = rows.find(row => row.id === id && row.configId === configId);
          if (!row) return null;
          const before = { ...row };
          Object.assign(row, data);
          if (Object.keys(data).some(key => before[key] !== row[key])) {
            history.push({ id: `history-${history.length}`, configId, kpiId: row.id, changeKind: "details_update",
              before, after: { ...row }, ...actor });
          }
          return row;
        },
        async getKpiHistory(id: string) {
          return history.filter(item => item.configId === configId && item.kpiId === id).reverse();
        },
      };
    },
  } as unknown as IStorage;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const identity = req.header("x-test-identity") ?? "editor";
    const authenticated = identity !== "anonymous";
    req.isAuthenticated = () => authenticated;
    req.user = authenticated ? {
      claims: {
        sub: identity,
        exp: identity === "expired" ? Math.floor(Date.now() / 1000) - 60 : Math.floor(Date.now() / 1000) + 3600,
      },
    } : undefined;
    next();
  });
  const resolveTenant = async (req: Request) => {
    const configId = req.header("x-config-id");
    if (configId !== "a" && configId !== "b") throw new Error("invalid tenant");
    return configId;
  };
  const tenantRoles: Record<string, Partial<Record<string, Role>>> = {
    editor: { a: "editor" },
    admin: { a: "admin" },
    viewer: { a: "viewer" },
    "tenant-b-editor": { b: "editor" },
    "tenant-b-viewer": { b: "viewer" },
    "platform-admin": {},
  };
  const policy = createAccessPolicy({
    resolveTenant,
    tenantRole: async (userId, configId) => tenantRoles[userId]?.[configId] ?? null,
    platformRole: async userId => userId === "platform-admin" ? "admin" : null,
  });
  app.use("/api", policy.writeBoundary);
  registerKpiRoutes(app, {
    storage,
    requireEditor: policy.requireRoles("admin", "editor"),
    requireHistoryReader: policy.requireRoles("admin", "editor", "viewer"),
    getRequestConfigId: resolveTenant,
  });
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  async function request(method = "GET", path = "/api/kpis", data?: unknown, tenant = "a", identity = "editor") {
    const body = method === "PATCH" && data && typeof data === "object" &&
      !Object.prototype.hasOwnProperty.call(data, "changeReason")
      ? { ...data, changeReason: "Test correction" } : data;
    const response = await fetch(`${base}${path}`, {
      method, headers: {
        "content-type": "application/json", "x-config-id": tenant, "x-test-identity": identity,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as any };
  }
  return { request, rows, facts, projects, history };
}

test("production auth contract, UUID creation, zero values and persisted direction/period", async t => {
  const { request } = await fixture(t);
  const created = await request("POST", "/api/kpis", valid);
  assert.equal(created.status, 201);
  assert.match(created.body.kpi.id, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/);
  assert.equal(created.body.kpi.configId, "a");
  assert.equal(created.body.kpi.currentValue, "0");
  assert.equal(created.body.kpi.targetValue, "0");
  assert.equal(created.body.kpi.improvementDirection, "lower");
  assert.equal(created.body.kpi.reportingPeriod, "Q2 2026");
  assert.equal(created.body.kpi.entryOrigin, "owner_entered");
  const read = await request();
  assert.equal(read.body.canEdit, true);
  assert.equal(read.body.canViewHistory, true);
  const metric = read.body.coverage.metrics.find((item: any) => item.metricId === created.body.kpi.id);
  assert.equal(metric.scope.type, "project");
  assert.equal(metric.status, "on-track");
});

test("organization and business-segment KPIs are owner-entered, tenant-validated, and scope-locked", async t => {
  const { request, rows } = await fixture(t);
  const organization = await request("POST", "/api/kpis", {
    scope: "organization", projectId: null, businessUnitId: null,
    name: "Organization efficiency", currentValue: "0", targetValue: "-2",
    unit: "%", dataSource: "Approved organization register",
    improvementDirection: "higher", reportingPeriod: "FY2026",
  });
  assert.equal(organization.status, 201, JSON.stringify(organization.body));
  assert.equal(organization.body.kpi.projectId, null);
  assert.equal(organization.body.kpi.businessUnitId, null);
  assert.equal(organization.body.kpi.entryOrigin, "owner_entered");
  const segment = await request("POST", "/api/kpis", {
    scope: "business-segment", projectId: null, businessUnitId: "division-a",
    name: "Segment efficiency", currentValue: "3", targetValue: "4",
    unit: "count", dataSource: "Approved segment register",
    improvementDirection: "higher", reportingPeriod: "Q2 2026",
  });
  assert.equal(segment.status, 201, JSON.stringify(segment.body));
  assert.equal(segment.body.kpi.entryOrigin, "owner_entered");
  assert.equal(segment.body.kpi.businessUnitId, "division-a");
  const read = await request();
  assert.deepEqual(read.body.businessSegments, [{ id: "division-a", name: "Division A" }]);
  assert.equal(read.body.coverage.metrics.find((item: any) => item.metricId === organization.body.kpi.id).scope.type, "company");
  assert.equal(read.body.coverage.metrics.find((item: any) => item.metricId === segment.body.kpi.id).scope.type, "division");
  assert.equal((await request("POST", "/api/kpis", {
    ...valid, scope: "business-segment", projectId: null, businessUnitId: "division-b",
  })).status, 400, "segment ownership must be a division in the active tenant");
  assert.equal((await request("POST", "/api/kpis", {
    ...valid, scope: "organization", projectId: null, businessUnitId: "division-a",
  })).status, 400, "organization scope cannot be assigned a segment id");

  const orgId = organization.body.kpi.id;
  const updated = await request("PATCH", `/api/kpis/${orgId}`, { currentValue: "1" });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal(updated.body.kpi.entryOrigin, "owner_entered");
  assert.equal((await request("PATCH", `/api/kpis/${orgId}`, { businessUnitId: "division-a" })).status, 400,
    "organization KPI scope cannot be reassigned");
  const segmentId = segment.body.kpi.id;
  assert.equal((await request("PATCH", `/api/kpis/${segmentId}`, { projectId: "project-a" })).status, 400,
    "segment KPI cannot gain a direct project link by changing scope");
  const segmentUpdate = await request("PATCH", `/api/kpis/${segmentId}`, { currentValue: "5" });
  assert.equal(segmentUpdate.status, 200, JSON.stringify(segmentUpdate.body));
  assert.equal(segmentUpdate.body.kpi.id, segmentId);
  assert.equal(segmentUpdate.body.kpi.projectId, null);
  assert.equal(segmentUpdate.body.kpi.businessUnitId, "division-a");
  assert.equal(segmentUpdate.body.kpi.entryOrigin, "owner_entered");
  assert.equal(rows.find((item) => item.id === orgId)?.businessUnitId, null);
});

test("source-fed organization and segment facts reject in-place updates with source-correction guidance", async t => {
  const { request, rows } = await fixture(t);
  rows.push({
    id: "flat-source-company", configId: "a", projectId: null, businessUnitId: null,
    entryOrigin: "source_fed", name: "Reported company measure", currentValue: "200",
    targetValue: null, unit: "USD", dataSource: "Annual report",
  });
  const company = await request("PATCH", "/api/kpis/flat-source-company", { currentValue: "201" });
  assert.equal(company.status, 400);
  assert.match(company.body.error, /source correction for review/i);
  assert.equal(rows.find((item) => item.id === "flat-source-company")?.currentValue, "200");
  const segment = await request("PATCH", "/api/kpis/reported-a", { currentValue: "201" });
  assert.equal(segment.status, 400);
  assert.match(segment.body.error, /source correction for review/i);
});

test("partial edit persists negative decimals and unavailable current as null, not fabricated zero", async t => {
  const { request } = await fixture(t);
  const created = await request("POST", "/api/kpis", { ...valid, currentValue: null, targetValue: "-2.50" });
  const id = created.body.kpi.id;
  assert.equal(created.status, 201);
  let read = await request();
  assert.equal(read.body.coverage.metrics.find((item: any) => item.metricId === id).status, "not-measured");
  const edited = await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "-3.25", targetValue: "-2.50", reportingPeriod: "Q3 2026",
    dataSourceUrl: "https://example.org/project-report",
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.kpi.name, valid.name);
  assert.equal(edited.body.kpi.currentValue, "-3.25");
  assert.equal(edited.body.kpi.reportingPeriod, "Q3 2026");
  assert.equal((await request("PATCH", `/api/kpis/${id}`, { currentValue: null })).status, 200);
  read = await request();
  assert.equal(read.body.kpis.find((item: any) => item.id === id).currentValue, null);
});

test("PATCH requires a bounded nonblank reason, records trusted actor, and exposes scoped history", async t => {
  const { request } = await fixture(t);
  const created = await request("POST", "/api/kpis", valid);
  const id = created.body.kpi.id;
  for (const changeReason of ["", " \n ", "x".repeat(2001)]) {
    assert.equal((await request("PATCH", `/api/kpis/${id}`, {
      currentValue: "1", changeReason,
    })).status, 400);
  }
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "1", changeReason: "Corrected source transcription",
  })).status, 200);
  assert.equal((await request("PATCH", `/api/kpis/${id}`, {
    currentValue: "2", changeReason: "Correction", actorId: "spoofed",
  })).status, 400);
  for (const identity of ["viewer", "editor", "admin"]) {
    const allowed = await request("GET", `/api/kpis/${id}/history`, undefined, "a", identity);
    assert.equal(allowed.status, 200, identity);
    assert.equal(allowed.body.history.length, 2, identity);
  }
  const history = await request("GET", `/api/kpis/${id}/history`, undefined, "a", "viewer");
  assert.equal(history.status, 200);
  assert.equal(history.body.history.length, 2);
  assert.equal(history.body.history[0].actorId, "editor");
  assert.equal(history.body.history[0].changeReason, "Corrected source transcription");
  assert.equal(history.body.history[0].before.currentValue, "0");
  assert.equal(history.body.history[0].after.currentValue, "1");
  for (const identity of ["anonymous", "expired"]) {
    assert.equal((await request("GET", `/api/kpis/${id}/history`, undefined, "a", identity)).status, 401, identity);
  }
  for (const identity of ["no-membership", "tenant-b-viewer"]) {
    assert.equal((await request("GET", `/api/kpis/${id}/history`, undefined, "a", identity)).status, 403, identity);
  }
  assert.equal((await request("GET", `/api/kpis/${id}/history`, undefined, "b", "tenant-b-viewer")).status, 404,
    "a tenant B member must only search for the KPI within tenant B");
});

test("interactive decimal strings preserve accepted signed and fractional notation", async t => {
  const { request } = await fixture(t);
  for (const value of ["+1", ".5", "1."]) {
    const created = await request("POST", "/api/kpis", { ...valid, currentValue: value, targetValue: value });
    assert.equal(created.status, 201);
    assert.equal(created.body.kpi.currentValue, value);
    assert.equal(created.body.kpi.targetValue, value);
  }
});

test("strict validation rejects malformed numeric input, missing fields and body authority", async t => {
  const { request, rows } = await fixture(t);
  for (const patch of [
    { name: " " }, { unit: "" }, { dataSource: "\n" }, { targetValue: null },
    { currentValue: "N/A" }, { currentValue: "" }, { currentValue: 0 },
    { targetValue: "Infinity" }, { targetValue: "NaN" }, { targetValue: "1e3" },
    { targetValue: "0x10" }, { targetValue: "20%" }, { targetValue: "9".repeat(400) },
    { improvementDirection: "up" }, { improvementDirection: null },
    { reportingPeriod: null }, { reportingPeriod: " " },
    { createdAt: "2026-01-01" },
    { dataSourceUrl: "javascript:alert(1)" }, { businessUnitId: "" },
  ]) {
    const result = await request("POST", "/api/kpis", { ...valid, ...patch });
    assert.equal(result.status, 400, JSON.stringify(patch));
  }
  assert.equal((await request("POST", "/api/kpis", { ...valid, configId: "b" })).status, 403);
  for (const field of ["projectId", "businessUnitId", "name", "unit", "currentValue", "targetValue",
    "dataSource", "improvementDirection", "reportingPeriod"]) {
    const data: any = { ...valid };
    delete data[field];
    assert.equal((await request("POST", "/api/kpis", data)).status, 400, field);
  }
  assert.equal(rows.length, 0);
});

test("merged edits require explicit direction and period without tightening legacy storage", async t => {
  const { request, rows } = await fixture(t);
  rows.push({
    ...valid, id: "legacy-project", configId: "a", entryOrigin: "owner_entered",
    improvementDirection: null, reportingPeriod: null,
  });
  for (const patch of [
    { name: "Renamed" }, { improvementDirection: "lower" }, { reportingPeriod: "Q3 2026" },
    { improvementDirection: null, reportingPeriod: "Q3 2026" },
    { improvementDirection: "lower", reportingPeriod: null },
  ]) assert.equal((await request("PATCH", "/api/kpis/legacy-project", patch)).status, 400);
  assert.equal((await request("PATCH", "/api/kpis/legacy-project", {
    improvementDirection: "lower", reportingPeriod: "Q3 2026",
  })).status, 200);
  assert.equal((await request("PATCH", "/api/kpis/legacy-project", { name: "Renamed" })).status, 200,
    "partial edits may omit fields already complete on the stored row");
  for (const patch of [{ improvementDirection: null }, { reportingPeriod: null }, { reportingPeriod: "" }]) {
    assert.equal((await request("PATCH", "/api/kpis/legacy-project", patch)).status, 400);
  }
});

test("same-tenant project and explicit, valid division consistency are required", async t => {
  const { request } = await fixture(t);
  for (const patch of [
    { projectId: "project-b", businessUnitId: "division-b" },
    { projectId: "missing" }, { businessUnitId: "division-b" }, { businessUnitId: null },
    { projectId: "broken-a", businessUnitId: "division-b" },
    { projectId: "unassigned-a", businessUnitId: "division-a" },
  ]) assert.equal((await request("POST", "/api/kpis", { ...valid, ...patch })).status, 400);
  assert.equal((await request("POST", "/api/kpis", {
    ...valid, projectId: "unassigned-a", businessUnitId: null,
  })).status, 201);
});

test("cross-tenant reads/edits and project reassignment cannot access or modify another owner's KPI", async t => {
  const { request } = await fixture(t);
  const created = await request("POST", "/api/kpis", { ...valid, id: "owned-a" });
  assert.equal(created.status, 201);
  assert.equal((await request("PATCH", "/api/kpis/owned-a", { name: "Attack" }, "b", "tenant-b-editor")).status, 404);
  assert.equal((await request("PATCH", "/api/kpis/missing", { name: "Missing" })).status, 404);
  for (const patch of [{ id: "replacement" }, { projectId: "project-a2" },
    { projectId: "project-b" }, { businessUnitId: "division-b" }, {}]) {
    assert.equal((await request("PATCH", "/api/kpis/owned-a", patch)).status, 400);
  }
  assert.equal((await request("PATCH", "/api/kpis/owned-a", { configId: "b" })).status, 403);
  const other = await request("GET", "/api/kpis", undefined, "b");
  assert.deepEqual(other.body.kpis.map((row: any) => row.id), ["reported-b"]);
  const filtered = await request("GET", "/api/kpis?projectId=project-a", undefined, "b");
  assert.deepEqual(filtered.body.kpis, []);
  assert.deepEqual(filtered.body.coverage.projects, []);
  assert.equal((await request("GET", "/api/kpis")).body.kpis.find((row: any) => row.id === "owned-a").name, valid.name);
  assert.equal((await request("POST", "/api/kpis", { ...valid, id: "owned-a" })).status, 409);
});

test("first project entry preserves division fallback, while curated flat business facts retain precedence", async t => {
  const { request, rows } = await fixture(t);
  const before = await request();
  await request("POST", "/api/kpis", { ...valid, name: "Reported revenue" });
  const after = await request();
  assert.equal(after.body.kpis.length, 2);
  assert.deepEqual(after.body.kpis.find((row: any) => row.id === "reported-a"), before.body.kpis[0]);
  const context = after.body.coverage.metrics.find((row: any) => row.metricId === "reported-a");
  assert.equal(context.scope.type, "division");
  assert.deepEqual(context.projectLinks, []);
  assert.equal(after.body.coverage.summary.directProjectMetrics, 1);
  const sourceEdit = await request("PATCH", "/api/kpis/reported-a", { ...valid });
  assert.equal(sourceEdit.status, 400);
  assert.match(sourceEdit.body.error, /source correction for review/i);
  assert.equal((await request("POST", "/api/kpis", { ...valid, id: "reported-a" })).status, 409);
  rows.push({ ...before.body.kpis[0], id: "flat-business", configId: "a" });
  assert.equal((await request("PATCH", "/api/kpis/flat-business", valid)).status, 400);
  const deduplicated = await request();
  assert.equal(deduplicated.body.kpis.length, 2);
  assert.equal(deduplicated.body.kpis.some((row: any) => row.id === "reported-a"), false);
  assert.equal((await request("GET", "/api/kpis?businessUnitId=division-b")).body.kpis.length, 0);
  rows.find(row => row.id === "flat-business").dataSource = "A different report";
  rows.find(row => row.id === "flat-business").currentValue = "$5bn";
  const curated = await request();
  assert.equal(curated.body.kpis.length, 2, "alternate division representations must not duplicate curated flat context");
  assert.equal(curated.body.kpis.some((row: any) => row.id === "reported-a"), false);
  assert.equal(curated.body.kpis.find((row: any) => row.id === "flat-business").currentValue, "$5bn");
});

test("KPI responses omit superseded records and normalize unavailable values without changing valid zero", async t => {
  const { request, facts } = await fixture(t);
  facts.push(
    { id: "placeholder-a", configId: "a", divisionId: "division-a", name: "Current margin",
      value2023: "N/A", value2024: "NaN", target2025: "12%", unit: "%", source: "Annual report", status: "active" },
    { id: "superseded-a", configId: "a", divisionId: "division-a", name: "Old margin",
      value2023: "10%", value2024: "11%", target2025: "12%", unit: "%", source: "Annual report", status: "superseded" },
  );
  const response = await request();
  assert.equal(response.status, 200);
  assert.equal(response.body.kpis.some((row: any) => row.id === "superseded-a"), false);
  const placeholder = response.body.kpis.find((row: any) => row.id === "placeholder-a");
  assert.equal(placeholder.currentValue, null);
  assert.equal(placeholder.baselineValue, null);
  assert.equal(placeholder.targetValue, "12%");
  assert.equal(response.body.kpis.find((row: any) => row.id === "reported-a").currentValue, "More than 5 billion");
});

test("GET canEdit and POST/PATCH align exactly with tenant editor policy", async t => {
  const { request, rows } = await fixture(t);
  for (const [identity, tenant, denial] of [
    ["anonymous", "a", 401],
    ["expired", "a", 401],
    ["viewer", "a", 403],
    ["no-membership", "a", 403],
    ["tenant-b-editor", "a", 403],
    ["platform-admin", "a", 403],
  ] as const) {
    const read = await request("GET", "/api/kpis", undefined, tenant, identity);
    assert.equal(read.body.canEdit, false, identity);
    assert.equal(read.body.canViewHistory, identity === "viewer", identity);
    assert.equal((await request("POST", "/api/kpis", valid, tenant, identity)).status, denial, identity);
    assert.equal((await request("PATCH", "/api/kpis/nope", { name: "Denied" }, tenant, identity)).status, denial, identity);
  }
  assert.equal(rows.length, 0);

  for (const identity of ["editor", "admin"]) {
    const read = await request("GET", "/api/kpis", undefined, "a", identity);
    assert.equal(read.body.canEdit, true, identity);
    assert.equal(read.body.canViewHistory, true, identity);
    const created = await request("POST", "/api/kpis", { ...valid, name: `${identity} KPI` }, "a", identity);
    assert.equal(created.status, 201, identity);
    assert.equal((await request("PATCH", `/api/kpis/${created.body.kpi.id}`, { name: `${identity} edit` }, "a", identity)).status, 200);
  }

  assert.equal((await request("POST", "/api/kpis", { ...valid, configId: "b" }, "a", "editor")).status, 403);
});