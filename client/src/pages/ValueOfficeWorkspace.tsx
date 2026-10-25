import { useMemo } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  Activity, ArrowRight, BookOpenCheck, BriefcaseBusiness, CheckCircle2,
  CircleHelp, ClipboardCheck, ExternalLink, FileCheck2, GitBranch, Landmark, RefreshCw,
  ShieldCheck, Target, Workflow,
} from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AgentSidebar, MobileMenuButton } from "@/components/AgentSidebar";
import { CompanyLogo } from "@/components/CompanyLogo";
import { BusinessCaseAssessment } from "@/components/BusinessCaseAssessment";
import { KPIAttributionPanel } from "@/components/KPIAttributionPanel";
import { useVroPortfolio } from "@/hooks/useVroPortfolio";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { displayValueProposition, displayValueStreamName } from "@/lib/valuePresentation";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { approvedVroBaseline, type VroBenefit, type VroProjectSummary } from "@shared/vroPortfolio";
import type { ValueOperationsReply } from "@shared/valueOperations";
import "@/components/value/value-office-cockpit.css";

type ViewId = "portfolio" | "investments" | "outcomes" | "benefits" | "evidence" | "decisions" | "governance";
const views: { id: ViewId; label: string; eyebrow: string; title: string; description: string }[] = [
  { id: "portfolio", label: "Portfolio map", eyebrow: "Portfolio / value connections", title: "Portfolio map", description: "See how value streams connect investments, projects, benefits and supporting evidence." },
  { id: "investments", label: "Investment cases", eyebrow: "Investment / assessment and approval", title: "Investment cases", description: "Evaluate investment proposals, review financials and follow each case through its approval gates." },
  { id: "outcomes", label: "Outcomes", eyebrow: "Performance / KPIs and outcomes", title: "Outcomes", description: "Track organizational and project KPIs against their targets, and explore the projects contributing to each measure." },
  { id: "benefits", label: "Benefits register", eyebrow: "Value / benefit ownership", title: "Benefits register", description: "Review benefit commitments, accountable owners, baselines and Finance validation." },
  { id: "evidence", label: "Evidence library", eyebrow: "Evidence / measurement and sources", title: "Evidence library", description: "Explore the baselines, observations and source references supporting investment and value decisions." },
  { id: "decisions", label: "Decisions", eyebrow: "Review / human decisions", title: "Decisions", description: "Find the reviews awaiting a decision and open the approval workflow." },
  { id: "governance", label: "Governance", eyebrow: "Governance / skills and oversight", title: "Governance", description: "Inspect skill versions, review analysis history and understand who can act." },
];
const unavailable = "Unavailable in the current API response.";
const when = (value?: string | null) => value ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : unavailable;

async function loadOperations(configId: string): Promise<ValueOperationsReply> {
  const response = await tenantFetch("/api/value-operations", { headers: { "x-config-id": configId } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  if (body.state?.configId !== configId || !Array.isArray(body.state?.reviews) ||
      !Array.isArray(body.state?.observations) || !Array.isArray(body.state?.events)) {
    throw new Error("Value operations records belong to another company or are incomplete.");
  }
  return body as ValueOperationsReply;
}

function projectLink(project: VroProjectSummary) {
  return `/project/${encodeURIComponent(project.id)}`;
}
function refsForBenefit(benefit: VroBenefit) {
  return benefit.baselineReference;
}
function sourceLink(reference: string) {
  return /^https?:\/\//i.test(reference) ? reference : undefined;
}
function explanation(label: string, formula: string, sources: string, baseline: string, linked: string, observed: string, validation: string, history: string, changes: string): { field: string; value: string; label: string }[] {
  return [
    ["Formula", formula], ["Sources", sources], ["Refreshed", "Live tenant-scoped query; source-reported refresh timestamp is unavailable."],
    ["Baseline", baseline], ["Assumptions", "Only values and relationships present in the source records are used; no missing values are inferred."],
    ["Linked investments", linked], ["Observed value", observed], ["Attributed value", "Unavailable unless attribution is explicitly reported by a source record."],
    ["Confidence", unavailable], ["Validation", validation], ["Validation history", history], ["Changes over time", changes],
  ].map(([field, value]) => ({ field, value, label }));
}

function ExplainNumber({ label, fields }: { label: string; fields: ReturnType<typeof explanation> }) {
  return <Sheet>
    <SheetTrigger asChild><button className="vo-explain" type="button"><CircleHelp size={13} /> Explain this number</button></SheetTrigger>
    <SheetContent side="right" className="vo-drawer">
      <SheetHeader><SheetTitle>Explain this number</SheetTitle><SheetDescription>{label} · current source basis</SheetDescription></SheetHeader>
      <dl className="vo-explain-list">{fields.map((item, index) => <div key={`${item.field}-${index}`}><dt>{item.field}</dt><dd>{item.value}</dd></div>)}</dl>
    </SheetContent>
  </Sheet>;
}

function MetricCard({ label, value, note, fields, featured = false }: { label: string; value: string | number; note: string; fields: ReturnType<typeof explanation>; featured?: boolean }) {
  return <article className={`vo-metric${featured ? " is-featured" : ""}`}>
    <span className="vo-metric-label">{label}</span><strong className="vo-metric-value">{value}</strong>
    <span className="vo-metric-note">{note}</span><ExplainNumber label={`${label}: ${value}`} fields={fields} />
  </article>;
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="vo-empty"><span className="vo-empty-icon"><FileCheck2 size={19} /></span><div><strong>No records to show</strong><p>{children}</p></div></div>;
}
function Panel({ title, subtitle, children, action }: { title: string; subtitle?: string; children: ReactNode; action?: ReactNode }) {
  return <section className="vo-panel"><header className="vo-panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</header>{children}</section>;
}
function RefreshButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return <button className="vo-button" type="button" onClick={onClick} disabled={busy}><RefreshCw size={14} className={busy ? "vo-spin" : ""} /> Refresh records</button>;
}

export default function ValueOfficeWorkspace() {
  const company = useCompanyConfig();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const query = new URLSearchParams(search);
  const requested = query.get("tab") as ViewId | null;
  const active: ViewId = views.some(view => view.id === requested) ? requested! : "portfolio";
  const meta = views.find(view => view.id === active)!;
  const vro = useVroPortfolio();
  const operations = useQuery<ValueOperationsReply>({
    queryKey: ["value-operations", company.id],
    queryFn: () => loadOperations(company.id),
    enabled: company.id === ALLIANZ_VRO_CONFIG_ID && !!company.id,
    staleTime: 0,
    refetchInterval: 15000,
  });
  const opState = operations.data?.state;
  const portfolio = vro.state;
  const isAllianz = company.id === ALLIANZ_VRO_CONFIG_ID;
  const error = !isAllianz ? null : vro.error || (operations.error instanceof Error ? operations.error.message : null);
  const loading = isAllianz && (vro.isLoading || operations.isLoading);
  const independentSourceView = active === "investments" || active === "outcomes";
  const projects = vro.projects;
  const streamFilter = query.get("stream");
  const filteredProjects = streamFilter ? projects.filter(project => project.valueStreamId === streamFilter) : projects;
  const visibleProjects = streamFilter ? filteredProjects : filteredProjects.slice(0, 8);
  const benefits = portfolio?.benefits.filter(benefit => benefit.adopted) ?? [];
  const pendingReviews = opState?.reviews.filter(review => review.status === "pending") ?? [];
  const go = (tab: ViewId) => {
    const next = new URLSearchParams(query);
    next.set("tab", tab);
    setLocation(`/value-office?${next.toString()}`);
  };
  const refresh = () => { void vro.refresh(); void operations.refetch(); };

  const streamById = useMemo(() => new Map<string, typeof vro.streams[number]>(vro.streams.map(stream => [stream.id, stream] as const)), [vro.streams]);
  const byProject = useMemo(() => {
    const result = new Map<string, VroBenefit[]>();
    for (const benefit of benefits) if (benefit.projectId) result.set(benefit.projectId, [...(result.get(benefit.projectId) || []), benefit]);
    return result;
  }, [benefits]);
  const decisions = [
    ...pendingReviews.map(review => ({
      key: `ops-${review.id}`, title: review.title, detail: `${review.kind.replaceAll("-", " ")} · ${review.recipient || review.recipientRole} · submitted ${when(review.at)}`,
      href: `/value-operations?tab=inbox&case=${encodeURIComponent(review.caseId)}&review=${encodeURIComponent(review.id)}`,
      source: "Business case review", id: review.caseId,
    })),
    ...(portfolio?.benefits ?? []).flatMap(benefit => {
      if (!benefit.adopted) return [];
      const baseline = approvedVroBaseline(portfolio!, benefit);
      const finance = portfolio!.reviews.find(item => item.benefitId === benefit.id && item.benefitVersion === benefit.version && item.kind === "finance");
      if (!baseline) return [{ key: `base-${benefit.id}`, title: "Baseline review required", detail: `${benefit.name} · version ${benefit.version} · ${benefit.baselinePeriod}`, href: `/dashboard/vro?benefit=${encodeURIComponent(benefit.id)}`, source: "VRO baseline review", id: benefit.id }];
      if (!finance || finance.decision === "return") return [{ key: `finance-${benefit.id}`, title: finance ? "Finance review returned" : "Finance validation required", detail: `${benefit.name} · ${finance?.notes || "No current-version Finance approval is recorded."}`, href: `/dashboard/vro?benefit=${encodeURIComponent(benefit.id)}`, source: "VRO Finance review", id: benefit.id }];
      return [];
    }),
  ];

  return <div className="value-office-shell">
    <header className="vo-header" data-testid="value-office-header">
      <MobileMenuButton />
      <Link href="/dashboard" className="vo-brand" aria-label="Return to dashboard"><CompanyLogo size="md" /></Link>
      <div className="vo-header-name"><strong>Value office</strong><span>Enterprise value realization</span></div>
      <div className="vo-tenant">Allianz Group <span>Value Realization Office</span></div>
      <div className="vo-header-actions"><Link className="vo-header-link" href="/value-operations?tab=inbox"><ClipboardCheck size={15} /> Action Inbox</Link><Link className="vo-header-link" href="/dashboard"><ArrowRight size={15} /> Dashboard</Link></div>
    </header>
    <div className="vo-layout">
      <AgentSidebar activeTab="value-map" />
      <main className="vo-main">
        {!isAllianz ? <section className="vo-scope-error" role="alert"><ShieldCheck size={25} /><h1>Value Office is scoped to Allianz Group</h1><p>This workspace is unavailable for the selected company. No Allianz records are shown.</p><Link className="vo-button" href="/dashboard">Return to dashboard</Link></section> : <>
          <div className="vo-page-top">
            <div><div className="vo-eyebrow">{meta.eyebrow}</div><h1>{meta.title}</h1><p>{meta.description}</p></div>
            <div className="vo-actions"><RefreshButton busy={vro.isLoading || operations.isFetching} onClick={refresh} /><Link className="vo-button vo-button-primary" href="/value-operations?tab=inbox"><ClipboardCheck size={14} /> Open Action Inbox</Link></div>
          </div>
          <nav className="vo-tabs" aria-label="Value Office views">
            {views.map((view, index) => <button key={view.id} type="button" aria-current={active === view.id ? "page" : undefined} onClick={() => go(view.id)}>
              <span className="vo-tab-icon">{[<GitBranch key="g" />, <Landmark key="l" />, <Target key="t" />, <CheckCircle2 key="c" />, <FileCheck2 key="f" />, <ClipboardCheck key="d" />, <ShieldCheck key="s" />][index]}</span>{view.label}
              {view.id === "decisions" && decisions.length > 0 && <span className="vo-tab-count">{decisions.length}</span>}
            </button>)}
          </nav>
          {loading && !independentSourceView && <div className="vo-loading" role="status"><div /><div /><span>Loading tenant records…</span></div>}
          {error && <div className="vo-error" role="alert"><strong>Some Value Office records could not be loaded.</strong><span>{error}</span><RefreshButton busy={false} onClick={refresh} /></div>}
          {(independentSourceView || (!loading && !error)) && <>
            {active === "portfolio" && <div className="vo-view">
              <div className="vo-metric-grid">
                <MetricCard featured label="Linked investments" value={projects.length} note="VRO project records" fields={explanation("Linked investments", "Count of project records returned by the tenant VRO portfolio endpoint.", `${projects.length} project records.`, unavailable, `${projects.length} project records`, unavailable, "Project record count only; no approval or spend status implied.", unavailable, unavailable)} />
                <MetricCard label="Value streams" value={vro.streams.length} note="Source stream records" fields={explanation("Value streams", "Count of source value-stream records.", `${vro.streams.length} value-stream records.`, unavailable, `${vro.streams.length} value streams`, unavailable, "Source record count only.", unavailable, unavailable)} />
                <MetricCard label="Adopted benefits" value={benefits.length} note="Adopted portfolio records" fields={explanation("Adopted benefits", "Count of benefit records explicitly marked adopted.", "Tenant VRO portfolio state.", unavailable, `${benefits.length} adopted records`, unavailable, "Adoption flag is source-recorded; it does not establish attribution.", portfolio ? portfolio.reviews.map(r => `${r.kind}: ${r.decision} · ${when(r.at)}`).join("; ") || "No reviews recorded." : unavailable, unavailable)} />
                <MetricCard label="Observed measurements" value={opState?.observations.length ?? "Unavailable"} note="Saved case observations" fields={explanation("Observed measurements", "Count of saved value-operation observations.", opState ? `${opState.observations.length} observation records.` : unavailable, unavailable, "Project links appear only when source records identify them.", opState?.observations.length ? `${opState.observations.length} observed records.` : "No observations recorded.", "Saved measurements are observed values, not causal attribution.", unavailable, unavailable)} />
              </div>
              <div className="vo-graph-heading"><div><h2>Portfolio value graph</h2><p>Value streams → projects → benefits and evidence</p></div><Link className="vo-badge blue" href="/dashboard?tab=portfolios"><Workflow size={12} /> View all projects</Link></div>
              <label className="vo-project-filter">Value stream
                <select value={streamFilter || ""} onChange={event => {
                  const next = new URLSearchParams(query);
                  event.target.value ? next.set("stream", event.target.value) : next.delete("stream");
                  setLocation(`/value-office?${next.toString()}`);
                }}><option value="">All value streams</option>{vro.streams.map(stream => <option key={stream.id} value={stream.id}>{displayValueStreamName(stream.name)}</option>)}</select>
                <span>{streamFilter ? `${filteredProjects.length} linked projects` : `Showing ${visibleProjects.length} of ${projects.length} projects. Select a stream to see its contributing projects.`}</span>
              </label>
              {!vro.streams.length && !projects.length && !benefits.length ? <Empty>No project, stream or adopted benefit records are available for this tenant yet.</Empty> : <div className="vo-graph">
                <section className="vo-graph-column"><h3><span>01</span> Value propositions</h3>
                  {vro.streams.length ? vro.streams.map(stream => <article className="vo-graph-node vo-stream-node" key={stream.id}>
                    <strong>{displayValueStreamName(stream.name)}</strong><p>{displayValueProposition(stream.name, null, stream.description, true) || "No value proposition is recorded for this stream."}</p>
                    <small>{stream.stats.projectCount} linked projects · {stream.owner || "Owner unavailable"}</small>
                  </article>) : <Empty>No value-stream records are available.</Empty>}
                </section>
                <section className="vo-graph-column"><h3><span>02</span> Investments</h3>
                   {visibleProjects.length ? visibleProjects.map(project => {
                    const stream = project.valueStreamId ? streamById.get(project.valueStreamId) : undefined;
                    const linkedBenefits = byProject.get(project.id) || [];
                    return <article className="vo-graph-node" key={project.id}><div className="vo-node-top"><BriefcaseBusiness size={15} /><span className="vo-badge neutral">{project.status || "Status unavailable"}</span></div>
                      <Link href={projectLink(project)} className="vo-node-title">{project.name}<ExternalLink size={12} /></Link>
                      <p>{project.description || "Project description unavailable."}</p><small>{stream ? displayValueStreamName(stream.name) : "No linked value stream"} · {project.owner || "Owner unavailable"}</small>
                      {linkedBenefits.length > 0 && <div className="vo-graph-links">{linkedBenefits.map(item => <Link key={item.id} href={`/dashboard/vro?benefit=${encodeURIComponent(item.id)}`}>{item.name} <ArrowRight size={11} /></Link>)}</div>}
                    </article>;
                  }) : <Empty>No project investment records are available.</Empty>}
                </section>
                <section className="vo-graph-column"><h3><span>03</span> Evidence records</h3>
                  {benefits.length ? benefits.map(benefit => <article className="vo-graph-node vo-evidence-node" key={benefit.id}>
                    <div className="vo-node-top"><FileCheck2 size={15} /><span className="vo-badge green">Adopted</span></div>
                    <Link className="vo-node-title" href={`/dashboard/vro?benefit=${encodeURIComponent(benefit.id)}`}>{benefit.name}<ArrowRight size={12} /></Link>
                    <p>{benefit.metric} · baseline {benefit.baseline} {benefit.unit} · target {benefit.target} {benefit.unit}</p>
                    <small>Owner: {benefit.owner} · baseline source: {benefit.baselineReference}</small>
                  </article>) : <Empty>No adopted benefit records are available to connect to this portfolio graph.</Empty>}
                </section>
              </div>}
            </div>}
            {active === "investments" && <div className="vo-embedded"><div className="vo-embedded-note"><BriefcaseBusiness size={16} /><span><strong>Existing Business Case Assessment</strong> · tenant-scoped records, source errors and write permissions remain with the assessment workflow.</span></div><BusinessCaseAssessment /></div>}
            {active === "outcomes" && <div className="vo-embedded"><div className="vo-embedded-note"><Activity size={16} /><span><strong>Existing KPI attribution records</strong> · observed KPI values are not treated as causal attribution without source evidence.</span></div><KPIAttributionPanel /></div>}
            {active === "benefits" && <div className="vo-view">
              <div className="vo-metric-grid"><MetricCard featured label="Adopted benefit records" value={benefits.length} note="Explicitly adopted in VRO" fields={explanation("Adopted benefits", "Count of benefit records with adopted=true.", "Tenant VRO portfolio records.", unavailable, `${benefits.length} adopted records`, unavailable, "Adoption is not the same as Finance validation or attribution.", portfolio?.reviews.map(r => `${r.kind}: ${r.decision} · ${when(r.at)}`).join("; ") || "No review history recorded.", unavailable)} />
                <MetricCard label="Current baseline reviews" value={benefits.filter(item => !!portfolio && !!approvedVroBaseline(portfolio, item)).length} note="Current benefit version" fields={explanation("Current baseline reviews", "Count of adopted benefits with an approved baseline matching the current source snapshot.", "Version-bound VRO baseline review records.", unavailable, benefits.filter(item => !!portfolio && !!approvedVroBaseline(portfolio, item)).map(item => item.name).join(", ") || "No approved current baselines.", unavailable, "An approved current-version baseline is required; count does not imply Finance approval.", portfolio?.reviews.map(r => `${r.kind}: ${r.decision} · ${when(r.at)}`).join("; ") || "No review history recorded.", unavailable)} />
                 <MetricCard label="Finance approvals" value={benefits.filter(item => portfolio?.reviews.find(review => review.benefitId === item.id && review.benefitVersion === item.version && review.kind === "finance")?.decision === "approve").length} note="Latest review · current benefit version" fields={explanation("Finance approvals", "Count of adopted benefit versions whose latest Finance review is approved.", "Version-bound VRO Finance review records.", unavailable, benefits.map(item => item.name).join(", ") || "No adopted benefits.", unavailable, "An older approval does not override a later returned review.", portfolio?.reviews.map(r => `${r.kind}: ${r.decision} · ${when(r.at)}`).join("; ") || "No review history recorded.", unavailable)} />
                <MetricCard label="Project-linked benefits" value={benefits.filter(item => !!item.projectId).length} note="Actual project IDs present" fields={explanation("Project-linked benefits", "Count of adopted benefit records with a projectId.", "Tenant VRO benefit records.", unavailable, benefits.filter(item => item.projectId).map(item => item.name).join(", ") || "No project links are recorded.", unavailable, "Only explicit project links are counted.", unavailable, unavailable)} /></div>
              <Panel title="Adopted benefits register" subtitle="Benefit values and review states come from the live tenant portfolio record.">
                {benefits.length ? <div className="vo-table-scroll"><table className="vo-table"><thead><tr><th>Benefit / version</th><th>Measure</th><th>Baseline / period</th><th>Target / current</th><th>Owner</th><th>Linked investment</th><th>Source reference</th><th>Validation</th></tr></thead><tbody>{benefits.map(item => {
                  const base = portfolio && approvedVroBaseline(portfolio, item);
                  const finance = portfolio?.reviews.find(review => review.benefitId === item.id && review.benefitVersion === item.version && review.kind === "finance");
                  const project = projects.find(p => p.id === item.projectId);
                  return <tr key={item.id}><td><Link href={`/dashboard/vro?benefit=${encodeURIComponent(item.id)}`}><strong>{item.name}</strong><small>Version {item.version} · {item.phase >= 0 ? ["Define", "Baseline", "Plan", "Track", "Realize and validate"][item.phase] : "Phase unavailable"}</small></Link></td>
                    <td>{item.metric}</td><td>{item.baseline} {item.unit}<small>{item.baselinePeriod}</small></td><td>{item.target} {item.unit}<small>Current: {item.current} {item.unit}</small></td><td>{item.owner}</td>
                    <td>{project ? <Link href={projectLink(project)}>{project.name}</Link> : "Not linked"}</td>
                    <td>{sourceLink(refsForBenefit(item)) ? <a href={sourceLink(refsForBenefit(item))} target="_blank" rel="noreferrer">{refsForBenefit(item)}</a> : refsForBenefit(item)}</td>
                    <td><span className={`vo-badge ${base ? "green" : "amber"}`}>{base ? "Baseline approved" : "Baseline unapproved"}</span><small>{finance ? `Finance ${finance.decision} · ${when(finance.at)}` : "No current Finance review"}</small></td></tr>;
                })}</tbody></table></div> : <Empty>No adopted benefit records are available. Unadopted opportunities are not presented as realized benefits.</Empty>}
              </Panel>
            </div>}
            {active === "evidence" && <div className="vo-view">
              <div className="vo-metric-grid"><MetricCard featured label="Saved baselines" value={opState?.baselines.length ?? "Unavailable"} note="Preserved baseline snapshots" fields={explanation("Saved baselines", "Count of saved baseline snapshots in value operations.", opState ? `${opState.baselines.length} snapshot records.` : unavailable, "Each record is a source-saved snapshot.", "Project linkage is shown only on the source case.", unavailable, "Snapshot records preserve source actor and decision reference.", opState?.baselines.map(item => `${item.caseId}: ${when(item.at)} · ${item.actor}`).join("; ") || "No baseline history.", unavailable)} />
                <MetricCard label="Observed measurements" value={opState?.observations.length ?? "Unavailable"} note="Saved owner/source observations" fields={explanation("Observed measurements", "Count of tenant value observations.", opState ? `${opState.observations.length} observation records.` : unavailable, "Approved case measure baselines are recorded with each case.", "Observed case links appear in the evidence inventory.", opState?.observations.length ? `${opState.observations.length} saved observations; see records below.` : "No saved observations.", "An observation does not establish causal attribution.", unavailable, "Saved observation history is shown below.")} />
                <MetricCard label="Value events" value={opState?.events.length ?? "Unavailable"} note="Recorded workflow events" fields={explanation("Value events", "Count of saved value operation events.", opState ? `${opState.events.length} event records.` : unavailable, unavailable, "Case and project IDs are included when present in each source event.", unavailable, "Event records are not causal attribution.", opState?.events.map(event => `${event.type} · ${when(event.at)} · ${event.actor}`).join("; ") || "No event history.", unavailable)} />
                <MetricCard label="Source references" value={benefits.filter(item => !!item.baselineReference).length} note="Adopted benefit baseline references" fields={explanation("Source references", "Count of adopted benefit records with a baselineReference.", "Tenant VRO benefit records.", unavailable, benefits.map(item => item.name).join(", ") || "No adopted benefits.", unavailable, "A reference is displayed as recorded; its contents are not independently verified.", unavailable, unavailable)} /></div>
              <Panel title="Evidence inventory" subtitle="Only baseline snapshots, observations and events returned by existing tenant endpoints are shown.">
                {!opState || (!opState.baselines.length && !opState.observations.length && !opState.events.length && !benefits.length) ? <Empty>No baseline snapshots, observations, event records or adopted-benefit source references are available.</Empty> :
                  <div className="vo-evidence-list">
                    {benefits.map(benefit => <article key={`benefit-${benefit.id}`} className="vo-evidence-row"><div className="vo-evidence-icon"><FileCheck2 size={16} /></div><div className="vo-evidence-copy"><strong>{benefit.baselineReference}</strong><span>Benefit baseline reference · {benefit.name} · version {benefit.version}</span><small>Metric {benefit.metric} · baseline {benefit.baseline} {benefit.unit} · period {benefit.baselinePeriod}</small></div><Link className="vo-link-button" href={`/dashboard/vro?benefit=${encodeURIComponent(benefit.id)}`}>Open benefit <ArrowRight size={13} /></Link></article>)}
                    {opState?.baselines.map((baseline, index) => <article key={`base-${baseline.caseId}-${baseline.at}-${index}`} className="vo-evidence-row"><div className="vo-evidence-icon"><Landmark size={16} /></div><div className="vo-evidence-copy"><strong>Preserved baseline · {baseline.caseId}</strong><span>Captured {when(baseline.at)} by {baseline.actor}</span><small>Decision reference: {baseline.decisionId} · source case snapshot preserved</small></div><Link className="vo-link-button" href={`/value-operations?tab=monitoring&case=${encodeURIComponent(baseline.caseId)}`}>Open case <ArrowRight size={13} /></Link></article>)}
                    {opState?.observations.map(item => <article key={`obs-${item.id}`} className="vo-evidence-row"><div className="vo-evidence-icon"><Activity size={16} /></div><div className="vo-evidence-copy"><strong>{item.evidence || "Observation without a supplied evidence reference"}</strong><span>{item.source} observation · {when(item.observedAt)} · {item.actor}</span><small>Case {item.caseId} · measure {item.measureId} · {item.previous} → {item.value} · {item.note || "No note supplied."}</small></div><Link className="vo-link-button" href={`/value-operations?tab=monitoring&case=${encodeURIComponent(item.caseId)}`}>Open case <ArrowRight size={13} /></Link></article>)}
                    {opState?.events.map(event => <article key={`event-${event.id}`} className="vo-evidence-row"><div className="vo-evidence-icon"><Workflow size={16} /></div><div className="vo-evidence-copy"><strong>{event.summary}</strong><span>{event.type} event · {when(event.at)} · {event.actor}</span><small>Case {event.caseId} · Project {event.projectId || "not linked"} · Analysis status: {event.aiStatus}</small></div><Link className="vo-link-button" href={`/value-operations?tab=monitoring&case=${encodeURIComponent(event.caseId)}`}>Open record <ArrowRight size={13} /></Link></article>)}
                  </div>}
              </Panel>
            </div>}
            {active === "decisions" && <div className="vo-view">
              <div className="vo-metric-grid"><MetricCard featured label="Pending human reviews" value={decisions.length} note="Current source state only" fields={explanation("Pending human reviews", "Count of pending business case reviews plus adopted VRO benefits whose current baseline or Finance sign-off is not approved.", "Value Operations reviews and VRO benefit/version review records.", unavailable, decisions.map(item => item.title).join(", ") || "No pending review records.", unavailable, "Each review must be completed in its original workflow by an authorized human.", [...pendingReviews.map(r => `${r.title}: pending · ${when(r.at)}`), ...(portfolio?.reviews ?? []).map(r => `${r.kind}: ${r.decision} · ${when(r.at)}`)].join("; ") || "No review history recorded.", unavailable)} />
                <MetricCard label="Case review queue" value={pendingReviews.length} note="Pending inbox reviews" fields={explanation("Case review queue", "Count of Value Operations reviews in pending status.", pendingReviews.length ? `${pendingReviews.length} pending source review records.` : "No pending case review records.", unavailable, pendingReviews.map(item => item.caseId).join(", ") || "No linked cases.", unavailable, "Pending reviews require human decision.", pendingReviews.map(r => `${r.title} · ${when(r.at)}`).join("; ") || "No pending review history.", unavailable)} />
                <MetricCard label="VRO benefit review queue" value={decisions.length - pendingReviews.length} note="Derived from current review gaps" fields={explanation("VRO benefit review queue", "Adopted benefits without a current approved baseline, or with no current Finance approval after baseline approval.", portfolio ? `${portfolio.benefits.length} VRO benefit records.` : unavailable, unavailable, benefits.map(item => item.name).join(", ") || "No adopted benefits.", unavailable, "This is a review-required status, not an approval or audit event.", portfolio?.reviews.map(r => `${r.kind}: ${r.decision} · ${when(r.at)}`).join("; ") || "No review history recorded.", unavailable)} />
                <MetricCard label="Auto-decisions" value="None" note="No automatic approvals or decisions" fields={explanation("Auto-decisions", "No auto-approval or decision is performed by this workspace.", "No automated decision execution is triggered.", unavailable, unavailable, unavailable, "Human approval remains in original tenant workflows.", unavailable, unavailable)} /></div>
              <Panel title="Human review queue" subtitle="Open the linked source workflow to inspect evidence and complete any decision.">
                {decisions.length ? <div className="vo-decision-list">{decisions.map(item => <article className="vo-decision-card" key={item.key}><div className="vo-decision-symbol"><ClipboardCheck size={17} /></div><div className="vo-decision-copy"><div className="vo-decision-top"><span className="vo-badge amber">Human review required</span><span>{item.source}</span></div><h3>{item.title}</h3><p>{item.detail}</p><small>Source record · {item.id}</small></div><Link className="vo-button vo-button-primary" href={item.href}>Open review <ArrowRight size={14} /></Link></article>)}</div> : <Empty>No pending human review is recorded. The queue does not invent decisions or infer approvals from missing data.</Empty>}
              </Panel>
            </div>}
            {active === "governance" && <div className="vo-view">
              <div className="vo-metric-grid"><MetricCard featured label="Value skill versions" value={opState?.skills.length ?? "Unavailable"} note="Saved versions" fields={explanation("Value skill versions", "Count of saved Value Operations skill version records.", opState ? `${opState.skills.length} skill versions.` : unavailable, unavailable, "Skills are linked to cases only where source records pin versions.", unavailable, "Version metadata is read-only on this page.", opState?.skillHistory.map(item => `${item.type} ${item.versionId} · ${when(item.at)} · ${item.actor}`).join("; ") || "No skill change history.", unavailable)} />
                <MetricCard label="Recorded analyses" value={opState?.analyses.length ?? "Unavailable"} note="Existing analysis outputs/errors" fields={explanation("Recorded analyses", "Count of saved analysis records; this view does not trigger analysis.", opState ? `${opState.analyses.length} analysis records.` : unavailable, unavailable, "Analysis event and case links remain in source records.", unavailable, "Stored output/error is shown as recorded; no new AI call is made.", opState?.analyses.map(item => `${when(item.at)} · ${item.id}`).join("; ") || "No analysis history.", unavailable)} />
                <MetricCard label="Recorded value events" value={opState?.events.length ?? "Unavailable"} note="Workflow trace records" fields={explanation("Recorded value events", "Count of value-operation event records.", opState ? `${opState.events.length} events.` : unavailable, unavailable, "Case/project identifiers are included if supplied.", unavailable, "Recorded events do not imply value attribution.", opState?.events.map(item => `${item.type} · ${when(item.at)} · ${item.actor}`).join("; ") || "No event history.", unavailable)} />
                <MetricCard label="Server-reported editor rights" value={operations.data?.canEdit ? "Editor" : operations.data ? "Read-only" : "Unavailable"} note="Authorization remains enforced server-side" fields={explanation("Server-reported editor rights", "Displays the canEdit capability returned for the authenticated actor.", operations.data ? `Role ${operations.data.role}; canEdit=${operations.data.canEdit}; canAdmin=${operations.data.canAdmin}.` : unavailable, unavailable, unavailable, unavailable, "No write operation is exposed here. Existing workflows enforce authorization.", unavailable, unavailable)} /></div>
              <div className="vo-governance-grid"><Panel title="Value skill registry" subtitle="Version IDs, active pins and change history from existing value operations state.">
                  {opState?.skills.length ? <div className="vo-record-list">{opState.skills.map(skill => <article key={skill.id}><div className="vo-record-icon"><BookOpenCheck size={16} /></div><div><strong>{skill.name}</strong><span>{skill.skillId} · version {skill.version} · {opState.activeSkills[skill.skillId] === skill.id ? "Active version" : "Not active"}</span><p>{skill.description}</p><small>Author: {skill.author} · created {when(skill.createdAt)} · {skill.source || skill.eccSourceFile || "Source reference unavailable"}</small></div></article>)}</div> : <Empty>No skill version records are available.</Empty>}
                  <Link className="vo-link-button vo-original-ecc" href={`/ecc-dashboard?configId=${encodeURIComponent(company.id)}`}><ExternalLink size={13} /> Open original ECC dashboard</Link>
                </Panel>
                <Panel title="Analysis and audit events" subtitle="Saved events and analyses only. No automatic AI invocation occurs in this cockpit.">
                  {opState && (opState.events.length || opState.analyses.length) ? <div className="vo-record-list">
                    {opState.events.map(event => <article key={`gov-event-${event.id}`}><div className="vo-record-icon"><Workflow size={16} /></div><div><strong>{event.summary}</strong><span>{event.type} · {when(event.at)} · {event.actor}</span><p>Case {event.caseId} · project {event.projectId || "not linked"} · {event.aiStatus}</p><small>Skill versions: {event.skillVersionIds.join(", ") || "None recorded"}</small></div></article>)}
                    {opState.analyses.map(analysis => <article key={`gov-analysis-${analysis.id}`}><div className="vo-record-icon"><Activity size={16} /></div><div><strong>Recorded analysis · {analysis.id}</strong><span>{when(analysis.at)} · event {analysis.eventId}</span>{analysis.error ? <p className="vo-error-text">{analysis.error}</p> : <p>{analysis.text}</p>}</div></article>)}
                  </div> : <Empty>No saved event or analysis records are available.</Empty>}
                </Panel></div>
              <div className="vo-governance-note"><ShieldCheck size={17} /><p><strong>Human-controlled governance.</strong> This view is read-only. It does not change skills, approvals, baselines, permissions or run AI analysis. Use the linked original ECC and operational workflows for authorized actions.</p></div>
            </div>}
          </>}
          <footer className="vo-footer">Allianz Group · Value Realization Office</footer>
        </>}
      </main>
    </div>
  </div>;
}
