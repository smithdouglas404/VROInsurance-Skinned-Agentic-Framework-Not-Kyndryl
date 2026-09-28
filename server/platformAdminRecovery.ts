import type { Role } from "./accessPolicy";

/**
 * Operator-configured recovery for a verified account when no global role has
 * been provisioned. A stored role always wins, including an explicit demotion.
 * The recovery ID comes from deployment configuration, never a request.
 */
export function resolvePlatformRole(
  userId: string,
  stored: { role: unknown } | undefined,
  registeredUserId: string | null,
  recoveryUserId?: string,
): Role | null {
  if (stored) {
    return stored.role === "admin" || stored.role === "editor" || stored.role === "viewer"
      ? stored.role : null;
  }
  const configured = recoveryUserId?.trim();
  if (!configured || !/^[a-zA-Z0-9_-]+$/.test(configured) ||
      configured === "anonymous" || configured.startsWith("anon_")) return null;
  return userId === configured && registeredUserId === userId ? "admin" : null;
}