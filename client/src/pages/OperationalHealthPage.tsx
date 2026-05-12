// Task #20 — Observability / AIOps demo page.
//
// Single-page command surface for an infrastructure leader:
//   - Service topology with status indicators (BlastRadiusGraph)
//   - Click any node → blast-radius readout (services, users, $/hr)
//   - "Declare incident" → opens IncidentComposer drawer that runs the
//     war-room simulator (creates Incident + scripted agent dialogue)
//   - Open incidents list with live agent dialogue panel

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Activity, AlertTriangle, Zap, Users, DollarSign, Loader2, ServerCrash, CheckCircle2, RefreshCw } from "lucide-react";
import { BlastRadiusGraph } from "@/components/BlastRadiusGraph";
import { AgentDialoguePanel } from "@/components/AgentDialoguePanel";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { toast } from "sonner";
import type { Service, ServiceDependency, Incident } from "@shared/schema";
import type { BlastRadius } from "../../../server/observabilityAgent";

const SEV_BADGE: Record<string, string> = {
  sev1: "bg-rose-100 text-rose-700 border-rose-200",
  sev2: "bg-amber-100 text-amber-700 border-amber-200",
  sev3: "bg-slate-100 text-slate-700 border-slate-200",
};

function fmtMoney(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}k`;
  return `$${n}`;
}
function fmtUsers(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

export default function OperationalHealthPage() {
  const qc = useQueryClient();
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [openIncidentId, setOpenIncidentId] = useState<string | null>(null);

  const { data: topology, isLoading } = useQuery<{ services: Service[]; dependencies: ServiceDependency[] }>({
    queryKey: ["/api/observability/services"],
    queryFn: async () => {
      const r = await fetch("/api/observability/services");
      if (!r.ok) return { services: [], dependencies: [] };
      return r.json();
    },
  });

  const services = topology?.services ?? [];
  const dependencies = topology?.dependencies ?? [];
  const selectedService = services.find(s => s.id === selectedServiceId) || null;

  const { data: blastData } = useQuery<BlastRadius>({
    queryKey: ["/api/observability/blast-radius", selectedServiceId],
    enabled: !!selectedServiceId,
    queryFn: async () => {
      const r = await fetch(`/api/observability/blast-radius/${selectedServiceId}`);
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: incidentsData } = useQuery<{ incidents: Incident[] }>({
    queryKey: ["/api/observability/incidents"],
    queryFn: async () => {
      const r = await fetch("/api/observability/incidents");
      if (!r.ok) return { incidents: [] };
      return r.json();
    },
    refetchInterval: 8000,
  });
  const incidents = incidentsData?.incidents ?? [];
  const openIncidents = incidents.filter(i => i.status !== 'resolved');

  const seedMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/observability/seed", { method: "POST" });
      if (!r.ok) throw new Error("Seed failed");
      return r.json();
    },
    onSuccess: (d: any) => {
      toast.success(d?.inserted ? `Seeded ${d.inserted} services.` : "Topology already exists.");
      qc.invalidateQueries({ queryKey: ["/api/observability/services"] });
    },
  });

  const tierCounts = services.reduce<Record<string, number>>((acc, s) => {
    acc[s.tier] = (acc[s.tier] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-slate-50">
      <RouteBreadcrumb />
      <div className="max-w-[1400px] mx-auto px-4 py-6 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2" data-testid="text-page-title">
              <Activity className="h-6 w-6 text-cyan-600" />
              Operational Health
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Service topology, blast-radius simulation, and the AIOps war room. Demo data, deterministic per service.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setComposerOpen(true)} disabled={services.length === 0} data-testid="button-declare-incident">
              <ServerCrash className="h-4 w-4 mr-1.5" /> Declare incident
            </Button>
            {services.length === 0 && (
              <Button size="sm" onClick={() => seedMutation.mutate()} disabled={seedMutation.isPending} data-testid="button-seed">
                {seedMutation.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1.5" />}
                Seed demo topology
              </Button>
            )}
          </div>
        </div>

        {/* KPI strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Services tracked"   value={services.length}              tone="default" />
          <Stat label="Tier-0 / Tier-1"    value={(tierCounts['tier-0'] ?? 0) + (tierCounts['tier-1'] ?? 0)} tone="default" />
          <Stat label="Open incidents"     value={openIncidents.length}         tone={openIncidents.length ? 'rose' : 'default'} />
          <Stat label="Resolved (all-time)" value={incidents.length - openIncidents.length} tone="default" />
        </div>

        {/* Topology */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Zap className="h-4 w-4 text-cyan-600" />
                Service topology — blast radius simulator
              </CardTitle>
              <CardDescription>Click any service to scope its downstream impact.</CardDescription>
            </div>
            {selectedServiceId && (
              <Button variant="ghost" size="sm" onClick={() => setSelectedServiceId(null)} data-testid="button-clear-selection">
                Clear selection
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-64 flex items-center justify-center text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : services.length === 0 ? (
              <div className="h-40 flex flex-col items-center justify-center text-sm text-slate-500 gap-3">
                <span>No services yet for this tenant.</span>
                <Button onClick={() => seedMutation.mutate()} disabled={seedMutation.isPending} size="sm">
                  {seedMutation.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : null}
                  Seed demo topology
                </Button>
              </div>
            ) : (
              <BlastRadiusGraph
                services={services}
                dependencies={dependencies}
                rootServiceId={selectedServiceId}
                blast={blastData ?? null}
                onSelectService={setSelectedServiceId}
              />
            )}
          </CardContent>
        </Card>

        {/* Blast readout + incident list */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="text-base">Blast radius readout</CardTitle>
              <CardDescription>{selectedService ? selectedService.name : 'Select a service above.'}</CardDescription>
            </CardHeader>
            <CardContent>
              {!selectedService && <div className="text-sm text-slate-400 italic">Click a node to begin.</div>}
              {selectedService && blastData && (
                <div className="space-y-3" data-testid="blast-readout">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <Mini icon={<ServerCrash className="h-3.5 w-3.5" />} label="Services" value={String(blastData.totals.services)} />
                    <Mini icon={<Users className="h-3.5 w-3.5" />} label="Users" value={fmtUsers(blastData.totals.users)} />
                    <Mini icon={<DollarSign className="h-3.5 w-3.5" />} label="$/hr" value={fmtMoney(blastData.totals.revenuePerHour)} />
                  </div>
                  <div className="text-xs text-slate-500 uppercase tracking-wide font-medium pt-1">Top exposure</div>
                  <ul className="space-y-1.5" data-testid="blast-affected-list">
                    {blastData.affected.slice(0, 6).map(a => (
                      <li key={a.id} className="flex items-center justify-between text-sm">
                        <span className="truncate">{a.name}</span>
                        <span className="text-xs text-slate-500">
                          {a.tier} · hop {a.hops} · {Math.round(a.impactScore * 100)}%
                        </span>
                      </li>
                    ))}
                    {blastData.affected.length === 0 && <li className="text-xs text-slate-400 italic">No downstream exposure.</li>}
                  </ul>
                  <Button size="sm" className="w-full mt-2" variant="default" onClick={() => setComposerOpen(true)} data-testid="button-declare-from-readout">
                    <ServerCrash className="h-3.5 w-3.5 mr-1" /> Declare incident on {selectedService.name}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  Incidents
                </CardTitle>
                <CardDescription>{openIncidents.length} open · {incidents.length} total</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {incidents.length === 0 ? (
                <div className="text-sm text-slate-400 italic">No incidents declared yet. Use “Declare incident” to script a war room.</div>
              ) : (
                <ul className="space-y-2" data-testid="incidents-list">
                  {incidents.slice(0, 8).map(i => (
                    <li key={i.id}>
                      <button
                        className="w-full flex items-start gap-2 p-3 border rounded-lg hover:bg-slate-50 text-left"
                        onClick={() => setOpenIncidentId(i.id)}
                        data-testid={`incident-row-${i.id}`}
                      >
                        <Badge className={SEV_BADGE[i.severity] || SEV_BADGE.sev3}>{(i.severity || '').toUpperCase()}</Badge>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-slate-800 truncate">{i.title}</div>
                          <div className="text-xs text-slate-500">
                            {i.serviceName || 'Unknown service'} · {i.status}
                            {i.startedAt && ` · ${new Date(i.startedAt as any).toLocaleTimeString()}`}
                          </div>
                        </div>
                        {i.status === 'resolved' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <IncidentComposerSheet
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        services={services}
        defaultServiceId={selectedServiceId}
        onCreated={(id) => { setComposerOpen(false); setOpenIncidentId(id); }}
      />
      <IncidentDetailSheet
        incidentId={openIncidentId}
        onClose={() => setOpenIncidentId(null)}
      />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone: 'default' | 'rose' }) {
  return (
    <div className={`rounded-lg border p-3 ${tone === 'rose' ? 'bg-rose-50 border-rose-200' : 'bg-white'}`}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold ${tone === 'rose' ? 'text-rose-700' : 'text-slate-900'}`}>{value}</div>
    </div>
  );
}

function Mini({ icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="rounded-md border p-2 bg-white">
      <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">{icon}{label}</div>
      <div className="text-sm font-semibold text-slate-800">{value}</div>
    </div>
  );
}

// ───── Incident composer ────────────────────────────────────────────────────
function IncidentComposerSheet({
  open, onClose, services, defaultServiceId, onCreated,
}: { open: boolean; onClose: () => void; services: Service[]; defaultServiceId: string | null; onCreated: (id: string) => void }) {
  const qc = useQueryClient();
  const [serviceId, setServiceId] = useState<string>(defaultServiceId || services[0]?.id || "");
  const [severity, setSeverity] = useState<'sev1' | 'sev2' | 'sev3'>('sev1');
  const [symptom, setSymptom] = useState<string>("API error rate spiking, P99 latency 4× baseline.");

  // Sync default service when opened
  if (open && !serviceId && (defaultServiceId || services[0])) {
    setServiceId(defaultServiceId || services[0].id);
  }

  const create = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/observability/incidents/wargame", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ serviceId, severity, symptom }),
      });
      if (!r.ok) throw new Error("Failed to declare incident");
      return r.json();
    },
    onSuccess: (d: any) => {
      qc.invalidateQueries({ queryKey: ["/api/observability/incidents"] });
      onCreated(d.incident.id);
    },
    onError: (e: any) => toast.error(e?.message || "Failed"),
  });

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Declare incident</SheetTitle>
          <SheetDescription>Triggers the AIOps war room: blast-radius readout + scripted multi-agent dialogue.</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-600 uppercase">Service</label>
            <Select value={serviceId} onValueChange={setServiceId}>
              <SelectTrigger data-testid="select-incident-service"><SelectValue /></SelectTrigger>
              <SelectContent>
                {services.map(s => <SelectItem key={s.id} value={s.id}>{s.name} <span className="text-xs text-slate-400 ml-2">{s.tier}</span></SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 uppercase">Severity</label>
            <Select value={severity} onValueChange={(v) => setSeverity(v as any)}>
              <SelectTrigger data-testid="select-incident-severity"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sev1">SEV1 — full outage / revenue impact</SelectItem>
                <SelectItem value="sev2">SEV2 — degraded service</SelectItem>
                <SelectItem value="sev3">SEV3 — minor / contained</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 uppercase">Symptom</label>
            <Textarea value={symptom} onChange={e => setSymptom(e.target.value)} rows={3} data-testid="input-incident-symptom" />
          </div>
          <Button className="w-full" onClick={() => create.mutate()} disabled={!serviceId || create.isPending} data-testid="button-run-wargame">
            {create.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <ServerCrash className="h-4 w-4 mr-1.5" />}
            Run war room
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ───── Incident detail (with agent dialogue + resolve) ─────────────────────
function IncidentDetailSheet({ incidentId, onClose }: { incidentId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data } = useQuery<{ incident: Incident; messages: any[] }>({
    queryKey: ["/api/observability/incidents", incidentId],
    enabled: !!incidentId,
    queryFn: async () => {
      const r = await fetch(`/api/observability/incidents/${incidentId}`);
      if (!r.ok) throw new Error();
      return r.json();
    },
    refetchInterval: 4000,
  });
  const incident = data?.incident;
  const blast = (incident?.blastRadius as BlastRadius | undefined) || null;

  const resolve = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/observability/incidents/${incidentId}/resolve`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      if (!r.ok) throw new Error();
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/observability/incidents"] });
      qc.invalidateQueries({ queryKey: ["/api/observability/incidents", incidentId] });
      toast.success("Incident resolved.");
    },
  });

  return (
    <Sheet open={!!incidentId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-2xl flex flex-col p-0">
        {!incident ? (
          <div className="p-6 flex items-center justify-center h-full text-slate-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : (
          <>
            <SheetHeader className="px-6 pt-6">
              <SheetTitle className="flex items-center gap-2">
                <Badge className={SEV_BADGE[incident.severity] || SEV_BADGE.sev3}>{incident.severity?.toUpperCase()}</Badge>
                <span className="truncate">{incident.title}</span>
              </SheetTitle>
              <SheetDescription>
                {incident.serviceName} · status: <span className="font-medium">{incident.status}</span>
                {incident.startedAt && ` · started ${new Date(incident.startedAt as any).toLocaleString()}`}
              </SheetDescription>
            </SheetHeader>
            {blast && (
              <div className="px-6 py-3 grid grid-cols-3 gap-2 border-b">
                <Mini icon={<ServerCrash className="h-3.5 w-3.5" />} label="Services" value={String(blast.totals.services)} />
                <Mini icon={<Users className="h-3.5 w-3.5" />} label="Users" value={fmtUsers(blast.totals.users)} />
                <Mini icon={<DollarSign className="h-3.5 w-3.5" />} label="$/hr" value={fmtMoney(blast.totals.revenuePerHour)} />
              </div>
            )}
            <div className="flex-1 min-h-0">
              <AgentDialoguePanel channel={`incident:${incident.id}`} emptyHint="The war room has no messages yet." />
            </div>
            <div className="border-t p-3 flex gap-2">
              {incident.status !== 'resolved' && (
                <Button onClick={() => resolve.mutate()} disabled={resolve.isPending} data-testid="button-resolve-incident">
                  {resolve.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-1.5" />}
                  Mark resolved
                </Button>
              )}
              <Button variant="outline" onClick={onClose} className="ml-auto">Close</Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
