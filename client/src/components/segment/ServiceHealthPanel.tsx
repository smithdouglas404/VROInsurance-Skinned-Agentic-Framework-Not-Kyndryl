import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCompanyConfig } from "@/lib/company-config-context";
import { BUPA_GROUP_ID } from "@shared/bupaGroupReport";
import { formatFinitePercent } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Server,
  Database,
  ShieldCheck,
  Activity,
  CreditCard,
  Users,
  BarChart3,
  Bot,
  Cpu,
  Network,
  FileCheck,
  HeartPulse,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  ArrowRight,
} from "lucide-react";
import { useEnrichedProjects } from "@/hooks/useProjects";
import type { Service, Incident } from "@shared/schema";

interface ServiceHealthPanelProps {
  divisionColor?: string | null;
  divisionName?: string;
  projectIds: string[];
}

type SloShape = {
  availability?: number;
  latencyMs?: number;
  errorRate?: number;
} | null;

function iconForService(svc: Service) {
  const key = `${svc.domain || ""} ${svc.name || ""}`.toLowerCase();
  if (key.includes("authorization") || key.includes("security") || key.includes("compliance") || key.includes("regulatory")) return ShieldCheck;
  if (key.includes("identity") || key.includes("access")) return KeyRound;
  if (key.includes("claim")) return FileCheck;
  if (key.includes("billing") || key.includes("revenue")) return CreditCard;
  if (key.includes("portal") || key.includes("member") || key.includes("customer") || key.includes("enrollment") || key.includes("coverage")) return Users;
  if (key.includes("analytic") || key.includes("report")) return BarChart3;
  if (key.includes("ai") || key.includes("chatbot") || key.includes("conversational") || key.includes("model")) return Bot;
  if (key.includes("data") || key.includes("etl") || key.includes("integration")) return Database;
  if (key.includes("care")) return HeartPulse;
  if (key.includes("provider") || key.includes("network")) return Network;
  if (key.includes("platform") || key.includes("compute")) return Cpu;
  return Server;
}

const STATUS_META: Record<string, { label: string; dot: string; text: string; bg: string; border: string }> = {
  healthy: { label: "Healthy", dot: "bg-emerald-500", text: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200" },
  degraded: { label: "Degraded", dot: "bg-amber-500", text: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
  down: { label: "Down", dot: "bg-rose-500", text: "text-rose-700", bg: "bg-rose-50", border: "border-rose-200" },
};

function statusMeta(status?: string | null) {
  return STATUS_META[(status || "healthy").toLowerCase()] || STATUS_META.healthy;
}

const SEV_META: Record<string, string> = {
  sev1: "bg-rose-100 text-rose-700 border-rose-200",
  sev2: "bg-amber-100 text-amber-700 border-amber-200",
  sev3: "bg-sky-100 text-sky-700 border-sky-200",
};

export function ServiceHealthPanel({ divisionColor, divisionName, projectIds }: ServiceHealthPanelProps) {
  const { id: configId } = useCompanyConfig();
  const accent = divisionColor || "#183A56";
  const projectIdSet = useMemo(() => new Set(projectIds), [projectIds]);

  const { data: svcData } = useQuery<{ services: Service[] }>({ queryKey: ["/api/observability/services"] });
  const { data: incData } = useQuery<{ incidents: Incident[] }>({ queryKey: ["/api/observability/incidents"] });
  const { data: enrichedProjects = [] } = useEnrichedProjects();

  const projectNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of enrichedProjects) m.set(p.id, p.name);
    return m;
  }, [enrichedProjects]);

  const allServices = svcData?.services ?? [];
  const incidents = incData?.incidents ?? [];

  // Prefer services traced to this division's projects; if none are mapped,
  // fall back to the enterprise ServiceNow catalog (owned by the IT org).
  const services = useMemo(() => {
    const scoped = allServices.filter((s) => s.projectId && projectIdSet.has(s.projectId));
    return scoped.length > 0 || configId === BUPA_GROUP_ID ? scoped : allServices;
  }, [allServices, projectIdSet, configId]);

  const ranked = useMemo(() => {
    const order: Record<string, number> = { down: 0, degraded: 1, healthy: 2 };
    return [...services].sort((a, b) => {
      const s = (order[(a.status || "healthy").toLowerCase()] ?? 3) - (order[(b.status || "healthy").toLowerCase()] ?? 3);
      if (s !== 0) return s;
      return (a.tier || "").localeCompare(b.tier || "");
    });
  }, [services]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = ranked.find((s) => s.id === selectedId) || ranked[0] || null;

  const summary = useMemo(() => {
    const c = { healthy: 0, degraded: 0, down: 0 };
    for (const s of services) {
      const k = (s.status || "healthy").toLowerCase();
      if (k === "down") c.down++;
      else if (k === "degraded") c.degraded++;
      else c.healthy++;
    }
    return c;
  }, [services]);

  const openIncidentCount = useMemo(
    () => incidents.filter((i) => (i.status || "open").toLowerCase() !== "resolved").length,
    [incidents],
  );

  const selectedIncidents = useMemo(() => {
    if (!selected) return [];
    return incidents.filter(
      (i) =>
        (i.serviceId && i.serviceId === selected.id) ||
        (i.serviceName && selected.name && i.serviceName.toLowerCase() === selected.name.toLowerCase()),
    );
  }, [incidents, selected]);

  const selectedSlo = (selected?.slo as SloShape) || null;
  const linkedProjectName = selected?.projectId ? projectNameById.get(selected.projectId) : undefined;

  const sourceBadge = (
    <Badge variant="outline" className="gap-1.5 border-slate-300 bg-white text-slate-600" data-testid="badge-servicenow-source">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Source: ServiceNow
    </Badge>
  );

  return (
    <Card data-testid="panel-service-health">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" style={{ color: accent }} />
            AIOps Service Health &amp; Traceability
          </CardTitle>
          {sourceBadge}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {summary.healthy} healthy
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-700">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> {summary.degraded} degraded
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-50 px-2 py-1 font-medium text-rose-700">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> {summary.down} down
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-600">
            <AlertTriangle className="h-3 w-3" /> {openIncidentCount} open incidents
          </span>
        </div>
      </CardHeader>
      <CardContent>
        {ranked.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-gray-500">
            <Server className="h-6 w-6 text-gray-300" />
            No ServiceNow-monitored services mapped to {divisionName || "this segment"} yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Service list rail — click an icon to inspect */}
            <div className="space-y-1.5 lg:col-span-1" data-testid="list-services">
              <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                Monitored Services
              </p>
              <div className="max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
                {ranked.map((svc) => {
                  const Icon = iconForService(svc);
                  const meta = statusMeta(svc.status);
                  const active = selected?.id === svc.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedId(svc.id)}
                      data-testid={`service-tile-${svc.slug || svc.id}`}
                      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${
                        active ? "border-transparent shadow-sm" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                      style={active ? { backgroundColor: `${accent}0f`, borderColor: accent } : undefined}
                    >
                      <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md ${meta.bg}`}>
                        <Icon className={`h-4 w-4 ${meta.text}`} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-800">{svc.name}</span>
                        <span className="block truncate text-[11px] uppercase tracking-wide text-gray-400">
                          {svc.tier} {svc.domain ? `· ${svc.domain.split(".")[0]}` : ""}
                        </span>
                      </span>
                      <span className={`h-2 w-2 flex-shrink-0 rounded-full ${meta.dot}`} title={statusMeta(svc.status).label} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detail pane — the selected service's ServiceNow record */}
            <div className="lg:col-span-2" data-testid="detail-service">
              {selected && (
                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-base font-semibold text-gray-900" data-testid="text-selected-service">
                        {selected.name}
                      </h4>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {selected.domain || "—"}
                        {selected.owner ? ` · Owner: ${selected.owner}` : ""}
                        {selected.region ? ` · ${selected.region}` : ""}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`${statusMeta(selected.status).bg} ${statusMeta(selected.status).text} ${statusMeta(selected.status).border} gap-1.5`}
                      data-testid="badge-selected-status"
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusMeta(selected.status).dot}`} />
                      {statusMeta(selected.status).label}
                    </Badge>
                  </div>

                  {/* SLO grid — real telemetry federated into ServiceNow */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[10px] uppercase tracking-wide text-gray-400">Availability</p>
                      <p className="mt-1 text-lg font-semibold text-gray-900" data-testid="text-slo-availability">
                        {typeof selectedSlo?.availability === "number" && Number.isFinite(selectedSlo.availability) ? formatFinitePercent(selectedSlo.availability * 100, 2) : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[10px] uppercase tracking-wide text-gray-400">p95 Latency</p>
                      <p className="mt-1 text-lg font-semibold text-gray-900" data-testid="text-slo-latency">
                        {typeof selectedSlo?.latencyMs === "number" ? `${selectedSlo.latencyMs} ms` : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-[10px] uppercase tracking-wide text-gray-400">Error Rate</p>
                      <p className="mt-1 text-lg font-semibold text-gray-900" data-testid="text-slo-errorrate">
                        {typeof selectedSlo?.errorRate === "number" && Number.isFinite(selectedSlo.errorRate) ? formatFinitePercent(selectedSlo.errorRate * 100, 2) : "—"}
                      </p>
                    </div>
                  </div>

                  {/* Traceability: Service → Project */}
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm">
                    <GitBranch className="h-4 w-4 flex-shrink-0" style={{ color: accent }} />
                    <span className="font-medium text-gray-700">Traceability</span>
                    <span className="inline-flex items-center gap-1.5 text-gray-600">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{selected.name}</span>
                      <ArrowRight className="h-3 w-3 text-gray-400" />
                      {linkedProjectName ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs" data-testid="text-linked-project">
                          {linkedProjectName}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">No linked project</span>
                      )}
                    </span>
                  </div>

                  {/* Incidents from ServiceNow */}
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                      Active Incidents ({selectedIncidents.length})
                    </p>
                    {selectedIncidents.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> No open incidents on record
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedIncidents.map((inc) => (
                          <div
                            key={inc.id}
                            className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3"
                            data-testid={`incident-${inc.id}`}
                          >
                            <Badge variant="outline" className={`${SEV_META[(inc.severity || "sev3").toLowerCase()] || SEV_META.sev3} uppercase`}>
                              {inc.severity}
                            </Badge>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-gray-800">{inc.title}</p>
                              {inc.symptom && <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">{inc.symptom}</p>}
                            </div>
                            <Badge variant="secondary" className="capitalize">{inc.status}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="border-t border-slate-200 pt-2 text-[11px] text-gray-400">
                    Telemetry federated into ServiceNow ITOM · click any service to inspect its record.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
