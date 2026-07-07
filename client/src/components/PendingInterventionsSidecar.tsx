import { useCallback, useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { agentColors } from '@/lib/designTokens';
import { DashboardSurface } from '@/components/agent-first/DashboardShell';
import { ToolCallIntervention, type ToolCallStatus } from '@/components/agent-first/ToolCallIntervention';
import { actionIdsForRow } from '@/lib/aiopsActionIds';
import { useCompanyConfig } from '@/lib/company-config-context';

interface RawIntervention {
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
  // HITL/HOOTL Phase 1 — surface routing metadata so the tool-call card can
  // render the autonomy badge for the user.
  isAutonomous?: string | boolean;
  selfApproved?: string | boolean;
  triggerSource?: string;
  approvedBy?: string;
  dismissedBy?: string;
}

interface PendingInterventionsSidecarProps {
  /** Agent name as expected by `/api/interventions?agent=` (e.g. "FinOps"). */
  agent: string;
  /** Optional click handler to drill into a project from a tool-call card. */
  onNavigateToProject?: (projectId: string) => void;
  /** Override the sidecar headline. Defaults to `${agent} recommended actions`. */
  title?: string;
  /** Max interventions to show. Default 5. */
  limit?: number;
}

export function PendingInterventionsSidecar({
  agent,
  onNavigateToProject,
  title,
  limit = 5,
}: PendingInterventionsSidecarProps) {
  const [interventions, setInterventions] = useState<RawIntervention[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const { toast } = useToast();
  const companyConfig = useCompanyConfig();

  const fetchInterventions = useCallback(async () => {
    // Skip fetch for default demo tenant
    if (companyConfig.isDefault) return;
    try {
      const r = await fetch(`/api/interventions?status=pending&agent=${encodeURIComponent(agent)}`);
      if (!r.ok) return;
      const data = await r.json();
      setInterventions((data.interventions ?? []).slice(0, limit));
    } catch (e) {
      console.warn('[PendingInterventionsSidecar] failed to fetch', e);
    }
  }, [agent, limit, companyConfig.isDefault]);

  useEffect(() => {
    fetchInterventions();
    const t = setInterval(fetchInterventions, 20000);
    return () => clearInterval(t);
  }, [fetchInterventions]);

  const handleApprove = useCallback(
    async (id: string) => {
      setPendingId(id);
      try {
        const r = await fetch('/api/interventions/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ interventionId: id }),
        });
        if (!r.ok) throw new Error(await r.text());
        toast({ title: 'Intervention approved', description: 'Agent cascade initiated.' });
        fetchInterventions();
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
    [fetchInterventions, toast],
  );

  const handleDismiss = useCallback(
    async (id: string) => {
      setPendingId(id);
      try {
        const r = await fetch('/api/interventions/dismiss', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ interventionId: id }),
        });
        if (!r.ok) throw new Error(await r.text());
        toast({ title: 'Intervention dismissed' });
        fetchInterventions();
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
    [fetchInterventions, toast],
  );

  // Only show tool-call interventions for white-label tenants, not default demo
  if (companyConfig.isDefault) {
    return null;
  }

  return (
    <DashboardSurface compact testId={`pending-interventions-${agent.toLowerCase()}`}>
      <div className="flex items-center gap-2 mb-3">
        <ClipboardList className="h-4 w-4" style={{ color: agentColors.accent }} />
        <span className="text-sm font-semibold text-gray-900">{title ?? `${agent} recommended actions`}</span>
        <Badge variant="outline" className="ml-auto text-[10px] border-0 bg-amber-100 text-amber-700">
          {interventions.length} awaiting approval
        </Badge>
      </div>
      <div className="space-y-3">
        {interventions.length === 0 && (
          <div className="text-xs text-gray-500 text-center py-4 border border-dashed rounded-md">
            No actions awaiting your approval. {agent} will surface recommendations here when action is needed.
          </div>
        )}
        {interventions.map((iv) => {
          const status: ToolCallStatus =
            iv.status === 'pending' ? (pendingId === iv.id ? 'executing' : 'pending') : (iv.status as ToolCallStatus);
          const sev = (iv.severity ?? 'medium') as 'critical' | 'high' | 'medium' | 'low';
          const confNum = iv.confidence ? parseFloat(iv.confidence) : NaN;
          const hasConf = Number.isFinite(confNum);
          return (
            <ToolCallIntervention
              key={iv.id}
              variant="decision"
              detailsLabel="Why this?"
              toolName="proposeIntervention"
              headline={iv.title}
              description={iv.description}
              suggestedAction={iv.suggestedAction}
              impact={iv.impact}
              input={{
                Signal: iv.type ? iv.type.charAt(0).toUpperCase() + iv.type.slice(1) : undefined,
                Confidence: hasConf ? `${Math.round(confNum * 100)}%` : undefined,
                'Detected by': iv.agentSource,
              }}
              status={status}
              severity={sev}
              confidence={hasConf ? confNum : undefined}
              projectName={iv.projectName}
              onProjectClick={
                iv.projectId && onNavigateToProject ? () => onNavigateToProject(iv.projectId!) : undefined
              }
              agentSource={iv.agentSource ?? undefined}
              autonomy={{
                status: iv.status,
                isAutonomous: iv.isAutonomous,
                selfApproved: iv.selfApproved,
                triggerSource: iv.triggerSource,
                confidence: iv.confidence,
                severity: iv.severity,
                approvedBy: iv.approvedBy,
                dismissedBy: iv.dismissedBy,
                agentSource: iv.agentSource,
              }}
              onApprove={() => handleApprove(iv.id)}
              onDismiss={() => handleDismiss(iv.id)}
              testId={`tool-intervention-${iv.id}`}
              actionId={iv.id}
              actionIds={actionIdsForRow({
                agent,
                projectId: iv.projectId,
                configId: companyConfig.id,
              })}
            />
          );
        })}
      </div>
    </DashboardSurface>
  );
}

export default PendingInterventionsSidecar;
