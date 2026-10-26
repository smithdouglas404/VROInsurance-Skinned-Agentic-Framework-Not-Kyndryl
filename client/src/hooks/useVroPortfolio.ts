import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { fetchValueStreamsDashboard, valueStreamsDashboardQueryKey } from "@/lib/value-streams-dashboard";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { applyVroPortfolio, parseVroPortfolio, type VroPortfolioState, type VroPortfolioCommand, type VroProjectSummary, type VroPolicySample } from "@shared/vroPortfolio";
import type { BusinessOutcomesResponse } from "@shared/businessOutcomes";
import type { MondayVroTemporalFact } from "@shared/schema";
import { useWebSocketContext } from "@/contexts/WebSocketContext";

export interface VroStreamSummary {
  id: string; name: string; description: string | null; owner: string | null;
  health: string; stats: { projectCount: number; atRiskCount: number; avgPredictability: number | null };
  impactedMetrics: { vro: { id: string; name: string; value: number | null; target: number | null; unit: string }[] };
  projects: { division: { id: string; name: string; status: string }[]; theme: { id: string; name: string; status: string }[] };
}
interface Response {
  state: VroPortfolioState;
  projects: VroProjectSummary[];
  mondayUpdates?: MondayVroTemporalFact[];
  canPersist: boolean;
  canReviewFinance: boolean;
  actorId: string | null;
}
async function json<T>(response: globalThis.Response): Promise<T> {
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}
export function useVroPortfolio() {
  const company = useCompanyConfig();
  const { isConnected, sendMessage } = useWebSocketContext();
  const enabled = company.id === ALLIANZ_VRO_CONFIG_ID;
  const cache = useQueryClient();
  const queryKey = ["vro-portfolio", company.id];
  const headers = { "x-config-id": company.id };
  useEffect(() => {
    if (enabled && isConnected) sendMessage({ type: "subscribe_vro", configId: company.id });
  }, [company.id, enabled, isConnected, sendMessage]);
  const streamsQuery = useQuery({
    queryKey: valueStreamsDashboardQueryKey(company.id),
    enabled,
    staleTime: 30_000,
    refetchInterval: 30_000,
    queryFn: () => fetchValueStreamsDashboard<{ valueStreams: VroStreamSummary[] }>(company.id),
  });
  const query = useQuery({
    queryKey, enabled, staleTime: 15000, refetchInterval: 15000,
    queryFn: async () => {
      const data = await tenantFetch("/api/vro-portfolio", { headers }).then(r => json<Response>(r));
      if (data.state.configId !== company.id) throw new Error("The VRO data belongs to another company.");
      return data;
    },
  });
  const outcomes = useQuery({
    queryKey: ["vro-business-outcomes", company.id], enabled, staleTime: 60000,
    queryFn: async () => {
      const response = await json<BusinessOutcomesResponse>(await tenantFetch("/api/business-outcomes?recorded=false", { headers }));
      if (response.configId !== company.id) throw new Error("Business outcomes belong to another company.");
      return response;
    },
  });
  const [local, setLocal] = useState<{ key: string; state: VroPortfolioState } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const key = `vro-portfolio:v1:${company.id}:${query.data?.actorId || "visitor"}`;
  useEffect(() => {
    setLocalError(null);
    if (!enabled || !query.data || query.data.canPersist || query.data.canReviewFinance) return;
    try {
      const raw = localStorage.getItem(key);
      setLocal(raw ? { key, state: parseVroPortfolio(JSON.parse(raw), company.id) } : null);
    } catch { setLocalError("The saved device workspace could not be read. Its data has not been overwritten."); }
  }, [key, enabled, query.data?.canPersist, query.data?.canReviewFinance]);
  const shared = query.data?.canPersist || query.data?.canReviewFinance;
  const state = !enabled ? undefined : shared ? query.data?.state : local?.key === key ? local.state : query.data?.state;
  const saveLocal = (next: VroPortfolioState) => {
    localStorage.setItem(key, JSON.stringify(next));
    setLocal({ key, state: next });
  };
  const mutation = useMutation({
    mutationFn: async (command: VroPortfolioCommand) => {
      if (!enabled || !state || !query.data) throw new Error("Select the Allianz VRO workspace.");
      const envelope = { id: crypto.randomUUID(), expectedVersion: state.version, command };
      if (query.data.canPersist || (query.data.canReviewFinance && command.type === "review" && command.kind === "finance")) {
        const next = await json<Response>(await tenantFetch("/api/vro-portfolio/commands", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(envelope) }));
        cache.setQueryData(queryKey, (old: any) => ({ ...old, ...next }));
        void cache.invalidateQueries({ queryKey: ["vro-objectives", company.id] });
        void cache.invalidateQueries({ queryKey: ["value-operations", company.id] });
        return next.state;
      }
      if (query.data.canReviewFinance) throw new Error("Finance review does not grant permission to edit planning inputs.");
      const write = () => {
        const raw = localStorage.getItem(key);
        const latest = raw ? parseVroPortfolio(JSON.parse(raw), company.id) : query.data!.state;
        const next = applyVroPortfolio(latest, envelope, "Device visitor");
        saveLocal(next); return next;
      };
      return navigator.locks ? navigator.locks.request(key, write) : write();
    },
  });
  const skillMutation = useMutation({
    mutationFn: async ({ versionId, benefitId, mode, sample }: { versionId: string; benefitId: string; mode: "validate" | "claude"; sample?: VroPolicySample }) => {
      if (!enabled || !state || !query.data) throw new Error("Select the Allianz VRO workspace.");
      const response = await json<{ state: VroPortfolioState }>(await tenantFetch("/api/vro-portfolio/skills/run", {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ id: crypto.randomUUID(), expectedVersion: state.version, versionId, benefitId, mode, sample, ...(!query.data.canPersist ? { state } : {}) }),
      }));
      if (query.data.canPersist) cache.setQueryData(queryKey, (old: any) => ({ ...old, state: response.state }));
      else {
        const latest = localStorage.getItem(key);
        if (latest && parseVroPortfolio(JSON.parse(latest), company.id).version !== state.version)
          throw new Error("The device workspace changed during this run. Refresh before saving another result.");
        saveLocal(response.state);
      }
      return response.state;
    },
  });
  const askMutation = useMutation({
    mutationFn: async ({ question, benefitId, projectIds }: { question: string; benefitId?: string; projectIds?: string[] }) => {
      if (!enabled || !state) throw new Error("Select Allianz first.");
      return json<{ answer: string; references: { label: string; href: string }[] }>(await tenantFetch("/api/vro-portfolio/ask", {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ question, benefitId, projectIds, ...(!shared ? { state } : {}) }),
      }));
    },
  });
  return {
    enabled, state, projects: query.data?.projects || [], streams: streamsQuery.data?.valueStreams || [],
    mondayUpdates: query.data?.mondayUpdates || [],
    storageMode: shared ? "team" as const : "device" as const,
    canPersist: !!query.data?.canPersist, canReviewFinance: !!query.data?.canReviewFinance,
    isLoading: query.isLoading || streamsQuery.isLoading || outcomes.isLoading, isPending: mutation.isPending || skillMutation.isPending || askMutation.isPending,
    error: localError || (mutation.error || skillMutation.error || askMutation.error || query.error || streamsQuery.error || outcomes.error)?.message || null,
    outcomes: enabled ? outcomes.data?.cards || [] : [],
    command: mutation.mutateAsync,
    runSkill: (versionId: string, benefitId: string, mode: "validate" | "claude", sample?: VroPolicySample) => skillMutation.mutateAsync({ versionId, benefitId, mode, sample }),
    ask: (question: string, benefitId?: string, projectIds?: string[]) => askMutation.mutateAsync({ question, benefitId, projectIds }),
    answer: askMutation.data,
    refresh: async () => {
      mutation.reset(); skillMutation.reset(); askMutation.reset();
      await Promise.all([query.refetch(), streamsQuery.refetch(), outcomes.refetch()]);
    },
  };
}
