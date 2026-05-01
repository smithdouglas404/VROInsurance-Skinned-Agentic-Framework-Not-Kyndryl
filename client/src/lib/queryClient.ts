import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

// Per-request tenant transport. The CompanyConfigProvider sets the active
// white-label config id here whenever the active tenant changes; every fetch
// below attaches it as `x-config-id` so the server's getRequestConfigId(req)
// resolver scopes storage queries to the user's tenant instead of falling
// back to the global active config. See docs/agent-first-architecture.md.
let activeConfigId: string | null = null;
export function setActiveConfigIdHeader(id: string | null): void {
  activeConfigId = id && id.length > 0 ? id : null;
}
function tenantHeaders(base?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { ...(base || {}) };
  if (activeConfigId) h["x-config-id"] = activeConfigId;
  return h;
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
