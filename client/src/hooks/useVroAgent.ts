import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { parseVroPortfolio } from "@shared/vroPortfolio";
import {
  ALLIANZ_VRO_CONFIG_ID, applyVroCommand, parseVroWorkspace,
  type VroAreaId, type VroCommand, type VroDecisionAction, type VroInputs,
  type VroRun, type VroWorkspace,
} from "@shared/vroAgent";

interface WorkspaceResponse {
  workspace: VroWorkspace;
  canPersist: boolean;
  actorId: string | null;
}
async function readResponse(response: Response): Promise<WorkspaceResponse> {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

export function useVroAgent() {
  const company = useCompanyConfig();
  const configId = company.id;
  const enabled = configId === ALLIANZ_VRO_CONFIG_ID;
  const cache = useQueryClient();
  const queryKey = ["/api/vro-agent", configId];
  const query = useQuery<WorkspaceResponse>({
    queryKey, enabled,
    queryFn: async () => readResponse(await tenantFetch("/api/vro-agent", {
      headers: { "x-config-id": configId! },
    })),
    staleTime: 30_000,
  });
  const [personal, setPersonal] = useState<{ key: string; workspace: VroWorkspace } | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const key = enabled && query.data
    ? `vro-agent:v1:${configId}:${query.data.actorId || "visitor"}` : null;
  useEffect(() => {
    setStorageError(null);
    if (!key || query.data?.canPersist) return;
    try {
      const saved = localStorage.getItem(key);
      setPersonal(saved ? { key, workspace: parseVroWorkspace(JSON.parse(saved), configId!) } : null);
    } catch {
      setStorageError("This device’s saved VRO workspace could not be read. Export or clear that browser record before continuing.");
    }
  }, [key, query.data?.canPersist, configId]);

  const mutation = useMutation({
    mutationFn: async (command: VroCommand): Promise<VroWorkspace> => {
      if (!enabled || !configId || !query.data) throw new Error("Select Allianz to use the VRO Agent.");
      if (query.data.canPersist) {
        const response = await readResponse(await tenantFetch("/api/vro-agent/commands", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-config-id": configId },
          body: JSON.stringify(command),
        }));
        cache.setQueryData(queryKey, response);
        return response.workspace;
      }
      if (!key || storageError) throw new Error(storageError || "The personal workspace is not ready.");
      // Personal exploration is deliberate, never a fallback for a failed team save.
      const write = () => {
        const saved = localStorage.getItem(key);
        const base = saved ? parseVroWorkspace(JSON.parse(saved), configId) : query.data!.workspace;
        const savedPortfolio = localStorage.getItem(`vro-portfolio:v1:${configId}:${query.data!.actorId || "visitor"}`);
        const rule = savedPortfolio ? parseVroPortfolio(JSON.parse(savedPortfolio), configId).skills.find(s => s.skill === "policy-review" && s.active) : undefined;
        const next = applyVroCommand(base, command, "Personal reviewer", undefined, rule);
        localStorage.setItem(key, JSON.stringify(next));
        setPersonal({ key, workspace: next });
        return next;
      };
      return navigator.locks ? navigator.locks.request(key, write) : write();
    },
  });
  const workspace = enabled
    ? (!query.data?.canPersist && personal?.key === key ? personal.workspace : query.data?.workspace)
    : undefined;

  return {
    workspace, enabled,
    isLoading: enabled && query.isLoading,
    isPending: mutation.isPending,
    error: storageError || (mutation.error || query.error)?.message || null,
    storageMode: query.data?.canPersist ? "team" as const : "device" as const,
    refresh: async () => { mutation.reset(); await query.refetch(); },
    saveScenario: (area: VroAreaId, inputs: VroInputs, actions: boolean[], expectedVersion: number) =>
      mutation.mutateAsync({ type: "save_scenario", area, inputs, actions, expectedVersion }),
    createRun: async (area: VroAreaId, risk: "low" | "high", fields: Record<string, string>, profile?: "fleet" | "property") => {
      const id = crypto.randomUUID();
      const next = await mutation.mutateAsync({ type: "create_run", area, risk, fields, id, ...(profile ? { profile } : {}) });
      return next.runs.find(r => r.id === id)!;
    },
    decideRun: async (run: VroRun, action: VroDecisionAction, notes: string, surchargePct?: number) => {
      const next = await mutation.mutateAsync({
        type: "decide", runId: run.id, decisionId: crypto.randomUUID(),
        expectedVersion: run.version, action, notes,
        ...(surchargePct !== undefined ? { surchargePct } : {}),
      });
      return next.runs.find(r => r.id === run.id)!;
    },
  };
}
