import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { useCompanyConfig } from '@/lib/company-config-context';
import { useCapabilities } from '@/hooks/use-capabilities';
import { tenantFetch } from '@/lib/queryClient';

export interface RawIntervention {
  id: string;
  type: string;
  severity?: string;
  title: string;
  description: string;
  projectId?: string;
  projectName?: string;
  confidence?: string;
  suggestedAction?: string;
  impact?: string;
  status: string;
  agentSource?: string;
  createdAt?: string;
  // HITL/HOOTL Phase 1 — routing metadata so the tool-call card can render the
  // autonomy badge for the user.
  isAutonomous?: string | boolean;
  selfApproved?: string | boolean;
  triggerSource?: string;
  approvedBy?: string;
  dismissedBy?: string;
}

/**
 * Shared data + approve/dismiss logic for an agent's pending interventions.
 *
 * Both `PendingInterventionsSidecar` (the persistent right-rail) and
 * `HitlAccordion` (the per-tab Human-in-the-Loop accordion) consume this hook.
 * It is backed by a single TanStack Query cache keyed by agent, so every HITL
 * surface on a page reads the SAME queue: one poll (deduped), and an
 * approve/dismiss in one surface invalidates the shared cache so both update
 * together. `total` is the full pending count (identical across surfaces);
 * `interventions` is sliced to `limit` for display.
 */
export function usePendingInterventions(agent: string, limit = 5) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { toast } = useToast();
  const companyConfig = useCompanyConfig();
  const capabilities = useCapabilities();
  const isDefault = companyConfig.isDefault;
  const queryClient = useQueryClient();

  const { data, refetch } = useQuery<RawIntervention[]>({
    queryKey: ['pending-interventions', companyConfig.id, agent],
    queryFn: async () => {
      const r = await tenantFetch(`/api/interventions?status=pending&agent=${encodeURIComponent(agent)}`, {
        headers: { 'x-config-id': companyConfig.id },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json();
      return (body.interventions ?? []) as RawIntervention[];
    },
    // Skip entirely for the default demo tenant.
    enabled: !isDefault,
    refetchInterval: 20000,
    staleTime: 10000,
  });

  const all = data ?? [];
  const interventions = all.slice(0, limit);
  const total = all.length;

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ['pending-interventions', companyConfig.id, agent] }),
    [queryClient, companyConfig.id, agent],
  );

  const approve = useCallback(
    async (id: string) => {
      if (!capabilities.canEdit) return;
      setPendingId(id);
      try {
        const r = await tenantFetch('/api/interventions/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-config-id': companyConfig.id },
          body: JSON.stringify({ interventionId: id }),
        });
        if (!r.ok) throw new Error(await r.text());
        toast({ title: 'Intervention approved', description: 'Agent cascade initiated.' });
        await invalidate();
      } catch (e: unknown) {
        toast({
          title: 'Approval failed',
          description: e instanceof Error ? e.message : String(e),
          variant: 'destructive',
        });
      } finally {
        setPendingId(null);
      }
    },
    [capabilities.canEdit, companyConfig.id, invalidate, toast],
  );

  const dismiss = useCallback(
    async (id: string) => {
      if (!capabilities.canEdit) return;
      setPendingId(id);
      try {
        const r = await tenantFetch('/api/interventions/dismiss', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-config-id': companyConfig.id },
          body: JSON.stringify({ interventionId: id }),
        });
        if (!r.ok) throw new Error(await r.text());
        toast({ title: 'Intervention dismissed' });
        await invalidate();
      } catch (e: unknown) {
        toast({
          title: 'Dismiss failed',
          description: e instanceof Error ? e.message : String(e),
          variant: 'destructive',
        });
      } finally {
        setPendingId(null);
      }
    },
    [capabilities.canEdit, companyConfig.id, invalidate, toast],
  );

  return { interventions, total, pendingId, approve, dismiss, isDefault, canEdit: capabilities.canEdit, refetch };
}
