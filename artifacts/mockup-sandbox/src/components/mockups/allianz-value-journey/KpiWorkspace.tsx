import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import {
  Activity, ArrowRight, BarChart3, Bell,
  BriefcaseBusiness, Building2, Check, ChevronDown, ChevronRight, CircleAlert, CircleHelp,
  Clock3, FileText, FolderKanban, LayoutDashboard, Plus, Search, ShieldCheck, SlidersHorizontal,
  Target, TrendingDown, TrendingUp, X,
} from "lucide-react";
import "./kpi-workspace.css";

export type KpiAssociationKind = "Enterprise" | "Segment" | "Project" | "Business Case" | "Opportunity";
export type KpiTrackingLevel = "Enterprise" | "Segment" | "Project";
type Scope = KpiAssociationKind;
type TrackingLevel = KpiTrackingLevel;
type WorkspaceLevel = TrackingLevel | "All";
type Direction = "Higher is better" | "Lower is better";
type MetricState = "On Track" | "Needs Attention" | "Off Track" | "Needs Target";
export type KpiAssociationRecord = { id: string; name: string; segment?: string; stream?: string; kind: Exclude<KpiAssociationKind, "Enterprise"> };
export type KpiAssociation = { id: string; name: string; kind: Scope; segment?: string; stream?: string };
export type KpiMeasure = {
  id: string;
  name: string;
  category: string;
  objective: string;
  scope: Scope;
  scopeId: string;
  scopeName: string;
  /** Optional for compatibility with existing records; Business Cases and Opportunities default to Project. */
  trackingLevel?: TrackingLevel;
  /** Full relationship set. When absent, the legacy scope/scopeId association is the primary relationship. */
  associations?: KpiAssociation[];
  segment?: string;
  stream?: string;
  projectId?: string;
  businessCaseId?: string;
  opportunityId?: string;
  baseline: number | null;
  target: number | null;
  current: number | null;
  unit: string;
  direction: Direction;
  period: string;
  owner: string;
  description: string;
};
type Measure = KpiMeasure;
type Draft = Omit<Measure, "id" | "scopeName" | "segment" | "stream" | "projectId" | "businessCaseId" | "opportunityId">;
type View = "tracking" | "mapping" | "gaps";

export type KpiWorkspaceProps = {
  /** Existing segment, project, business case and opportunity choices mapped from parent app state. */
  associationRecords?: KpiAssociationRecord[];
  /** Current tenant's enterprise identity; defaults to Allianz Group in the standalone design preview. */
  enterpriseAssociation?: { id: string; name: string };
  /** Current company-wide KPI records provided by the parent scope. */
  kpis?: KpiMeasure[];
  /** Parent-owned state callback. Without it, edits stay in this isolated component session. */
  onSaveKpi?: (kpi: KpiMeasure) => void;
  /** Parent-owned deletion callback. Without it, deletion remains local to this preview session. */
  onDeleteKpi?: (id: string) => void;
  /** Navigate to the owning Enterprise, Segment, Project, Business Case, or Opportunity record. */
  onOpenAssociation?: (association: KpiAssociation) => void;
};

const associationScopes: Scope[] = ["Enterprise", "Segment", "Project", "Business Case", "Opportunity"];
const trackingLevels: TrackingLevel[] = ["Enterprise", "Segment", "Project"];
const levels: WorkspaceLevel[] = ["All", ...trackingLevels];

const seedMeasures: Measure[] = [
  {
    id: "kpi-group-cash", name: "Annual cash conversion", category: "Value realization",
    objective: "Convert released operating capacity into accountable cash outcomes.",
    scope: "Enterprise", scopeId: "allianz-group", scopeName: "Allianz Group",
    baseline: 0, target: 2.2, current: 1.78, unit: "€M", direction: "Higher is better",
    period: "FY2026", owner: "Group Value Office",
    description: "Annual policy-servicing capacity converted into accountable cash outcomes. Link the operating measure to its originating business case and finance-approved value.",
    businessCaseId: "bc-policy", stream: "Policy servicing",
  },
  {
    id: "kpi-policy-containment", name: "Self-service containment", category: "Customer operations",
    objective: "Resolve a greater share of eligible service changes without manual handling.",
    scope: "Segment", scopeId: "seg-commercial", scopeName: "Commercial & Specialty",
    segment: "Commercial & Specialty", stream: "Policy servicing",
    baseline: 10, target: 15, current: 14, unit: "%", direction: "Higher is better",
    period: "Q3 2026", owner: "Head of Policy Servicing",
    description: "Share of eligible policy changes completed without a handler. Report alongside repeat-contact and quality guardrails.",
    businessCaseId: "bc-policy",
  },
  {
    id: "kpi-project-aht", name: "Policy-change handling time", category: "Delivery",
    objective: "Reduce time spent handling assisted policy changes.",
    scope: "Project", scopeId: "pr-policy", scopeName: "Policy Amendment Automation",
    segment: "Commercial & Specialty", stream: "Policy servicing", projectId: "pr-policy",
    baseline: 8.4, target: 7.1, current: 7.4, unit: "min", direction: "Lower is better",
    period: "Q3 2026", owner: "Policy Operations Lead",
    description: "Measured minutes per eligible assisted policy change. Exclude self-service completions; record contact-mix shifts separately.",
  },
  {
    id: "kpi-claims-assignment", name: "Time to first claims assignment", category: "Customer operations",
    objective: "Assign eligible claims to the appropriate handling team sooner.",
    scope: "Business Case", scopeId: "bc-claims", scopeName: "Claims intake triage",
    segment: "Property & Casualty", stream: "Claims cycle", businessCaseId: "bc-claims",
    baseline: 5.2, target: 3.5, current: 4.4, unit: "days", direction: "Lower is better",
    period: "Q3 2026", owner: "Claims Operations",
    description: "Median time from first notice to assignment. Route priority and severity separately so the average does not hide high-risk delays.",
  },
  {
    id: "kpi-broker-onboarding", name: "Broker onboarding completion", category: "Digital distribution",
    objective: "Reduce avoidable effort in the broker onboarding journey.",
    scope: "Opportunity", scopeId: "opp-digital", scopeName: "Broker experience redesign",
    segment: "Commercial & Specialty", stream: "Digital distribution", opportunityId: "opp-digital",
    baseline: 62, target: 80, current: 72, unit: "%", direction: "Higher is better",
    period: "Q3 2026", owner: "Distribution Experience",
    description: "Share of eligible broker onboarding journeys reaching completion within the planned service window.",
  },
  {
    id: "kpi-segment-quality", name: "Repeat-contact rate", category: "Customer operations",
    objective: "Reduce repeat servicing contacts without increasing unresolved cases.",
    scope: "Segment", scopeId: "seg-commercial", scopeName: "Commercial & Specialty",
    segment: "Commercial & Specialty", stream: "Policy servicing",
    baseline: 18.4, target: 15, current: 16.1, unit: "%", direction: "Lower is better",
    period: "Q3 2026", owner: "Customer Operations",
    description: "Contacts repeated for the same servicing request within seven days. Read with complaints and first-contact resolution.",
    businessCaseId: "bc-policy",
  },
  {
    id: "kpi-project-quality", name: "Quality-review pass rate", category: "Risk & quality",
    objective: "Maintain policy-change quality as digital handling expands.",
    scope: "Project", scopeId: "pr-policy", scopeName: "Policy Amendment Automation",
    segment: "Commercial & Specialty", stream: "Policy servicing", projectId: "pr-policy",
    baseline: 96.1, target: 98, current: 97.6, unit: "%", direction: "Higher is better",
    period: "Q3 2026", owner: "Policy Quality Lead",
    description: "Sampled policy changes passing first-line quality review. Escalation decisions remain with authorized underwriting reviewers.",
  },
  {
    id: "kpi-resilience-ready", name: "Service recovery readiness", category: "Operational resilience",
    objective: "Prepare the operation to restore customer service after a material technology incident.",
    scope: "Opportunity", scopeId: "opp-resilience", scopeName: "Technology resilience assessment",
    segment: "Technology", stream: "Technology foundations", opportunityId: "opp-resilience",
    baseline: 54, target: 80, current: 61, unit: "%", direction: "Higher is better",
    period: "Q3 2026", owner: "Technology Resilience",
    description: "Critical servicing journeys with a current, tested restoration procedure and a named business owner.",
  },
];

const emptyDraft = (scope: TrackingLevel, enterpriseId = "allianz-group"): Draft => ({
  name: "",
  category: "Value realization",
  objective: "",
  trackingLevel: scope,
  scope,
  scopeId: scope === "Enterprise" ? enterpriseId : "",
  associations: [],
  baseline: null,
  target: null,
  current: null,
  unit: "%",
  direction: "Higher is better",
  period: "FY2026",
  owner: "",
  description: "",
});

function trackingLevelFor(metric: Measure): TrackingLevel {
  return metric.trackingLevel ?? (metric.scope === "Business Case" || metric.scope === "Opportunity" ? "Project" : metric.scope);
}

function associationsFor(
  metric: Measure,
  records: KpiAssociationRecord[],
  enterprise: { id: string; name: string },
): KpiAssociation[] {
  if (metric.associations?.length) return metric.associations;
  const options: KpiAssociation[] = [{
    id: metric.scope === "Enterprise" ? (metric.scopeId || enterprise.id) : metric.scopeId,
    name: metric.scope === "Enterprise" ? enterprise.name : metric.scopeName,
    kind: metric.scope,
    segment: metric.segment,
    stream: metric.stream,
  }];
  const legacyLinks: [Exclude<Scope, "Enterprise">, string | undefined][] = [
    ["Project", metric.projectId],
    ["Business Case", metric.businessCaseId],
    ["Opportunity", metric.opportunityId],
  ];
  for (const [kind, id] of legacyLinks) {
    if (!id || options.some((item) => item.kind === kind && item.id === id)) continue;
    const record = records.find((item) => item.kind === kind && item.id === id);
    if (record) options.push({ id, name: record.name, kind, segment: record.segment, stream: record.stream });
  }
  return options;
}

function statusFor(metric: Measure): MetricState {
  if (metric.target == null || metric.baseline == null || metric.current == null) return "Needs Target";
  const distance = Math.abs(metric.target - metric.baseline);
  if (distance === 0) return metric.direction === "Higher is better"
    ? (metric.current >= metric.target ? "On Track" : "Off Track")
    : (metric.current <= metric.target ? "On Track" : "Off Track");
  const achieved = metric.direction === "Higher is better"
    ? (metric.current - metric.baseline) / (metric.target - metric.baseline)
    : (metric.baseline - metric.current) / (metric.baseline - metric.target);
  return achieved >= 0.7 ? "On Track" : achieved >= 0.35 ? "Needs Attention" : "Off Track";
}

function numericValue(value: number | null, unit: string) {
  if (value == null) return "—";
  const formatted = Math.abs(value) >= 1_000
    ? new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value)
    : new Intl.NumberFormat("en", { maximumFractionDigits: Number.isInteger(value) ? 0 : 1 }).format(value);
  return unit === "€M" ? `€${formatted}M` : `${formatted}${unit === "%" ? "%" : ` ${unit}`}`;
}

function progressFor(metric: Measure) {
  if (metric.target == null || metric.baseline == null || metric.current == null || metric.target === metric.baseline) return null;
  const ratio = metric.direction === "Higher is better"
    ? (metric.current - metric.baseline) / (metric.target - metric.baseline)
    : (metric.baseline - metric.current) / (metric.baseline - metric.target);
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}

function ScopeMark({ scope }: { scope: Scope }) {
  if (scope === "Enterprise") return <Building2 aria-hidden="true" />;
  if (scope === "Segment") return <Target aria-hidden="true" />;
  if (scope === "Project") return <FolderKanban aria-hidden="true" />;
  if (scope === "Business Case") return <BriefcaseBusiness aria-hidden="true" />;
  return <Activity aria-hidden="true" />;
}

function valueName(metric: Measure) {
  return metric.scope === "Enterprise" ? "Enterprise" : metric.scope === "Segment" ? `Segment · ${metric.scopeName}` :
    metric.scope === "Project" ? `Project · ${metric.scopeName}` :
      metric.scope === "Business Case" ? `Business Case · ${metric.scopeName}` : `Opportunity · ${metric.scopeName}`;
}

export function KpiWorkspace({ associationRecords = [], enterpriseAssociation = { id: "allianz-group", name: "Allianz Group" }, kpis, onSaveKpi, onDeleteKpi, onOpenAssociation }: KpiWorkspaceProps = {}) {
  const [localMeasures, setLocalMeasures] = useState<Measure[]>(() => kpis ?? seedMeasures);
  const measures = kpis ?? localMeasures;
  const [notices, setNotices] = useState<{ id: number; title: string; detail: string; time: string }[]>([]);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [scope, setScope] = useState<WorkspaceLevel>("All");
  const [view, setView] = useState<View>("tracking");
  const [search, setSearch] = useState("");
  const [periodFilter, setPeriodFilter] = useState("All periods");
  const [editing, setEditing] = useState<Measure | null | "new">(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft("Project"));
  const [selectedId, setSelectedId] = useState<string | null>(seedMeasures[0]?.id ?? null);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const enterpriseRecord: KpiAssociation = { ...enterpriseAssociation, kind: "Enterprise" };
  const associationOptions: KpiAssociation[] = useMemo(() => [
    enterpriseRecord,
    ...associationRecords.map((record) => ({ ...record, kind: record.kind })),
  ], [associationRecords, enterpriseAssociation.id, enterpriseAssociation.name]);

  useEffect(() => {
    if (!editing) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      openerRef.current?.focus();
    };
  }, [editing]);

  const availableLinks = useMemo(() => associationRecords.filter((item) => draft.scope !== "Enterprise" && item.kind === draft.scope), [associationRecords, draft.scope]);
  const associated = useMemo(() => {
    if (draft.scope === "Enterprise") return enterpriseRecord;
    return availableLinks.find((item) => item.id === draft.scopeId);
  }, [availableLinks, draft.scope, draft.scopeId, enterpriseAssociation]);
  const additionalAssociations = draft.associations ?? [];

  const visibleMeasures = useMemo(() => measures.filter((item) => {
    const matchScope = scope === "All" || trackingLevelFor(item) === scope;
    const matchPeriod = periodFilter === "All periods" || item.period === periodFilter;
    const needle = search.trim().toLocaleLowerCase();
    const linkedNames = associationsFor(item, associationRecords, enterpriseAssociation).flatMap((association) => [association.kind, association.name]);
    const matchSearch = !needle || [item.name, item.objective, item.category, item.scopeName, item.segment, item.stream, item.owner, ...linkedNames]
      .some((field) => field?.toLocaleLowerCase().includes(needle));
    const matchTab = view !== "gaps" || item.target == null || item.baseline == null || item.current == null;
    const matchMapping = view !== "mapping" || associationsFor(item, associationRecords, enterpriseAssociation).some((association) => association.kind === "Project");
    return matchScope && matchPeriod && matchSearch && matchTab && matchMapping;
  }).sort((a, b) => {
    const rank: Record<MetricState, number> = { "Needs Target": 0, "Off Track": 1, "Needs Attention": 2, "On Track": 3 };
    return rank[statusFor(a)] - rank[statusFor(b)] || a.name.localeCompare(b.name);
  }), [associationRecords, enterpriseAssociation, measures, periodFilter, scope, search, view]);

  const totals = useMemo(() => {
    const distribution = { "On Track": 0, "Needs Attention": 0, "Off Track": 0, "Needs Target": 0 };
    for (const metric of measures) distribution[statusFor(metric)] += 1;
    return { count: measures.length, distribution };
  }, [measures]);
  const distribution = useMemo(() => {
    const value = { "On Track": 0, "Needs Attention": 0, "Off Track": 0, "Needs Target": 0 };
    for (const metric of visibleMeasures) value[statusFor(metric)] += 1;
    return value;
  }, [visibleMeasures]);

  const scopeCounts = useMemo(() => Object.fromEntries(trackingLevels.map((name) => [name, measures.filter((item) => trackingLevelFor(item) === name).length])) as Record<TrackingLevel, number>, [measures]);

  const changeScope = (next: WorkspaceLevel) => {
    setScope(next);
    setView("tracking");
    const first = measures.find((item) => next === "All" || trackingLevelFor(item) === next);
    setSelectedId(first?.id ?? null);
  };

  const changePrimaryAssociation = (nextScope: Scope) => {
    const nextLink = associationOptions.find((item) => item.kind === nextScope);
    setDraft((current) => {
      const previousPrimary = associationOptions.find((item) => item.kind === current.scope && item.id === current.scopeId);
      const nextAdditional = [...(current.associations ?? [])];
      if (previousPrimary && (previousPrimary.kind !== nextScope || previousPrimary.id !== nextLink?.id) &&
        !nextAdditional.some((item) => item.kind === previousPrimary.kind && item.id === previousPrimary.id)) {
        nextAdditional.push(previousPrimary);
      }
      return {
        ...current,
        scope: nextScope,
        scopeId: nextLink?.id ?? "",
        associations: nextAdditional.filter((item) =>
          !nextLink || item.kind !== nextLink.kind || item.id !== nextLink.id),
      };
    });
  };

  const changePrimaryAssociationRecord = (nextId: string) => {
    const nextRecord = associationOptions.find((item) => item.kind === draft.scope && item.id === nextId);
    const previousRecord = associationOptions.find((item) => item.kind === draft.scope && item.id === draft.scopeId);
    setDraft((current) => {
      const nextAdditional = [...(current.associations ?? [])];
      if (previousRecord && previousRecord.id !== nextId &&
        !nextAdditional.some((item) => item.kind === previousRecord.kind && item.id === previousRecord.id)) {
        nextAdditional.push(previousRecord);
      }
      return {
        ...current,
        scopeId: nextRecord?.id ?? nextId,
        associations: nextAdditional.filter((item) => !nextRecord || item.kind !== nextRecord.kind || item.id !== nextRecord.id),
      };
    });
  };

  const toggleAssociation = (link: KpiAssociation) => {
    setDraft((current) => {
      const currentLinks = current.associations ?? [];
      const exists = currentLinks.some((item) => item.kind === link.kind && item.id === link.id);
      return {
        ...current,
        associations: exists
          ? currentLinks.filter((item) => item.kind !== link.kind || item.id !== link.id)
          : [...currentLinks, link],
      };
    });
  };

  const startCreate = (trigger: HTMLButtonElement | null = null) => {
    openerRef.current = trigger;
    const chosenScope = scope === "All" ? "Enterprise" : scope;
    setError("");
    setDraft(emptyDraft(chosenScope, enterpriseAssociation.id));
    setEditing("new");
  };

  const startEdit = (measure: Measure, trigger: HTMLButtonElement | null) => {
    openerRef.current = trigger;
    setError("");
    setDraft({
      name: measure.name, category: measure.category, objective: measure.objective,
      trackingLevel: trackingLevelFor(measure), scope: measure.scope, scopeId: measure.scopeId,
      associations: associationsFor(measure, associationRecords, enterpriseAssociation).filter((association) =>
        association.kind !== measure.scope || association.id !== measure.scopeId),
      baseline: measure.baseline,
      target: measure.target, current: measure.current, unit: measure.unit,
      direction: measure.direction, period: measure.period, owner: measure.owner,
      description: measure.description,
    });
    setEditing(measure);
  };

  const saveMeasure = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim() || !draft.category.trim() || !draft.unit.trim() || !draft.owner.trim() || !draft.period.trim()) {
      setError("Complete the KPI name, category, unit, reporting period and accountable owner.");
      return;
    }
    if (!associated && draft.scope !== "Enterprise") {
      setError("Choose the record this KPI should measure.");
      return;
    }
    if (draft.baseline != null && draft.target != null &&
      (draft.direction === "Higher is better" ? draft.target <= draft.baseline : draft.target >= draft.baseline)) {
      setError(draft.direction === "Higher is better"
        ? "For this improvement direction, the target should be greater than the baseline."
        : "For this improvement direction, the target should be less than the baseline.");
      return;
    }
    const link = draft.scope === "Enterprise" ? enterpriseRecord : associated!;
    const primary: KpiAssociation = {
      id: link.id,
      name: link.name,
      kind: draft.scope,
      segment: link.segment,
      stream: link.stream,
    };
    const linkedRecords = [primary, ...(draft.associations ?? [])].filter((association, index, all) =>
      all.findIndex((candidate) => candidate.kind === association.kind && candidate.id === association.id) === index);
    const common = {
      ...draft,
      name: draft.name.trim(),
      objective: draft.objective.trim(),
      category: draft.category.trim(),
      description: draft.description.trim(),
      owner: draft.owner.trim(),
      period: draft.period.trim(),
      unit: draft.unit.trim(),
      trackingLevel: draft.trackingLevel ?? (draft.scope === "Business Case" || draft.scope === "Opportunity" ? "Project" : draft.scope),
      scopeId: link.id,
      scopeName: link.name,
      associations: linkedRecords,
      segment: draft.scope === "Segment" ? link.name : linkedRecords.find((item) => item.kind === "Segment")?.name ?? link.segment,
      stream: link.stream,
      projectId: linkedRecords.find((item) => item.kind === "Project")?.id,
      businessCaseId: linkedRecords.find((item) => item.kind === "Business Case")?.id,
      opportunityId: linkedRecords.find((item) => item.kind === "Opportunity")?.id,
    };
    if (editing && editing !== "new") {
      const updated = { ...common, id: editing.id };
      if (onSaveKpi) onSaveKpi(updated);
      else setLocalMeasures((all) => all.map((item) => item.id === editing.id ? updated : item));
      setSelectedId(editing.id);
      setNotices((all) => [{ id: Date.now(), title: "KPI updated", detail: `${common.name} · ${valueName(updated)}`, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }, ...all].slice(0, 8));
    } else {
      const id = `kpi-${Date.now()}`;
      const created = { ...common, id };
      if (onSaveKpi) onSaveKpi(created);
      else setLocalMeasures((all) => [created, ...all]);
      setSelectedId(id);
      setNotices((all) => [{ id: Date.now(), title: "KPI added", detail: `${common.name} · ${valueName(created)}`, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }, ...all].slice(0, 8));
    }
    setEditing(null);
    setError("");
  };

  const removeMeasure = (metric: Measure) => {
    if (!window.confirm(`Remove “${metric.name}” from this local KPI workspace?`)) return;
    if (onDeleteKpi) onDeleteKpi(metric.id);
    else setLocalMeasures((all) => all.filter((item) => item.id !== metric.id));
    if (selectedId === metric.id) setSelectedId(null);
  };

  const selected = measures.find((metric) => metric.id === selectedId) ?? visibleMeasures[0] ?? null;
  return (
    <div className="ak-app">
      <aside className="ak-sidebar" aria-label="Allianz Value Office navigation">
        <a className="ak-brand" href="/__mockup/preview/allianz-value-journey/ConnectedJourney" aria-label="Allianz Value Office home">
          <span className="ak-brand-mark" aria-hidden="true">A</span>
          <span><b>Allianz</b><small>VALUE OFFICE</small></span>
        </a>
        <div className="ak-nav-label">Workspace</div>
        <a className="ak-nav-link" href="/__mockup/preview/allianz-value-journey/ConnectedJourney"><LayoutDashboard size={16} />Overview</a>
        <a className="ak-nav-link" href="/__mockup/preview/allianz-value-journey/ConnectedJourney"><BriefcaseBusiness size={16} />Business cases</a>
        <a className="ak-nav-link" href="/__mockup/preview/allianz-value-journey/ConnectedJourney"><FolderKanban size={16} />Projects</a>
          <button className="ak-nav-link" onClick={() => changeScope("Segment")}><Building2 size={16} />Segments</button>
        <button className="ak-nav-link is-active" aria-current="page"><Target size={16} />KPIs <span className="ak-nav-count">{totals.count}</span></button>
        <div className="ak-sidebar-rule" />
          <div className="ak-nav-label">Tracking level</div>
          <div className="ak-level-list">{trackingLevels.map((item) => (
          <button className="ak-level-link" key={item} onClick={() => changeScope(item)}>
            <ScopeMark scope={item} /><span>{item}</span><span className="ak-level-count">{scopeCounts[item]}</span>
          </button>
        ))}</div>
          <div className="ak-sidebar-foot">
            <ShieldCheck size={15} /><span>One KPI register<br /><b>3 tracking levels · 5 record types</b></span>
          </div>
      </aside>

      <main className="ak-main">
        <header className="ak-topbar">
          <div className="ak-breadcrumb"><span>Allianz Group</span><ChevronRight size={13} /><b>KPI Tracking &amp; Project Mapping</b></div>
          <div className="ak-top-actions"><span className="ak-cycle"><span />FY2026 planning</span><button className="ak-bell" aria-label="KPI activity" aria-expanded={inboxOpen} onClick={() => setInboxOpen((open) => !open)}><Bell size={16} />{notices.length > 0 && <i>{notices.length}</i>}</button></div>
        </header>

        <div className="ak-page">
          {inboxOpen && <section className="ak-activity-popover" aria-label="KPI activity history"><div className="ak-activity-title"><div><span>Recent activity</span><b>KPI register</b></div><button aria-label="Close activity" onClick={() => setInboxOpen(false)}><X size={15} /></button></div>{notices.length ? notices.map((item) => <article key={item.id}><i /><div><b>{item.title}</b><span>{item.detail}</span></div><time>{item.time}</time></article>) : <p>No KPI changes in this session yet. Saved measurements will appear here.</p>}</section>}
          <header className="ak-page-head">
            <div>
              <div className="ak-kicker"><Target size={14} />VALUE MEASUREMENT</div>
              <h1>KPI Tracking &amp; Project Mapping</h1>
              <p>Set who owns the measure. Link it to Enterprise, Segment, Project, Business Case and Opportunity records without changing that tracking level.</p>
            </div>
            <button className="ak-btn ak-btn-primary" onClick={(event) => startCreate(event.currentTarget)}><Plus size={16} />Create KPI</button>
          </header>

          {error && <div className="ak-error" role="alert"><CircleAlert size={16} />{error}<button aria-label="Dismiss" onClick={() => setError("")}><X size={14} /></button></div>}

          <section className="ak-summary" aria-label="KPI portfolio summary">
          <Summary label="KPIs in view" value={String(visibleMeasures.length)} detail={`${totals.count} in the full register`} tone="blue" icon={<Target />} />
            <Summary label="On track" value={String(distribution["On Track"])} detail="Target progress ≥ 70%" tone="green" icon={<TrendingUp />} />
            <Summary label="Needs attention" value={String(distribution["Needs Attention"])} detail="Target progress 35–69%" tone="amber" icon={<CircleAlert />} />
            <Summary label="Off track" value={String(distribution["Off Track"])} detail="Below agreed target path" tone="red" icon={<TrendingDown />} />
          </section>

          <section className="ak-level-panel" aria-label="KPI tracking level">
            <div className="ak-panel-title">
              <div><div className="ak-section-kicker">Tracking level</div><h2>How is this KPI owned?</h2></div>
              <span className="ak-result-count">{visibleMeasures.length} KPI{visibleMeasures.length === 1 ? "" : "s"} shown</span>
            </div>
            <div className="ak-scope-tabs" role="tablist" aria-label="Filter KPI by tracking level">
              <button className={scope === "All" ? "selected" : ""} aria-pressed={scope === "All"} onClick={() => changeScope("All")}>All levels <b>{totals.count}</b></button>
              {trackingLevels.map((item) => (
                <button key={item} className={scope === item ? "selected" : ""} aria-pressed={scope === item} onClick={() => changeScope(item)}>
                  <ScopeMark scope={item} />{item}<b>{scopeCounts[item]}</b>
                </button>
              ))}
            </div>
          </section>

          <section className="ak-toolbar" aria-label="KPI filters and views">
            <div className="ak-kpi-tabs" role="tablist" aria-label="KPI views">
              <button role="tab" aria-selected={view === "tracking"} className={view === "tracking" ? "selected" : ""} onClick={() => setView("tracking")}><BarChart3 size={15} />KPI Tracking <b>{visibleMeasures.length}</b></button>
              <button role="tab" aria-selected={view === "mapping"} className={view === "mapping" ? "selected" : ""} onClick={() => setView("mapping")}><FolderKanban size={15} />Project Mapping <b>{measures.filter((metric) => associationsFor(metric, associationRecords, enterpriseAssociation).some((association) => association.kind === "Project")).length}</b></button>
              <button role="tab" aria-selected={view === "gaps"} className={view === "gaps" ? "selected" : ""} onClick={() => setView("gaps")}><CircleAlert size={15} />Measurement Gaps <b>{visibleMeasures.filter((metric) => statusFor(metric) === "Needs Target").length}</b></button>
            </div>
            <div className="ak-controls">
              <label className="ak-search"><Search size={15} /><input aria-label="Search KPI records" placeholder="Search KPIs, owners, streams…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
              <label className="ak-period"><Clock3 size={14} /><select aria-label="Reporting period" value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)}><option>All periods</option>{Array.from(new Set(measures.map((metric) => metric.period))).sort().map((period) => <option key={period}>{period}</option>)}</select><ChevronDown size={13} /></label>
            </div>
          </section>

          {scope === "All" && view === "tracking" && (
            <div className="ak-category-row" aria-label="KPI categories">
              <span>Categories</span>
              {Array.from(new Set(measures.map((metric) => metric.category))).sort().map((category) => (
                <button key={category} onClick={() => setSearch(search === category ? "" : category)}>{category}</button>
              ))}
            </div>
          )}

          <div className="ak-workarea">
            <section className="ak-register">
              {visibleMeasures.length ? (
                <div className="ak-measure-grid">{visibleMeasures.map((metric) => (
                  <MeasureCard key={metric.id} metric={metric} trackingLevel={trackingLevelFor(metric)} associations={associationsFor(metric, associationRecords, enterpriseAssociation)} onOpenAssociation={onOpenAssociation} selected={selectedId === metric.id} onOpen={() => setSelectedId(metric.id)} onEdit={(event) => startEdit(metric, event.currentTarget)} />
                ))}</div>
              ) : (
                <div className="ak-empty"><SlidersHorizontal size={24} /><h2>No measures match these filters</h2><p>Try a different reporting period or scope, or add a KPI to this level.</p><button className="ak-btn ak-btn-outline" onClick={() => { setScope("All"); setPeriodFilter("All periods"); setSearch(""); setView("tracking"); }}>Clear filters</button></div>
              )}
              <div className="ak-register-foot"><span>Showing {visibleMeasures.length} of {scope === "All" ? totals.count : scopeCounts[scope]} linked KPIs</span><button className="ak-text-link" onClick={(event) => startCreate(event.currentTarget)}>Add a KPI <ArrowRight size={14} /></button></div>
            </section>
            <aside className="ak-inspector">
              {selected ? (
                <>
                  <div className="ak-inspector-head"><div><div className="ak-section-kicker">Selected measure</div><b>Outcome details</b></div><button aria-label="Edit KPI" title="Edit KPI" onClick={(event) => startEdit(selected, event.currentTarget)}><FileText size={16} /></button></div>
                  <div className="ak-inspector-content">
                    <StatePill state={statusFor(selected)} />
                    <h2>{selected.name}</h2>
                    <p className="ak-detail-objective">{selected.objective}</p>
                    <div className="ak-association"><ScopeMark scope={trackingLevelFor(selected)} /><div><span>Tracking level</span><b>{trackingLevelFor(selected)}</b></div></div>
                    <div className="ak-linked-records"><span className="ak-linked-caption">Linked business records</span>{associationsFor(selected, associationRecords, enterpriseAssociation).map((association) => <AssociationButton key={`${association.kind}-${association.id}`} association={association} onOpenAssociation={onOpenAssociation} />)}</div>
                    {selected.segment && <div className="ak-lineage">Business segment <b>{selected.segment}</b>{selected.stream && <><ArrowRight size={13} /><b>{selected.stream}</b></>}</div>}
                    <div className="ak-value-triplet"><ValuePoint label="Baseline" value={numericValue(selected.baseline, selected.unit)} /><ValuePoint label="Current" value={numericValue(selected.current, selected.unit)} /><ValuePoint label="Target" value={numericValue(selected.target, selected.unit)} /></div>
                    <div className="ak-detail-progress"><div><span>Progress to target</span><b>{progressFor(selected) === null ? "Define baseline and target" : `${progressFor(selected)}%`}</b></div><div className="ak-progress-track"><i className={`state-${statusFor(selected).toLowerCase().replaceAll(" ", "-")}`} style={{ width: `${progressFor(selected) ?? 0}%` }} /></div></div>
                    <div className="ak-detail-table"><DetailLine label="Improvement direction" value={selected.direction} /> <DetailLine label="Reporting period" value={selected.period} /><DetailLine label="Accountable owner" value={selected.owner} /><DetailLine label="Category" value={selected.category} /></div>
                    <p className="ak-detail-description">{selected.description || "Add an outcome definition and measurement notes."}</p>
                    <div className="ak-detail-actions"><button className="ak-btn ak-btn-outline" onClick={(event) => startEdit(selected, event.currentTarget)}>Edit measure</button><button className="ak-btn ak-btn-quiet" onClick={() => removeMeasure(selected)}>Remove</button></div>
                  </div>
                </>
              ) : (
                <div className="ak-inspector-empty"><CircleHelp size={22} /><b>Select a KPI to inspect its alignment</b><span>Review its target, owner, reporting period and business relationship.</span></div>
              )}
              <div className="ak-scope-rollup">
                <div className="ak-section-kicker">KPI distribution</div>
                <h3>Connected levels</h3>
                {trackingLevels.map((item) => <button key={item} onClick={() => changeScope(item)}><ScopeMark scope={item} /><span>{item}</span><b>{scopeCounts[item]}</b><ChevronRight size={14} /></button>)}
              </div>
              <div className="ak-standards"><ShieldCheck size={15} /><p>Each KPI keeps its reporting period, baseline, target, unit, direction and accountable owner with the record it measures.</p></div>
            </aside>
          </div>
          <footer className="ak-page-footer"><span>One KPI definition · separate tracking level · linked business records</span><span>Parent-app state controls shared persistence; this isolated workspace keeps preview-session changes local.</span></footer>
        </div>
      </main>

      {editing && <dialog ref={dialogRef} className="ak-dialog" aria-labelledby="ak-dialog-title" onClose={() => setEditing(null)} onCancel={(event) => { event.preventDefault(); setEditing(null); }} onClick={(event) => { if (event.target === dialogRef.current) setEditing(null); }}>
        <form className="ak-dialog-card" onSubmit={saveMeasure} onKeyDown={(event) => { if (event.key === "Escape") setEditing(null); }}>
          <div className="ak-dialog-head"><div><div className="ak-kicker"><Target size={14} />MEASURE DEFINITION</div><h2 id="ak-dialog-title">{editing && editing !== "new" ? "Edit KPI" : "Create a KPI"}</h2><p>Set the reporting level independently from the records this measure supports.</p></div><button type="button" aria-label="Close KPI form" className="ak-dialog-close" onClick={() => setEditing(null)}><X size={17} /></button></div>
          <div className="ak-dialog-fields">
            <Field label="KPI name" required value={draft.name} onChange={(name) => setDraft({ ...draft, name })} placeholder="e.g. Policy-change handling time" />
            <Field label="Category" required value={draft.category} onChange={(category) => setDraft({ ...draft, category })} placeholder="Operations, finance, customer…" />
            <Field label="Objective / key result" area value={draft.objective} onChange={(objective) => setDraft({ ...draft, objective })} placeholder="What operating outcome does this measure?" />
             <label className="ak-field"><span>Tracking level</span><select aria-label="KPI tracking level" value={draft.trackingLevel ?? "Project"} onChange={(event) => setDraft({ ...draft, trackingLevel: event.target.value as TrackingLevel })}>
               {trackingLevels.map((level) => <option key={level} value={level}>{level}</option>)}
             </select></label>
             <label className="ak-field"><span>Primary business association</span><select aria-label="Primary association type" value={draft.scope} onChange={(event) => {
              const nextScope = event.target.value as Scope;
               changePrimaryAssociation(nextScope);
             }}>{associationScopes.map((item) => <option key={item}>{item}</option>)}</select></label>
            {draft.scope === "Enterprise" ? (
               <div className="ak-enterprise-target"><Building2 size={15} /><div><b>{enterpriseAssociation.name}</b><span>Primary Enterprise association</span></div><Check size={15} /></div>
            ) : (
               <label className="ak-field"><span>{draft.scope === "Segment" ? "Business segment" : draft.scope}</span><select aria-label="Primary association record" required value={draft.scopeId} onChange={(event) => changePrimaryAssociationRecord(event.target.value)}><option value="">Select a {draft.scope.toLowerCase()}</option>{editing !== "new" && editing?.scope === draft.scope && editing.scopeId && !availableLinks.some((record) => record.id === editing.scopeId) && <option value={editing.scopeId}>{editing.scopeName} · current association</option>}{availableLinks.map((record) => <option key={record.id} value={record.id}>{record.name}{record.stream ? ` · ${record.stream}` : ""}</option>)}</select></label>
            )}
             <section className="ak-association-picker" aria-label="Additional business associations">
               <div className="ak-association-picker-head"><div><span>Additional associations</span><small>Link related records without changing the tracking level.</small></div><b>{additionalAssociations.length}</b></div>
               <div className="ak-association-options">
                 {associationOptions.filter((item) => item.kind !== draft.scope || item.id !== (draft.scope === "Enterprise" ? enterpriseRecord.id : draft.scopeId)).map((record) => {
                   const checked = additionalAssociations.some((item) => item.kind === record.kind && item.id === record.id);
                   return <label key={`${record.kind}-${record.id}`} className={checked ? "is-checked" : ""}><input aria-label={`Link ${record.kind}: ${record.name}`} type="checkbox" checked={checked} onChange={() => toggleAssociation(record)} /><ScopeMark scope={record.kind} /><span><b>{record.name}</b><small>{record.kind}{record.stream ? ` · ${record.stream}` : ""}</small></span><Check className="ak-association-check" size={14} /></label>;
                 })}
                 {!associationOptions.some((item) => item.kind !== draft.scope || item.id !== (draft.scope === "Enterprise" ? enterpriseRecord.id : draft.scopeId)) && <p className="ak-association-empty">Additional links use the active company, segment, project, business-case and opportunity records.</p>}
               </div>
             </section>
            <div className="ak-field-pair">
              <Field label="Baseline" type="number" step="any" value={draft.baseline ?? ""} onChange={(raw) => setDraft({ ...draft, baseline: raw === "" ? null : Number(raw) })} placeholder="Enter value" />
              <Field label="Current" type="number" step="any" value={draft.current ?? ""} onChange={(raw) => setDraft({ ...draft, current: raw === "" ? null : Number(raw) })} placeholder="Enter value" />
              <Field label="Target" type="number" step="any" value={draft.target ?? ""} onChange={(raw) => setDraft({ ...draft, target: raw === "" ? null : Number(raw) })} placeholder="Enter target" />
              <Field label="Unit" required value={draft.unit} onChange={(unit) => setDraft({ ...draft, unit })} placeholder="%, €, days…" />
            </div>
            <label className="ak-field"><span>Improvement direction</span><select value={draft.direction} onChange={(event) => setDraft({ ...draft, direction: event.target.value as Direction })}><option>Higher is better</option><option>Lower is better</option></select></label>
            <div className="ak-field-pair"><Field label="Reporting period" required value={draft.period} onChange={(period) => setDraft({ ...draft, period })} placeholder="Q3 2026 or FY2026" /><Field label="Accountable owner" required value={draft.owner} onChange={(owner) => setDraft({ ...draft, owner })} placeholder="Owner or role" /></div>
            <Field label="Measurement notes" area value={draft.description} onChange={(description) => setDraft({ ...draft, description })} placeholder="Definition, population, guardrails or evidence…" />
            {error && <p className="ak-form-error" role="alert"><CircleAlert size={14} />{error}</p>}
          </div>
          <div className="ak-dialog-foot"><span>Tracking at <b>{draft.trackingLevel}</b> · <b>{1 + additionalAssociations.length}</b> business relationship{additionalAssociations.length === 0 ? "" : "s"} · Primary: <b>{associated?.name ?? "Choose a record"}</b></span><button type="button" className="ak-btn ak-btn-quiet" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="ak-btn ak-btn-primary"><Check size={15} />Save KPI</button></div>
        </form>
      </dialog>}
    </div>
  );
}

function Summary({ label, value, detail, tone, icon }: { label: string; value: string; detail: string; tone: string; icon: ReactNode }) {
  return <article className={`ak-summary-card tone-${tone}`}><div className="ak-summary-top"><span>{label}</span><i>{icon}</i></div><b>{value}</b><small>{detail}</small></article>;
}

function MeasureCard({ metric, trackingLevel, associations, onOpenAssociation, selected, onOpen, onEdit }: {
  metric: Measure;
  trackingLevel: TrackingLevel;
  associations: KpiAssociation[];
  onOpenAssociation?: (association: KpiAssociation) => void;
  selected: boolean;
  onOpen: () => void;
  onEdit: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const state = statusFor(metric);
  const [expanded, setExpanded] = useState(false);
  const detailsId = `ak-kpi-details-${metric.id}`;
  return <article className={`ak-metric-card state-${state.toLowerCase().replaceAll(" ", "-")} ${selected ? "is-selected" : ""}`}>
    <div className="ak-card-head"><div className="ak-card-meta"><span className="ak-category-badge">{metric.category}</span><span className="ak-card-level"><ScopeMark scope={trackingLevel} />Tracking: {trackingLevel}</span></div><StatePill state={state} /></div>
    <button className="ak-card-title" onClick={onOpen}>{metric.name}<ArrowRight size={15} /></button>
    <p className="ak-card-objective">{metric.objective}</p>
    <div className="ak-value-row"><b>{numericValue(metric.current, metric.unit)}</b><span>target {numericValue(metric.target, metric.unit)}</span></div>
    <div className="ak-card-subline"><span>Baseline {numericValue(metric.baseline, metric.unit)}</span><span>{metric.period}</span></div>
    <div className="ak-card-foot"><div className="ak-card-scope"><ScopeMark scope={metric.scope} /><span>Primary · {valueName(metric)}{metric.scope !== "Enterprise" && metric.stream ? ` · ${metric.stream}` : ""}</span></div><button aria-label={`Edit ${metric.name}`} className="ak-edit-link" onClick={onEdit}>Edit</button></div>
    <div className="ak-card-associations">{associations.slice(0, 3).map((association) => <AssociationButton key={`${association.kind}-${association.id}`} association={association} onOpenAssociation={onOpenAssociation} compact />)}{associations.length > 3 && <span className="ak-card-more">+{associations.length - 3}</span>}</div>
    <button type="button" className="ak-card-expander" aria-expanded={expanded} aria-controls={detailsId} aria-label={`${expanded ? "Collapse" : "Expand"} ${metric.name} details`} onClick={() => setExpanded(value => !value)}>
      <span>{expanded ? "Hide measure details" : "Show measure details"}</span><ChevronDown size={15} className={expanded ? "is-expanded" : ""} />
    </button>
    <section id={detailsId} className="ak-card-details" hidden={!expanded} aria-label={`${metric.name} measurement detail`}>
      <p>{metric.description || metric.objective}</p>
      <dl><div><dt>Accountable owner</dt><dd>{metric.owner || "Assign an accountable owner"}</dd></div><div><dt>Improvement direction</dt><dd>{metric.direction}</dd></div></dl>
      <div><strong>Linked records</strong><div className="ak-card-associations">{associations.map(association => <AssociationButton key={`${association.kind}-${association.id}`} association={association} onOpenAssociation={onOpenAssociation} />)}</div></div>
    </section>
  </article>;
}

function AssociationButton({ association, onOpenAssociation, compact = false }: {
  association: KpiAssociation;
  onOpenAssociation?: (association: KpiAssociation) => void;
  compact?: boolean;
}) {
  return <button
    type="button"
    className={`ak-record-chip ${compact ? "is-compact" : ""}`}
    aria-label={`Open ${association.kind}: ${association.name}`}
    title={onOpenAssociation ? `Open ${association.kind}: ${association.name}` : `${association.kind}: ${association.name}`}
    onClick={() => onOpenAssociation?.(association)}
    disabled={!onOpenAssociation}
  >
    <ScopeMark scope={association.kind} /><span><b>{association.kind}</b>{compact ? ` · ${association.name}` : association.name}</span>{onOpenAssociation && <ArrowRight size={12} />}
  </button>;
}

function StatePill({ state }: { state: MetricState }) {
  return <span className={`ak-state-pill state-${state.toLowerCase().replaceAll(" ", "-")}`}><i />{state}</span>;
}

function ValuePoint({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><b>{value}</b></div>;
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><b>{value}</b></div>;
}

function Field({ label, value, onChange, required = false, type = "text", step, placeholder, area = false }: {
  label: string; value: string | number; onChange: (value: string) => void; required?: boolean; type?: string; step?: string; placeholder?: string; area?: boolean;
}) {
  return <label className={`ak-field ${area ? "field-wide" : ""}`}><span>{label}{required && <i aria-hidden="true"> *</i>}</span>{area
    ? <textarea value={value} required={required} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} rows={2} />
    : <input type={type} step={step} value={value} required={required} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />}</label>;
}
