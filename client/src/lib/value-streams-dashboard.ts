import { tenantFetch } from "@/lib/queryClient";

export const valueStreamsDashboardQueryKey = (configId: string) =>
  ["value-streams-dashboard", configId, "group-predictability-v3-scopes"] as const;

export async function fetchValueStreamsDashboard<T>(configId: string): Promise<T> {
  const response = await tenantFetch("/api/value-streams/dashboard", {
    headers: { "x-config-id": configId },
  });
  if (!response.ok) throw new Error(`Value Streams request failed (${response.status})`);
  return response.json() as Promise<T>;
}
