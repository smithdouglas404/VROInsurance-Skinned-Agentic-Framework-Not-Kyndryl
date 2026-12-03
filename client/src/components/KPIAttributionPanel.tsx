import { ALLIANZ_DEMO_ID } from "@shared/allianzDemoResults";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  FolderKanban,
  History,
  Link2,
  Plus,
  Pencil,
  RefreshCw,
  Target,
  Unlink,
  Upload,
} from "lucide-react";
import type {
  KpiCoverage,
  KpiMetricCoverage,
  KpiProjectCoverage,
  KpiMeasurementStatus,
} from "@shared/kpiCoverage";
import type { Kpi, KpiChangeHistory } from "@shared/schema";
import { formatReportedMetricValue, hasReportedMetricValue } from "@shared/reportedMetricValue";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProjectStatusBadge } from "@/components/ProjectStatusBadge";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { isEditableOwnerKpi, type OwnerKpiScope } from "@/lib/projectKpiForm";
import { ProjectKpiForm } from "@/components/ProjectKpiForm";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCapabilities } from "@/hooks/use-capabilities";
import { createKpiWorkbookTemplate } from "@/lib/kpiSpreadsheet";
import { KpiSpreadsheetImport } from "@/components/KpiSpreadsheetImport";
import { unifiedWorkbenchRecordPath } from "@/lib/unifiedWorkbenchNavigation";

interface DbKpi {
  id: string;
  projectId?: string | null;
  businessUnitId?: string | null;
  reportingPeriod?: string | null;
  improvementDirection?: string | null;
  name: string;
  description: string | null;
  category: string | null;
  currentValue: string | null;
  targetValue: string | null;
  baselineValue: string | null;
  unit: string | null;
  trend: string | null;
  dataSource: string | null;
  dataSourceUrl: string | null;
  dataSourceDate: string | null;
  measurementFrequency: string | null;
  lastMeasuredDate: string | null;
  entryOrigin?: string | null;
}

interface KpiResponse {
  kpis: DbKpi[];
  coverage: KpiCoverage;
  canEdit: boolean;
  canViewHistory: boolean;
  businessSegments: Array<{ id: string; name: string }>;
}

const KPI_COVERAGE_CACHE_REVISION = "owner-scopes-v4";

const statusPresentation: Record<KpiMeasurementStatus, { label: string; color: string; border: string }> = {
  "on-track": { label: "On Track", color: "text-emerald-700 bg-emerald-50 border-emerald-200", border: "border-l-emerald-500" },
  "at-risk": { label: "At Risk", color: "text-amber-700 bg-amber-50 border-amber-200", border: "border-l-amber-500" },
  "off-track": { label: "Off Track", color: "text-rose-700 bg-rose-50 border-rose-200", border: "border-l-rose-500" },
  "not-measured": { label: "Not Measured", color: "text-slate-700 bg-slate-50 border-slate-200", border: "border-l-slate-400" },
};

function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function MetricLinks({
  coverage,
  onNavigate,
}: {
  coverage: KpiMetricCoverage;
  onNavigate: (id: string) => void;
}) {
  if (coverage.projectLinks.length === 0) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Unlink size={13} />
        No project link — reported business context
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {coverage.projectLinks.map((link) => (
        <button
          type="button"
          key={`${link.projectId}-${link.basis}`}
          className="w-full rounded-md border bg-white p-2 text-left hover:border-[var(--color-brand-primary)]"
          onClick={(event) => {
            event.stopPropagation();
            onNavigate(link.projectId);
          }}
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-brand-primary)]">{link.projectName}</span>
            <Badge variant="outline" className="text-[10px] capitalize">{link.basis}</Badge>
          </span>
          <span className="mt-1 block text-[11px] text-muted-foreground">{link.reason}</span>
        </button>
      ))}
    </div>
  );
}

const historyKindLabels: Record<string, string> = {
  created: "Created",
  result_correction: "Result correction",
  approved_target_change: "Approved target change",
  target_and_result_change: "Target & result change",
  evidence_update: "Evidence update",
  details_update: "Details update",
};

const snapshotFields: Array<{
  label: string;
  value: (snapshot: Kpi) => string | null | undefined;
  link?: boolean;
}> = [
  { label: "Actual", value: (snapshot) => snapshot.currentValue },
  { label: "Approved target", value: (snapshot) => snapshot.targetValue },
  { label: "Direction", value: (snapshot) => snapshot.improvementDirection },
  { label: "Period", value: (snapshot) => snapshot.reportingPeriod },
  { label: "Unit", value: (snapshot) => snapshot.unit },
  { label: "Evidence source", value: (snapshot) => snapshot.dataSource },
  { label: "Evidence URL", value: (snapshot) => snapshot.dataSourceUrl, link: true },
  { label: "Evidence date", value: (snapshot) => snapshot.dataSourceDate },
];

function KpiSnapshot({ title, snapshot }: { title: string; snapshot: Kpi | null }) {
  return (
    <div className="rounded-md border bg-white p-3">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>
      {!snapshot ? (
        <p className="text-xs text-muted-foreground">Unavailable — this is the initial recorded version.</p>
      ) : (
        <dl className="space-y-1.5 text-xs">
          {snapshotFields.map((field) => {
            const value = field.value(snapshot);
            const safeUrl = field.link && value && /^https?:\/\//i.test(value);
            return (
              <div key={field.label} className="grid grid-cols-[7rem_1fr] gap-2">
                <dt className="text-muted-foreground">{field.label}</dt>
                <dd className="min-w-0 break-words font-medium">
                  {safeUrl ? <a href={value!} target="_blank" rel="noopener noreferrer" className="text-[var(--color-brand-primary)] underline">{value}</a> : value || "Awaiting entry"}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

function KpiHistory({ configId, kpiId }: { configId: string; kpiId: string }) {
  const historyQuery = useQuery<{ history: KpiChangeHistory[] }>({
    queryKey: ["kpi-history", configId, kpiId],
    queryFn: async () => {
      const response = await tenantFetch(`/api/kpis/${encodeURIComponent(kpiId)}/history`, {
        headers: { "x-config-id": configId },
      });
      if (!response.ok) throw new Error(`KPI history could not be loaded (${response.status}).`);
      const body = await response.json();
      if (!Array.isArray(body.history)) throw new Error("The KPI history response is incomplete.");
      return body;
    },
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });

  return (
    <div className="mt-4 border-t pt-4" data-testid={`kpi-history-${kpiId}`}>
      <h4 className="flex items-center gap-2 text-sm font-semibold"><History size={15} />Immutable change history</h4>
      {historyQuery.isLoading ? (
        <div className="mt-3 space-y-2" data-testid="loading-kpi-history"><Skeleton className="h-5 w-48" /><Skeleton className="h-28 w-full" /></div>
      ) : historyQuery.isError ? (
        <Alert variant="destructive" className="mt-3">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Change history unavailable</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{(historyQuery.error as Error).message}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => historyQuery.refetch()}><RefreshCw size={13} className="mr-2" />Retry</Button>
          </AlertDescription>
        </Alert>
      ) : historyQuery.data!.history.length === 0 ? (
        <p className="mt-3 rounded-md border border-dashed p-3 text-xs text-muted-foreground">No audit history is recorded for this KPI.</p>
      ) : (
        <div className="mt-3 space-y-4">
          {historyQuery.data!.history.map((entry) => (
            <div key={entry.id} className="rounded-lg border bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{historyKindLabels[entry.changeKind] || entry.changeKind}</Badge>
                {(entry.changeKind === "approved_target_change" || entry.changeKind === "target_and_result_change") && <Badge variant="secondary">Target</Badge>}
                {(entry.changeKind === "result_correction" || entry.changeKind === "target_and_result_change") && <Badge variant="secondary">Result</Badge>}
                <span className="text-xs text-muted-foreground">{new Date(entry.createdAt).toLocaleString()}</span>
              </div>
              <p className="mt-2 text-xs"><span className="font-medium">Actor:</span> {entry.actorId || "Authenticated actor ID unavailable"}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm"><span className="font-medium">Reason:</span> {entry.changeReason}</p>
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <KpiSnapshot title="Previous" snapshot={entry.before} />
                <KpiSnapshot title="New" snapshot={entry.after} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function displayKpiName(name: string): string {
  // Keep provenance in the source/period details, not in the business-facing KPI title.
  return name.replace(/\s+\(modeled\)$/i, "");
}

function displayKpiOrigin(kpi: DbKpi): string {
  if (kpi.entryOrigin === "owner_entered") return "Owner-entered";
  if (/\b(synthetic|modeled|scenario)\b/i.test(kpi.dataSource ?? "")) return "Scenario data · read-only";
  return "Source-fed · read-only; corrections require source review";
}

export function KPIAttributionPanel({ workbench = false }: { workbench?: boolean } = {}) {
  const config = useCompanyConfig();
  const capabilities = useCapabilities();
  const isConfigResolved = useCompanyConfigResolved();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const projectPath = (id: string) => workbench
    ? unifiedWorkbenchRecordPath("project", id)
    : `/project/${encodeURIComponent(id)}`;
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window === "undefined") return "metrics";
    const requested = new URLSearchParams(window.location.search).get("kpiView");
    return requested === "projects" || requested === "gaps" ? requested : "metrics";
  });
  const [selectedWorkbenchKpiId, setSelectedWorkbenchKpiId] = useState<string | null>(null);
  const [configWaitExpired, setConfigWaitExpired] = useState(false);
  const [expandedKpi, setExpandedKpi] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [editor, setEditor] = useState<{ configId: string; record?: DbKpi; projectId?: string; scope?: OwnerKpiScope } | null>(null);
  const [showSpreadsheetImport, setShowSpreadsheetImport] = useState(false);
  const currentContext = useRef({ configId: config.id, resolved: isConfigResolved, canEdit: false });

  useEffect(() => {
    if (isConfigResolved) {
      setConfigWaitExpired(false);
      return;
    }
    const timer = window.setTimeout(() => setConfigWaitExpired(true), 10_000);
    return () => window.clearTimeout(timer);
  }, [isConfigResolved]);

  useEffect(() => {
    setExpandedKpi(null);
    setCategoryFilter("all");
    setProjectFilter("all");
    setDivisionFilter("all");
    setEditor(null);
    setShowSpreadsheetImport(false);
  }, [config.id]);

  const changeTab = (value: string) => {
    setActiveTab(value);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", workbench ? "kpis" : "kpi-tracking");
    if (value === "metrics") url.searchParams.delete("kpiView");
    else url.searchParams.set("kpiView", value);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const query = useQuery<KpiResponse>({
    queryKey: ["kpis", config.id, KPI_COVERAGE_CACHE_REVISION],
    enabled: isConfigResolved,
    queryFn: async () => {
      const response = await tenantFetch("/api/kpis", {
        headers: { "x-config-id": config.id },
      });
      if (!response.ok) throw new Error(`Failed to load KPI coverage (${response.status})`);
      const body = await response.json();
      if (!Array.isArray(body.kpis) || !body.coverage?.summary || !Array.isArray(body.coverage.metrics) || !Array.isArray(body.coverage.projects)) {
        throw new Error("The KPI coverage response is incomplete. Refresh after the project mapping service is available.");
      }
      return body as KpiResponse;
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: false,
  });

  const kpis = query.data?.kpis ?? [];
  const ownerSegments = query.data?.businessSegments ?? [];
  const coverage = query.data?.coverage;
  // Both responses are derived from the same server policy. Requiring both
  // keeps controls closed during tenant switches or if either request is stale.
  const canEdit = capabilities.canEdit && query.data?.canEdit === true;
  const canViewHistory = capabilities.isAuthenticated && capabilities.role !== null
    && capabilities.configId === config.id && !query.isError && query.data?.canViewHistory === true;
  currentContext.current = { configId: config.id, resolved: isConfigResolved, canEdit };
  const openCreate = (projectId?: string) => setEditor({
    configId: config.id, projectId, scope: projectId ? "project" : "organization",
  });
  const canEditRecord = (record: DbKpi) => canEdit && isEditableOwnerKpi(
    record,
    coverage?.metrics.find((metric) => metric.metricId === record.id),
    coverage?.projects ?? [],
    query.data?.businessSegments ?? [],
  );
  const metricCoverage = useMemo(
    () => new Map((coverage?.metrics ?? []).map((metric) => [metric.metricId, metric])),
    [coverage],
  );
  const kpiById = useMemo(() => new Map(kpis.map((kpi) => [kpi.id, kpi])), [kpis]);

  const divisions = useMemo(() => {
    const values = new Map<string, string>();
    for (const project of coverage?.projects ?? []) {
      values.set(project.divisionId || project.divisionName, project.divisionName);
    }
    for (const metric of coverage?.metrics ?? []) {
      if (metric.scope.type === "division" && metric.scope.id) {
        values.set(metric.scope.id, metric.scope.name);
      }
    }
    return Array.from(values, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [coverage]);

  const projectPassesDivision = (project: KpiProjectCoverage) =>
    divisionFilter === "all" || (project.divisionId || project.divisionName) === divisionFilter;

  const visibleProjects = useMemo(
    () => (coverage?.projects ?? []).filter((project) =>
      projectPassesDivision(project) && (projectFilter === "all" || project.projectId === projectFilter)
    ),
    [coverage, divisionFilter, projectFilter],
  );

  const scopedKpis = useMemo(() => {
    const divisionProjectIds = divisionFilter === "all"
      ? null
      : new Set((coverage?.projects ?? [])
          .filter((project) => (project.divisionId || project.divisionName) === divisionFilter)
          .map((project) => project.projectId));

    return kpis.filter((kpi) => {
      const annotation = metricCoverage.get(kpi.id);
      if (!annotation) return false;
      // A project selection is deliberately stricter than a division selection:
      // only an explicit API-provided project link qualifies.
      if (projectFilter !== "all" && !annotation.projectLinks.some((link) => link.projectId === projectFilter)) return false;
      if (divisionFilter !== "all") {
        const hasDivisionScope = annotation.scope.type === "division" && annotation.scope.id === divisionFilter;
        const hasProjectInDivision = annotation.projectLinks.some((link) => divisionProjectIds?.has(link.projectId));
        if (!hasDivisionScope && !hasProjectInDivision) return false;
      }
      return true;
    });
  }, [kpis, metricCoverage, projectFilter, divisionFilter, coverage]);

  const categories = useMemo(
    () => Array.from(new Set(scopedKpis.map((kpi) => kpi.category || "Uncategorized"))).sort(),
    [scopedKpis],
  );

  useEffect(() => {
    if (categoryFilter !== "all" && !categories.includes(categoryFilter)) {
      setCategoryFilter("all");
    }
  }, [categories, categoryFilter]);

  const filteredKpis = useMemo(() => scopedKpis.filter((kpi) => {
    const annotation = metricCoverage.get(kpi.id);
    if (!annotation) return false;
    if (categoryFilter !== "all" && (kpi.category || "Uncategorized") !== categoryFilter) return false;
    return true;
  }), [scopedKpis, metricCoverage, categoryFilter]);
  const displayKpis = useMemo(
    () => filteredKpis.filter((kpi) =>
      hasReportedMetricValue(kpi.currentValue, kpi.unit) ||
      hasReportedMetricValue(kpi.targetValue, kpi.unit)),
    [filteredKpis],
  );
  const visibleMetricIds = useMemo(() => new Set(filteredKpis.map((kpi) => kpi.id)), [filteredKpis]);
  const measurementGapMetrics = useMemo(
    () => (coverage?.metrics ?? []).filter((metric) =>
      visibleMetricIds.has(metric.metricId) &&
      (metric.status === "not-measured" || metric.warnings.length > 0)
    ),
    [coverage, visibleMetricIds],
  );

  const exportCsv = () => {
    const header = [
      "Metric ID", "Name", "Category", "Current", "Baseline", "Target", "Unit",
      "Measured status", "Status reason", "Scope type", "Scope ID", "Scope name",
      "Project IDs", "Project names", "Link basis", "Link reason", "Sources", "Source period",
      "Measurement frequency", "Last measured", "Owning project ID", "Owning division ID",
      "Reporting period", "Improvement direction", "Evidence URL", "Actual availability",
    ];
    const rows = filteredKpis.map((kpi) => {
      const annotation = metricCoverage.get(kpi.id)!;
      return [
        kpi.id, displayKpiName(kpi.name), kpi.category, kpi.currentValue, kpi.baselineValue, kpi.targetValue, kpi.unit,
        annotation.status, annotation.statusReason, annotation.scope.type, annotation.scope.id, annotation.scope.name,
        annotation.projectLinks.map((link) => link.projectId).join("; "),
        annotation.projectLinks.map((link) => link.projectName).join("; "),
        annotation.projectLinks.map((link) => link.basis).join("; "),
        annotation.projectLinks.map((link) => link.reason).join("; "),
        kpi.dataSource, kpi.dataSourceDate, kpi.measurementFrequency, kpi.lastMeasuredDate,
        kpi.projectId, kpi.businessUnitId, kpi.reportingPeriod, kpi.improvementDirection, kpi.dataSourceUrl,
        kpi.currentValue == null ? "Unavailable" : "Recorded",
      ];
    });
    const blob = new Blob([[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `kpi-project-mapping-${config.companySlug || "export"}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const downloadKpiTemplate = () => {
    const blob = new Blob([createKpiWorkbookTemplate()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `project-kpi-template-${config.companySlug || "company"}.xlsx`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  if (!isConfigResolved && configWaitExpired) {
    return (
      <Alert variant="destructive" data-testid="error-company-config-kpis">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Company configuration could not be resolved</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>KPI coverage was not requested because the active company context is unavailable.</p>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              setConfigWaitExpired(false);
              await queryClient.invalidateQueries({ queryKey: ["/api/white-label/active"] });
            }}
          >
            <RefreshCw size={14} className="mr-2" />Retry company context
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!isConfigResolved || query.isLoading) {
    return (
      <div className="space-y-5" data-testid="loading-kpi-coverage">
        <Skeleton className="h-9 w-96 max-w-full" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[1, 2, 3, 4].map((value) => <Skeleton key={value} className="h-24" />)}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <Alert variant="destructive" data-testid="error-kpi-coverage">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>KPI and project mapping could not be loaded</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>{(query.error as Error).message}</p>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}><RefreshCw size={14} className="mr-2" />Retry</Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!coverage) return null;
  const summary = coverage.summary;
  const hasMeasuredTargets = summary.measurable > 0;
  const summaryCards = hasMeasuredTargets
    ? [
        ["On Track", summary.onTrack, "border-l-emerald-500"],
        ["At Risk", summary.atRisk, "border-l-amber-500"],
        ["Off Track", summary.offTrack, "border-l-rose-500"],
        [config.id === ALLIANZ_DEMO_ID ? "Pending Update" : "Not Measured", summary.notMeasured, "border-l-slate-400"],
      ]
    : [
        ["Reported / business metrics", summary.totalMetrics, "border-l-blue-500"],
        ["Projects with context", `${summary.relatedProjects} of ${summary.totalProjects}`, "border-l-violet-500"],
        ["Project-owned KPIs", summary.directProjectMetrics, "border-l-emerald-500"],
        ["Without target / measurement", summary.notMeasured, "border-l-slate-400"],
      ];

  const workbenchOverlays = <>
    {showSpreadsheetImport && canEdit && (
      <KpiSpreadsheetImport
        key={`kpi-import-${config.id}`}
        configId={config.id}
        kpis={kpis}
        metrics={coverage.metrics}
        projects={coverage.projects}
        businessSegments={ownerSegments}
        isActive={() => currentContext.current.configId === config.id && currentContext.current.resolved && currentContext.current.canEdit}
        onClose={() => setShowSpreadsheetImport(false)}
        onImported={async () => {
          await queryClient.invalidateQueries({ queryKey: ["kpis", config.id] });
          if (currentContext.current.configId === config.id) setShowSpreadsheetImport(false);
        }}
      />
    )}
    {editor && editor.configId === config.id && canEdit && (
      <Dialog open onOpenChange={(open) => { if (!open) setEditor(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editor.record ? "Edit owner-entered KPI" : "Add KPI"}</DialogTitle>
            <DialogDescription>
              Add organization, business-segment, or project evidence for {config.companyName}. Source-fed business facts remain read-only and are never overwritten.
            </DialogDescription>
          </DialogHeader>
          <ProjectKpiForm
            key={`${editor.configId}-${editor.record?.id ?? "new"}-${editor.projectId ?? ""}`}
            configId={editor.configId}
            projects={coverage.projects}
            businessSegments={ownerSegments}
            record={editor.record}
            initialProjectId={editor.projectId}
            initialScope={editor.scope}
            isActive={() => currentContext.current.configId === editor.configId && currentContext.current.resolved && currentContext.current.canEdit}
            onCancel={() => setEditor(null)}
            onSaved={async () => {
              await queryClient.invalidateQueries({ queryKey: ["kpis", editor.configId] });
              if (editor.record) await queryClient.invalidateQueries({ queryKey: ["kpi-history", editor.configId, editor.record.id] });
              if (currentContext.current.configId === editor.configId) setEditor((current) => current === editor ? null : current);
            }}
          />
        </DialogContent>
      </Dialog>
    )}
  </>;

  if (workbench) {
    const selectedRecord = displayKpis.find((kpi) => kpi.id === selectedWorkbenchKpiId) ?? displayKpis[0] ?? null;
    const selectedAnnotation = selectedRecord ? metricCoverage.get(selectedRecord.id) : undefined;
    const scopeLabel = (scope: KpiMetricCoverage["scope"]["type"]) => ({
      company: "Organization",
      division: "Business segment",
      project: "Project",
      unresolved: "Unresolved",
    })[scope];
    const toneForStatus = (status: KpiMeasurementStatus) => ({
      "on-track": "positive",
      "at-risk": "pending",
      "off-track": "critical",
      "not-measured": "neutral",
    })[status];
    const selectedPeriod = selectedRecord?.reportingPeriod || selectedRecord?.dataSourceDate || selectedRecord?.lastMeasuredDate || "Period pending";
    const selectedSource = selectedRecord?.dataSource || "Source pending";

    return (
      <div className="uv2-screen-view uv2-kpi-workbench" data-testid="kpi-section">
        {workbenchOverlays}
        <div className="uv2-screen-heading">
          <div>
            <span className="uv2-eyebrow">MEASURE · KPI TRACKING &amp; PROJECT MAPPING</span>
            <h2>KPIs with their mapped work in view</h2>
            <p>Enterprise, segment and project tracking levels remain distinct; a project may contribute to multiple KPIs.</p>
          </div>
          <div className="uv2-kpi-workbench-actions">
            <button className="uv2-button uv2-button--primary uv2-button--small" disabled={!canEdit} title={!canEdit ? "Your tenant role cannot add or edit KPI records." : undefined} onClick={() => openCreate(projectFilter === "all" ? undefined : projectFilter)} type="button"><Plus size={13} />Add KPI</button>
            <button className="uv2-button uv2-button--soft uv2-button--small" disabled={!canEdit} title={!canEdit ? "Your tenant role cannot import KPI records." : undefined} onClick={() => setShowSpreadsheetImport(true)} type="button"><Upload size={13} />Import Excel</button>
            <button className="uv2-button uv2-button--soft uv2-button--small" onClick={downloadKpiTemplate} type="button"><Download size={13} />Template</button>
            <button className="uv2-button uv2-button--soft uv2-button--small" onClick={exportCsv} disabled={filteredKpis.length === 0} type="button"><FileText size={13} />Export</button>
            <button className="uv2-button uv2-button--soft uv2-button--small" onClick={() => query.refetch()} disabled={query.isFetching} type="button"><RefreshCw size={13} className={query.isFetching ? "animate-spin" : ""} />Refresh</button>
          </div>
        </div>

        <div className="uv2-kpi-workbench-meta">
          <span>{summary.totalMetrics} KPI records</span>
          <span>{summary.totalProjects} projects with mapping context</span>
          <span>{summary.notMeasured} pending measurement</span>
        </div>

        {!canEdit && !capabilities.isLoading && (
          <div className="uv2-kpi-readonly" role="status">
            <AlertCircle size={14} />
            <span>{capabilities.isAuthenticated
              ? "KPI records are read-only for your tenant role. Source-fed business facts cannot be edited here."
              : "KPI editing is unavailable until an authorized tenant role is active."}</span>
          </div>
        )}

        <div className="uv2-kpi-workbench-filters" data-testid="kpi-project-filters">
          <label><span>Division</span>
            <select value={divisionFilter} onChange={(event) => { setDivisionFilter(event.target.value); setProjectFilter("all"); }}>
              <option value="all">All divisions</option>
              {divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}
            </select>
          </label>
          <label><span>Project</span>
            <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
              <option value="all">All projects ({(coverage.projects ?? []).filter(projectPassesDivision).length})</option>
              {(coverage.projects ?? []).filter(projectPassesDivision).map((project) => (
                <option key={project.projectId} value={project.projectId}>{project.projectName}</option>
              ))}
            </select>
          </label>
          <span className="uv2-kpi-filter-summary">Showing {displayKpis.length} of {summary.totalMetrics} KPIs</span>
        </div>

        <div className="uv2-work-tabs uv2-kpi-workbench-tabs" role="tablist" aria-label="KPI views">
          {([
            ["metrics", "KPI tracking"],
            ["projects", "Project mapping"],
            ["gaps", "Measurement gaps"],
          ] as const).map(([tab, label]) => (
            <button key={tab} role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? "is-selected" : ""} onClick={() => changeTab(tab)} type="button">{label}</button>
          ))}
          <div className="uv2-tab-spacer" />
        </div>

        {activeTab === "metrics" && (
          <>
          {categories.length > 0 && <div className="uv2-kpi-categories" aria-label="Filter KPI category">
            <span>Category</span>
            <button className={categoryFilter === "all" ? "is-selected" : ""} aria-pressed={categoryFilter === "all"} onClick={() => setCategoryFilter("all")} type="button">All ({scopedKpis.length})</button>
            {categories.map((category) => (
              <button key={category} className={categoryFilter === category ? "is-selected" : ""} aria-pressed={categoryFilter === category} onClick={() => setCategoryFilter(categoryFilter === category ? "all" : category)} type="button">{category} ({scopedKpis.filter((kpi) => (kpi.category || "Uncategorized") === category).length})</button>
            ))}
          </div>}
          <div className="uv2-kpi-screen-grid">
            <div className="uv2-kpi-cards">
              {displayKpis.length === 0
                ? <div className="uv2-empty-kpi"><strong>{filteredKpis.length ? "No current or target values are available" : kpis.length ? "No KPIs match these filters" : "No reported KPI records"}</strong><p>{filteredKpis.length ? "Records without a usable value remain available in Measurement Gaps." : kpis.length ? "Change the division, project or category filter to see more records." : `No KPI data is configured for ${config.companyName}.`}</p></div>
                : displayKpis.map((kpi) => {
                  const annotation = metricCoverage.get(kpi.id);
                  if (!annotation) return null;
                  const presentation = statusPresentation[annotation.status];
                  const statusLabel = config.id === ALLIANZ_DEMO_ID && annotation.status === "not-measured" ? "Pending Update" : presentation.label;
                  const period = kpi.reportingPeriod || kpi.dataSourceDate || kpi.lastMeasuredDate || "Period pending";
                  const source = kpi.dataSource || "Source pending";
                  const selected = selectedRecord?.id === kpi.id;
                  return (
                    <article className="uv2-kpi-workbench-card" key={kpi.id}>
                      <button className={`uv2-kpi-screen-card ${selected ? "is-selected" : ""}`} aria-pressed={selected} onClick={() => setSelectedWorkbenchKpiId(kpi.id)} type="button">
                        <div className="uv2-kpi-card-top"><span className="uv2-kpi-category">{kpi.category || "Uncategorized"}</span><span className={`uv2-status uv2-status--${toneForStatus(annotation.status)}`}>{statusLabel}</span></div>
                        <strong>{displayKpiName(kpi.name)}</strong>
                        <div className="uv2-kpi-values"><span><small>Current</small><b>{formatReportedMetricValue(kpi.currentValue, kpi.unit)}</b></span><span><small>Target</small><b>{kpi.targetValue == null ? "Not supplied" : formatReportedMetricValue(kpi.targetValue, kpi.unit)}</b></span><i>{kpi.improvementDirection ? `${kpi.improvementDirection} is better` : "Direction not supplied"}</i></div>
                        <p>{annotation.statusReason}</p>
                        <div className="uv2-kpi-foot"><span>{scopeLabel(annotation.scope.type)} · {annotation.scope.name}</span><span>{period} · {source}</span></div>
                      </button>
                      {canEditRecord(kpi) && <button className="uv2-kpi-edit-link" onClick={() => setEditor({ configId: config.id, record: kpi })} type="button"><Pencil size={12} />Edit owner-entered KPI</button>}
                    </article>
                  );
                })}
            </div>

            {selectedRecord && selectedAnnotation ? (
              <section className="uv2-kpi-mapped">
                <span className="uv2-eyebrow">MAPPED PROJECTS · {scopeLabel(selectedAnnotation.scope.type).toUpperCase()} KPI</span>
                <h3>{displayKpiName(selectedRecord.name)}</h3>
                <p>{selectedAnnotation.scope.name} · {selectedPeriod} · Source: {selectedSource}</p>
                <div className="uv2-mapped-projects">
                  {selectedAnnotation.projectLinks.map((link) => {
                    const project = coverage.projects.find((item) => item.projectId === link.projectId);
                    return (
                      <button key={`${link.projectId}-${link.basis}`} onClick={() => navigate(projectPath(link.projectId))} type="button">
                        <span className="uv2-mapped-icon"><FolderKanban size={15} /></span>
                        <span><b>{link.projectName}</b><small>{project?.divisionName || "Business segment not supplied"} · {project?.deliveryStatus || "Linked project"}</small></span>
                        <span className={`uv2-link-kind ${link.basis === "direct" ? "is-direct" : ""}`}>{link.basis === "direct" ? "Direct" : "Related"}</span>
                        <ChevronDown size={14} />
                      </button>
                    );
                  })}
                  {selectedAnnotation.projectLinks.length === 0 && <div className="uv2-kpi-no-mapping">No project link — reported business context is not project attribution.</div>}
                </div>
                <div className="uv2-kpi-selected-evidence">
                  <span>{selectedAnnotation.statusReason}</span>
                  {selectedAnnotation.warnings.map((warning) => <span key={warning}>Warning: {warning}</span>)}
                  {selectedRecord.dataSourceUrl && /^https?:\/\//i.test(selectedRecord.dataSourceUrl) && <a href={selectedRecord.dataSourceUrl} target="_blank" rel="noopener noreferrer">View evidence source</a>}
                  {canEditRecord(selectedRecord) && <button className="uv2-button uv2-button--soft uv2-button--small" onClick={() => setEditor({ configId: config.id, record: selectedRecord })} type="button"><Pencil size={12} />Edit KPI</button>}
                  <button className="uv2-kpi-history-toggle" aria-expanded={expandedKpi === selectedRecord.id} onClick={() => setExpandedKpi(expandedKpi === selectedRecord.id ? null : selectedRecord.id)} type="button">{expandedKpi === selectedRecord.id ? "Hide details and history" : "Details and history"} <ChevronDown size={13} /></button>
                  {expandedKpi === selectedRecord.id && (
                    <div className="uv2-kpi-expanded-details">
                      {selectedRecord.description && <p>{selectedRecord.description}</p>}
                      <span>Measurement frequency: {selectedRecord.measurementFrequency || "Awaiting entry"}</span>
                      <span>Last measured: {selectedRecord.lastMeasuredDate || "Awaiting entry"}</span>
                      <span>{displayKpiOrigin(selectedRecord)}</span>
                      {canViewHistory && selectedRecord.entryOrigin === "owner_entered" && <KpiHistory configId={config.id} kpiId={selectedRecord.id} />}
                    </div>
                  )}
                </div>
                <div className="uv2-kpi-accessible">Project links open the linked project record. Direct ownership and related contribution remain distinct.</div>
              </section>
            ) : null}
          </div>
          </>
        )}

        {activeTab === "projects" && (
          <div className="uv2-kpi-project-list">
            <p className="uv2-kpi-accessible">Showing {visibleProjects.length} of {summary.totalProjects} projects. Related context does not imply project ownership or value attribution.</p>
            {visibleProjects.map((project) => {
              const direct = project.directMetricIds.map((id) => kpiById.get(id)).filter(Boolean) as DbKpi[];
              const related = project.relatedMetricIds.map((id) => kpiById.get(id)).filter(Boolean) as DbKpi[];
              return (
                <article className="uv2-kpi-mapped uv2-kpi-project-card" key={project.projectId}>
                  <button className="uv2-kpi-project-title" onClick={() => navigate(projectPath(project.projectId))} type="button"><FolderKanban size={15} /><span><b>{project.projectName}</b><small>{project.divisionName} · {project.deliveryStatus}</small></span><ArrowRight size={13} /></button>
                  {canEdit && <button className="uv2-kpi-edit-link" onClick={() => openCreate(project.projectId)} type="button"><Plus size={12} />Add project KPI</button>}
                  <div className="uv2-kpi-project-metrics">
                    <div><span className="uv2-eyebrow">DIRECT KPIs · {direct.length}</span>{direct.length ? direct.map((metric) => <p key={metric.id}>{displayKpiName(metric.name)}</p>) : <p>No project-owned KPI</p>}</div>
                    <div><span className="uv2-eyebrow">RELATED CONTEXT · {related.length}</span>{related.length ? related.map((metric) => {
                      const link = metricCoverage.get(metric.id)?.projectLinks.find((item) => item.projectId === project.projectId && item.basis === "related");
                      return <p key={metric.id}>{displayKpiName(metric.name)}<small>{link?.reason}</small></p>;
                    }) : <p>No related business metric context</p>}</div>
                  </div>
                  {project.gaps.length > 0 && <div className="uv2-kpi-gap-note">{project.gaps.join(" · ")}</div>}
                </article>
              );
            })}
            {visibleProjects.length === 0 && <div className="uv2-empty-kpi"><strong>No projects match these filters</strong><p>Adjust the division or project filter to review the available mapping.</p></div>}
          </div>
        )}

        {activeTab === "gaps" && (
          <div className="uv2-kpi-project-list">
            <div className="uv2-kpi-readonly"><BookOpen size={14} /><span>Measurement gaps come from recorded coverage. No missing values or project links are inferred.</span></div>
            {measurementGapMetrics.map((metric) => {
              const kpi = kpiById.get(metric.metricId);
              return (
                <article className="uv2-kpi-mapped uv2-kpi-gap-card" key={metric.metricId}>
                  <span className="uv2-eyebrow">{kpi?.category || "KPI"}</span>
                  <h3>{kpi ? displayKpiName(kpi.name) : metric.metricId}</h3>
                  <p>{metric.statusReason}</p>
                  {metric.warnings.map((warning) => <span className="uv2-kpi-gap-note" key={warning}>{warning}</span>)}
                  {kpi && canEditRecord(kpi) && <button className="uv2-kpi-edit-link" onClick={() => setEditor({ configId: config.id, record: kpi })} type="button"><Pencil size={12} />Edit KPI</button>}
                </article>
              );
            })}
            {visibleProjects.filter((project) => project.gaps.length > 0).map((project) => (
              <article className="uv2-kpi-mapped uv2-kpi-gap-card" key={project.projectId}>
                <button className="uv2-kpi-project-title" onClick={() => navigate(projectPath(project.projectId))} type="button"><FolderKanban size={15} /><span><b>{project.projectName}</b><small>{project.divisionName}</small></span><ArrowRight size={13} /></button>
                {project.gaps.map((gap) => <p key={gap}>{gap}</p>)}
                {canEdit && <button className="uv2-kpi-edit-link" onClick={() => openCreate(project.projectId)} type="button"><Plus size={12} />Add project KPI</button>}
              </article>
            ))}
            {measurementGapMetrics.length === 0 && visibleProjects.every((project) => project.gaps.length === 0) && <div className="uv2-empty-kpi"><strong>No recorded measurement or mapping gaps</strong><p>Coverage has no gaps for the selected filters.</p></div>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="kpi-section">
      {workbenchOverlays}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Target className="text-[var(--color-brand-primary)]" />
            KPI Tracking &amp; Project Mapping
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Reported company and segment metrics are business context, not project outcomes. Direct ownership and related context are shown separately.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && <Button size="sm" onClick={() => openCreate(projectFilter === "all" ? undefined : projectFilter)}><Plus size={14} className="mr-2" />Add KPI</Button>}
          {canEdit && <Button variant="outline" size="sm" onClick={() => setShowSpreadsheetImport(true)}><Upload size={14} className="mr-2" />Import Excel</Button>}
          <Button variant="outline" size="sm" onClick={downloadKpiTemplate}><Download size={14} className="mr-2" />Excel template</Button>
          <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
            <RefreshCw size={14} className={`mr-2 ${query.isFetching ? "animate-spin" : ""}`} />Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={filteredKpis.length === 0}>
            <FileText size={14} className="mr-2" />Export CSV
          </Button>
        </div>
      </div>

      {!canEdit && !capabilities.isLoading && (
        <Alert data-testid="kpi-read-only-notice">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>KPI records are read-only</AlertTitle>
          <AlertDescription>
            {capabilities.isAuthenticated
              ? "Your tenant role can view KPI coverage but cannot create or edit owner-entered KPIs."
              : "KPI editing is temporarily unavailable for this tenant."}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="kpi-summary-strip">
        {summaryCards.map(([label, value, border], index) => (
          <Card key={String(label)} className={`border-l-4 ${border}`} data-testid={`kpi-summary-${index}`}>
            <CardContent className="p-4">
              <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Portfolio total</div>
              <div className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
              <div className="mt-1 text-2xl font-bold" data-testid={`kpi-summary-value-${index}`}>{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {!hasMeasuredTargets && summary.totalMetrics > 0 && (
        <Alert>
          <BookOpen className="h-4 w-4" />
          <AlertTitle>These are reported facts, not delivery results</AlertTitle>
          <AlertDescription>
            No metric currently has enough target and measurement data for delivery classification. No green status has been inferred.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2 rounded-lg border bg-slate-50 p-3" data-testid="kpi-project-filters">
        <label className="text-xs font-medium">
          <span className="mr-2 text-muted-foreground">Division</span>
          <select
            className="rounded border bg-white px-2 py-1.5"
            value={divisionFilter}
            onChange={(event) => {
              setDivisionFilter(event.target.value);
              setProjectFilter("all");
            }}
          >
            <option value="all">All divisions</option>
            {divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium">
          <span className="mr-2 text-muted-foreground">Project</span>
          <select className="max-w-72 rounded border bg-white px-2 py-1.5" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
            <option value="all">All projects ({(coverage.projects ?? []).filter(projectPassesDivision).length})</option>
            {(coverage.projects ?? []).filter(projectPassesDivision).map((project) => (
              <option key={project.projectId} value={project.projectId}>{project.projectName}</option>
            ))}
          </select>
        </label>
      </div>

      <Tabs value={activeTab} onValueChange={changeTab}>
        <TabsList>
          <TabsTrigger value="metrics"><BarChart3 size={15} className="mr-2" />KPI Tracking <Badge variant="secondary" className="ml-2">{displayKpis.length}</Badge></TabsTrigger>
          <TabsTrigger value="projects"><FolderKanban size={15} className="mr-2" />Project Mapping <Badge variant="secondary" className="ml-2">{visibleProjects.length}</Badge></TabsTrigger>
          <TabsTrigger value="gaps"><AlertCircle size={15} className="mr-2" />Measurement Gaps</TabsTrigger>
        </TabsList>

        <TabsContent value="metrics" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={categoryFilter === "all" ? "default" : "outline"} onClick={() => setCategoryFilter("all")}>All ({scopedKpis.length})</Button>
            {categories.map((category) => (
              <Button key={category} size="sm" variant={categoryFilter === category ? "default" : "outline"} onClick={() => setCategoryFilter(category)}>
                {category} ({scopedKpis.filter((kpi) => (kpi.category || "Uncategorized") === category).length})
              </Button>
            ))}
          </div>

          {kpis.length === 0 ? (
            <div className="rounded-lg border border-dashed p-12 text-center">
              <h3 className="font-semibold">No reported KPI records</h3>
              <p className="mt-1 text-sm text-muted-foreground">No KPI data is configured for {config.companyName}.</p>
            </div>
          ) : filteredKpis.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              No metrics match the selected project, division, and category filters.
            </div>
          ) : displayKpis.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              No current or target values are available for these records. See Measurement Gaps for details.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {displayKpis.map((kpi) => {
                const annotation = metricCoverage.get(kpi.id)!;
                const basePresentation = statusPresentation[annotation.status];
                const presentation = config.id === ALLIANZ_DEMO_ID && annotation.status === "not-measured"
                  ? { ...basePresentation, label: "Pending Update" }
                  : basePresentation;
                const expanded = expandedKpi === kpi.id;
                return (
                  <motion.div key={kpi.id} layout>
                    <Card className={`border-l-4 ${presentation.border}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <Badge variant="outline">{kpi.category || "Uncategorized"}</Badge>
                          <Badge
                            variant="outline"
                            className={presentation.color}
                            data-testid={annotation.status === "not-measured" ? `kpi-status-unknown-${kpi.id}` : `kpi-status-${kpi.id}`}
                          >
                            {presentation.label}
                          </Badge>
                        </div>
                        <h3 className="mt-3 font-semibold">{displayKpiName(kpi.name)}</h3>
                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="text-2xl font-bold">{formatReportedMetricValue(kpi.currentValue, kpi.unit)}</span>
                          {kpi.targetValue != null && <span className="text-xs text-muted-foreground">target {formatReportedMetricValue(kpi.targetValue, kpi.unit)}</span>}
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">{annotation.statusReason}</p>
                        {kpi.projectId && kpi.currentValue === null && <p className="mt-1 text-xs text-muted-foreground">Actual unavailable — no measurement recorded.</p>}
                        <div className="mt-3 rounded-md bg-slate-50 p-2 text-xs">
                          <span className="font-medium">{annotation.scope.type === "company" ? "Organization" : annotation.scope.type === "division" ? "Business segment" : annotation.scope.type === "project" ? "Project" : "Unresolved"} scope:</span> {annotation.scope.name}
                        </div>
                        <div className="mt-2 text-[11px] text-muted-foreground" data-testid={`kpi-origin-${kpi.id}`}>
                          {displayKpiOrigin(kpi)}
                        </div>
                        <div className="mt-3 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">Period/source:</span>{" "}
                          {[kpi.reportingPeriod || kpi.dataSourceDate || kpi.lastMeasuredDate || "Period pending", kpi.dataSource || "Source pending"].join(" · ")}
                        </div>
                        {kpi.improvementDirection && <p className="mt-2 text-xs text-muted-foreground">Improvement direction: {kpi.improvementDirection} is better</p>}
                        {kpi.dataSourceUrl && /^https?:\/\//i.test(kpi.dataSourceUrl) && <a href={kpi.dataSourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 block text-xs text-[var(--color-brand-primary)] underline">View evidence source</a>}
                        {canEditRecord(kpi) && <Button className="mt-3" size="sm" variant="outline" onClick={() => setEditor({ configId: config.id, record: kpi })}><Pencil size={13} className="mr-2" />Edit KPI</Button>}
                        <div className="mt-3"><MetricLinks coverage={annotation} onNavigate={(id) => navigate(projectPath(id))} /></div>
                        <button type="button" className="mt-3 flex w-full justify-center text-muted-foreground" onClick={() => setExpandedKpi(expanded ? null : kpi.id)} aria-expanded={expanded}>
                          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </button>
                        <AnimatePresence>
                          {expanded && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                              <div className="mt-2 space-y-2 border-t pt-3 text-xs text-muted-foreground">
                                {kpi.description && <p>{kpi.description}</p>}
                                <p>Measurement frequency: {kpi.measurementFrequency || "Awaiting entry"}</p>
                                <p>Last measured: {kpi.lastMeasuredDate || "Awaiting entry"}</p>
                                {annotation.warnings.map((warning) => <p key={warning} className="text-amber-700">Warning: {warning}</p>)}
                                {canViewHistory && kpi.entryOrigin === "owner_entered" && <KpiHistory configId={config.id} kpiId={kpi.id} />}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="projects" className="mt-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Showing {visibleProjects.length} of {summary.totalProjects} projects. Related context does not imply project ownership or value attribution.</p>
          </div>
          {visibleProjects.map((project) => {
            const direct = project.directMetricIds.map((id) => kpiById.get(id)).filter(Boolean) as DbKpi[];
            const related = project.relatedMetricIds.map((id) => kpiById.get(id)).filter(Boolean) as DbKpi[];
            return (
              <Card key={project.projectId} className="border-l-4 border-l-slate-300" data-testid={`project-mapping-row-${project.projectId}`}>
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <button type="button" className="text-left" onClick={() => navigate(projectPath(project.projectId))}>
                      <h3 className="font-semibold text-[var(--color-brand-primary)] hover:underline">{project.projectName}</h3>
                      <p className="text-xs text-muted-foreground">{project.divisionName}</p>
                    </button>
                    <ProjectStatusBadge status={project.deliveryStatus} />
                  </div>
                  {canEdit && <Button className="mt-3" variant="outline" size="sm" onClick={() => openCreate(project.projectId)}><Plus size={13} className="mr-2" />Add project KPI</Button>}
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div>
                      <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Direct KPIs ({direct.length})</div>
                      {direct.length ? direct.map((metric) => <div key={metric.id} className="mb-1 text-sm"><Link2 size={12} className="mr-1 inline" />{displayKpiName(metric.name)}</div>) : <p className="text-sm text-muted-foreground">No project-owned KPI</p>}
                    </div>
                    <div>
                      <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Related context ({related.length})</div>
                      {related.length ? related.map((metric) => {
                        const link = metricCoverage.get(metric.id)?.projectLinks.find((item) => item.projectId === project.projectId && item.basis === "related");
                        return <div key={metric.id} className="mb-2 text-sm"><div>{displayKpiName(metric.name)}</div><div className="text-xs text-muted-foreground">{link?.reason}</div></div>;
                      }) : <p className="text-sm text-muted-foreground">No related business metric context</p>}
                    </div>
                  </div>
                  {project.gaps.length > 0 && <div className="mt-3 rounded bg-amber-50 p-2 text-xs text-amber-800">{project.gaps.join(" · ")}</div>}
                </CardContent>
              </Card>
            );
          })}
          {visibleProjects.length === 0 && <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">No projects match the selected filters.</div>}
        </TabsContent>

        <TabsContent value="gaps" className="mt-4 space-y-4">
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Measurement gaps from recorded coverage</AlertTitle>
            <AlertDescription>Missing targets, measurements, project ownership, and invalid links are listed without generated suggestions.</AlertDescription>
          </Alert>
          {measurementGapMetrics.map((metric) => {
            const kpi = kpiById.get(metric.metricId);
            return (
              <Card key={metric.metricId}>
                <CardContent className="p-4">
                  <div className="font-medium">{kpi?.name || metric.metricId}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{metric.statusReason}</div>
                  {metric.warnings.map((warning) => <div key={warning} className="mt-1 text-xs text-amber-700">{warning}</div>)}
                  {kpi && canEditRecord(kpi) && <Button className="mt-3" size="sm" variant="outline" onClick={() => setEditor({ configId: config.id, record: kpi })}>Edit KPI</Button>}
                </CardContent>
              </Card>
            );
          })}
          {visibleProjects.filter((project) => project.gaps.length > 0).map((project) => (
            <Card key={project.projectId}>
              <CardContent className="p-4">
                <button className="font-medium text-[var(--color-brand-primary)] hover:underline" onClick={() => navigate(projectPath(project.projectId))}>{project.projectName}</button>
                {project.gaps.map((gap) => <div key={gap} className="mt-1 text-sm text-muted-foreground">{gap}</div>)}
                {canEdit && <Button className="mt-3" size="sm" variant="outline" onClick={() => openCreate(project.projectId)}>Add project KPI</Button>}
              </CardContent>
            </Card>
          ))}
          {measurementGapMetrics.length === 0 && visibleProjects.every((project) => project.gaps.length === 0) && (
            <div className="rounded-lg border border-dashed p-10 text-center"><CheckCircle2 className="mx-auto mb-2 text-emerald-600" /><p className="text-sm">No recorded measurement or mapping gaps.</p></div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}