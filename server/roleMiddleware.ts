import type { Request, RequestHandler } from "express";
import {
  authenticatedUserId,
  createAccessPolicy,
  PERMISSIONS,
  routeAccessPolicy,
  rolePermissions,
  type Role,
} from "./accessPolicy";
import { resolvePlatformRole } from "./platformAdminRecovery";

export { authenticatedUserId, PERMISSIONS, type Role };
export type AuthenticatedRequest = Request;

function validRole(value: unknown): Role | null {
  return value === "admin" || value === "editor" || value === "viewer" ? value : null;
}

// Keep the shared policy available for identity-specific resources such as
// personal layouts, audit history, and platform administration.
export const accessPolicy = createAccessPolicy({
  resolveTenant: async req => (await import("./storage")).getExplicitRequestConfigId(req),
  tenantRole: async (userId, configId) => {
    const { db } = await import("./db");
    const { tenantUserRoles } = await import("@shared/schema");
    const { and, eq } = await import("drizzle-orm");
    const [row] = await db.select({ role: tenantUserRoles.role }).from(tenantUserRoles)
      .where(and(eq(tenantUserRoles.userId, userId), eq(tenantUserRoles.configId, configId))).limit(1);
    return validRole(row?.role);
  },
  platformRole: async userId => (await getUserRole(userId)).role,
});

export async function getUserRole(userId: string): Promise<{ role: Role | null; permissions: string[] }> {
  const { db } = await import("./db");
  const { userRoles, users } = await import("@shared/schema");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(userRoles).where(eq(userRoles.userId, userId)).limit(1);
  const recoveryUserId = process.env.PLATFORM_ADMIN_RECOVERY_USER_ID;
  let registeredUserId: string | null = null;
  if (!row && recoveryUserId?.trim() === userId) {
    const [registered] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
    registeredUserId = registered?.id ?? null;
  }
  const role = resolvePlatformRole(userId, row, registeredUserId, recoveryUserId);
  return { role, permissions: rolePermissions(role) };
}

function setAnonymousDemoRole(req: Request) {
  // Legacy public reads may still expect a role object, but company data is
  // read-only to guests. Preserve the documented public client-management
  // exception without granting its synthetic role to the company workspace.
  if (authenticatedUserId(req)) return;
  const role: Role = routeAccessPolicy(req) === "public-client-management" ? "admin" : "viewer";
  (req as Request & { user?: { id: string; role: Role; permissions: string[] } }).user = {
    id: "anonymous",
    role,
    permissions: rolePermissions(role),
  };
}
const allow: RequestHandler = (req, _res, next) => {
  setAnonymousDemoRole(req);
  next();
};
export const requireRole = (..._roles: Role[]) => allow;
export const requireAdmin = () => allow;
export const requireEditor = () => allow;
export const requirePlatformAdmin = () => accessPolicy.requirePlatformAdmin;
export const enforceApiWriteAccess = allow;
export const requireTenantContext = allow;
export const optionalAuth = () => allow;
export const requirePermission = (_permission: string) => allow;

export async function getTenantCapabilities(req: Request) {
  let configId: string | null = null;
  try { configId = await (await import("./storage")).getRequestConfigId(req); } catch { /* legacy fallback */ }
  if (!authenticatedUserId(req)) {
    return {
      isAuthenticated: false, role: null, canEdit: false, canAdmin: false,
      canManagePlatform: false, permissions: [], configId,
    };
  }
  return accessPolicy.capabilities(req);
}