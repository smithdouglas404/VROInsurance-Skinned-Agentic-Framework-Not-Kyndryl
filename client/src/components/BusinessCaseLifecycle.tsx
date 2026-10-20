import { useEffect, useMemo, useRef, useState } from "react";
import { activeSkillPins, defaultValueSkillPins } from "@shared/valueSkillLibrary";
import type { ValueSkill } from "@shared/valueOperations";
import { isOpportunityRecord, hasCompletedGuidedDiscovery } from "@shared/businessCaseLifecycle";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig } from "@/lib/company-config-context";
import { Link } from "wouter";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import type { BusinessCaseIntake, BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { getValueProjectPlanTemplate, VALUE_PROJECT_PLAN_TEMPLATES } from "@shared/valueProjectPlanTemplates";
import { DemoPersonaSwitcher } from "@/components/DemoPersonaSwitcher";
import { Activity, ArrowRight, ArrowUpRight, BookOpen, Check, CircleAlert, FilePlus2, FileText, RefreshCw, Sparkles, Upload, Workflow } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type LifecycleReply = {
  skills: ValueSkill[];
  activeSkills: Record<string, string>;
  cases: {
    businessCase: { id: string; name: string };
    lifecycle: BusinessCaseLifecycle;
    sourceDocuments: { id: string; filename: string; mimeType: string; fileSize: number; pageCount: number | null; createdAt: string }[];
  }[];
  divisions: { id: string; name: string }[];
  portfolios: { id: string; name: string }[];
  valueStreams: { id: string; name: string; portfolioId: string | null }[];
  projects: { id: string; name: string; divisionId: string | null }[];
  existingBenefits: { id: string; projectId: string; name: string; baselinePeriod: string }[];
  currency: string;
  actorId: string;
  role: string;
  canEdit: boolean;
  canApproveInvestment: boolean;
  demoPersonaModeEnabled: boolean;
  demoPersonas: { id: string; actorId: string; name: string; title: string; role: "admin" | "cfo" | "editor" }[];
  activeDemoPersonaId: string | null;
};

type PendingSourceDocument = {
  filename: string;
  mimeType: string;
  fileSize: number;
  pageCount: number | null;
  extractedText: string;
};

const newId = () => globalThis.crypto.randomUUID();
function emptyIntake(currency: string, library?: Pick<LifecycleReply, "skills" | "activeSkills">): BusinessCaseIntake {
  return {
    name: "", problem: "", intendedOutcome: "", sponsor: "", businessOwner: "", divisionId: "",
    portfolioId: null, valueStreamId: null, scope: "", alternatives: "Do nothing: maintain the current operating model.",
    dependencies: "", risksAndMitigations: "", accountingType: "undecided", investment: 0, currency, documents: [],
    criteria: [
      { id: "strategic", name: "Strategic fit and investment objective", weight: 35, score: null, evidence: "" },
      { id: "economics", name: "Financial and total-cost case", weight: 35, score: null, evidence: "" },
      { id: "outcomes", name: "Customer, resilience or regulatory outcomes", weight: 30, score: null, evidence: "" },
    ],
    measures: [{
      id: newId(), objective: "", keyResult: "", kpi: "", category: "strategic",
      improvementDirection: "higher",
      baseline: 0, current: 0, target: 1, unit: "%", period: "Annual", targetDate: new Date().toISOString().slice(0, 10),
      owner: "", cadence: "quarterly", formula: "Define the numerator, denominator and reporting population.",
    }],
    financials: null,
    skillBundle: library ? defaultValueSkillPins(library.skills, library.activeSkills) : [
      { skillId: "opportunity-discovery", version: "1.0", trigger: "Sponsor approves assessment", dependsOn: [], responsibility: "Guided opportunity questions and answer history" },
      { skillId: "benefit-assurance", version: "1", trigger: "Prepare the investment packet", dependsOn: ["opportunity-discovery"], responsibility: "Baseline, benefits and financial bridge" },
    ],
    existingProjectId: null, existingBenefitId: null, projectTemplateId: null,
  };
}

function compactMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency, notation: "compact", maximumFractionDigits: 2 }).format(value);
}

function labelForStage(stage: string) {
  return ({
    draft: "In assessment",
    "assessment-approved": "Discovery",
    "investment-ready": "Funding review",
    approved: "Approved",
    converted: "In delivery",
    returned: "Returned for clarification",
    deferred: "Deferred",
    rejected: "Declined",
  } as Record<string, string>)[stage] || stage;
}

async function requestJson(url: string, body?: unknown, configId?: string) {
  const headers = new Headers(body ? { "Content-Type": "application/json" } : undefined);
  if (configId) headers.set("x-config-id", configId);
  const response = await tenantFetch(url, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result;
}

export function BusinessCaseLifecycle({ view = "all" }: { view?: "all" | "opportunities" | "business-cases" } = {}) {
  const company = useCompanyConfig();
  const queryClient = useQueryClient();
  const key = ["/api/business-case-lifecycle", { configId: company.id }];
  const data = useQuery<LifecycleReply>({
    queryKey: key,
    queryFn: () => requestJson("/api/business-case-lifecycle", undefined, company.id),
    enabled: company.id === ALLIANZ_VRO_CONFIG_ID,
    staleTime: 10000,
  });
  const [form, setForm] = useState<BusinessCaseIntake>(() => ({ ...emptyIntake(data.data?.currency || "EUR", data.data), entryPoint: view === "business-cases" ? "business-case" : "opportunity" }));
  const initialPinsLoaded = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("case"));
  const [editing, setEditing] = useState(false);
  const [pendingSourceDocuments, setPendingSourceDocuments] = useState<PendingSourceDocument[]>([]);
  const [sourceUploadError, setSourceUploadError] = useState("");
  const [uploadingSource, setUploadingSource] = useState(false);
  const [sourceDocumentText, setSourceDocumentText] = useState<Record<string, string>>({});
  const [loadingSourceId, setLoadingSourceId] = useState<string | null>(null);
  useEffect(() => {
    const reply = data.data;
    if (!reply || initialPinsLoaded.current) return;
    initialPinsLoaded.current = true;
    if (!selectedId) setForm(current => ({ ...current, skillBundle: emptyIntake(reply.currency, reply).skillBundle }));
  }, [data.data, selectedId]);
  const [addLink, setAddLink] = useState({ title: "", url: "", note: "" });
  const [scenarioInputs, setScenarioInputs] = useState<BusinessCaseIntake["financials"]>(null);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [bundleError, setBundleError] = useState("");
  const [classificationConfirmed, setClassificationConfirmed] = useState(false);
  const [decisionNotes, setDecisionNotes] = useState("");
  const operation = useMutation({
    mutationFn: ({ url, body }: { url: string; body?: unknown }) => requestJson(url, body, company.id),
    onSuccess: async () => Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: ["/api/business-cases"] }),
      queryClient.invalidateQueries({ queryKey: ["value-command-catalog", company.id] }),
      queryClient.invalidateQueries({ queryKey: ["value-command-cases", company.id] }),
    ]),
    onError: async () => Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: ["/api/business-cases"] }),
    ]),
  });

  const cases = (data.data?.cases || []).filter(item => view === "all" ||
    (view === "opportunities" ? isOpportunityRecord(item.lifecycle) : !isOpportunityRecord(item.lifecycle)));
  const selected = cases.find(c => c.lifecycle.caseId === selectedId) || (!editing ? cases[0] : undefined);
  const lifecycle = selected?.lifecycle;
  const canEdit = data.data?.canEdit === true;
  const discoveryComplete = lifecycle ? hasCompletedGuidedDiscovery(lifecycle) : false;
  const error = data.error?.message || operation.error?.message;
  const divisionName = (id: string) => data.data?.divisions.find(d => d.id === id)?.name || id;
  const valueStreamName = (id: string | null) => id ? data.data?.valueStreams.find(stream => stream.id === id)?.name || id : "";
  const linkedProject = useMemo(() => lifecycle?.projectId
    ? data.data?.projects.find(project => project.id === lifecycle.projectId) : undefined,
  [data.data?.projects, lifecycle?.projectId]);
  const editingAllowed = !lifecycle || (lifecycle.ownerActorId === data.data?.actorId &&
    !["approved", "converted"].includes(lifecycle.stage));
  const selectedMeasure = form.measures[0];
  const financials = form.financials;
  const updateForm = <K extends keyof BusinessCaseIntake>(field: K, value: BusinessCaseIntake[K]) =>
    setForm(previous => ({ ...previous, [field]: value }));
  const uploadSourceDocument = async (file: File) => {
    setSourceUploadError("");
    if (pendingSourceDocuments.length >= 3) {
      setSourceUploadError("Attach up to three documents when saving a case.");
      return;
    }
    setUploadingSource(true);
    try {
      const body = new FormData();
      body.append("document", file);
      const headers = new Headers({ "x-config-id": company.id });
      const response = await tenantFetch("/api/business-case-lifecycle/source-documents/parse", { method: "POST", headers, body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Upload failed (${response.status})`);
      setPendingSourceDocuments(previous => [...previous, result as PendingSourceDocument]);
    } catch (error) {
      setSourceUploadError(error instanceof Error ? error.message : "Could not read the uploaded document.");
    } finally {
      setUploadingSource(false);
    }
  };
  const loadSourceDocumentText = async (caseId: string, documentId: string) => {
    setLoadingSourceId(documentId);
    setSourceUploadError("");
    try {
      const result = await requestJson(`/api/business-case-lifecycle/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}`, undefined, company.id);
      setSourceDocumentText(previous => ({ ...previous, [documentId]: result.document.extractedText }));
    } catch (error) {
      setSourceUploadError(error instanceof Error ? error.message : "Could not load the uploaded document text.");
    } finally {
      setLoadingSourceId(null);
    }
  };
  const editCase = (item: BusinessCaseLifecycle) => {
    setSelectedId(item.caseId);
    setForm(structuredClone(item.intake));
    setPendingSourceDocuments([]);
    setSourceUploadError("");
    setClassificationConfirmed(true);
    setEditing(true);
  };
  const submit = async () => {
    const method = editing && lifecycle ? `/api/business-case-lifecycle/${lifecycle.caseId}/update` : "/api/business-case-lifecycle";
    const body = editing && lifecycle
      ? { expectedVersion: lifecycle.version, intake: form, sourceDocuments: pendingSourceDocuments }
      : { intake: form, sourceDocuments: pendingSourceDocuments };
    const result = await operation.mutateAsync({ url: method, body });
    setEditing(false);
    setPendingSourceDocuments([]);
    setSelectedId(result.lifecycle?.caseId || result.caseId);
    await queryClient.invalidateQueries({ queryKey: key });
  };
  const call = (url: string, body: unknown) => operation.mutate({ url, body });
  const startNew = (entryPoint: "opportunity" | "business-case" = view === "business-cases" ? "business-case" : "opportunity") => {
    setSelectedId(null);
    setForm({ ...emptyIntake(data.data?.currency || "EUR", data.data), entryPoint });
    setPendingSourceDocuments([]);
    setSourceUploadError("");
    setClassificationConfirmed(false);
    setScenarioInputs(null);
    setEditing(false);
  };

  if (company.id !== ALLIANZ_VRO_CONFIG_ID) {
    return <Card><CardContent className="p-6 text-sm text-muted-foreground">
      Strategic value-tracking intake is currently enabled in the Allianz workspace. Other companies and their project inventories are unchanged.
    </CardContent></Card>;
  }
  if (data.isLoading) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Loading the strategic business-case pipeline…</CardContent></Card>;
  if (data.isError) return <Card><CardContent className="p-6">
    <p className="text-sm text-destructive">{error || "The business-case pipeline could not be loaded."}</p>
    <Button className="mt-3" variant="outline" onClick={() => data.refetch()}><RefreshCw className="mr-2 h-4 w-4" />Retry</Button>
  </CardContent></Card>;

  if (editing) return <div className="space-y-5" data-testid="strategic-opportunity-intake">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-semibold">{lifecycle ? "Revise assessment inputs" : form.entryPoint === "business-case" ? "New Business Case" : "New opportunity"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choose a business segment. CapEx/OpEx describes accounting, not whether a case can be value-tracked.</p></div>
       <Button variant="outline" onClick={() => { setEditing(false); setPendingSourceDocuments([]); setSourceUploadError(""); }}>Back to pipeline</Button>
    </div>
    {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
    <Card><CardHeader><CardTitle>{form.entryPoint === "business-case" ? "Business Case details and placement" : "Opportunity details and placement"}</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <label className="space-y-1.5"><Label>{form.entryPoint === "business-case" ? "Business Case name" : "Opportunity name"}</Label><Input value={form.name} onChange={e => updateForm("name", e.target.value)} /></label>
      <label className="space-y-1.5"><Label>Sponsor</Label><Input value={form.sponsor} onChange={e => updateForm("sponsor", e.target.value)} /></label>
      <label className="space-y-1.5"><Label>Business owner</Label><Input value={form.businessOwner} onChange={e => updateForm("businessOwner", e.target.value)} /></label>
      <label className="space-y-1.5"><Label>Business segment</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.divisionId} onChange={e => updateForm("divisionId", e.target.value)}>
        <option value="">Choose a segment</option>{data.data?.divisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label className="space-y-1.5"><Label>Portfolio</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.portfolioId || ""} onChange={e => updateForm("portfolioId", e.target.value || null)}>
        <option value="">Choose later</option>{data.data?.portfolios.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="space-y-1.5"><Label>Value stream</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.valueStreamId || ""} onChange={e => updateForm("valueStreamId", e.target.value || null)}>
        <option value="">Choose later</option>{data.data?.valueStreams.filter(s => !form.portfolioId || s.portfolioId === form.portfolioId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="space-y-1.5"><Label>Accounting treatment</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.accountingType} onChange={e => updateForm("accountingType", e.target.value as BusinessCaseIntake["accountingType"])}>
        {["undecided", "capex", "opex", "mixed"].map(t => <option value={t} key={t}>{t.toUpperCase()}</option>)}</select></label>
      <label className="space-y-1.5"><Label>Investment amount ({form.currency})</Label><Input type="number" min="0" value={form.investment} onChange={e => updateForm("investment", Number(e.target.value))} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Problem or opportunity</Label><Textarea rows={3} value={form.problem} onChange={e => updateForm("problem", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Intended strategic outcome</Label><Textarea rows={2} value={form.intendedOutcome} onChange={e => updateForm("intendedOutcome", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Scope</Label><Textarea rows={2} value={form.scope} onChange={e => updateForm("scope", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Alternatives, including do nothing</Label><Textarea rows={2} value={form.alternatives} onChange={e => updateForm("alternatives", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Dependencies</Label><Textarea rows={2} value={form.dependencies} onChange={e => updateForm("dependencies", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Key risks and mitigation approach</Label><Textarea rows={2} value={form.risksAndMitigations} onChange={e => updateForm("risksAndMitigations", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Attach an existing project, if this opportunity assesses work already underway</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.existingProjectId || ""} onChange={e => { const projectId = e.target.value || null; updateForm("existingProjectId", projectId); updateForm("existingBenefitId", null); if (projectId) updateForm("projectTemplateId", null); }}>
        <option value="">Create exactly one project after approval</option>{data.data?.projects.filter(p => !form.divisionId || p.divisionId === form.divisionId).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
       {!form.existingProjectId && <label className="space-y-1.5 md:col-span-2"><Label>Project plan template</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.projectTemplateId || ""} onChange={e => updateForm("projectTemplateId", (e.target.value || null) as BusinessCaseIntake["projectTemplateId"])}>
         <option value="">Choose a plan for the project created after funding approval</option>{VALUE_PROJECT_PLAN_TEMPLATES.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}</select>
         <span className="block text-xs text-muted-foreground">{getValueProjectPlanTemplate(form.projectTemplateId)?.description || "The selected plan fills in the project workplan before it appears under the business segment."}</span></label>}
      {form.existingProjectId && <label className="space-y-1.5 md:col-span-2"><Label>Existing adopted VRO benefit (optional)</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.existingBenefitId || ""} onChange={e => updateForm("existingBenefitId", e.target.value || null)}>
        <option value="">Create a new value case for this project and period</option>{data.data?.existingBenefits.filter(b => b.projectId === form.existingProjectId).map(b => <option key={b.id} value={b.id}>{b.name} · {b.baselinePeriod}</option>)}</select></label>}
      <div className="md:col-span-2 rounded-md border p-3 text-sm">
        <label className="flex items-start gap-2"><input type="checkbox" checked={classificationConfirmed} onChange={e => setClassificationConfirmed(e.target.checked)} aria-label="Strategic and value-tracked" />
          <span><strong>Strategic and value-tracked</strong><span className="block text-muted-foreground">This explicit intake decision includes the case in the focused value pipeline. Accounting treatment does not determine eligibility.</span></span></label>
      </div>
    </CardContent></Card>

    <Card><CardHeader><CardTitle>Investment criteria and measurement contract</CardTitle></CardHeader><CardContent className="space-y-5">
      <div className="space-y-3">{form.criteria.map((criterion, index) => <div key={criterion.id} className="grid gap-2 rounded-md border p-3 md:grid-cols-[1.5fr_100px_130px_2fr]">
        <div className="text-sm font-medium">{criterion.name}<div className="text-xs text-muted-foreground">Weight {criterion.weight}%</div></div>
        <label className="space-y-1 text-xs"><Label>Score / 100</Label><Input type="number" min="0" max="100" value={criterion.score ?? ""} onChange={e => updateForm("criteria", form.criteria.map((item, i) => i === index ? { ...item, score: e.target.value === "" ? null : Number(e.target.value) } : item))} /></label>
        <span className="pt-6 text-xs text-muted-foreground">{criterion.weight}% weighting</span>
        <label className="space-y-1 text-xs"><Label>Rationale and evidence</Label><Input value={criterion.evidence} onChange={e => updateForm("criteria", form.criteria.map((item, i) => i === index ? { ...item, evidence: e.target.value } : item))} /></label>
      </div>)}</div>
      {selectedMeasure && <div className="grid gap-3 rounded-md border p-4 md:grid-cols-3">
        <div className="md:col-span-3"><p className="font-medium">Primary objective and key result</p><p className="text-xs text-muted-foreground">You can add and revise measures before approval; they are pinned with the decision.</p></div>
        <label className="space-y-1"><Label>Objective</Label><Input value={selectedMeasure.objective} onChange={e => updateForm("measures", [{ ...selectedMeasure, objective: e.target.value }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1"><Label>Key result</Label><Input value={selectedMeasure.keyResult} onChange={e => updateForm("measures", [{ ...selectedMeasure, keyResult: e.target.value }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1"><Label>KPI</Label><Input value={selectedMeasure.kpi} onChange={e => updateForm("measures", [{ ...selectedMeasure, kpi: e.target.value }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1"><Label>Baseline</Label><Input type="number" value={selectedMeasure.baseline} onChange={e => updateForm("measures", [{ ...selectedMeasure, baseline: Number(e.target.value) }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1"><Label>Current</Label><Input type="number" value={selectedMeasure.current} onChange={e => updateForm("measures", [{ ...selectedMeasure, current: Number(e.target.value) }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1"><Label>Target</Label><Input type="number" value={selectedMeasure.target} onChange={e => updateForm("measures", [{ ...selectedMeasure, target: Number(e.target.value) }, ...form.measures.slice(1)])} /></label>
         <label className="space-y-1"><Label>Target direction</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={selectedMeasure.improvementDirection} onChange={e => updateForm("measures", [{ ...selectedMeasure, improvementDirection: e.target.value as "higher" | "lower" }, ...form.measures.slice(1)])}><option value="higher">Higher is better</option><option value="lower">Lower is better</option></select></label>
        <label className="space-y-1"><Label>Unit</Label><Input value={selectedMeasure.unit} onChange={e => updateForm("measures", [{ ...selectedMeasure, unit: e.target.value }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1"><Label>Target date</Label><Input type="date" value={selectedMeasure.targetDate} onChange={e => updateForm("measures", [{ ...selectedMeasure, targetDate: e.target.value }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1"><Label>Measure owner</Label><Input value={selectedMeasure.owner} onChange={e => updateForm("measures", [{ ...selectedMeasure, owner: e.target.value }, ...form.measures.slice(1)])} /></label>
        <label className="space-y-1 md:col-span-3"><Label>Calculation rule</Label><Input value={selectedMeasure.formula} onChange={e => updateForm("measures", [{ ...selectedMeasure, formula: e.target.value }, ...form.measures.slice(1)])} /></label>
        <Button variant="outline" onClick={() => updateForm("measures", [...form.measures, { ...selectedMeasure, id: newId(), objective: "", keyResult: "", kpi: "" }])}>Add another KPI / key result</Button>
      </div>}
    </CardContent></Card>

    <Card><CardHeader><CardTitle>Financial assumptions and supporting sources</CardTitle></CardHeader><CardContent className="space-y-4">
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={!!financials} onChange={e => updateForm("financials", e.target.checked
        ? { volume: 0, unitCost: 0, expectedBenefitPct: 0, operatingCost: 0, cashConversionPct: 0, implementationCost: form.investment, currency: form.currency, period: "Annual" }
        : null)} /><span>Include an explicit operating-to-cash bridge</span></label>
      {financials && <div className="grid gap-3 md:grid-cols-3">
        {([
          ["volume", "Annual operating volume"], ["unitCost", "Cost per unit"], ["expectedBenefitPct", "Expected benefit rate (%)"],
          ["operatingCost", "Annual operating cost"], ["cashConversionPct", "Cash conversion (%)"], ["implementationCost", "Implementation cost"],
        ] as const).map(([field, title]) => <label className="space-y-1" key={field}><Label>{title}</Label><Input type="number" min="0" value={financials[field]} onChange={e => updateForm("financials", { ...financials, [field]: Number(e.target.value) })} /></label>)}
        <label className="space-y-1"><Label>Cash period</Label><Input value={financials.period} onChange={e => updateForm("financials", { ...financials, period: e.target.value })} /></label>
      </div>}
      <div className="grid gap-2 md:grid-cols-[1fr_2fr_1fr_auto]">
        <Input placeholder="Document or source title" value={addLink.title} onChange={e => setAddLink({ ...addLink, title: e.target.value })} />
        <Input placeholder="https://…" value={addLink.url} onChange={e => setAddLink({ ...addLink, url: e.target.value })} />
        <Input placeholder="Section or relevant note" value={addLink.note} onChange={e => setAddLink({ ...addLink, note: e.target.value })} />
        <Button variant="outline" onClick={() => {
          if (!addLink.title || !addLink.url) return;
          try { new URL(addLink.url); updateForm("documents", [...form.documents, addLink]); setAddLink({ title: "", url: "", note: "" }); } catch { /* keep the invalid link visible for correction */ }
        }}><FilePlus2 className="mr-1 h-4 w-4" />Attach</Button>
      </div>
      <div className="flex flex-wrap gap-2">{form.documents.map(doc => <Badge key={doc.url} variant="outline">{doc.title}<button className="ml-2" onClick={() => updateForm("documents", form.documents.filter(d => d.url !== doc.url))}>×</button></Badge>)}</div>
      <div className="rounded-md border p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-medium">Upload case details</p>
            <p className="mt-1 text-xs text-muted-foreground">PDF, PowerPoint, Markdown, CSV or text. Extracted content is attached to this case and available to guided discovery after you save.</p></div>
          <label className="inline-flex h-9 cursor-pointer items-center rounded-md border px-3 text-xs font-medium hover:bg-muted">
            <Upload className="mr-2 h-4 w-4" />{uploadingSource ? "Reading…" : "Choose file"}
            <input className="sr-only" type="file" accept=".pdf,.pptx,.txt,.md,.csv" disabled={uploadingSource || pendingSourceDocuments.length >= 3}
              onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void uploadSourceDocument(file); event.currentTarget.value = ""; }} />
          </label>
        </div>
        {sourceUploadError && <p role="alert" className="mt-2 text-sm text-destructive">{sourceUploadError}</p>}
        {pendingSourceDocuments.length > 0 && <div className="mt-3 space-y-2">
          {pendingSourceDocuments.map((document, index) => <div key={`${document.filename}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded border bg-muted/20 p-2 text-sm">
            <span className="flex items-center gap-2"><FileText className="h-4 w-4 shrink-0" />{document.filename}
              <span className="text-xs text-muted-foreground">{document.pageCount ? `${document.pageCount} pages / slides` : `${document.extractedText.length.toLocaleString()} characters`}</span></span>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => {
                const label = `Excerpt from ${document.filename}:`;
                const remaining = Math.max(0, 4000 - form.problem.length - label.length - 3);
                if (!remaining) { setSourceUploadError("The problem field is full. Shorten it before adding an excerpt."); return; }
                updateForm("problem", `${form.problem.trim()}${form.problem.trim() ? "\n\n" : ""}${label}\n${document.extractedText.slice(0, remaining)}`);
                setSourceUploadError("");
              }}>Add excerpt to problem</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setPendingSourceDocuments(previous => previous.filter((_, i) => i !== index))}>Remove</Button>
            </div>
          </div>)}
        </div>}
      </div>
    </CardContent></Card>

    <Card><CardHeader><CardTitle>Proposed expertise bundle</CardTitle></CardHeader><CardContent className="space-y-3">
      {!form.skillBundle.some(pin => data.data?.skills.find(skill => skill.id === `${pin.skillId}:${Number(pin.version)}`)?.triggers.includes("measurement")) &&
        <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Add an active measurement skill before creating or amending this case. It connects KPI changes to review; unchanged legacy pins stay intact.
        </p>}
      <div className="grid gap-3 md:grid-cols-2">{form.skillBundle.map((item, index) => <div key={item.skillId} className="rounded-md border p-3">
        <div className="flex items-center justify-between"><strong className="capitalize">{item.skillId.replaceAll("-", " ")}</strong><Badge variant="outline">v{item.version}</Badge></div>
        <p className="mt-1 text-sm">{item.responsibility}</p><p className="mt-2 text-xs text-muted-foreground">{item.trigger} · Depends on: {item.dependsOn.join(", ") || "none"}</p>
      </div>)}</div>
      <label className="block text-sm">Add an active skill
        <select className="mt-1 w-full rounded border bg-white p-2" value="" onChange={event => {
          if (!data.data || !event.target.value) return;
          try {
            const additions = activeSkillPins(data.data.skills, data.data.activeSkills, [event.target.value]);
            const next = [...form.skillBundle, ...additions.filter(pin => !form.skillBundle.some(item => item.skillId === pin.skillId))];
            if (next.length > 6) throw new Error("A case supports up to six pinned skills, including dependencies.");
            updateForm("skillBundle", next); setBundleError("");
          } catch (error) { setBundleError(error instanceof Error ? error.message : "Check the selected skill dependencies."); }
        }}><option value="">Choose expertise for this case…</option>{data.data?.skills.filter(skill =>
          data.data?.activeSkills[skill.skillId] === skill.id && !form.skillBundle.some(pin => pin.skillId === skill.skillId) &&
          (!skill.segmentIds.length || skill.segmentIds.includes(form.divisionId)) &&
          (!skill.projectTypes.length || skill.projectTypes.includes(form.accountingType))
        ).map(skill => <option key={skill.id} value={skill.skillId}>{skill.name} · v{skill.version}</option>)}</select>
      </label>
      <div className="flex flex-wrap gap-2">{form.skillBundle.map(pin => <Button type="button" variant="outline" size="sm" key={pin.skillId} onClick={() => updateForm("skillBundle", form.skillBundle.filter(item => item.skillId !== pin.skillId))}>Remove {pin.skillId}</Button>)}</div>
      <Button type="button" variant="outline" onClick={() => {
        if (data.data) try {
          const next = activeSkillPins(data.data.skills, data.data.activeSkills, form.skillBundle.map(pin => pin.skillId));
          if (next.length > 6) throw new Error("A case supports up to six pinned skills, including dependencies.");
          updateForm("skillBundle", next); setBundleError("");
        } catch (error) { setBundleError(error instanceof Error ? error.message : "Choose active skill versions."); }
      }}>Explicitly adopt current active versions</Button>
      {bundleError && <p role="alert" className="text-sm text-red-700">{bundleError}</p>}
      <a className="inline-flex items-center gap-2 text-sm underline" href="/value-operations?tab=skills"><BookOpen className="h-4 w-4" />Inspect VRO skill versions and validation history</a>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded border px-2 py-1">Opportunity fields</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Discovery</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Benefit validation</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Human review</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Project + KPI</span>
      </div>
    </CardContent></Card>
     <div className="flex flex-wrap gap-2"><Button disabled={operation.isPending || uploadingSource || !classificationConfirmed ||
      (!form.skillBundle.some(pin => data.data?.skills.find(skill => skill.id === `${pin.skillId}:${Number(pin.version)}`)?.triggers.includes("measurement")) && !lifecycle)}
       onClick={() => void submit()}>{operation.isPending ? "Saving…" : lifecycle ? "Save revised assessment" : form.entryPoint === "business-case" ? "Create Business Case" : "Create opportunity"}</Button><Button variant="outline" onClick={() => { setEditing(false); setPendingSourceDocuments([]); setSourceUploadError(""); }}>Cancel</Button></div>
  </div>;

  const casesList = cases;
  return <div className="space-y-6" data-testid="strategic-value-pipeline">
    {data.data && <DemoPersonaSwitcher
      configId={company.id}
      enabled={data.data.demoPersonaModeEnabled}
      personas={data.data.demoPersonas}
      activePersonaId={data.data.activeDemoPersonaId}
      onChanged={() => Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: ["/api/value-operations", company.id] }),
      ])}
    />}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><Activity className="h-5 w-5 text-primary" /><h2 className="text-xl font-semibold">Strategic value pipeline</h2></div>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Opportunity → assessment → investment decision → existing project → outcomes and value review. Routine projects remain in the standard portfolio unless explicitly enrolled.</p></div>
       <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => data.refetch()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
        <Link href="/value-operations" className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted">Value operations</Link>
         <Link href="/value-operations?tab=inbox" className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted"><Workflow className="mr-2 h-4 w-4" />Action Inbox</Link>
         {canEdit && view !== "business-cases" && <Button onClick={() => startNew("opportunity")}><FilePlus2 className="mr-2 h-4 w-4" />New opportunity</Button>}
         {canEdit && view !== "opportunities" && <Button variant="outline" onClick={() => startNew("business-case")}><FilePlus2 className="mr-2 h-4 w-4" />New Business Case</Button>}</div>
    </div>
     {!canEdit && data.data?.role !== "cfo" && <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm text-muted-foreground">
       <span>Read-only company view. Sign in with an editor account to create or change cases; funding decisions require an assigned company administrator or CFO.</span>
       <a className="inline-flex h-9 shrink-0 items-center rounded-md border px-3 text-xs font-semibold text-foreground transition hover:bg-muted" href="/api/login">Sign in with an editor account</a>
     </div>}
     {!canEdit && data.data?.role === "cfo" && <div className="rounded-md border border-[#d8e1d9] bg-[#f0f4ed] p-3 text-sm text-[#586b60]">
       CFO demo identity: you can decide assigned funding packets; general case editing and administration remain unavailable.
     </div>}
    {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
    <div className="grid gap-5 xl:grid-cols-[minmax(260px,0.75fr)_minmax(0,1.8fr)]">
      <div className="space-y-3">
        <Card><CardHeader><CardTitle className="text-base">Assessment pipeline <Badge variant="secondary">{casesList.length}</Badge></CardTitle></CardHeader><CardContent className="space-y-2">
          {casesList.length === 0 && <p className="py-4 text-sm text-muted-foreground">{view === "business-cases" ? "Create a Business Case directly, or continue an opportunity after assessment." : "Create an opportunity to begin its assessment."}</p>}
          {casesList.map(item => <button key={item.lifecycle.caseId} data-testid={`lifecycle-case-${item.lifecycle.caseId}`}
            aria-current={selected?.lifecycle.caseId === item.lifecycle.caseId ? "true" : undefined}
            onClick={() => { setSelectedId(item.lifecycle.caseId); setScenarioInputs(item.lifecycle.intake.financials); }}
            className={`w-full rounded-md border p-3 text-left hover:bg-muted/40 ${selected?.lifecycle.caseId === item.lifecycle.caseId ? "border-primary" : ""}`}>
            <div className="flex items-center justify-between gap-2"><span className="font-medium">{item.businessCase.name}</span><Badge variant="outline">{labelForStage(item.lifecycle.stage)}</Badge></div>
             <span className="mt-1 block text-xs text-muted-foreground">{item.lifecycle.intake.entryPoint === "business-case" ? "Business Case" : "Opportunity"} · {divisionName(item.lifecycle.intake.divisionId)}{valueStreamName(item.lifecycle.intake.valueStreamId) ? ` · ${valueStreamName(item.lifecycle.intake.valueStreamId)}` : ""} · {item.lifecycle.intake.accountingType.toUpperCase()}</span>
          </button>)}
        </CardContent></Card>
      </div>

      {lifecycle ? <div className="space-y-4">
        <Card><CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div><CardTitle>{lifecycle.intake.name}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{lifecycle.intake.intendedOutcome}</p></div>
          <div className="flex gap-2"><Badge>{labelForStage(lifecycle.stage)}</Badge><Badge variant="outline">v{lifecycle.revision}</Badge></div>
        </CardHeader><CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Sponsor / business owner</p><p className="mt-1 text-sm">{lifecycle.intake.sponsor} / {lifecycle.intake.businessOwner}</p></div>
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Business segment</p><p className="mt-1 text-sm">{divisionName(lifecycle.intake.divisionId)}</p></div>
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Value Stream</p><p className="mt-1 text-sm">{valueStreamName(lifecycle.intake.valueStreamId) || "Choose a Value Stream"}</p></div>
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Investment estimate</p><p className="mt-1 text-sm">{compactMoney(lifecycle.intake.investment, lifecycle.intake.currency)}</p></div>
             <div className="rounded border p-3"><p className="text-xs text-muted-foreground">{lifecycle.projectId ? "Project plan" : "Project plan template"}</p><p className="mt-1 text-sm">{lifecycle.projectId ? getValueProjectPlanTemplate(lifecycle.intake.projectTemplateId)?.name || "Existing project" : getValueProjectPlanTemplate(lifecycle.intake.projectTemplateId)?.name || "Choose before funding approval"}</p></div>
          </div>
          <div className="rounded-md bg-muted/40 p-3 text-sm"><strong>Problem:</strong> {lifecycle.intake.problem}<p className="mt-1"><strong>Scope:</strong> {lifecycle.intake.scope}</p><p className="mt-1"><strong>Alternatives:</strong> {lifecycle.intake.alternatives}</p><p className="mt-1"><strong>Dependencies:</strong> {lifecycle.intake.dependencies || "None listed"}</p><p className="mt-1"><strong>Risks and mitigations:</strong> {lifecycle.intake.risksAndMitigations}</p></div>
          <div className="grid gap-2 md:grid-cols-2"><div className="rounded border p-3"><h3 className="text-sm font-semibold">Investment criteria</h3>{lifecycle.intake.criteria.map(c => <div key={c.id} className="mt-2 flex justify-between gap-3 text-sm"><span>{c.name} <span className="text-xs text-muted-foreground">({c.weight}%)</span></span><span>{c.score === null ? "Pending" : `${c.score}/100`}</span></div>)}</div>
            <div className="rounded border p-3"><h3 className="text-sm font-semibold">Outcome and measures</h3>{lifecycle.intake.measures.map(m => <div key={m.id} className="mt-2 text-sm"><strong>{m.objective}</strong><p>{m.keyResult}</p><p className="text-xs text-muted-foreground">{m.kpi}: {m.current}{m.unit} → {m.target}{m.unit} by {m.targetDate} · Owner: {m.owner} · {m.formula}</p></div>)}</div></div>
          <div className="rounded-md border p-3"><div className="mb-2 flex items-center gap-2"><Workflow className="h-4 w-4" /><h3 className="text-sm font-semibold">Decision gates</h3></div>
            <div className="grid gap-3 md:grid-cols-2"><div className="rounded border p-3 text-sm"><strong>1. Business sponsor review</strong><p className="my-1 text-xs text-muted-foreground">The assigned business sponsor reviews the assessment scope. This does not authorize funding or project delivery.</p>
                {lifecycle.stage === "draft" || lifecycle.stage === "returned" ? canEdit && lifecycle.ownerActorId === data.data?.actorId ? <><Textarea className="mb-2" placeholder="Assessment scope and sponsor rationale" value={decisionNotes} onChange={e => setDecisionNotes(e.target.value)} />
                  <Button size="sm" disabled={operation.isPending} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/decision`, { expectedVersion: lifecycle.version, decisionId: newId(), gate: "sponsor", decision: "approve-for-assessment", notes: decisionNotes })}>Approve for assessment</Button></> : <p className="text-xs">Waiting for the named sponsor to approve the scope.</p> : <Badge variant="outline">{lifecycle.decisions.find(d => d.gate === "sponsor")?.decision || "Pending"}</Badge>}</div>
               <div className="rounded border p-3 text-sm"><strong>2. CFO / Finance funding review</strong><p className="my-1 text-xs text-muted-foreground">An assigned company Admin or CFO reviews the version-bound funding packet. An Admin may approve the same case they sponsored.</p>
                {lifecycle.stage === "assessment-approved" && !discoveryComplete && <Button size="sm" variant="outline" disabled={operation.isPending} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/discover`, { expectedVersion: lifecycle.version })}><Sparkles className="mr-1 h-4 w-4" />Run guided discovery</Button>}
                {lifecycle.stage === "assessment-approved" && discoveryComplete && <p className="text-xs text-muted-foreground">Guided discovery completed for this revision. Edit the assessment to request a fresh run.</p>}
                {lifecycle.stage === "assessment-approved" && lifecycle.questions.some(q => q.required && !q.answered.trim()) && <p className="mt-2 text-xs text-amber-700">Answer the required discovery questions below before preparing a decision packet.</p>}
                 {lifecycle.stage === "assessment-approved" && !lifecycle.projectId && !lifecycle.intake.existingProjectId && !lifecycle.intake.projectTemplateId && <p className="mt-2 text-xs text-amber-700">Choose a project plan template in the assessment inputs before preparing this funding packet.</p>}
                {lifecycle.stage === "assessment-approved" && canEdit && <div className="mt-2"><Textarea className="mb-2" placeholder="Assessment findings and investment rationale" value={decisionNotes} onChange={e => setDecisionNotes(e.target.value)} /><Button size="sm" variant="outline" disabled={operation.isPending} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/ready`, { expectedVersion: lifecycle.version })}>Prepare investment packet</Button></div>}
                {lifecycle.stage === "investment-ready" && <div><p className="mb-2 text-xs text-muted-foreground">Packet prepared for revision {lifecycle.revision}. No spend authority has been assigned by the agent.</p>{data.data?.canApproveInvestment
                  ? <><Textarea className="mb-2" placeholder="Funding decision rationale" value={decisionNotes} onChange={e => setDecisionNotes(e.target.value)} /><Button size="sm" disabled={operation.isPending} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/decision`, { expectedVersion: lifecycle.version, decisionId: newId(), gate: "investment", decision: "approve", notes: decisionNotes })}>Approve funding and create / link project</Button><div className="mt-2 flex gap-2">{(["return", "defer", "reject"] as const).map(decision => <Button key={decision} size="sm" variant="outline" onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/decision`, { expectedVersion: lifecycle.version, decisionId: newId(), gate: "investment", decision, notes: decisionNotes })}>{decision}</Button>)}</div></>
                  : <p className="text-xs">Waiting for the assigned company Admin or CFO to review this funding packet.</p>}</div>}
              </div></div>
          </div>
          {lifecycle.questions.length > 0 && <div className="rounded border p-3"><h3 className="mb-2 text-sm font-semibold">Discovery questions and answers</h3>
            {lifecycle.questions.map(q => <div key={q.id} className="mb-3 grid gap-2 md:grid-cols-[1fr_1fr_auto]"><div className="text-sm">{q.question}{q.required && <span className="ml-1 text-amber-700">Required</span>}</div><Textarea aria-label="Answer" disabled={!canEdit || lifecycle.stage !== "assessment-approved"} placeholder="Record the owner's response" onChange={e => {
              const target = e.target.value;
              setAnswerDrafts(previous => ({ ...previous, [q.id]: target }));
             }} value={answerDrafts[q.id] ?? q.answered} /><Button size="sm" variant="outline" disabled={!canEdit || operation.isPending || lifecycle.stage !== "assessment-approved"} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/answer`, { expectedVersion: lifecycle.version, questionId: q.id, answer: answerDrafts[q.id] ?? q.answered })}>Save answer</Button></div>)}
          </div>}
          {lifecycle.skillRuns.length > 0 && <div className="rounded border p-3"><h3 className="mb-2 text-sm font-semibold">Skill execution history</h3>{lifecycle.skillRuns.map(run => <div key={run.id} className="border-t py-2 text-sm"><div className="flex items-center gap-2"><Badge variant="outline">{run.skillId} v{run.skillVersion}</Badge><span>{run.status}</span><span className="text-xs text-muted-foreground">{new Date(run.at).toLocaleString()}</span></div><p className="mt-1">{run.summary}</p></div>)}</div>}
          {lifecycle.scenarios.length > 0 && <div className="rounded border p-3"><h3 className="mb-2 text-sm font-semibold">Saved what-if scenarios · do not change the approval</h3>{lifecycle.scenarios.map(s => <div key={s.id} className="border-t py-2 text-sm">{s.name}: cash {compactMoney(s.result.annualCashBenefit, s.inputs.currency)} · capacity {compactMoney(s.result.netAnnualCapacity, s.inputs.currency)} · payback {s.result.paybackMonths == null ? "—" : `${s.result.paybackMonths.toFixed(1)} months`}</div>)}</div>}
          {linkedProject && <div className="flex flex-wrap gap-2 rounded-md bg-primary/5 p-3">
            <a className="inline-flex items-center gap-2 text-sm font-medium underline" href={`/project/${encodeURIComponent(linkedProject.id)}`}>Open linked project <ArrowUpRight className="h-4 w-4" /></a>
            <a className="inline-flex items-center gap-2 text-sm font-medium underline" href={`/segment/${encodeURIComponent(lifecycle.intake.divisionId)}`}>Open business segment <ArrowUpRight className="h-4 w-4" /></a>
            {lifecycle.vroBenefitId && <a className="inline-flex items-center gap-2 text-sm font-medium underline" href={`/dashboard/vro?benefit=${encodeURIComponent(lifecycle.vroBenefitId)}`}>Open VRO value case <ArrowUpRight className="h-4 w-4" /></a>}
          </div>}
           {lifecycle.intake.documents.length > 0 && <div className="rounded border p-3"><h3 className="mb-2 text-sm font-semibold">Supporting links</h3>{lifecycle.intake.documents.map(document => <a key={document.url} target="_blank" rel="noreferrer" className="block text-sm underline" href={document.url}>{document.title} {document.note && `· ${document.note}`}</a>)}</div>}
           {selected?.sourceDocuments?.length > 0 && <div className="rounded border p-3">
             <h3 className="mb-2 text-sm font-semibold">Uploaded case details</h3>
             <div className="space-y-2">{selected.sourceDocuments.map(document => <div key={document.id} className="rounded border p-2">
               <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                 <span className="flex items-center gap-2"><FileText className="h-4 w-4" />{document.filename}
                   <span className="text-xs text-muted-foreground">{document.pageCount ? `${document.pageCount} pages / slides` : `${Math.ceil(document.fileSize / 1024)} KB`}</span></span>
                 <Button size="sm" variant="outline" disabled={loadingSourceId === document.id || !!sourceDocumentText[document.id]}
                   onClick={() => void loadSourceDocumentText(lifecycle.caseId, document.id)}>
                   {sourceDocumentText[document.id] ? "Text loaded" : loadingSourceId === document.id ? "Loading…" : "View extracted text"}
                 </Button>
               </div>
               {sourceDocumentText[document.id] && <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-muted/30 p-2 text-xs">{sourceDocumentText[document.id]}</pre>}
             </div>)}</div>
           </div>}
           {sourceUploadError && !editing && <p role="alert" className="text-sm text-destructive">{sourceUploadError}</p>}
          <div className="flex flex-wrap gap-2">
            {canEdit && editingAllowed && lifecycle.stage !== "converted" && <Button variant="outline" onClick={() => editCase(lifecycle)}>Edit assessment inputs</Button>}
            {lifecycle.stage === "approved" && <Badge variant="secondary">Investment approved · project conversion pending</Badge>}
            {lifecycle.stage === "converted" && <Badge variant="secondary"><Check className="mr-1 h-3 w-3" />Project and VRO case linked</Badge>}
          </div>
        </CardContent></Card>

        {lifecycle.intake.financials && <Card><CardHeader><CardTitle>Scenario comparison</CardTitle></CardHeader><CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Adjust the stored case assumptions in a separate what-if. Saving a scenario never changes the approved investment packet.</p>
          <div className="grid gap-3 md:grid-cols-3">{(["volume", "unitCost", "expectedBenefitPct", "operatingCost", "cashConversionPct", "implementationCost"] as const).map(key => <label key={key} className="space-y-1 text-sm"><Label>{key.replaceAll(/([A-Z])/g, " $1")}</Label><Input type="number" value={(scenarioInputs || lifecycle.intake.financials)![key]} onChange={e => setScenarioInputs(previous => ({ ...(previous || lifecycle.intake.financials!), [key]: Number(e.target.value) }))} /></label>)}</div>
          {scenarioInputs && <div className="flex flex-wrap gap-2"><Button disabled={operation.isPending} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/scenarios`, { expectedVersion: lifecycle.version, id: newId(), name: `Scenario ${lifecycle.scenarios.length + 1}`, inputs: scenarioInputs })}>Save comparison</Button><Button variant="outline" onClick={() => setScenarioInputs(lifecycle.intake.financials)}>Reset to case assumptions</Button></div>}
        </CardContent></Card>}

        <Card><CardHeader><CardTitle className="text-base">Case activity and decision history</CardTitle></CardHeader><CardContent className="space-y-2">
          {lifecycle.decisions.map(decision => <div key={decision.id} className="rounded border p-2 text-sm"><Badge variant="outline">{decision.gate} · {decision.decision}</Badge><span className="ml-2 text-xs text-muted-foreground">revision {decision.revision} · {new Date(decision.at).toLocaleString()} · {decision.actorRole}</span><p className="mt-1">{decision.notes}</p></div>)}
          {lifecycle.events.map(event => <div key={event.id} className="flex items-start gap-2 border-t py-2 text-sm"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><div>{event.summary}<div className="text-xs text-muted-foreground">{new Date(event.at).toLocaleString()} · revision {event.revision}</div></div></div>)}
        </CardContent></Card>
      </div> : <Card><CardContent className="flex min-h-72 flex-col items-center justify-center gap-3 p-6 text-center">
        <Workflow className="h-8 w-8 text-muted-foreground" /><h3 className="text-lg font-semibold">Start a strategic assessment</h3>
        <p className="max-w-md text-sm text-muted-foreground">Start from a prepared opportunity, create a new opportunity, or enter a direct Business Case. Each record is assigned to a business segment and can carry a project plan template.</p>
        {canEdit && <div className="flex flex-wrap gap-2"><Button onClick={() => startNew("opportunity")}>New opportunity</Button><Button variant="outline" onClick={() => startNew("business-case")}>New Business Case</Button></div>}
      </CardContent></Card>}
    </div>
  </div>;

}
