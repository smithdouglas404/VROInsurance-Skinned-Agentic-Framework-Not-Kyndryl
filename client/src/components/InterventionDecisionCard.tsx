import { ToolCallIntervention, type ToolCallStatus } from '@/components/agent-first/ToolCallIntervention';
import { actionIdsForRow } from '@/lib/aiopsActionIds';
import { useCompanyConfig } from '@/lib/company-config-context';
import type { RawIntervention } from '@/hooks/usePendingInterventions';
import { useCapabilities } from '@/hooks/use-capabilities';

interface InterventionDecisionCardProps {
  iv: RawIntervention;
  agent: string;
  /** Id currently mid-flight (approve/dismiss) so we can show an executing state. */
  pendingId: string | null;
  onApprove: (id: string) => void;
  onDismiss: (id: string) => void;
  onNavigateToProject?: (projectId: string) => void;
}

/**
 * A single Human-in-the-Loop decision card. Shared by the persistent
 * `PendingInterventionsSidecar` and the per-tab `HitlAccordion` so the mapping
 * from a raw intervention to a `ToolCallIntervention` lives in one place.
 */
export function InterventionDecisionCard({
  iv,
  agent,
  pendingId,
  onApprove,
  onDismiss,
  onNavigateToProject,
}: InterventionDecisionCardProps) {
  const companyConfig = useCompanyConfig();
  const { canEdit } = useCapabilities();
  const status: ToolCallStatus =
    iv.status === 'pending' ? (pendingId === iv.id ? 'executing' : 'pending') : (iv.status as ToolCallStatus);
  const sev = (iv.severity ?? 'medium') as 'critical' | 'high' | 'medium' | 'low';
  const confNum = iv.confidence ? parseFloat(iv.confidence) : NaN;
  const hasConf = Number.isFinite(confNum);

  return (
    <ToolCallIntervention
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
      onProjectClick={iv.projectId && onNavigateToProject ? () => onNavigateToProject(iv.projectId!) : undefined}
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
      onApprove={canEdit ? () => onApprove(iv.id) : undefined}
      onDismiss={canEdit ? () => onDismiss(iv.id) : undefined}
      testId={`tool-intervention-${iv.id}`}
      actionId={iv.id}
      actionIds={actionIdsForRow({
        agent,
        projectId: iv.projectId,
        configId: companyConfig.id,
      })}
    />
  );
}

export default InterventionDecisionCard;
