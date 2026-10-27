import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import express from "express";
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { and, eq, inArray } from "drizzle-orm";
import {
  SECTION_WIDGETS,
  DEFAULT_SECTION_WIDGETS,
  companySectionLayoutBodySchema,
  personalSectionLayoutBodySchema,
  resolveSectionLayout,
  sectionWidgetIds,
  validateUniqueKnownWidgets,
  type ReservedSectionLayoutSpec,
} from "../shared/dashboardSectionLayouts";
import { db } from "../server/db";
import { registerRoutes } from "../server/routes";
import { invalidateConfigCache } from "../server/storage";
import { dashboardLayouts, tenantUserRoles, userRoles, whiteLabelConfigs } from "../shared/schema";

const company = (
  availableWidgets: string[],
  defaultWidgets: string[],
): ReservedSectionLayoutSpec => ({
  kind: "dashboard-section-layout",
  version: 1,
  section: "delivery",
  scope: "company",
  availableWidgets,
  defaultWidgets,
});

test("registry exposes ten delivery choices with six business-outcome defaults", () => {
  assert.deepEqual(sectionWidgetIds("delivery"), [
    "delivery-risk", "delivery-budget", "business-benefits", "business-return",
    "business-goals", "business-customer-impact", "dash-cycle-time",
    "dash-flow-efficiency", "dash-throughput", "dash-wip-items",
  ]);
  assert.deepEqual(DEFAULT_SECTION_WIDGETS.delivery, [
    "delivery-risk", "delivery-budget", "business-benefits", "business-return",
    "business-goals", "business-customer-impact",
  ]);
  assert.equal(sectionWidgetIds("delivery").length, 10);
  assert.equal(DEFAULT_SECTION_WIDGETS.delivery.length, 6);
  assert.equal(sectionWidgetIds("delivery").includes("dash-predictability"), false);
  assert.deepEqual(sectionWidgetIds("value-streams"), ["stream-summary", "stream-drivers"]);
  for (const widgets of Object.values(SECTION_WIDGETS)) {
    assert.ok(widgets.every(({ id, name, description }) => id && name && description));
  }
});

test("strict bodies allow an empty selection", () => {
  assert.equal(personalSectionLayoutBodySchema.safeParse({ widgets: [] }).success, true);
  assert.equal(personalSectionLayoutBodySchema.safeParse({ widgets: [], extra: true }).success, false);
  assert.equal(companySectionLayoutBodySchema.safeParse({
    availableWidgets: [], defaultWidgets: [],
  }).success, true);
});

test("validation rejects unknown, duplicate, and stale-policy ids", () => {
  assert.match(validateUniqueKnownWidgets("delivery", ["not-real"])!, /Unknown/);
  assert.match(validateUniqueKnownWidgets("delivery", ["delivery-risk", "delivery-risk"])!, /Duplicate/);
  assert.match(validateUniqueKnownWidgets("delivery", ["delivery-budget"], ["delivery-risk"])!, /not approved/);
  assert.equal(validateUniqueKnownWidgets("delivery", [], []), null);
});

test("unified workbench preferences preserve ordered project and KPI selections", () => {
  const spec: ReservedSectionLayoutSpec = {
    kind: "dashboard-section-layout", version: 1, section: "unified-workbench",
    scope: "user", mode: "custom",
    widgets: ["stream-health", "projects-to-start", "selected-measures"],
    featuredProjectIds: ["project-b", "project-a"],
    selectedMeasureIds: ["kpi-2", "kpi-1"],
  };
  const resolved = resolveSectionLayout("unified-workbench", null, spec);
  assert.deepEqual(resolved.featuredProjectIds, ["project-b", "project-a"]);
  assert.deepEqual(resolved.selectedMeasureIds, ["kpi-2", "kpi-1"]);
  assert.equal(personalSectionLayoutBodySchema.safeParse({
    widgets: spec.widgets,
    featuredProjectIds: spec.featuredProjectIds,
    selectedMeasureIds: spec.selectedMeasureIds,
  }).success, true);
  assert.equal(personalSectionLayoutBodySchema.safeParse({
    widgets: spec.widgets,
    featuredProjectIds: ["p1", "p2", "p3", "p4"],
    selectedMeasureIds: [],
  }).success, false);
  assert.equal(personalSectionLayoutBodySchema.safeParse({
    widgets: spec.widgets,
    featuredProjectIds: ["p1", "p1"],
    selectedMeasureIds: ["kpi-1"],
  }).success, false);
});

test("legacy, reset, custom, empty, and policy-change resolution", () => {
  const unconfigured = resolveSectionLayout("delivery", null, null);
  assert.deepEqual(unconfigured.availableWidgets, sectionWidgetIds("delivery"));
  assert.deepEqual(unconfigured.defaultWidgets, DEFAULT_SECTION_WIDGETS.delivery);
  assert.equal(unconfigured.effectiveWidgets, null);
  const policy = company(["delivery-risk", "delivery-budget"], ["delivery-budget"]);
  assert.equal(resolveSectionLayout("delivery", policy, null).effectiveWidgets, null);

  const optedIn: ReservedSectionLayoutSpec = {
    kind: "dashboard-section-layout", version: 1, section: "delivery",
    scope: "user", mode: "company",
  };
  assert.deepEqual(resolveSectionLayout("delivery", policy, optedIn), {
    section: "delivery",
    availableWidgets: ["delivery-risk", "delivery-budget"],
    defaultWidgets: ["delivery-budget"],
    effectiveWidgets: ["delivery-budget"],
    customized: false,
    featuredProjectIds: [],
    selectedMeasureIds: [],
  });
  assert.equal(resolveSectionLayout("delivery", null, optedIn).effectiveWidgets, null);

  const custom: ReservedSectionLayoutSpec = {
    kind: "dashboard-section-layout", version: 1, section: "delivery",
    scope: "user", mode: "custom", widgets: ["delivery-budget", "delivery-risk"],
  };
  const narrowed = resolveSectionLayout(
    "delivery",
    company(["delivery-risk"], ["delivery-risk"]),
    custom,
  );
  assert.deepEqual(narrowed.effectiveWidgets, ["delivery-risk"]);
  assert.equal(narrowed.customized, true);

  const empty: ReservedSectionLayoutSpec = {
    kind: "dashboard-section-layout", version: 1, section: "value-streams",
    scope: "user", mode: "custom", widgets: [],
  };
  assert.deepEqual(resolveSectionLayout("value-streams", null, empty).effectiveWidgets, []);
});

const dbAvailable = Boolean(process.env.DATABASE_URL);
const tag = randomUUID().slice(0, 8);
const tenantA = `section-a-${tag}`;
const tenantB = `section-b-${tag}`;
const adminId = `section-admin-${tag}`;

const editorId = `section-editor-${tag}`;
const viewerId = `section-viewer-${tag}`;

const platformAdminId = `section-platform-admin-${tag}`;
let server: HttpServer | undefined;
let baseUrl = "";

before(async () => {
  if (!dbAvailable) return;
  await db.insert(whiteLabelConfigs).values([
    { id: tenantA, companyName: `Section A ${tag}`, status: "draft" },
    { id: tenantB, companyName: `Section B ${tag}`, status: "draft" },
  ]);
  await db.insert(userRoles).values([
    { userId: platformAdminId, role: "admin" },
  ]);
  await db.insert(tenantUserRoles).values([
    { userId: adminId, configId: tenantA, role: "admin" },
    { userId: editorId, configId: tenantA, role: "editor" },
    { userId: viewerId, configId: tenantA, role: "viewer" },
    { userId: viewerId, configId: tenantB, role: "viewer" },
  ]);
  invalidateConfigCache();
  const app = express();
  app.use(express.json());
  // Test-only stand-in for Passport after it restores a valid signed session.
  // Policy code still evaluates the real isAuthenticated + claims contract.
  app.use((req, _res, next) => {
    const id = req.header("x-test-auth-user");
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    (req as any).isAuthenticated = () => Boolean(id);
    if (id) {
      (req as any).user = {
        claims: { sub: id, exp: expiresAt },
        expires_at: expiresAt,
      };
    }
    next();
  });
  server = createServer(app);
  await registerRoutes(server, app);
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  if (!dbAvailable) return;
  await db.delete(dashboardLayouts).where(inArray(dashboardLayouts.configId, [tenantA, tenantB]));
  await db.delete(tenantUserRoles).where(inArray(tenantUserRoles.userId, [adminId, editorId, viewerId]));
  await db.delete(userRoles).where(inArray(userRoles.userId, [platformAdminId]));
  await db.delete(whiteLabelConfigs).where(inArray(whiteLabelConfigs.id, [tenantA, tenantB]));
  invalidateConfigCache();
});

async function request(
  method: string,
  path: string,
  user?: string,
  tenant?: string,
  body?: unknown,
) {
  const headers: Record<string, string> = {};
  if (user) headers["x-test-auth-user"] = user;
  if (tenant) headers["x-config-id"] = tenant;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, json: await response.json() as any };
}

test("HTTP auth, admin authorization, tenant isolation, reset, and generic CRUD protection", async (t) => {
  if (!dbAvailable) { t.skip("no DATABASE_URL"); return; }

  // Both JSON-RPC and REST integration writes must be mounted after sessions
  // and the shared policy; registration order must not recreate a public bypass.
  assert.equal((await request("POST", "/mcp", undefined, undefined, {
    jsonrpc: "2.0", id: 1, method: "tools/call",
  })).status, 401);
  assert.equal((await request("POST", "/api/mcp/connect", undefined, undefined, {})).status, 401);
  assert.equal((await request("POST", "/mcp", viewerId, tenantA, {
    jsonrpc: "2.0", id: 1, method: "tools/call",
  })).status, 403);
  assert.equal((await request("GET", "/api/layouts/sections/delivery", undefined, tenantA)).status, 401);
  assert.equal((await request("PUT", "/api/layouts/sections/delivery", undefined, tenantA, { widgets: [] })).status, 401);
  assert.equal((await request("DELETE", "/api/layouts/sections/delivery", undefined, tenantA)).status, 401);
  assert.equal((await request("PUT", "/api/layouts/sections/delivery/company", undefined, tenantA, {
    availableWidgets: [], defaultWidgets: [],
  })).status, 401);
  assert.equal((await request("GET", "/api/layouts/sections/delivery", adminId)).status, 400);
  assert.equal((await request("GET", "/api/layouts/sections/delivery", adminId, "missing-tenant")).status, 400);
  assert.equal((await request("PUT", "/api/layouts/sections/delivery/company", viewerId, tenantA, {
    availableWidgets: ["delivery-risk"], defaultWidgets: ["delivery-risk"],
  })).status, 403);

  const policy = await request("PUT", "/api/layouts/sections/delivery/company", adminId, tenantA, {
    availableWidgets: ["delivery-risk", "delivery-budget"],
    defaultWidgets: ["delivery-budget"],
  });
  assert.equal(policy.status, 200);
  assert.equal(policy.json.effectiveWidgets, null);

  const stale = await request("PUT", "/api/layouts/sections/delivery", viewerId, tenantA, {
    widgets: ["dash-cycle-time"],
  });
  assert.equal(stale.status, 400);

  const saved = await request("PUT", "/api/layouts/sections/delivery", viewerId, tenantA, {
    widgets: [],
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.json.effectiveWidgets, []);
  assert.equal((await request("GET", "/api/layouts/sections/delivery", adminId, tenantA)).json.effectiveWidgets, null);
  assert.equal((await request("GET", "/api/layouts/sections/value-streams", viewerId, tenantA)).json.effectiveWidgets, null);

  const otherTenant = await request("GET", "/api/layouts/sections/delivery", viewerId, tenantB);
  assert.equal(otherTenant.status, 200);
  assert.equal(otherTenant.json.effectiveWidgets, null);
  assert.deepEqual(otherTenant.json.availableWidgets, sectionWidgetIds("delivery"));
  await request("PUT", "/api/layouts/sections/delivery", viewerId, tenantB, { widgets: ["delivery-risk"] });
  await request("DELETE", "/api/layouts/sections/delivery", viewerId, tenantB);
  assert.equal((await request("GET", "/api/layouts/sections/delivery", viewerId, tenantB)).json.effectiveWidgets, null);
  assert.deepEqual((await request("GET", "/api/layouts/sections/delivery", viewerId, tenantA)).json.effectiveWidgets, []);

  const reset = await request("DELETE", "/api/layouts/sections/delivery", viewerId, tenantA);
  assert.equal(reset.status, 200);
  assert.deepEqual(reset.json.effectiveWidgets, ["delivery-budget"]);
  assert.equal(reset.json.customized, false);
  const reload = await request("GET", "/api/layouts/sections/delivery", viewerId, tenantA);
  assert.deepEqual(reload.json.effectiveWidgets, ["delivery-budget"]);
  await request("PUT", "/api/layouts/sections/delivery/company", adminId, tenantA, {
    availableWidgets: ["delivery-risk", "delivery-budget"], defaultWidgets: ["delivery-risk"],
  });
  assert.deepEqual((await request("GET", "/api/layouts/sections/delivery", viewerId, tenantA)).json.effectiveWidgets, ["delivery-risk"]);
  assert.equal((await request("GET", "/api/layouts/sections/delivery", adminId, tenantA)).json.effectiveWidgets, null);

  const list = await request("GET", "/api/layouts", viewerId, tenantA);
  assert.equal(list.status, 200);
  assert.deepEqual(list.json.layouts, []);

  const [reserved] = await db.select({ id: dashboardLayouts.id })
    .from(dashboardLayouts)
    .where(and(eq(dashboardLayouts.configId, tenantA), eq(dashboardLayouts.userId, viewerId)))
    .limit(1);
  assert.ok(reserved);
  assert.equal((await request("GET", `/api/layouts/${reserved.id}`, viewerId, tenantA)).status, 404);
  assert.equal((await request("PATCH", `/api/layouts/${reserved.id}`, viewerId, tenantA, {
    name: "hijacked",
  })).status, 404);
  assert.equal((await request("DELETE", `/api/layouts/${reserved.id}`, viewerId, tenantA)).status, 404);
  // A guest cookie accepted by legacy agent layouts must never expose reserved
  // personal or company records through the section API.
  const guest = await fetch(`${baseUrl}/api/layouts/sections/delivery`, {
    headers: { "x-config-id": tenantA, cookie: "chat_uid=guest-attacker" },
  });
  assert.equal(guest.status, 401);

  const expectedCapabilities = [
    [undefined, null, false, false, false],
    [viewerId, "viewer", false, false, false],
    [editorId, "editor", true, false, false],
    [adminId, "admin", true, true, false],
    [platformAdminId, null, false, false, true],
  ] as const;
  for (const [user, role, canEdit, canAdmin, canManagePlatform] of expectedCapabilities) {
    const response = await request("GET", "/api/auth/capabilities", user, tenantA);
    assert.equal(response.status, 200, String(user));
    assert.equal(response.json.isAuthenticated, user !== undefined, String(user));
    assert.equal(response.json.role, role, String(user));
    assert.equal(response.json.canEdit, canEdit, String(user));
    assert.equal(response.json.canAdmin, canAdmin, String(user));
    assert.equal(response.json.canManagePlatform, canManagePlatform, String(user));
    assert.equal(response.json.configId, tenantA, String(user));
  }

  const guestLayoutWrite = await request("POST", "/api/layouts", undefined, tenantA, {});
  assert.equal(guestLayoutWrite.status, 401);

  // Client-management search intentionally remains public; empty query is safe
  // and must reach validation rather than a login barrier.
  for (const user of [undefined, viewerId, adminId, platformAdminId]) {
    const search = await request("POST", "/api/white-label/search-company", user, tenantA, { query: "" });
    assert.equal(search.status, 400, String(user));
  }
});
