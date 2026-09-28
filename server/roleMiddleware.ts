import type { Request, RequestHandler } from "express";
import { createAccessPolicy, authenticatedUserId, rolePermissions, PERMISSIONS, type Role } from "./accessPolicy";
import { resolvePlatformRole } from "./platformAdminRecovery";

export { authenticatedUserId, PERMISSIONS, type Role };
export type AuthenticatedRequest = Request;

function validRole(value: unknown): Role | null {
  return value === "admin" || value === "editor" || value === "viewer" ? value : null;
}

// Lazy imports keep the policy independently testable without opening a database.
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

export const requireRole = accessPolicy.requireRoles;
export const requireAdmin = () => requireRole("admin");
export const requireEditor = () => requireRole("admin", "editor");
export const requirePlatformAdmin = () => accessPolicy.requirePlatformAdmin;
export const getTenantCapabilities = accessPolicy.capabilities;
export const enforceApiWriteAccess = accessPolicy.writeBoundary;
export const requireTenantContext = accessPolicy.requireTenantContext;

/** Session loading is handled centrally; optional auth must never invent a user. */
export const optionalAuth = (): RequestHandler => (_req, _res, next) => next();

export function requirePermission(permission: string): RequestHandler {
  return async (req, res, next) => {
    if (!authenticatedUserId(req)) return void res.status(401).json({ error: "Sign in required" });
    try {
      const access = await getTenantCapabilities(req);
      if (!access.permissions.includes(permission)) return void res.status(403).json({ error: "Permission required" });
      next();
    } catch {
      res.status(503).json({ error: "Unable to verify permissions" });
    }
  };
}