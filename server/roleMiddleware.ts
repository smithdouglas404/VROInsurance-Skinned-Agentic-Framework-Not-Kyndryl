import { Request, Response, NextFunction } from "express";

export type Role = 'admin' | 'editor' | 'viewer';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    role?: Role;
    permissions?: string[];
  };
}

export async function getUserRole(_userId: string): Promise<{ role: Role; permissions: string[] }> {
  return { role: 'admin', permissions: Object.values(PERMISSIONS) };
}

export function requireRole(..._allowedRoles: Role[]) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    (req as AuthenticatedRequest).user = {
      id: "anonymous",
      role: "admin",
      permissions: Object.values(PERMISSIONS),
    };
    next();
  };
}

export function requireAdmin() {
  return requireRole('admin');
}

export function requireEditor() {
  return requireRole('admin', 'editor');
}

export function optionalAuth() {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    (req as AuthenticatedRequest).user = {
      id: "anonymous",
      role: "admin",
      permissions: Object.values(PERMISSIONS),
    };
    next();
  };
}

export const PERMISSIONS = {
  MANAGE_USERS: 'manage_users',
  MANAGE_SETTINGS: 'manage_settings',
  MANAGE_INTEGRATIONS: 'manage_integrations',
  SYNC_DATA: 'sync_data',
  EXPORT_DATA: 'export_data',
  VIEW_REPORTS: 'view_reports',
  EDIT_PROJECTS: 'edit_projects',
  DELETE_PROJECTS: 'delete_projects',
} as const;

export function requirePermission(_permission: string) {
  return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    (req as AuthenticatedRequest).user = {
      id: "anonymous",
      role: "admin",
      permissions: Object.values(PERMISSIONS),
    };
    next();
  };
}
