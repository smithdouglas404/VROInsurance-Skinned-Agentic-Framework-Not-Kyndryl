import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { ShieldCheck, ShieldAlert, ShieldX, Loader2, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { useState } from "react";
import { AgentDialoguePanel } from "@/components/AgentDialoguePanel";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";

interface DeployGate {
  id: string;
  decision: 'proceed' | 'hold' | 'block';
  riskScore: number;
  signals: Array<{ name: string; status: 'pass' | 'warn' | 'fail'; detail: string; weight: number }>;
  rationale: string | null;
  changeRef: string | null;
  createdAt: string;
}

const DECISION_META = {
  proceed: { label: "Proceed", color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200", Icon: ShieldCheck },
  hold:    { label: "Hold for review", color: "text-amber-700",  bg: "bg-amber-50",  border: "border-amber-200",  Icon: ShieldAlert },
  block:   { label: "Block",   color: "text-rose-700",   bg: "bg-rose-50",   border: "border-rose-200",   Icon: ShieldX },
};
const SIGNAL_ICON = {
  pass: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
  warn: <AlertTriangle className="h-4 w-4 text-amber-600" />,
  fail: <XCircle className="h-4 w-4 text-rose-600" />,
};
export function PreDeployGateCard({
  projectId,
  projectName,
  configId,
  configResolved = true,
}: {
  projectId: string;
  projectName?: string;
  configId?: string;
  configResolved?: boolean;
}) {
  const qc = useQueryClient();
  const companyConfig = useCompanyConfig();
  const companyConfigResolved = useCompanyConfigResolved();
  const effectiveConfigId = configId || companyConfig.id;
  const effectiveConfigResolved = configId ? configResolved : companyConfigResolved;
  const [changeRef, setChangeRef] = useState<string>(`PR-${Math.floor(Math.random() * 9000 + 1000)}`);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  const { data, isLoading } = useQuery<{ gate: DeployGate | null }>({
    queryKey: ["/api/observability/deploy-gates/project", effectiveConfigId, projectId, "latest"],
    enabled: effectiveConfigResolved && !!effectiveConfigId,
    queryFn: async () => {
      const r = await tenantFetch(`/api/observability/deploy-gates/project/${projectId}/latest`, {
        headers: { "x-config-id": effectiveConfigId },
      });
      if (!r.ok) return { gate: null };
      return r.json();
    },
  });

  const gate = data?.gate;

  const evaluate = useMutation({
    mutationFn: async () => {
      const ref = `PR-${Math.floor(Math.random() * 9000 + 1000)}`;
      setChangeRef(ref);
      const r = await tenantFetch("/api/observability/simulate-deploy", {
        method: "POST", headers: { "content-type": "application/json", "x-config-id": effectiveConfigId },
        body: JSON.stringify({ projectId, changeRef: ref }),
      });
      if (!r.ok) throw new Error("Failed to evaluate gate");
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/observability/deploy-gates/project", effectiveConfigId, projectId, "latest"] });
    },
  });

  const override = useMutation({
    mutationFn: async () => {
      const r = await tenantFetch(`/api/observability/deploy-gates/${gate!.id}/override`, {
        method: "POST", headers: { "content-type": "application/json", "x-config-id": effectiveConfigId },
        body: JSON.stringify({ reason: overrideReason, decision: 'proceed' }),
      });
      if (!r.ok) throw new Error("Failed to record override");
      return r.json();
    },
    onSuccess: () => {
      setOverrideOpen(false);
      setOverrideReason("");
      qc.invalidateQueries({ queryKey: ["/api/observability/agent-messages", effectiveConfigId, `gate:${gate?.id}`] });
    },
  });

  const meta = gate ? DECISION_META[gate.decision] : null;
  const Icon = meta?.Icon;

  return (
    <Card data-testid="card-pre-deploy-gate">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-5 w-5 text-cyan-600" />
          Pre-deployment Health Gate
          <Badge variant="outline" className="text-[10px] ml-2">Observability + FinOps + Governance</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!gate && !isLoading && (
          <p className="text-sm text-slate-500 italic">
            No deployment evaluated yet. Run the joint gate on a hypothetical change for {projectName || "this project"}.
          </p>
        )}
        {gate && meta && Icon && (
          <div className={`rounded-lg border ${meta.border} ${meta.bg} p-3`} data-testid="gate-decision">
            <div className="flex items-center gap-2">
              <Icon className={`h-5 w-5 ${meta.color}`} />
              <span className={`text-base font-semibold ${meta.color}`}>{meta.label}</span>
              <Badge variant="outline" className="ml-auto" data-testid="gate-risk-score">
                Risk score: {gate.riskScore}/100
              </Badge>
            </div>
            <Progress value={gate.riskScore} className="mt-2 h-1.5" />
            {gate.rationale && (
              <p className="mt-2 text-sm text-slate-700 leading-relaxed">{gate.rationale}</p>
            )}
          </div>
        )}
        {gate && (
          <ul className="space-y-1.5" data-testid="gate-signals">
            {gate.signals.map((s) => (
              <li key={s.name} className="flex items-start gap-2 text-sm">
                {SIGNAL_ICON[s.status]}
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-700">{s.name}</span>
                    <span className="text-xs text-slate-400">weight {Math.round(s.weight * 100)}%</span>
                  </div>
                  <div className="text-slate-600 text-xs">{s.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {gate && (
          <div className="rounded-md border bg-slate-50 max-h-72" data-testid="gate-dialogue">
            <AgentDialoguePanel
              channel={`gate:${gate.id}`}
              emptyHint="No joint dialogue captured for this gate yet."
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-slate-400">
            {gate ? `Last evaluated ${gate.changeRef ? gate.changeRef + " · " : ""}${new Date(gate.createdAt).toLocaleString()}` : changeRef}
          </span>
          <div className="flex gap-2">
            {gate && (gate.decision === 'hold' || gate.decision === 'block') && (
              <Button variant="outline" size="sm" onClick={() => setOverrideOpen(o => !o)} data-testid="button-override-gate">
                Override
              </Button>
            )}
            <Button onClick={() => evaluate.mutate()} disabled={evaluate.isPending} size="sm" data-testid="button-run-gate">
              {evaluate.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5 mr-1" />}
              {gate ? "Re-evaluate" : "Run gate"}
            </Button>
          </div>
        </div>
        {overrideOpen && gate && (
          <div className="rounded-md border bg-amber-50 border-amber-200 p-3 space-y-2" data-testid="override-form">
            <div className="text-xs font-semibold text-amber-900">Capture override to audit trail</div>
            <Textarea rows={2} value={overrideReason} onChange={e => setOverrideReason(e.target.value)} placeholder="Reason for proceeding despite hold/block (required for SOX trail)" data-testid="input-override-reason" />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setOverrideOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={() => override.mutate()} disabled={override.isPending || !overrideReason.trim()} data-testid="button-confirm-override">
                {override.isPending ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : null}
                Capture override → proceed
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
