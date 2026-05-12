// Task #20 — Pre-deployment health gate, embedded on ProjectDetailPage.
//
// Calls /api/observability/simulate-deploy which runs the joint
// observability+finops+governance evaluator and persists a 4-turn dialogue
// on `gate:<id>`. Renders the decision, signals, the dialogue, and an
// "Override" action that captures a human approval to the audit trail.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { ShieldCheck, ShieldAlert, ShieldX, Loader2, CheckCircle2, AlertTriangle, XCircle, MessageSquare } from "lucide-react";
import { useState } from "react";

interface DeployGate {
  id: string;
  decision: 'proceed' | 'hold' | 'block';
  riskScore: number;
  signals: Array<{ name: string; status: 'pass' | 'warn' | 'fail'; detail: string; weight: number }>;
  rationale: string | null;
  changeRef: string | null;
  createdAt: string;
}

interface AgentMessage {
  id: string;
  fromAgent: string;
  intent: string;
  content: string;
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
const AGENT_DOT: Record<string, string> = {
  observability: 'bg-cyan-500',
  finops: 'bg-blue-500',
  governance: 'bg-purple-500',
};

export function PreDeployGateCard({ projectId, projectName }: { projectId: string; projectName?: string }) {
  const qc = useQueryClient();
  const [changeRef, setChangeRef] = useState<string>(`PR-${Math.floor(Math.random() * 9000 + 1000)}`);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  const { data, isLoading } = useQuery<{ gate: DeployGate | null }>({
    queryKey: ["/api/observability/deploy-gates/project", projectId, "latest"],
    queryFn: async () => {
      const r = await fetch(`/api/observability/deploy-gates/project/${projectId}/latest`);
      if (!r.ok) return { gate: null };
      return r.json();
    },
  });

  const gate = data?.gate;

  const { data: dialogue } = useQuery<{ messages: AgentMessage[] }>({
    queryKey: ["/api/agent-messages", "gate", gate?.id],
    enabled: !!gate?.id,
    queryFn: async () => {
      const r = await fetch(`/api/agent-messages?gateId=${gate!.id}`);
      if (!r.ok) return { messages: [] };
      return r.json();
    },
    refetchInterval: 4000,
  });

  const evaluate = useMutation({
    mutationFn: async () => {
      const ref = `PR-${Math.floor(Math.random() * 9000 + 1000)}`;
      setChangeRef(ref);
      const r = await fetch("/api/observability/simulate-deploy", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId, changeRef: ref }),
      });
      if (!r.ok) throw new Error("Failed to evaluate gate");
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/observability/deploy-gates/project", projectId, "latest"] });
    },
  });

  const override = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/observability/deploy-gates/${gate!.id}/override`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: overrideReason, decision: 'proceed' }),
      });
      if (!r.ok) throw new Error("Failed to record override");
      return r.json();
    },
    onSuccess: () => {
      setOverrideOpen(false);
      setOverrideReason("");
      qc.invalidateQueries({ queryKey: ["/api/agent-messages", "gate", gate?.id] });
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
        {gate && dialogue?.messages && dialogue.messages.length > 0 && (
          <div className="rounded-md border bg-slate-50 p-3 space-y-2" data-testid="gate-dialogue">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-slate-500 font-semibold">
              <MessageSquare className="h-3.5 w-3.5" /> Joint dialogue
            </div>
            {dialogue.messages.map(m => (
              <div key={m.id} className="flex items-start gap-2 text-[12px]" data-testid={`gate-turn-${m.fromAgent}`}>
                <span className={`inline-block w-2 h-2 rounded-full mt-1.5 ${AGENT_DOT[m.fromAgent] || 'bg-slate-400'}`} />
                <div>
                  <div className="font-medium text-slate-700 capitalize">{m.fromAgent} <span className="text-slate-400 font-normal">· {m.intent}</span></div>
                  <div className="text-slate-700 leading-relaxed">
                    {m.content.split(/(\*\*[^*]+\*\*)/g).map((seg, i) =>
                      /^\*\*[^*]+\*\*$/.test(seg)
                        ? <strong key={i}>{seg.slice(2, -2)}</strong>
                        : <span key={i}>{seg}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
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
