import { useQuery } from "@tanstack/react-query";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";

export type TenantRole = "admin" | "editor" | "viewer" | null;

export interface AuthCapabilities {
  isAuthenticated: boolean;
  role: TenantRole;
  canEdit: boolean;
  canAdmin: boolean;
  canManagePlatform: boolean;
  permissions: string[];
  configId: string | null;
}

const CLOSED_CAPABILITIES: AuthCapabilities = {
  isAuthenticated: false,
  role: null,
  canEdit: false,
  canAdmin: false,
  canManagePlatform: false,
  permissions: [],
  configId: null,
};

function isCapabilities(value: unknown): value is AuthCapabilities {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AuthCapabilities>;
  return typeof candidate.isAuthenticated === "boolean"
    && (candidate.role === null || candidate.role === "admin" || candidate.role === "editor" || candidate.role === "viewer")
    && typeof candidate.canEdit === "boolean"
    && typeof candidate.canAdmin === "boolean"
    && typeof candidate.canManagePlatform === "boolean"
    && Array.isArray(candidate.permissions)
    && candidate.permissions.every((permission) => typeof permission === "string")
    && (candidate.configId === null || typeof candidate.configId === "string");
}

/**
 * Tenant-scoped authorization policy for persistent UI actions.
 * Loading, malformed responses, tenant mismatches, and request failures all
 * deliberately expose the closed policy while public read surfaces remain usable.
 */
export function useCapabilities() {
  const config = useCompanyConfig();
  const isConfigResolved = useCompanyConfigResolved();
  const query = useQuery<AuthCapabilities>({
    queryKey: ["/api/auth/capabilities", config.id],
    enabled: isConfigResolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/auth/capabilities", {
        headers: { "x-config-id": config.id },
      });
      if (!response.ok) throw new Error(`Capabilities could not be loaded (${response.status})`);
      const body: unknown = await response.json();
      if (!isCapabilities(body)) throw new Error("Capabilities response is invalid");
      if (body.configId !== null && body.configId !== config.id) {
        throw new Error("Capabilities were returned for a different tenant");
      }
      return body;
    },
    staleTime: 30_000,
    retry: false,
  });

  const hasCurrentTenantData = query.data?.configId === config.id;
  // React Query intentionally retains the last successful data after a
  // background refetch fails. Authorization data must not use that behavior:
  // any current observer error closes access until a successful fetch clears it.
  const hasRequestError = query.error != null || query.isError || query.isRefetchError;
  const capabilities: AuthCapabilities = isConfigResolved && !hasRequestError && hasCurrentTenantData
    ? query.data!
    : CLOSED_CAPABILITIES;
  const isPublicDemoGuest = config.isDefault && !capabilities.isAuthenticated;
  return {
    // The pre-auth demo intentionally exposed editing controls to guests.
    // Keep the capability query available for newer callers, but do not let
    // its closed-by-default state turn the legacy public UI read-only.
    ...capabilities,
    canEdit: isPublicDemoGuest || (capabilities.isAuthenticated && capabilities.canEdit),
    canAdmin: false,
    canManagePlatform: false,
    permissions: [],
    configId: config.id,
    isLoading: false,
    isError: false,
    error: null,
    refetch: query.refetch,
  };
}
