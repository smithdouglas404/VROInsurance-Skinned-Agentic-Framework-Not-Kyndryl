import type { Request, RequestHandler } from "express";
import { developmentVroPersona } from "./developmentVroIdentity";

export type Role = "admin" | "editor" | "viewer";
export const PERMISSIONS = {
  MANAGE_USERS: "manage_users",
  MANAGE_SETTINGS: "manage_settings",
  MANAGE_INTEGRATIONS: "manage_integrations",
  SYNC_DATA: "sync_data",
  EXPORT_DATA: "export_data",
  VIEW_REPORTS: "view_reports",
  EDIT_PROJECTS: "edit_projects",
  DELETE_PROJECTS: "delete_projects",
} as const;

export function authenticatedUserId(req: Request): string | null {
  const preview = developmentVroPersona(req);
  if (preview) return preview.actorId;
  const user = req.user as { claims?: { sub?: unknown; exp?: unknown }; expires_at?: unknown } | undefined;
  const id = user?.claims?.sub;
  const exp = user?.expires_at ?? user?.claims?.exp;
  if (!req.isAuthenticated?.() || typeof id !== "string" || !id ||
      id === "anonymous" || id.startsWith("anon_") ||
      typeof exp !== "number" || !Number.isFinite(exp) || exp <= Date.now() / 1000) return null;
  return id;
}

export function rolePermissions(role: Role | null): string[] {
  if (role === "admin") return Object.values(PERMISSIONS);
  if (role === "editor") return [
    PERMISSIONS.VIEW_REPORTS, PERMISSIONS.EXPORT_DATA, PERMISSIONS.EDIT_PROJECTS,
    PERMISSIONS.DELETE_PROJECTS, PERMISSIONS.SYNC_DATA,
  ];
  return role === "viewer" ? [PERMISSIONS.VIEW_REPORTS, PERMISSIONS.EXPORT_DATA] : [];
}

export interface AccessDependencies {
  resolveTenant(req: Request): Promise<string>;
  tenantRole(userId: string, configId: string): Promise<Role | null>;
  platformRole(userId: string): Promise<Role | null>;
}

type RouteAccess =
  | "public"
  | "public-client-management"
  | "platform-admin"
  | "tenant-admin"
  | "tenant-member"
  | "tenant-editor";

/** Route policy runs before the generic safe-read rule so management surfaces
 * remain explicit: white-label is a public client-management exception, while
 * unrelated platform and tenant administration keep their role checks.
 */
export function routeAccessPolicy(req: Pick<Request, "method" | "originalUrl" | "path">): RouteAccess {
  const path = (req.originalUrl || req.path).split("?")[0].replace(/\/+$/, "").toLowerCase();
  const safe = ["GET", "HEAD", "OPTIONS"].includes(req.method);
  if (path === "/mcp") return "platform-admin";
  if (/^\/api\/(?:admin|internal|user-roles|config|demo|mcp|integrations|jira)(?:\/|$)/.test(path)) {
    return "platform-admin";
  }
  if (/^\/api\/white-label(?:\/|$)/.test(path)) {
    return "public-client-management";
  }
  // Prior evidence, correction reasons and actor identities are internal audit
  // content, unlike the latest KPI facts intentionally visible in public demos.
  if (/^\/api\/kpis\/[^/]+\/history$/.test(path)) return "tenant-member";
  if (safe) return "public";
  if (req.method === "POST" && path === "/api/ai/chat") return "public";
  // Case questions are response-only: the handler reads the selected case,
  // applies per-IP quotas for guests, and does not persist a case mutation.
  if (req.method === "POST" && path === "/api/value-operations/ask") return "public";
  // These compose a response only; they do not save layouts or mutate data.
  // Their route handlers still require explicit, validated tenant context.
  if (req.method === "POST" && ["/api/agent/widget", "/api/agent/insight", "/api/agent/ui"].includes(path)) return "public";
  if (/^\/api\/layouts\/sections\/[^/]+\/company$/.test(path)) return "tenant-admin";
  if (/^\/api\/layouts(?:\/|$)/.test(path)) return "tenant-member";
  return "tenant-editor";
}

/** One decision function for write enforcement and public UI capability discovery. */
export function createAccessPolicy(deps: AccessDependencies) {
  const requireTenantContext: RequestHandler = async (req, res, next) => {
    let configId: string;
    try {
      configId = await deps.resolveTenant(req);
    } catch {
      return void res.status(400).json({ error: "A valid x-config-id tenant header is required" });
    }
    if (req.body?.context?.configId !== undefined && req.body.context.configId !== configId) {
      return void res.status(403).json({ error: "Tenant does not match the selected company" });
    }
    res.locals.composeConfigId = configId;
    next();
  };

  async function capabilities(req: Request) {
    const userId = authenticatedUserId(req);
    let configId: string | null = null;
    try { configId = await deps.resolveTenant(req); } catch { /* No explicit valid tenant: read-only. */ }
    const preview = configId ? developmentVroPersona(req, configId) : null;
    if (preview) {
      const role: Role = preview.role === "cfo" ? "viewer" : preview.role;
      return {
        isAuthenticated: true, configId, role,
        canEdit: role === "admin" || role === "editor",
        canAdmin: role === "admin", canManagePlatform: false,
        canApproveInvestment: preview.role === "admin" || preview.role === "cfo",
        permissions: rolePermissions(role),
      };
    }
    const role = userId && configId ? await deps.tenantRole(userId, configId) : null;
    const platformRole = userId ? await deps.platformRole(userId) : null;
    return {
      isAuthenticated: !!userId, configId, role,
      canEdit: role === "admin" || role === "editor",
      canAdmin: role === "admin", canManagePlatform: platformRole === "admin",
      canApproveInvestment: role === "admin",
      permissions: rolePermissions(role),
    };
  }

  function requireRoles(...roles: Role[]): RequestHandler {
    return async (req, res, next) => {
      // White-label management is intentionally public; the remaining platform
      // and tenant APIs retain their existing role checks.
      if (routeAccessPolicy(req) === "public-client-management") return next();
      // A local legacy role guard cannot impose a second tenant role on an
      // operation classified as platform administration by the shared map.
      if (routeAccessPolicy(req) === "platform-admin") return requirePlatformAdmin(req, res, next);
      if (!authenticatedUserId(req)) return void res.status(401).json({ error: "Sign in required" });
      try {
        const access = await capabilities(req);
        if (!access.configId) return void res.status(400).json({ error: "A valid x-config-id tenant header is required" });
        const preview = developmentVroPersona(req, access.configId);
        const path = req.originalUrl.split("?")[0].replace(/\/+$/, "");
        // Finance authority is not a general editor grant. The domain handlers
        // still check the assigned reviewer, decision gate and frozen packet.
        const financeOperation = roles.includes("editor") && preview?.role === "cfo" &&
          req.method === "POST" && (
            path === "/api/vro/demo-personas/active" ||
            (/^\/api\/business-case-lifecycle\/[^/]+\/decision$/.test(path) && req.body?.gate === "investment") ||
            (path === "/api/vro-portfolio/commands" && req.body?.command?.type === "review" && req.body.command.kind === "finance") ||
            (path === "/api/value-operations/commands" && req.body?.command?.type === "read")
          );
        if ((!access.role || !roles.includes(access.role)) && !financeOperation) {
          return void res.status(403).json({ error: "Tenant membership and appropriate role required" });
        }
        // Headers must never authorize a different tenant supplied in a body or URL.
        const tenantPath = req.originalUrl.split("?")[0].match(
          /^\/api\/white-label\/(?:config|configs|document-analysis|uploaded-files|grounded-facts|extract-grounded|apply|audit|switch)\/([^/]+)/i,
        );
        const targets = [req.body?.configId, req.query.configId, req.params.configId,
          tenantPath ? decodeURIComponent(tenantPath[1]) : undefined];
        if (targets.some(target => target !== undefined && target !== access.configId)) {
          return void res.status(403).json({ error: "Tenant does not match the selected company" });
        }
        res.locals.tenantAccess = access;
        next();
      } catch {
        res.status(503).json({ error: "Unable to verify tenant permissions" });
      }
    };
  }

  const requirePlatformAdmin: RequestHandler = async (req, res, next) => {
    if (routeAccessPolicy(req) === "public-client-management") {
      next();
      return;
    }
    const userId = authenticatedUserId(req);
    if (!userId) return void res.status(401).json({ error: "Sign in required" });
    try {
      if (await deps.platformRole(userId) !== "admin") {
        return void res.status(403).json({ error: "Platform administrator role required" });
      }
      next();
    } catch {
      res.status(503).json({ error: "Unable to verify administrator permissions" });
    }
  };

  const editor = requireRoles("admin", "editor");
  const admin = requireRoles("admin");
  const member = requireRoles("admin", "editor", "viewer");
  const writeBoundary: RequestHandler = (req, res, next) => {
    switch (routeAccessPolicy(req)) {
      case "public-client-management": return next();
      case "platform-admin": return requirePlatformAdmin(req, res, next);
      case "tenant-admin": return admin(req, res, next);
      case "tenant-member": return member(req, res, next);
      case "tenant-editor": return editor(req, res, next);
      case "public": return next();
    }
  };
  return { capabilities, requireRoles, requirePlatformAdmin, requireTenantContext, writeBoundary };
}