import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Info } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Activity, AlertTriangle, Zap, Users, DollarSign, Loader2, ServerCrash, CheckCircle2, RefreshCw, TrendingUp, Brain, ShieldAlert, ArrowLeft } from "lucide-react";
import { BlastRadiusGraph } from "@/components/BlastRadiusGraph";
import { AgentDialoguePanel } from "@/components/AgentDialoguePanel";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { PreDeployGateCard } from "@/components/PreDeployGateCard";
import { MobileMenuButton } from "@/components/AgentSidebar";
import { CompanyLogo } from "@/components/CompanyLogo";
import { toast } from "sonner";
import { tenantFetch } from "@/lib/queryClient";
import type { Service, ServiceDependency, Incident, AgentMessage } from "@shared/schema";
import type { ReactNode } from "react";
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

function NavBar() {
  return (
    <header className="h-16 border-b border-border bg-white flex items-center px-4 md:px-8 justify-between sticky top-0 z-50">
      <div className="flex items-center gap-4 md:gap-8">
        <MobileMenuButton />
        <Link href="/">
          <CompanyLogo size="md" className="cursor-pointer whitespace-nowrap" />
        </Link>
        <nav className="hidden md:flex gap-6">
          <Link href="/dashboard" className="text-sm font-medium text-[var(--color-brand-primary)]">
            Dashboard
          </Link>
        </nav>
      </div>
    </header>
  );
}

export default function OperationalHealthPage() {
  const qc = useQueryClient();
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [openIncidentId, setOpenIncidentId] = useState<string | null>(null);

  const { data: topology, isLoading } = useQuery<{ services: Service[]; dependencies: ServiceDependency[] }>({
    queryKey: ["/api/observability/services"],
    queryFn: async () => {
      const r = await tenantFetch("/api/observability/services");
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
      const r = await tenantFetch(`/api/observability/blast-radius/${selectedServiceId}`);
      if (!r.ok) throw new Error();
      return r.json();
    },
  });

  const { data: incidentsData } = useQuery<{ incidents: Incident[] }>({
    queryKey: ["/api/observability/incidents"],
    queryFn: async () => {
      const r = await tenantFetch("/api/observability/incidents");
      if (!r.ok) return { incidents: [] };
      return r.json();
    },
    refetchInterval: 8000,
  });
  const incidents = incidentsData?.incidents ?? [];
  const openIncidents = incidents.filter(i => i.status !== 'resolved');

  const seedMutation = useMutation({
    mutationFn: async () => {
      const r = await tenantFetch("/api/observability/seed", { method: "POST" });
      if (!r.ok) throw new Error("Seed failed");
      return r.json();
    },
    onSuccess: (d: { inserted?: number }) => {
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
      <NavBar />
      <RouteBreadcrumb />
      <div className="max-w-[1400px] mx-auto px-4 py-6 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 mt-0.5" data-testid="button-back">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 flex items-center gap-2" data-testid="text-page-title">
                <Activity className="h-6 w-6 text-cyan-600" />
                Operational Health
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Service topology, blast-radius simulation, and the AIOps war room. Demo data, deterministic per service.
              </p>
            </div>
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
                  <div className="mt-3 border-t pt-2 h-56">
                    <AgentDialoguePanel
                      channel={`service:${selectedService.id}`}
                      emptyHint="Agents will narrate the simulated blast radius here once an incident is declared."
                    />
                  </div>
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
                            {i.startedAt && ` · ${new Date(i.startedAt).toLocaleTimeString()}`}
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

        {/* Predictive Risk Management — Early Warning + Project Impact */}
        <PredictiveRiskSection />

        {/* DORA + Pre-Deploy Gate (per project) */}
        <DoraAndGateSection />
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

// ───── Predictive Risk Management ─────────────────────────────────────────
type EarlyWarning = {
  serviceId: string;
  serviceName: string;
  tier: string;
  domain: string | null;
  signal: 'incident-trend' | 'deploy-gate-fail' | 'degraded-status' | 'dependency-failure' | 'slo-budget-burn';
  severity: 'high' | 'medium' | 'low';
  predictedIssue: string;
  evidence: string[];
  downstreamServiceCount: number;
  affectedProjectIds: string[];
  affectedProjectNames: string[];
  windowHours: number;
};
type ProjectImpact = {
  projectId: string;
  projectName: string;
  status: string | null;
  riskScore: number;
  exposureLevel: 'critical' | 'high' | 'medium' | 'low';
  upstreamServices: Array<{ id: string; name: string; tier: string; status: string | null }>;
  openIncidentCount: number;
  failingGateCount: number;
  rationale: string;
  recommendedActions: string[];
};
const SEV_PILL: Record<EarlyWarning['severity'], string> = {
  high: 'bg-rose-100 text-rose-700 border-rose-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
};
const EXPOSURE_PILL: Record<ProjectImpact['exposureLevel'], string> = {
  critical: 'bg-rose-100 text-rose-700 border-rose-200',
  high: 'bg-orange-100 text-orange-700 border-orange-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  low: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};
const SIGNAL_LABEL: Record<EarlyWarning['signal'], string> = {
  'incident-trend': 'Incident trend',
  'deploy-gate-fail': 'Deploy gate failing',
  'degraded-status': 'Degraded status',
  'dependency-failure': 'Upstream failing',
  'slo-budget-burn': 'SLO budget burn',
};

function PredictiveRiskSection() {
  const qc = useQueryClient();
  const { data: warningsData, isLoading: loadingW } = useQuery<{ warnings: EarlyWarning[] }>({
    queryKey: ['/api/predictive-risk/early-warnings'],
    queryFn: async () => {
      const r = await tenantFetch('/api/predictive-risk/early-warnings');
      if (!r.ok) return { warnings: [] };
      return r.json();
    },
    refetchInterval: 15000,
  });
  const { data: impactsData, isLoading: loadingI } = useQuery<{ impacts: ProjectImpact[] }>({
    queryKey: ['/api/predictive-risk/project-impact'],
    queryFn: async () => {
      const r = await tenantFetch('/api/predictive-risk/project-impact');
      if (!r.ok) return { impacts: [] };
      return r.json();
    },
    refetchInterval: 15000,
  });
  const warnings = warningsData?.warnings ?? [];
  const impacts = impactsData?.impacts ?? [];
  const highWarnings = warnings.filter(w => w.severity === 'high');
  const exposedProjects = impacts.filter(p => p.exposureLevel === 'critical' || p.exposureLevel === 'high');

  // Total project count (untracked = no linked services). Used in tooltip on the
  // "Total tracked projects" stat so users can see why some projects are missing
  // and where to fix it.
  const { data: projectsListData } = useQuery<{ projects: Array<{ id: string }> }>({
    queryKey: ['/api/projects-lite-for-tracked-count'],
    queryFn: async () => {
      const r = await tenantFetch('/api/projects');
      if (!r.ok) return { projects: [] };
      const j = await r.json();
      return { projects: Array.isArray(j) ? j : (j.projects ?? []) };
    },
    staleTime: 60_000,
  });
  const totalProjects = projectsListData?.projects?.length ?? 0;
  const untrackedCount = Math.max(0, totalProjects - impacts.length);

  const promote = useMutation({
    mutationFn: async () => {
      const r = await tenantFetch('/api/predictive-risk/promote-to-interventions', { method: 'POST' });
      if (!r.ok) throw new Error('Failed to promote');
      return r.json() as Promise<{ created: number; scannedWarnings: number }>;
    },
    onSuccess: (d) => {
      toast.success(d.created
        ? `Created ${d.created} pending HITL intervention(s) from ${d.scannedWarnings} warnings.`
        : 'No new high-severity warnings to promote.');
      qc.invalidateQueries({ queryKey: ['/api/interventions'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card data-testid="card-predictive-risk">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Brain className="h-4 w-4 text-violet-600" />
            Predictive Risk Management
          </CardTitle>
          <CardDescription>
            Early-warning signals from service health, incident trends, and deploy gates &mdash; rolled up to the projects most at risk.
          </CardDescription>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => promote.mutate()}
          disabled={promote.isPending || highWarnings.length === 0}
          data-testid="button-promote-hitl"
        >
          {promote.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <ShieldAlert className="h-4 w-4 mr-1.5" />}
          Promote {highWarnings.length} high to HITL
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Summary strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="predictive-strip">
          <Stat label="Early warnings" value={warnings.length} tone={warnings.length ? 'rose' : 'default'} />
          <Stat label="High severity" value={highWarnings.length} tone={highWarnings.length ? 'rose' : 'default'} />
          <Stat label="Projects at risk" value={exposedProjects.length} tone={exposedProjects.length ? 'rose' : 'default'} />
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div data-testid="stat-tracked-projects" className="cursor-help">
                  <Stat
                    label={
                      <span className="inline-flex items-center gap-1">
                        Total tracked projects
                        <Info className="h-3 w-3 text-slate-400" />
                      </span>
                    }
                    value={impacts.length}
                    tone="default"
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs text-xs">
                <div className="font-semibold mb-1">How tracked projects are selected</div>
                <p className="mb-2">
                  A project is automatically tracked here once it has at least one
                  linked service in the AIOps observability layer.
                </p>
                <p>
                  <span className="font-medium">{impacts.length}</span> tracked
                  {totalProjects > 0 && (
                    <> · <span className="font-medium">{untrackedCount}</span> untracked
                      {untrackedCount > 0 && (
                        <> (no service linked yet — add one in <Link href="/aiops-observability" className="text-violet-700 underline">Service Catalog</Link>)</>
                      )}
                    </>
                  )}
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Early warnings */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Early-warning signals
              </h4>
              <span className="text-xs text-slate-400">{warnings.length} total</span>
            </div>
            {loadingW ? (
              <div className="h-32 flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : warnings.length === 0 ? (
              <div className="text-sm text-slate-400 italic border rounded-md p-4 text-center">
                No predicted issues. Every monitored service is healthy.
              </div>
            ) : (
              <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1" data-testid="early-warnings-list">
                {warnings.slice(0, 12).map((w, idx) => {
                  const targetProjectId = w.affectedProjectIds[0];
                  const fromLabel = `${SIGNAL_LABEL[w.signal]} on ${w.serviceName}`;
                  const linkHref = targetProjectId
                    ? `/project/${targetProjectId}?tab=overview&from=${encodeURIComponent(fromLabel)}&src=predictive-risk&warningSignal=${w.signal}&warningServiceId=${w.serviceId}#operational-health`
                    : null;
                  const inner = (
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className={SEV_PILL[w.severity]}>{w.severity.toUpperCase()}</Badge>
                          <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 text-[10px]">
                            {SIGNAL_LABEL[w.signal]}
                          </Badge>
                          <span className="text-[10px] text-slate-400">{w.tier}</span>
                        </div>
                        <div className="text-sm font-medium text-slate-800 mt-1">{w.serviceName}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{w.predictedIssue}</div>
                        {w.evidence.length > 0 && (
                          <div className="text-[11px] text-slate-500 mt-1 italic truncate">
                            {w.evidence.slice(0, 2).join(' · ')}
                          </div>
                        )}
                        {w.affectedProjectNames.length > 0 && (
                          <div className="text-[11px] text-slate-500 mt-1">
                            <span className="font-medium">Affects:</span> {w.affectedProjectNames.slice(0, 2).join(', ')}
                            {w.affectedProjectNames.length > 2 && ` +${w.affectedProjectNames.length - 2} more`}
                            {linkHref && <span className="ml-1 text-violet-600">→ open project</span>}
                          </div>
                        )}
                        {!linkHref && w.affectedProjectNames.length === 0 && (
                          <div className="text-[11px] text-slate-400 italic mt-1">
                            Service not yet linked to a project — won't drill in.
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-400">downstream</div>
                        <div className="text-base font-semibold text-slate-700">{w.downstreamServiceCount}</div>
                      </div>
                    </div>
                  );
                  return (
                    <li
                      key={`${w.serviceId}-${w.signal}-${idx}`}
                      data-testid={`warning-${w.serviceId}-${w.signal}`}
                    >
                      {linkHref ? (
                        <Link
                          href={linkHref}
                          className="block border rounded-md p-3 bg-white hover:bg-violet-50 hover:border-violet-300 transition-colors cursor-pointer"
                          data-testid={`warning-link-${w.serviceId}-${w.signal}`}
                        >
                          {inner}
                        </Link>
                      ) : (
                        <div className="block border rounded-md p-3 bg-white">{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Project impact */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-rose-600" />
                Projects at risk
              </h4>
              <span className="text-xs text-slate-400">ranked by impact</span>
            </div>
            {loadingI ? (
              <div className="h-32 flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : impacts.length === 0 ? (
              <div className="text-sm text-slate-400 italic border rounded-md p-4 text-center">
                No service-linked projects in this tenant yet.
              </div>
            ) : (
              <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1" data-testid="project-impact-list">
                {impacts.slice(0, 12).map(p => (
                  <li
                    key={p.projectId}
                    data-testid={`impact-${p.projectId}`}
                  >
                  <Link
                    href={`/project/${p.projectId}?tab=overview&from=${encodeURIComponent('Project at risk · ' + p.projectName)}&src=predictive-risk#operational-health`}
                    className="block border rounded-md p-3 bg-white hover:bg-rose-50 hover:border-rose-300 transition-colors cursor-pointer"
                    data-testid={`impact-link-${p.projectId}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant="outline" className={EXPOSURE_PILL[p.exposureLevel]}>
                            {p.exposureLevel.toUpperCase()}
                          </Badge>
                          <span className="text-[10px] text-slate-400">risk {p.riskScore}/100</span>
                        </div>
                        <div className="text-sm font-medium text-slate-800 mt-1 truncate">{p.projectName}</div>
                        <div className="text-xs text-slate-600 mt-0.5">{p.rationale}</div>
                        {p.recommendedActions.length > 0 && (
                          <div className="text-[11px] text-slate-500 mt-1 italic">
                            {p.recommendedActions[0]}
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <div className="text-[10px] text-slate-400">incidents</div>
                        <div className="text-sm font-semibold text-slate-700">{p.openIncidentCount}</div>
                        <div className="text-[10px] text-slate-400">gates</div>
                        <div className="text-sm font-semibold text-slate-700">{p.failingGateCount}</div>
                      </div>
                    </div>
                  </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ───── DORA tiles + Pre-Deploy gate (project-scoped) ──────────────────────
type DoraData = {
  deploymentFrequencyPerWeek: number;
  leadTimeForChangesHours: number;
  changeFailureRatePct: number;
  meanTimeToRestoreMinutes: number;
  band: 'elite' | 'high' | 'medium' | 'low';
};
const DORA_BAND: Record<DoraData['band'], string> = {
  elite: 'bg-emerald-100 text-emerald-800',
  high: 'bg-green-100 text-green-800',
  medium: 'bg-amber-100 text-amber-800',
  low: 'bg-rose-100 text-rose-800',
};

function DoraAndGateSection() {
  const { data: projects = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['/api/projects'],
    queryFn: async () => {
      const r = await tenantFetch('/api/projects');
      if (!r.ok) return [];
      const arr = await r.json();
      return Array.isArray(arr) ? arr : [];
    },
  });
  const [projectId, setProjectId] = useState<string>('');
  useEffect(() => {
    if (!projectId && projects.length) setProjectId(projects[0].id);
  }, [projectId, projects]);
  const project = projects.find(p => p.id === projectId);
  const { data: dora } = useQuery<DoraData | null>({
    queryKey: ['/api/observability/telemetry', projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const r = await tenantFetch(`/api/observability/telemetry/${projectId}`);
      if (!r.ok) return null;
      return await r.json();
    },
  });
  return (
    <Card data-testid="card-dora-gate">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-600" />
            Delivery health & pre-deploy gate
          </CardTitle>
          <CardDescription>
            DORA tiles plus the autonomous gate verdict for the selected project. Deterministic per project id.
            <span className="ml-2 text-[10px] text-slate-400 italic" data-testid="dora-data-source">data source: simulated</span>
          </CardDescription>
        </div>
        <div className="w-64">
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger data-testid="select-dora-project"><SelectValue placeholder={projects.length ? "Pick a project" : "No projects"} /></SelectTrigger>
            <SelectContent>
              {projects.slice(0, 50).map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {!projectId ? (
          <div className="text-sm text-slate-400 italic">Pick a project to view DORA + pre-deploy gate.</div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2" data-testid="dora-tiles">
              <DoraTile label="Deploy freq /wk"  value={dora ? dora.deploymentFrequencyPerWeek.toFixed(1) : '—'} />
              <DoraTile label="Lead time (hrs)"  value={dora ? dora.leadTimeForChangesHours.toFixed(1) : '—'} />
              <DoraTile label="Change failure %" value={dora ? dora.changeFailureRatePct.toFixed(1) + '%' : '—'} />
              <DoraTile label="MTTR (min)"       value={dora ? String(Math.round(dora.meanTimeToRestoreMinutes)) : '—'} />
              <div className="rounded-md border p-2 bg-white flex flex-col items-center justify-center">
                <div className="text-[10px] text-slate-500">DORA band</div>
                <Badge className={dora ? DORA_BAND[dora.band] : 'bg-slate-100 text-slate-500'}>
                  {dora ? dora.band.toUpperCase() : '—'}
                </Badge>
              </div>
            </div>
            <PreDeployGateCard projectId={projectId} projectName={project?.name} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
function DoraTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-2 bg-white text-center" data-testid={`dora-tile-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
      <div className="text-[10px] text-slate-500">{label}</div>
      <div className="text-sm font-semibold text-slate-800">{value}</div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: ReactNode; value: number | string; tone: 'default' | 'rose' }) {
  return (
    <div className={`rounded-lg border p-3 ${tone === 'rose' ? 'bg-rose-50 border-rose-200' : 'bg-white'}`}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-2xl font-semibold ${tone === 'rose' ? 'text-rose-700' : 'text-slate-900'}`}>{value}</div>
    </div>
  );
}

function Mini({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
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
  const [attackType, setAttackType] = useState<'service-outage' | 'ransomware' | 'ddos' | 'data-exfil' | 'cloud-region-outage'>('service-outage');
  const [symptom, setSymptom] = useState<string>("API error rate spiking, P99 latency 4× baseline.");

  // Sync default service when sheet opens (effect, not render-time write).
  useEffect(() => {
    if (open && !serviceId) {
      const next = defaultServiceId || services[0]?.id || "";
      if (next) setServiceId(next);
    }
  }, [open, serviceId, defaultServiceId, services]);

  const create = useMutation({
    mutationFn: async () => {
      const r = await tenantFetch("/api/observability/simulate-incident", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ serviceId, severity, symptom, attackType }),
      });
      if (!r.ok) throw new Error("Failed to declare incident");
      return r.json();
    },
    onSuccess: (d: { incident: Incident }) => {
      qc.invalidateQueries({ queryKey: ["/api/observability/incidents"] });
      onCreated(d.incident.id);
    },
    onError: (e: Error) => toast.error(e?.message || "Failed"),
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
            <Select value={severity} onValueChange={(v) => setSeverity(v as 'sev1' | 'sev2' | 'sev3')}>
              <SelectTrigger data-testid="select-incident-severity"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sev1">SEV1 — full outage / revenue impact</SelectItem>
                <SelectItem value="sev2">SEV2 — degraded service</SelectItem>
                <SelectItem value="sev3">SEV3 — minor / contained</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 uppercase">Attack type</label>
            <Select value={attackType} onValueChange={(v) => setAttackType(v as 'service-outage' | 'ransomware' | 'ddos' | 'data-exfil' | 'cloud-region-outage')}>
              <SelectTrigger data-testid="select-attack-type"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="service-outage">Service outage</SelectItem>
                <SelectItem value="ransomware">Ransomware encryption</SelectItem>
                <SelectItem value="ddos">DDoS</SelectItem>
                <SelectItem value="data-exfil">Data exfiltration</SelectItem>
                <SelectItem value="cloud-region-outage">Cloud region failure</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-slate-500 mt-1">Modulates blast-radius impact estimates and SOP routing.</p>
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
  const { data } = useQuery<{ incident: Incident; messages: AgentMessage[]; evidence?: IncidentEvidence }>({
    queryKey: ["/api/observability/incidents", incidentId],
    enabled: !!incidentId,
    queryFn: async () => {
      const r = await tenantFetch(`/api/observability/incidents/${incidentId}`);
      if (!r.ok) throw new Error();
      return r.json();
    },
    refetchInterval: 4000,
  });
  const incident = data?.incident;
  const evidence = data?.evidence;
  const blast = (incident?.blastRadius as BlastRadius | undefined) || null;

  const resolve = useMutation({
    mutationFn: async () => {
      const r = await tenantFetch(`/api/observability/incidents/${incidentId}/resolve`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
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
                {incident.startedAt && ` · started ${new Date(incident.startedAt).toLocaleString()}`}
              </SheetDescription>
            </SheetHeader>
            {blast && (
              <div className="px-6 py-3 grid grid-cols-3 gap-2 border-b">
                <Mini icon={<ServerCrash className="h-3.5 w-3.5" />} label="Services" value={String(blast.totals.services)} />
                <Mini icon={<Users className="h-3.5 w-3.5" />} label="Users" value={fmtUsers(blast.totals.users)} />
                <Mini icon={<DollarSign className="h-3.5 w-3.5" />} label="$/hr" value={fmtMoney(blast.totals.revenuePerHour)} />
              </div>
            )}
            <RegulatoryClocks startedAt={incident.startedAt ?? null} severity={incident.severity} />
            <BridgePack incident={incident} blast={blast} evidence={evidence} onBridgeStarted={onClose} />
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

// ───── Regulatory clocks (DORA Art. 19, GDPR 72h, CSRD) ───────────────────
function RegulatoryClocks({ startedAt, severity }: { startedAt: string | Date | number | null | undefined; severity: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (severity !== 'sev1') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [severity]);
  if (severity !== 'sev1') return null;
  const start = startedAt ? new Date(startedAt as string | number | Date).getTime() : now;
  const elapsed = now - start;
  const fmt = (deadlineMs: number) => {
    const remaining = deadlineMs - elapsed;
    if (remaining <= 0) return { text: 'BREACHED', cls: 'text-red-600 font-bold' };
    const h = Math.floor(remaining / 3_600_000);
    const m = Math.floor((remaining % 3_600_000) / 60_000);
    return { text: `${h}h ${m}m left`, cls: remaining < 60 * 60_000 ? 'text-amber-700 font-semibold' : 'text-slate-700' };
  };
  const dora    = fmt(4 * 3_600_000);
  const gdpr    = fmt(72 * 3_600_000);
  const csrd    = fmt(30 * 24 * 3_600_000);
  return (
    <div className="px-6 py-2 border-b bg-amber-50/60">
      <div className="text-[10px] uppercase tracking-wide text-amber-900 font-semibold mb-1">Regulatory clocks</div>
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <div data-testid="clock-dora">DORA Art. 19 · <span className={dora.cls}>{dora.text}</span></div>
        <div data-testid="clock-gdpr">GDPR 72h · <span className={gdpr.cls}>{gdpr.text}</span></div>
        <div data-testid="clock-csrd">CSRD 1mo · <span className={csrd.cls}>{csrd.text}</span></div>
      </div>
    </div>
  );
}

// ───── Bridge / RACI / Evidence pack ───────────────────────────────────────
interface IncidentEvidence {
  deploys: Array<{ id: string; changeRef: string | null; decision: string; riskScore: number; createdAt: string | Date | null; projectId: string }>;
  risks: Array<{ id: string; title: string; severity: string | null; status: string | null }>;
  governance: {
    policies: Array<{ id: string; name: string; category: string | null }>;
    sops: Array<{ id: string; code: string; title: string; regulator: string | null }>;
  };
}

function BridgePack({ incident, blast, evidence, onBridgeStarted }: { incident: Incident; blast: BlastRadius | null; evidence?: IncidentEvidence; onBridgeStarted?: () => void }) {
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const queryClient = useQueryClient();
  const startBridge = useMutation({
    mutationFn: async () => {
      const r = await tenantFetch(`/api/observability/incidents/${incident.id}/start-bridge`, { method: 'POST' });
      if (!r.ok) throw new Error('Failed to start bridge');
      return r.json();
    },
    onSuccess: () => {
      setBridgeOpen(true);
      queryClient.invalidateQueries({ queryKey: ['/api/observability/incidents'] });
      onBridgeStarted?.();
    },
  });
  const isActive = incident.status === 'active' || bridgeOpen;
  const raci = [
    { role: 'Responsible', name: 'SRE on-call', who: 'observability' },
    { role: 'Accountable', name: 'Service owner', who: incident.serviceName || 'service-owner' },
    { role: 'Consulted',   name: 'Risk & Governance', who: 'governance' },
    { role: 'Informed',    name: 'FinOps', who: 'finops' },
  ];
  const top3 = (blast?.affected || []).slice(0, 3);
  return (
    <div className="px-6 py-3 border-b space-y-3">
      <div>
        <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold mb-1">RACI · bridge attendees</div>
        <div className="grid grid-cols-2 gap-1 text-[11px]">
          {raci.map(r => (
            <div key={r.role} data-testid={`raci-${r.role.toLowerCase()}`}>
              <span className="text-slate-500">{r.role}:</span> <span className="font-medium">{r.name}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold mb-1">Evidence pack</div>
        <div className="text-[11px] text-slate-600 space-y-2" data-testid="evidence-pack">
          <div data-testid="evidence-affected">
            <div className="font-semibold text-slate-700">Top affected services</div>
            {top3.length === 0 && <div className="text-slate-400 italic">No downstream impact computed yet.</div>}
            {top3.map(a => (
              <div key={a.id}>· <span className="font-medium">{a.name}</span> ({a.tier}, {a.hops} hop{a.hops === 1 ? '' : 's'}) — ~{fmtUsers(a.estUsers)} users, {fmtMoney(a.estRevenuePerHour)}/hr</div>
            ))}
          </div>
          <div data-testid="evidence-deploys">
            <div className="font-semibold text-slate-700">Last 5 deploys</div>
            {(!evidence || evidence.deploys.length === 0) && <div className="text-slate-400 italic">No recent deploys for this service.</div>}
            {evidence?.deploys.map(d => (
              <div key={d.id} data-testid={`evidence-deploy-${d.id}`}>
                · <span className="font-mono">{d.changeRef || d.id.slice(0, 8)}</span> — {d.decision} (risk {d.riskScore}){d.createdAt ? ` · ${new Date(d.createdAt).toLocaleString()}` : ''}
              </div>
            ))}
          </div>
          <div data-testid="evidence-risks">
            <div className="font-semibold text-slate-700">Related risks</div>
            {(!evidence || evidence.risks.length === 0) && <div className="text-slate-400 italic">No linked risks on the affected project.</div>}
            {evidence?.risks.map(r => (
              <div key={r.id} data-testid={`evidence-risk-${r.id}`}>
                · <span className="font-medium">{r.title}</span>{r.severity ? ` (${r.severity})` : ''}{r.status ? ` — ${r.status}` : ''}
              </div>
            ))}
          </div>
          <div data-testid="evidence-governance">
            <div className="font-semibold text-slate-700">Related governance items</div>
            {(!evidence || (evidence.governance.policies.length === 0 && evidence.governance.sops.length === 0)) && (
              <div className="text-slate-400 italic">No linked policies or SOPs.</div>
            )}
            {evidence?.governance.policies.map(p => (
              <div key={p.id} data-testid={`evidence-policy-${p.id}`}>· Policy: <span className="font-medium">{p.name}</span>{p.category ? ` (${p.category})` : ''}</div>
            ))}
            {evidence?.governance.sops.map(s => (
              <div key={s.id} data-testid={`evidence-sop-${s.id}`}>· SOP <span className="font-mono">{s.code}</span>: {s.title}{s.regulator ? ` · ${s.regulator}` : ''}</div>
            ))}
          </div>
        </div>
      </div>
      <div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => startBridge.mutate()}
          disabled={startBridge.isPending || incident.status === 'active'}
          data-testid="button-start-bridge"
        >
          {incident.status === 'active' ? 'Bridge active' : startBridge.isPending ? 'Starting…' : 'Start bridge'}
        </Button>
        {isActive && (
          <div className="mt-2 rounded border bg-slate-50 p-2 text-[11px] text-slate-700" data-testid="bridge-invite">
            Bridge active. Incident status: <span className="font-semibold">active</span>. Channel: <code>#inc-{incident.id.slice(0, 8)}</code> · attendees auto-added from RACI · audit trail entry recorded.
          </div>
        )}
      </div>
    </div>
  );
}
