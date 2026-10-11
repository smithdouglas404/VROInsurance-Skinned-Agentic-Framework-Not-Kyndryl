import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Bot, Shield, User, Zap, CheckCircle2, XCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export type AutonomyMode = "off" | "hitl" | "hootl" | "auto";

export interface AutonomyBadgeInput {
  status?: string | null;
  isAutonomous?: string | boolean | null;
  selfApproved?: string | boolean | null;
  triggerSource?: string | null;
  confidence?: string | number | null;
  severity?: string | null;
  approvedBy?: string | null;
  dismissedBy?: string | null;
  agentSource?: string | null;
}

export type AutonomyRouting =
  | "modeled-planning"
  | "agent-self-approved"
  | "agent-to-agent"
  | "agent-executing"
  | "autonomous-pending-human"
  | "human-executing"
  | "human-approved"
  | "human-dismissed"
  | "human-pending";

export function classifyIntervention(i: AutonomyBadgeInput): AutonomyRouting {
  const isAutonomous = i.isAutonomous === true || i.isAutonomous === "true";
  const isSelfApproved = i.selfApproved === true || i.selfApproved === "true";
  if (i.status === "modeled") return "modeled-planning";
  if (isSelfApproved) return "agent-self-approved";
  if (i.status === "dismissed") return "human-dismissed";
  if (i.status === "approved") return "human-approved";
  if (i.status === "executing" && i.approvedBy) return "human-executing";
  if (i.status === "executing" && isAutonomous) return "agent-executing";
  if (i.triggerSource === "modeled_planning") return "modeled-planning";
  if (isAutonomous && i.triggerSource === "agent_escalation") return "agent-to-agent";
  if (isAutonomous) return "autonomous-pending-human";
  return "human-pending";
}

function confidencePct(confidence: AutonomyBadgeInput["confidence"]): number | null {
  if (confidence === null || confidence === undefined || confidence === "") return null;
  const n = typeof confidence === "string" ? parseFloat(confidence) : confidence;
  if (isNaN(n)) return null;
  return n <= 1 ? Math.round(n * 100) : Math.round(n);
}

/**
 * Tooltip text explaining *why* this intervention took the routing path it did.
 * This is the read-only "policy explainer" for HITL/HOOTL Phase 1 — it surfaces
 * the rules baked into reactiveMetricMonitor / agent simulation without
 * changing any decision logic.
 */
export function explainRouting(
  i: AutonomyBadgeInput,
  routing: AutonomyRouting,
  mode?: AutonomyMode,
): string {
  const conf = confidencePct(i.confidence);
  const sev = (i.severity ?? "").toString().toLowerCase();
  const agent = i.agentSource ?? "Agent";
  const modeLabel = mode ? ` (tenant autonomy: ${mode.toUpperCase()})` : "";

  switch (routing) {
    case "modeled-planning":
      return "Modeled planning prompt only. No observed breach, owner approval, or completed action is asserted.";
    case "agent-self-approved":
      return (
        `${agent} self-approved this action${modeLabel}. Rule: ` +
        `severity ≤ medium AND confidence ≥ 90%. ` +
        (i.approvedBy ? `Executed by ${i.approvedBy}.` : "Executed without human review.")
      );
    case "agent-to-agent":
      return (
        `Escalated agent → agent${modeLabel}. The originating agent did not have ` +
        `authority to act, so it handed the decision to ${agent} for routing or execution.`
      );
    case "agent-executing":
      return `Executing by ${agent}${modeLabel}. Completion is not asserted.`;
    case "autonomous-pending-human":
      return (
        `Detected by ${agent} autonomously${modeLabel}. ` +
        `Severity is "${sev || "unspecified"}"` +
        (conf !== null ? ` and confidence is ${conf}%` : "") +
        ` — does not meet the self-approval rule (severity ≤ medium AND confidence ≥ 90%), so this is held for human approval.`
      );
    case "human-approved":
      return `Approved by ${i.approvedBy ?? "a human reviewer"}${modeLabel}. The action was executed after explicit approval.`;
    case "human-executing":
      return `Approved by ${i.approvedBy}${modeLabel}. The action is executing; completion is not asserted.`;
    case "human-dismissed":
      return `Dismissed by ${i.dismissedBy ?? "a human reviewer"}${modeLabel}. The agent's recommendation was rejected; no action was taken.`;
    case "human-pending":
    default:
      return (
        `Surfaced by ${agent} for human decision${modeLabel}. ` +
        `Either the trigger was manual or the agent did not have authority to self-approve.`
      );
  }
}

interface AutonomyBadgeProps {
  intervention: AutonomyBadgeInput;
  /** Active tenant autonomy mode — included in the tooltip explainer. */
  mode?: AutonomyMode;
  /** Compact size suitable for sidecars/cards. */
  size?: "sm" | "md";
  className?: string;
  testId?: string;
}

const ROUTING_STYLES: Record<
  AutonomyRouting,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }>; pulse?: boolean }
> = {
  "modeled-planning": {
    label: "Modeled planning prompt",
    className: "bg-slate-100 text-slate-700 border-slate-300",
    icon: Sparkles,
  },
  "agent-self-approved": {
    label: "Auto-executed · agent",
    className: "bg-green-100 text-green-800 border-green-300",
    icon: Bot,
  },
  "agent-to-agent": {
    label: "Auto-executed · agent → agent",
    className: "bg-green-100 text-green-800 border-green-300",
    icon: Zap,
  },
  "agent-executing": {
    label: "Executing · agent",
    className: "bg-blue-100 text-blue-800 border-blue-300",
    icon: Bot,
  },
  "human-executing": {
    label: "Executing · human-approved",
    className: "bg-blue-100 text-blue-800 border-blue-300",
    icon: User,
  },
  "autonomous-pending-human": {
    label: "Awaiting approval · agent-detected",
    className: "bg-amber-100 text-amber-800 border-amber-300",
    icon: Bot,
  },
  "human-approved": {
    label: "Auto-executed · human-approved",
    className: "bg-green-100 text-green-800 border-green-300",
    icon: CheckCircle2,
  },
  "human-dismissed": {
    label: "Dismissed",
    className: "bg-gray-100 text-gray-700 border-gray-300",
    icon: XCircle,
  },
  "human-pending": {
    label: "Awaiting approval",
    className: "bg-amber-100 text-amber-800 border-amber-300",
    icon: User,
  },
};

/**
 * `<AutonomyBadge>` — the canonical visual indicator of *who decided* an
 * intervention (an agent, agent-to-agent escalation, or a human) and *why*
 * it took that routing path. Hover/focus reveals the policy explainer.
 *
 * Read-only by design: this surfaces existing routing decisions baked into
 * reactiveMetricMonitor.ts / agent-cascade logic — it does not change them.
 */
export function AutonomyBadge({ intervention, mode, size = "sm", className, testId }: AutonomyBadgeProps) {
  const routing = classifyIntervention(intervention);
  const style = ROUTING_STYLES[routing];
  const Icon = style.icon;
  const explanation = explainRouting(intervention, routing, mode);
  const conf = confidencePct(intervention.confidence);

  const sizeClass = size === "sm" ? "text-[10px] px-1.5 py-0.5" : "text-xs px-2 py-0.5";

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={cn("inline-flex items-center gap-1.5 flex-wrap", className)}
            data-testid={testId ?? `autonomy-badge-${routing}`}
            data-routing={routing}
          >
            <Badge
              className={cn(
                style.className,
                sizeClass,
                "inline-flex items-center gap-1 cursor-help",
                style.pulse && "animate-pulse",
              )}
            >
              <Icon className="h-3 w-3" />
              {style.label}
            </Badge>
            {conf !== null && (
              <Badge
                variant="outline"
                className={cn(sizeClass, "inline-flex items-center gap-1 border-indigo-200 text-indigo-700 bg-indigo-50")}
              >
                <Sparkles className="h-2.5 w-2.5" />
                {conf}%
              </Badge>
            )}
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs text-xs leading-snug">
          <div className="flex items-center gap-1.5 mb-1 font-semibold">
            <Shield className="h-3 w-3" />
            Routing: {style.label}
          </div>
          <p className="text-[11px] text-gray-100">{explanation}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export default AutonomyBadge;
