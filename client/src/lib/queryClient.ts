import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

// Per-request tenant transport. CompanyConfigProvider sets the active
// white-label config id here whenever the active tenant changes; every fetch
// below attaches it as `x-config-id` so the server's getRequestConfigId(req)
// resolver scopes storage queries to the user's tenant instead of falling
// back to the global active config. See docs/agent-first-architecture.md.
//
// Per-tab override (?tenant=<id> in the URL OR `tenantOverride` in
// sessionStorage) takes precedence over the global active id. Never use
// localStorage here: a stale pin would override the company's current selection
// in every tab and on later visits.
// This lets two
// browser sessions on the same deployment view different tenants
// concurrently without one operator's tenant switch leaking into the other
// session.
const TENANT_OVERRIDE_KEY = "tenantOverride";
let activeConfigId: string | null = null;

export function setActiveConfigIdHeader(id: string | null): void {
  activeConfigId = id && id.length > 0 ? id : null;
}

export function readTenantOverride(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("tenant");
    if (fromUrl) {
      window.sessionStorage?.setItem(TENANT_OVERRIDE_KEY, fromUrl);
      return fromUrl;
    }
    return window.sessionStorage?.getItem(TENANT_OVERRIDE_KEY) || null;
  } catch {
    return null;
  }
}

function resolveOutboundTenantId(): string | null {
  return readTenantOverride() || activeConfigId;
}

function tenantHeaders(base?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { ...(base || {}) };
  const id = resolveOutboundTenantId();
  if (id) h["x-config-id"] = id;
  const persona = readWorkspacePersona(id);
  if (persona) h["x-vro-demo-persona"] = persona;
  return h;
}

function readWorkspacePersona(configId: string | null): string | null {
  if (!configId || typeof window === "undefined") return null;
  try { return localStorage.getItem(`vro-workspace-role:${configId}`); }
  catch { return null; }
}

/** Drop-in fetch wrapper for pages that need custom Response handling. */
export function tenantFetch(url: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const existing = new Headers(init.headers);
  const id = resolveOutboundTenantId();
  // An explicitly scoped request must keep the tenant represented by its
  // query key, even while the provider is publishing a newly selected tenant.
  if (id && !existing.has("x-config-id")) existing.set("x-config-id", id);
  const persona = readWorkspacePersona(existing.get("x-config-id"));
  if (persona && !existing.has("x-vro-demo-persona")) existing.set("x-vro-demo-persona", persona);
  return fetch(url, { ...init, headers: existing, credentials: init.credentials ?? "include" });
}

/** Bind an API request to the tenant already resolved by its calling screen. */
export function tenantFetchForConfig(
  configId: string | null | undefined,
  url: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  if (!configId) return Promise.reject(new Error("Select a workspace before making this request."));
  const headers = new Headers(init.headers);
  headers.set("x-config-id", configId);
  return tenantFetch(url, { ...init, headers });
}

/**
 * Transport options for AI SDK hooks. Supplying the resolved config id
 * explicitly prevents an in-flight tenant switch from re-scoping a streamed
 * request through the mutable global fallback.
 */
export function tenantStreamRequestOptions(configId: string) {
  return {
    fetch: tenantFetch,
    headers: { "x-config-id": configId },
    credentials: "include" as const,
  };
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: tenantHeaders(data ? { "Content-Type": "application/json" } : undefined),
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      headers: tenantHeaders(),
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
