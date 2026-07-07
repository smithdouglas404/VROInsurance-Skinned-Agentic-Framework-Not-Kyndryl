import { ClipboardList } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { agentColors } from '@/lib/designTokens';
import { DashboardSurface } from '@/components/agent-first/DashboardShell';
import { InterventionDecisionCard } from '@/components/InterventionDecisionCard';
import { usePendingInterventions } from '@/hooks/usePendingInterventions';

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
  const { interventions, total, pendingId, approve, dismiss, isDefault } = usePendingInterventions(agent, limit);

  // Only show tool-call interventions for white-label tenants, not the default demo.
  if (isDefault) {
    return null;
  }

  return (
    <DashboardSurface compact testId={`pending-interventions-${agent.toLowerCase()}`}>
      <div className="flex items-center gap-2 mb-3">
        <ClipboardList className="h-4 w-4" style={{ color: agentColors.accent }} />
        <span className="text-sm font-semibold text-gray-900">{title ?? `${agent} recommended actions`}</span>
        <Badge variant="outline" className="ml-auto text-[10px] border-0 bg-amber-100 text-amber-700">
          {total} awaiting approval
        </Badge>
      </div>
      <div className="space-y-3">
        {interventions.length === 0 && (
          <div className="text-xs text-gray-500 text-center py-4 border border-dashed rounded-md">
            No actions awaiting your approval. {agent} will surface recommendations here when action is needed.
          </div>
        )}
        {interventions.map((iv) => (
          <InterventionDecisionCard
            key={iv.id}
            iv={iv}
            agent={agent}
            pendingId={pendingId}
            onApprove={approve}
            onDismiss={dismiss}
            onNavigateToProject={onNavigateToProject}
          />
        ))}
      </div>
    </DashboardSurface>
  );
}

export default PendingInterventionsSidecar;
