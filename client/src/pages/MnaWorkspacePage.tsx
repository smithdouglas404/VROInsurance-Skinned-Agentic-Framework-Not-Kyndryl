import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowLeft, Briefcase, FileUp, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { AgentSidebar, MobileMenuButton } from "@/components/AgentSidebar";
import { MnaAgentConsole } from "./MnaAgentConsole";
import { DueDiligenceImo, SynergyTracker, ValuationWorkbench } from "./MnaExecutionSurfaces";
import { MnaCandidateReview } from "./MnaCandidateReview";
import { MnaFinanceReconciliation } from "./MnaFinanceReconciliation";
import { MnaFinanceApprovals, MnaFinanceDecision } from "./MnaFinanceApprovals";

type DealMetrics = {
  targetRunRate: number | null;
  forecastRunRate: number;
  approvedRealizedSavings: number;
  approvedIntegrationCosts: number;
  approvedDissynergies: number;
  netRealizedValue: number;
  openValueAtRisk: number;
  opportunityCount: number;
  overdueRiskCount: number;
  overdueMilestoneCount?: number;
};

type MnaDeal = {
  id: string;
  configId: string;
  name: string;
  acquirer: string;
  target: string;
  stage: string;
  transactionSide?: "buy_side" | "sell_side" | "merger" | "unspecified";
  status: string;
  currency: string;
  dealValue: string | null;
  synergyTarget: string | null;
  announcedAt: string | null;
  closeDate: string | null;
  description: string | null;
  dataClassification: string;
  modeledOpportunityCount?: number;
  metrics: DealMetrics;
};

type DealDetail = {
  deal: MnaDeal;
  metrics: DealMetrics;
  workstreams: any[];
  milestones: any[];
  opportunities: any[];
  valueEntries: any[];
  evidenceSources: any[];
  risks: any[];
  auditEvents: any[];
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await tenantFetch(path, {
    ...init,
    headers: { ...(init?.headers || {}), ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body as T;
}

function money(value: string | number | null | undefined, currency: string) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: /^[A-Z]{3}$/i.test(currency) ? currency : "USD",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function optionalMoney(value: string | number | null | undefined, currency: string) {
  return value == null || value === "" ? "Not disclosed" : money(value, currency);
}

function shortDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : "—";
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

const inputClass = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const labelClass = "block text-xs font-semibold text-slate-600";
const primaryButton = "inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton = "inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export default function MnaWorkspacePage() {
  const queryClient = useQueryClient();
  const companyConfig = useCompanyConfig();
  const tenantId = companyConfig.id || "default";
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [selectionReady, setSelectionReady] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState("");
  const [dealForm, setDealForm] = useState({
    name: "",
    acquirer: companyConfig?.companyName || "",
    target: "",
    stage: "integration",
    transactionSide: "buy_side",
    currency: companyConfig?.currency || "USD",
    dealValue: "",
    synergyTarget: "",
    announcedAt: "",
    closeDate: "",
    description: "",
    dataClassification: "owner_entered",
  });

  const dealsQuery = useQuery({
    queryKey: ["/api/mna/deals", tenantId],
    queryFn: () => api<MnaDeal[]>("/api/mna/deals"),
  });
  const deals = dealsQuery.data ?? [];

  useEffect(() => {
    if (dealsQuery.isLoading || dealsQuery.isError || selectionReady) return;
    const params = new URLSearchParams(window.location.search);
    const requestedDealId = params.get("deal") || params.get("dealId");
    if (requestedDealId && deals.some((deal) => deal.id === requestedDealId)) {
      setSelectedDealId(requestedDealId);
      setSelectionReady(true);
      return;
    }
    if (deals.length > 0) setSelectedDealId(deals[0].id);
    setSelectionReady(true);
  }, [deals, dealsQuery.isLoading, selectionReady]);

  useEffect(() => {
    if (!selectionReady) return;
    const url = new URL(window.location.href);
    if (selectedDealId) {
      url.searchParams.set("deal", selectedDealId);
      url.searchParams.delete("dealId");
    } else {
      url.searchParams.delete("deal");
      url.searchParams.delete("dealId");
    }
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState({}, "", next);
    }
  }, [selectedDealId, selectionReady]);

  const createDeal = useMutation({
    mutationFn: (payload: Record<string, unknown>) => api<MnaDeal>("/api/mna/deals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
    onSuccess: async (deal) => {
      setSelectedDealId(deal.id);
      setShowCreate(false);
      setCreateError("");
      setDealForm({
        name: "", acquirer: companyConfig?.companyName || "", target: "", stage: "integration", transactionSide: "buy_side",
        currency: companyConfig?.currency || "USD", dealValue: "", synergyTarget: "", announcedAt: "",
        closeDate: "", description: "", dataClassification: "owner_entered",
      });
      await queryClient.invalidateQueries({ queryKey: ["/api/mna/deals", tenantId] });
    },
    onError: (error) => setCreateError(error.message),
  });

  function submitDeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError("");
    createDeal.mutate({
      ...dealForm,
      dealValue: dealForm.dealValue === "" ? null : Number(dealForm.dealValue),
      synergyTarget: dealForm.synergyTarget === "" ? null : Number(dealForm.synergyTarget),
      announcedAt: dealForm.announcedAt || null,
    });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-50 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-8">
        <div className="flex items-center gap-3">
          <MobileMenuButton />
          <Briefcase className="h-5 w-5 text-blue-700" />
          <span className="text-sm font-bold text-slate-900">M&A Value Realization</span>
        </div>
        <span className="hidden text-sm font-medium text-slate-600 sm:block">{companyConfig.companyName || "Company workspace"}</span>
      </header>
      <div className="flex">
        <AgentSidebar />
        <main className="min-w-0 flex-1">
          <div className="min-h-[calc(100vh-4rem)] bg-slate-50">
            <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">
              <Briefcase className="h-4 w-4" />
              M&A Value Realization
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950">Deal workspace</h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              Manage deal assumptions, integration work, evidence, risks, approvals, and finance-verified value in one tenant-scoped record.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button className={secondaryButton} onClick={() => dealsQuery.refetch()} disabled={dealsQuery.isFetching}>
              <RefreshCw className={`h-4 w-4 ${dealsQuery.isFetching ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button className={primaryButton} onClick={() => setShowCreate(true)} data-testid="button-new-mna-deal">
              <Plus className="h-4 w-4" />
              New deal
            </button>
          </div>
        </header>

        {dealsQuery.isError && (
          <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {(dealsQuery.error as Error).message}
          </div>
        )}

        <div className="grid min-w-0 gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between px-2 py-2">
              <h2 className="text-sm font-bold text-slate-900">Deals</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{deals.length}</span>
            </div>
            {dealsQuery.isLoading ? (
              <p className="px-2 py-6 text-sm text-slate-500">Loading deals…</p>
            ) : deals.length === 0 ? (
              <div className="px-2 py-8 text-center">
                <p className="text-sm font-semibold text-slate-800">No deals in this company yet</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">Create a deal to start tracking its value and integration work.</p>
                <button className={`${primaryButton} mt-4`} onClick={() => setShowCreate(true)}>
                  <Plus className="h-4 w-4" /> Create deal
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {deals.map((deal) => (
                  <button
                    key={deal.id}
                    onClick={() => { setSelectedRuleId(null); setSelectedDealId(deal.id); }}
                    className={`w-full min-w-0 rounded-lg border px-3 py-3 text-left transition-colors ${
                      selectedDealId === deal.id ? "border-blue-200 bg-blue-50" : "border-transparent hover:bg-slate-50"
                    }`}
                    data-testid={`mna-deal-${deal.id}`}
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <span className="min-w-0 line-clamp-2 text-sm font-semibold text-slate-900">{deal.name}</span>
                      <span className="max-w-[45%] shrink-0 truncate rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{titleCase(deal.stage)}</span>
                    </div>
                    <p className="mt-1 min-w-0 truncate text-xs text-slate-500">{deal.acquirer} + {deal.target}</p>
                    <div className="mt-3 flex min-w-0 justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate text-slate-500">{deal.modeledOpportunityCount || ["modeled_demo", "synthetic_demo"].includes(deal.dataClassification) ? "Illustrative forecast" : "Forecast run-rate"}</span>
                      <span className="shrink-0 font-semibold text-slate-800">{deal.metrics.opportunityCount ? money(deal.metrics.forecastRunRate, deal.currency) : "Not modeled"}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="mt-4 border-t border-slate-100 px-2 pt-3 text-[11px] leading-5 text-slate-500">
              Company scope: <span className="font-semibold text-slate-700">{companyConfig?.companyName || "Default workspace"}</span>
            </div>
          </aside>

          <section className="min-w-0">
            {selectedDealId ? (
              <MnaDealWorkspace
                key={`${tenantId}:${selectedDealId}`}
                dealId={selectedDealId}
                tenantId={tenantId}
                selectedRuleId={selectedRuleId}
                onOpenRule={(targetDealId, ruleId) => {
                  setSelectedDealId(targetDealId);
                  setSelectedRuleId(ruleId);
                }}
                onBack={() => setSelectedDealId(null)}
              />
            ) : (
              <div className="flex min-h-[420px] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <div className="max-w-md">
                  <Briefcase className="mx-auto h-8 w-8 text-slate-300" />
                  <h2 className="mt-3 text-lg font-semibold text-slate-900">Start with a deal</h2>
                  <p className="mt-1 text-sm text-slate-600">Deal records, value tracking, and evidence stay isolated to the selected company.</p>
                  <button className={`${primaryButton} mt-4`} onClick={() => setShowCreate(true)}>
                    <Plus className="h-4 w-4" /> Create first deal
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowCreate(false);
        }}>
          <form onSubmit={submitDeal} className="my-8 w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">Create M&A deal</h2>
                <p className="mt-1 text-sm text-slate-600">Initial value targets are planning assumptions until supported and approved.</p>
              </div>
              <button type="button" className="text-sm text-slate-500 hover:text-slate-900" onClick={() => setShowCreate(false)}>Close</button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>Deal name<input className={inputClass} required minLength={2} value={dealForm.name} onChange={(e) => setDealForm({ ...dealForm, name: e.target.value })} placeholder="Integration program" /></label>
              <label className={labelClass}>Transaction side<select className={inputClass} value={dealForm.transactionSide} onChange={(e) => setDealForm({ ...dealForm, transactionSide: e.target.value })}>{["buy_side", "sell_side", "merger", "unspecified"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label className={labelClass}>Lifecycle stage<select className={inputClass} value={dealForm.stage} onChange={(e) => setDealForm({ ...dealForm, stage: e.target.value })}>{["sourcing", "screening", "diligence", "valuation", "signing", "regulatory_review", "closing", "day_1", "integration", "optimization", "complete"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label className={labelClass}>Acquirer<input className={inputClass} required value={dealForm.acquirer} onChange={(e) => setDealForm({ ...dealForm, acquirer: e.target.value })} /></label>
              <label className={labelClass}>Target<input className={inputClass} required value={dealForm.target} onChange={(e) => setDealForm({ ...dealForm, target: e.target.value })} /></label>
              <label className={labelClass}>Currency<select className={inputClass} value={dealForm.currency} onChange={(e) => setDealForm({ ...dealForm, currency: e.target.value })}>{["USD", "CAD", "EUR", "GBP", "AUD"].map((value) => <option key={value}>{value}</option>)}</select></label>
              <label className={labelClass}>Deal value<input className={inputClass} type="number" min="0" step="0.01" value={dealForm.dealValue} onChange={(e) => setDealForm({ ...dealForm, dealValue: e.target.value })} placeholder="Optional" /></label>
              <label className={labelClass}>Annual synergy target<input className={inputClass} type="number" min="0" step="0.01" value={dealForm.synergyTarget} onChange={(e) => setDealForm({ ...dealForm, synergyTarget: e.target.value })} placeholder="Not disclosed" /></label>
              <label className={labelClass}>Announced date<input className={inputClass} type="date" value={dealForm.announcedAt} onChange={(e) => setDealForm({ ...dealForm, announcedAt: e.target.value })} /></label>
              <label className={labelClass}>Close date<input className={inputClass} type="date" value={dealForm.closeDate} onChange={(e) => setDealForm({ ...dealForm, closeDate: e.target.value })} /></label>
              <label className={labelClass}>Record source<select className={inputClass} value={dealForm.dataClassification} onChange={(e) => setDealForm({ ...dealForm, dataClassification: e.target.value })}>{["owner_entered", "public_source", "modeled_demo"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label className={`${labelClass} sm:col-span-2`}>Deal context<textarea className={inputClass} rows={3} value={dealForm.description} onChange={(e) => setDealForm({ ...dealForm, description: e.target.value })} placeholder="Thesis, boundaries, and source notes" /></label>
            </div>
            {createError && <p role="alert" className="mt-3 text-sm text-red-700">{createError}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={secondaryButton} onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className={primaryButton} disabled={createDeal.isPending}>{createDeal.isPending ? "Saving…" : "Create deal"}</button>
            </div>
          </form>
        </div>
      )}
            </div>
        </main>
      </div>
    </div>
  );
}

function MnaDealWorkspace({ dealId, tenantId, selectedRuleId, onOpenRule, onBack }: {
  dealId: string;
  tenantId: string;
  selectedRuleId: string | null;
  onOpenRule: (dealId: string, ruleId: string) => void;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState(selectedRuleId ? "agent rules" : "overview");
  const [formError, setFormError] = useState("");
  const [editingDeal, setEditingDeal] = useState(false);
  const [dealEditForm, setDealEditForm] = useState({ name: "", acquirer: "", target: "", stage: "integration", transactionSide: "unspecified", status: "active", currency: "USD", dealValue: "", synergyTarget: "", announcedAt: "", closeDate: "", description: "", dataClassification: "owner_entered" });
  const [sourceSide, setSourceSide] = useState("acquirer");
  const [sourceClassification, setSourceClassification] = useState("owner_entered");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [workstreamForm, setWorkstreamForm] = useState({ name: "", owner: "", dueDate: "", description: "" });
  const [milestoneForm, setMilestoneForm] = useState({ name: "", workstreamId: "", dueDate: "", description: "" });
  const [opportunityForm, setOpportunityForm] = useState({
    title: "", synergyType: "cost", workstreamId: "", targetRunRate: "", forecastRunRate: "",
    confidencePct: "50", oneTimeCost: "", firstBenefitDate: "", evidenceSummary: "", evidenceSourceId: "",
    dataClassification: "owner_entered",
  });
  const [valueForm, setValueForm] = useState({
    opportunityId: "", entryType: "realized_savings", amount: "", periodStart: "", periodEnd: "",
    evidenceSourceId: "", ledgerReference: "", evidenceNote: "",
  });
  const [riskForm, setRiskForm] = useState({ title: "", workstreamId: "", severity: "medium", valueAtRisk: "", dueDate: "", mitigation: "", description: "", dataClassification: "owner_entered" });

  useEffect(() => {
    if (selectedRuleId) setTab("agent rules");
  }, [selectedRuleId]);

  const detailQuery = useQuery({
    queryKey: ["/api/mna/deals", tenantId, dealId],
    queryFn: () => api<DealDetail>(`/api/mna/deals/${encodeURIComponent(dealId)}`),
  });
  const detail = detailQuery.data;
  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["/api/mna/deals", tenantId, dealId] }),
      queryClient.invalidateQueries({ queryKey: ["/api/mna/deals", tenantId] }),
    ]);
  };
  const mutation = useMutation({
    mutationFn: ({ path, body, method = "POST" }: { path: string; body: unknown; method?: string }) => api(path, { method, body: JSON.stringify(body) }),
    onSuccess: async () => { setFormError(""); await invalidate(); },
    onError: (error) => setFormError(error.message),
  });
  const sourceMutation = useMutation({
    mutationFn: async () => {
      if (!sourceFile) throw new Error("Choose a PDF or CSV file.");
      const formData = new FormData();
      formData.append("sourceSide", sourceSide);
       formData.append("dataClassification", sourceClassification);
      formData.append("file", sourceFile);
      const response = await tenantFetch(`/api/mna/deals/${encodeURIComponent(dealId)}/sources`, { method: "POST", body: formData });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Could not upload source.");
      return body;
    },
    onSuccess: async () => { setSourceFile(null); setFormError(""); await invalidate(); },
    onError: (error) => setFormError(error.message),
  });
  const matchesQuery = useQuery({
    queryKey: ["/api/mna/deals", tenantId, dealId, "vendor-matches"],
    queryFn: () => api<{ matches: any[]; matchedVendorCount: number; candidatesNeedReview: boolean }>(`/api/mna/deals/${encodeURIComponent(dealId)}/vendor-matches`),
    enabled: tab === "evidence",
  });

  if (detailQuery.isLoading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading deal…</div>;
  if (!detail) return <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700">{(detailQuery.error as Error)?.message || "Deal not found."}</div>;
  const { deal, metrics } = detail;
  const modeled = deal.dataClassification === "modeled_demo" || deal.dataClassification === "synthetic_demo";
  const hasModeledForecast = detail.opportunities.some((opportunity) => opportunity.dataClassification === "modeled_demo");
  const hasModeledRisk = detail.risks.some((risk) => risk.dataClassification === "modeled_demo");
  const tabs = ["overview", "synergy tracker", "valuation", "due diligence / IMO", "opportunities", "workstreams", "value ledger", "evidence", "risks", "ai insights", "agent inbox", "agent rules", "audit"];

  function submit(event: FormEvent<HTMLFormElement>, endpoint: string, payload: unknown) {
    event.preventDefault();
    setFormError("");
    mutation.mutate({ path: endpoint, body: payload });
  }

  async function downloadReport() {
    try {
      const response = await tenantFetch(`/api/mna/deals/${encodeURIComponent(dealId)}/export.csv`);
      if (!response.ok) throw new Error("Could not export this deal.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `mna-${deal.id}-value-realization.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not export this deal.");
    }
  }

  return (
    <div className="space-y-4">
      {modeled && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p><strong>Synthetic demonstration data.</strong> These amounts and entities are illustrative only, not company-reported results or verified financial actuals.</p>
        </div>
      )}
      {deal.dataClassification === "public_source" && (
        <div className="flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p><strong>Public-source transaction.</strong> Disclosed deal terms and status are source-backed. Any forecast, opportunity, workstream progress, risk exposure, or integration-cost values labeled as modeled are illustrative—not company-reported or approved. Realized value counts only after finance-approved evidence.</p>
        </div>
      )}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <button onClick={onBack} className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 xl:hidden"><ArrowLeft className="h-3.5 w-3.5" /> Deals</button>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-slate-950">{deal.name}</h2>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">{titleCase(deal.stage)}</span>
              <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900">{titleCase(deal.transactionSide || "unspecified")}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{titleCase(deal.status)}</span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{titleCase(deal.dataClassification)}</span>
            </div>
            <p className="mt-1 text-sm text-slate-600">{deal.acquirer} {deal.transactionSide === "sell_side" ? "divesting to" : deal.transactionSide === "merger" ? "combining with" : deal.transactionSide === "unspecified" ? "in a transaction involving" : "acquiring"} {deal.target}{deal.announcedAt ? ` · Announced ${shortDate(deal.announcedAt)}` : ""}{deal.closeDate ? ` · Close ${shortDate(deal.closeDate)}` : ""}</p>
            {deal.description && <p className="mt-3 max-w-4xl whitespace-pre-wrap text-sm leading-6 text-slate-600">{deal.description}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={secondaryButton} onClick={() => {
              setDealEditForm({
                name: deal.name,
                acquirer: deal.acquirer,
                target: deal.target,
                stage: deal.stage,
                transactionSide: deal.transactionSide || "unspecified",
                status: deal.status,
                currency: deal.currency,
                dealValue: deal.dealValue ?? "",
                synergyTarget: deal.synergyTarget ?? "",
                announcedAt: deal.announcedAt ? new Date(deal.announcedAt).toISOString().slice(0, 10) : "",
                closeDate: deal.closeDate ? new Date(deal.closeDate).toISOString().slice(0, 10) : "",
                description: deal.description ?? "",
                dataClassification: deal.dataClassification,
              });
              setEditingDeal(true);
            }}>Edit deal</button>
            <button className={secondaryButton} onClick={downloadReport}><ArrowDownToLine className="h-4 w-4" /> Export report</button>
            <button className={secondaryButton} onClick={() => setTab("audit")}>Activity log</button>
          </div>
        </div>
        <LifecycleProgress stage={deal.stage} />
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <Metric label="Disclosed deal value" value={optionalMoney(deal.dealValue, deal.currency)} />
          <Metric label="Synergy target / year" value={optionalMoney(metrics.targetRunRate, deal.currency)} />
          <Metric label={hasModeledForecast ? "Illustrative forecast run-rate" : "Forecast run-rate"} value={metrics.opportunityCount ? money(metrics.forecastRunRate, deal.currency) : "Not modeled"} />
          <Metric label="Finance-approved savings" value={money(metrics.approvedRealizedSavings, deal.currency)} />
          <Metric label="Approved integration costs" value={money(metrics.approvedIntegrationCosts, deal.currency)} />
          <Metric label={hasModeledRisk ? "Illustrative open value at risk" : "Open value at risk"} value={money(metrics.openValueAtRisk, deal.currency)} tone={metrics.openValueAtRisk ? "amber" : undefined} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
          <span>Net verified value: <strong className="text-slate-800">{money(metrics.netRealizedValue, deal.currency)}</strong></span>
          <span>Dissynergies included in net: {money(metrics.approvedDissynergies, deal.currency)}</span>
          <span>{metrics.opportunityCount} active opportunities</span>
          <span>{metrics.overdueMilestoneCount || 0} overdue milestones</span>
          <span>{metrics.overdueRiskCount} open risks</span>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1 shadow-sm" aria-label="Deal sections">
        {tabs.map((item) => (
          <button key={item} onClick={() => setTab(item)} className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold capitalize transition-colors ${tab === item ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`} aria-current={tab === item ? "page" : undefined}>
            {item}
          </button>
        ))}
      </nav>
      {formError && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{formError}</div>}
      {detailQuery.isError && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{(detailQuery.error as Error).message}</div>}

      {tab === "due diligence / IMO" && <DueDiligenceImo dealId={dealId} tenantId={tenantId} currency={deal.currency} />}
      {tab === "synergy tracker" && <SynergyTracker dealId={dealId} tenantId={tenantId} detail={detail} />}
      {tab === "valuation" && <ValuationWorkbench dealId={dealId} tenantId={tenantId} currency={deal.currency} />}

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Value realization" detail="Forecast is planned run-rate. Realized value includes approved ledger entries only." />
            <div className="mt-4 space-y-3">
              <ProgressRow label="Forecast against target" value={metrics.forecastRunRate} total={metrics.targetRunRate} currency={deal.currency} />
              <ProgressRow label="Verified net value against target" value={metrics.netRealizedValue} total={metrics.targetRunRate} currency={deal.currency} />
            </div>
            <p className="mt-4 rounded-md bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              Pending and rejected entries are excluded from realized totals. Forecasts are not presented as savings already achieved.
            </p>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Workstream health" detail="Milestone dates and status drive overdue counts." />
            {detail.workstreams.length === 0 ? <EmptyHint text="Add workstreams to assign owners and track integration milestones." /> : (
              <div className="mt-3 divide-y divide-slate-100">
                {detail.workstreams.slice(0, 5).map((workstream) => {
                  const count = detail.milestones.filter((item) => item.workstreamId === workstream.id).length;
                  const late = detail.milestones.filter((item) => item.workstreamId === workstream.id && item.status !== "complete" && item.dueDate && new Date(item.dueDate) < new Date()).length;
                  return <div key={workstream.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-slate-800">{workstream.name}</p><p className="text-xs text-slate-500">{workstream.owner || "No owner"} · {count} milestones</p></div><span className={`text-xs font-semibold ${late ? "text-amber-700" : "text-slate-500"}`}>{late ? `${late} overdue` : titleCase(workstream.status)}</span></div>;
                })}
              </div>
            )}
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <SectionTitle title="Recent activity" detail="Changes are recorded against the deal with the signed-in actor where available." />
            {detail.auditEvents.length === 0 ? <EmptyHint text="Deal actions and approvals will appear here." /> : (
              <div className="mt-3 divide-y divide-slate-100">
                {detail.auditEvents.slice(0, 6).map((event) => <AuditRow key={event.id} event={event} />)}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "opportunities" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Synergy opportunities" detail="Record cost or revenue opportunities, confidence, integration cost, workstream, and evidence." />
            {detail.opportunities.length === 0 ? <EmptyHint text="No opportunities recorded. Add a reviewed opportunity to begin tracking." /> : (
              <div className="mt-4 space-y-3">
                {detail.opportunities.map((item) => (
                  <div key={item.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div><h3 className="font-semibold text-slate-900">{item.title}</h3><p className="mt-1 text-xs text-slate-500">{titleCase(item.synergyType)} synergy · {titleCase(item.status)} · {item.confidencePct}% confidence</p><span className="mt-2 inline-flex rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800">{titleCase(item.dataClassification || "owner_entered")}</span></div>
                      {["identified", "under_review"].includes(item.status) && <div className="flex gap-2"><button className="text-xs font-semibold text-emerald-700 hover:underline" onClick={() => mutation.mutate({ path: `/api/mna/deals/${dealId}/opportunities/${item.id}/decision`, body: { decision: "approve" } })}>Approve</button><button className="text-xs font-semibold text-red-700 hover:underline" onClick={() => mutation.mutate({ path: `/api/mna/deals/${dealId}/opportunities/${item.id}/decision`, body: { decision: "reject" } })}>Reject</button></div>}
                    </div>
                    {item.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-slate-600">{item.description}</p>}
                    <div className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                      <MiniMetric label="Target run-rate" value={money(item.targetRunRate, item.currency)} />
                      <MiniMetric label="Forecast run-rate" value={money(item.forecastRunRate, item.currency)} />
                      <MiniMetric label="One-time cost" value={money(item.oneTimeCost, item.currency)} />
                      <MiniMetric label="First benefit" value={shortDate(item.firstBenefitDate)} />
                    </div>
                    {item.evidenceSummary && <p className="mt-3 rounded bg-slate-50 p-2 text-xs text-slate-600"><strong>Evidence note:</strong> {item.evidenceSummary}</p>}
                    {item.evidenceSourceId && <button onClick={() => setTab("evidence")} className="mt-2 text-xs font-semibold text-blue-700 hover:underline">Open linked evidence source</button>}
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Add opportunity" detail="AI or analyst findings should remain reviewable proposals until approved." />
            <form className="mt-4 space-y-3" onSubmit={(event) => {
              submit(event, `/api/mna/deals/${dealId}/opportunities`, {
                ...opportunityForm,
                workstreamId: opportunityForm.workstreamId || null,
                evidenceSourceId: opportunityForm.evidenceSourceId || null,
                targetRunRate: Number(opportunityForm.targetRunRate || 0),
                forecastRunRate: Number(opportunityForm.forecastRunRate || 0),
                confidencePct: Number(opportunityForm.confidencePct),
                oneTimeCost: Number(opportunityForm.oneTimeCost || 0),
                currency: deal.currency,
              });
            }}>
              <label className={labelClass}>Opportunity title<input required className={inputClass} value={opportunityForm.title} onChange={(e) => setOpportunityForm({ ...opportunityForm, title: e.target.value })} /></label>
              <label className={labelClass}>Type<select className={inputClass} value={opportunityForm.synergyType} onChange={(e) => setOpportunityForm({ ...opportunityForm, synergyType: e.target.value })}><option value="cost">Cost savings</option><option value="revenue">Revenue growth</option></select></label>
              <label className={labelClass}>Record classification<select className={inputClass} value={opportunityForm.dataClassification} onChange={(e) => setOpportunityForm({ ...opportunityForm, dataClassification: e.target.value })}>{["owner_entered", "public_source", "modeled_demo"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label className={labelClass}>Workstream<select className={inputClass} value={opportunityForm.workstreamId} onChange={(e) => setOpportunityForm({ ...opportunityForm, workstreamId: e.target.value })}><option value="">Unassigned</option>{detail.workstreams.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
              <div className="grid grid-cols-2 gap-3">
                <label className={labelClass}>Target annual run-rate<input className={inputClass} type="number" min="0" step="0.01" value={opportunityForm.targetRunRate} onChange={(e) => setOpportunityForm({ ...opportunityForm, targetRunRate: e.target.value })} /></label>
                <label className={labelClass}>Forecast annual run-rate<input className={inputClass} type="number" min="0" step="0.01" value={opportunityForm.forecastRunRate} onChange={(e) => setOpportunityForm({ ...opportunityForm, forecastRunRate: e.target.value })} /></label>
                <label className={labelClass}>Confidence %<input className={inputClass} type="number" min="0" max="100" value={opportunityForm.confidencePct} onChange={(e) => setOpportunityForm({ ...opportunityForm, confidencePct: e.target.value })} /></label>
                <label className={labelClass}>One-time cost<input className={inputClass} type="number" min="0" step="0.01" value={opportunityForm.oneTimeCost} onChange={(e) => setOpportunityForm({ ...opportunityForm, oneTimeCost: e.target.value })} /></label>
              </div>
              <label className={labelClass}>First benefit date<input className={inputClass} type="date" value={opportunityForm.firstBenefitDate} onChange={(e) => setOpportunityForm({ ...opportunityForm, firstBenefitDate: e.target.value })} /></label>
              <label className={labelClass}>Evidence note<textarea className={inputClass} rows={3} value={opportunityForm.evidenceSummary} onChange={(e) => setOpportunityForm({ ...opportunityForm, evidenceSummary: e.target.value })} placeholder="What supports this opportunity?" /></label>
              <label className={labelClass}>Evidence source<select className={inputClass} value={opportunityForm.evidenceSourceId} onChange={(e) => setOpportunityForm({ ...opportunityForm, evidenceSourceId: e.target.value })}><option value="">No linked source</option>{detail.evidenceSources.map((source) => <option key={source.id} value={source.id}>{source.filename}</option>)}</select></label>
              <button className={`${primaryButton} w-full`} disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Add opportunity"}</button>
            </form>
          </section>
        </div>
      )}

      {tab === "workstreams" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Integration workstreams" detail="Assign owners and dates. Update status as delivery evidence changes." />
            {detail.workstreams.length === 0 ? <EmptyHint text="Add a workstream to organize milestones and opportunity owners." /> : (
              <div className="mt-4 space-y-3">
                {detail.workstreams.map((row) => {
                  const children = detail.milestones.filter((item) => item.workstreamId === row.id);
                  return <div key={row.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div><h3 className="font-semibold text-slate-900">{row.name}</h3><p className="text-xs text-slate-500">{row.owner || "No owner"} · Due {shortDate(row.dueDate)}</p></div>
                      <select aria-label={`Update ${row.name} status`} className="rounded-md border border-slate-300 px-2 py-1 text-xs" value={row.status} onChange={(e) => mutation.mutate({ path: `/api/mna/deals/${dealId}/workstreams/${row.id}`, method: "PATCH", body: { status: e.target.value, progress: e.target.value === "complete" ? 100 : row.progress } })}>{["not_started", "in_progress", "blocked", "complete"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select>
                    </div>
                    {row.description && <p className="mt-2 text-sm text-slate-600">{row.description}</p>}
                    <div className="mt-3 border-t border-slate-100 pt-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Milestones</p>
                      {children.length === 0 ? <p className="mt-1 text-xs text-slate-400">No milestones yet.</p> : children.map((item) => <div key={item.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium text-slate-700">{item.name} <span className="font-normal text-slate-400">· {shortDate(item.dueDate)}</span></span><select aria-label={`Update ${item.name} status`} className="rounded border border-slate-200 px-2 py-1" value={item.status} onChange={(e) => mutation.mutate({ path: `/api/mna/deals/${dealId}/milestones/${item.id}`, method: "PATCH", body: { status: e.target.value } })}>{["not_started", "in_progress", "blocked", "complete"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></div>)}
                    </div>
                  </div>;
                })}
              </div>
            )}
            <form className="mt-5 border-t border-slate-100 pt-4" onSubmit={(event) => {
              submit(event, `/api/mna/deals/${dealId}/milestones`, milestoneForm);
              setMilestoneForm({ name: "", workstreamId: "", dueDate: "", description: "" });
            }}>
              <h3 className="text-sm font-semibold text-slate-800">Add milestone</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>Milestone<input className={inputClass} required value={milestoneForm.name} onChange={(e) => setMilestoneForm({ ...milestoneForm, name: e.target.value })} /></label>
                <label className={labelClass}>Workstream<select className={inputClass} required value={milestoneForm.workstreamId} onChange={(e) => setMilestoneForm({ ...milestoneForm, workstreamId: e.target.value })}><option value="">Select</option>{detail.workstreams.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
                <label className={labelClass}>Due date<input className={inputClass} type="date" value={milestoneForm.dueDate} onChange={(e) => setMilestoneForm({ ...milestoneForm, dueDate: e.target.value })} /></label>
                <label className={labelClass}>Description<input className={inputClass} value={milestoneForm.description} onChange={(e) => setMilestoneForm({ ...milestoneForm, description: e.target.value })} /></label>
              </div>
              <button className={`${primaryButton} mt-3`} disabled={mutation.isPending || !detail.workstreams.length}><Plus className="h-4 w-4" /> Add milestone</button>
            </form>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Add workstream" detail="Keep ownership and delivery status explicit." />
            <form className="mt-4 space-y-3" onSubmit={(event) => {
              submit(event, `/api/mna/deals/${dealId}/workstreams`, { ...workstreamForm, status: "not_started", progress: 0 });
              setWorkstreamForm({ name: "", owner: "", dueDate: "", description: "" });
            }}>
              <label className={labelClass}>Workstream name<input className={inputClass} required value={workstreamForm.name} onChange={(e) => setWorkstreamForm({ ...workstreamForm, name: e.target.value })} placeholder="Procurement integration" /></label>
              <label className={labelClass}>Owner<input className={inputClass} value={workstreamForm.owner} onChange={(e) => setWorkstreamForm({ ...workstreamForm, owner: e.target.value })} /></label>
              <label className={labelClass}>Due date<input className={inputClass} type="date" value={workstreamForm.dueDate} onChange={(e) => setWorkstreamForm({ ...workstreamForm, dueDate: e.target.value })} /></label>
              <label className={labelClass}>Scope and dependencies<textarea className={inputClass} rows={3} value={workstreamForm.description} onChange={(e) => setWorkstreamForm({ ...workstreamForm, description: e.target.value })} /></label>
              <button className={`${primaryButton} w-full`} disabled={mutation.isPending}>Add workstream</button>
            </form>
          </section>
        </div>
      )}

      {tab === "value ledger" && (
        <>
        <MnaFinanceApprovals dealId={dealId} tenantId={tenantId} />
        <MnaFinanceReconciliation dealId={dealId} tenantId={tenantId} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Value realization ledger" detail="Only approved ledger rows contribute to realized savings and integration-cost totals." />
            {detail.valueEntries.length === 0 ? <EmptyHint text="Submit source-backed financial entries for review." /> : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="py-2 pr-3">Period</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Amount</th><th className="py-2 pr-3">Evidence</th><th className="py-2">Review</th></tr></thead>
                  <tbody>{detail.valueEntries.map((entry) => <tr key={entry.id} className="border-b border-slate-100 align-top">
                    <td className="py-3 pr-3 text-xs text-slate-600">{shortDate(entry.periodStart)} – {shortDate(entry.periodEnd)}</td>
                    <td className="py-3 pr-3 text-xs font-semibold text-slate-700">{titleCase(entry.entryType)}</td>
                    <td className="py-3 pr-3 font-semibold text-slate-900">{money(entry.amount, entry.currency)}</td>
                    <td className="max-w-[250px] py-3 pr-3 text-xs text-slate-600">
                      {entry.ledgerReference && <div>GL ref: {entry.ledgerReference}</div>}
                      {entry.opportunityId && <div className="mt-1">Opportunity: {detail.opportunities.find((item) => item.id === entry.opportunityId)?.title || "Unavailable"}</div>}
                      {entry.evidenceNote && <div className="mt-1 line-clamp-2">{entry.evidenceNote}</div>}
                      {entry.evidenceSourceId && <button className="mt-1 text-blue-700 hover:underline" onClick={() => setTab("evidence")}>Open source</button>}
                      {entry.verificationStatus === "pending" && <label className="mt-2 block text-[10px] font-semibold text-slate-500">Link to opportunity
                        <select aria-label={`Link value entry ${entry.id} to opportunity`} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-normal text-slate-700" value={entry.opportunityId || ""} onChange={(e) => mutation.mutate({ path: `/api/mna/deals/${dealId}/value-entries/${entry.id}`, method: "PATCH", body: { opportunityId: e.target.value || null } })}>
                          <option value="">Unlinked</option>{detail.opportunities.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                      </label>}
                    </td>
                    <td className="py-3">
                      <MnaFinanceDecision dealId={dealId} tenantId={tenantId} entryId={entry.id} status={entry.verificationStatus} amount={String(entry.amount ?? "")} currency={entry.currency || deal.currency} />
                    </td>
                  </tr>)}</tbody>
                </table>
              </div>
            )}
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Submit a value entry" detail="Every submission needs a source document, ledger reference, or evidence note." />
            <form className="mt-4 space-y-3" onSubmit={async (event) => {
              event.preventDefault();
              setFormError("");
              try {
                await mutation.mutateAsync({
                  path: `/api/mna/deals/${dealId}/value-entries`,
                  body: {
                    ...valueForm,
                    amount: Number(valueForm.amount),
                    opportunityId: valueForm.opportunityId || null,
                    evidenceSourceId: valueForm.evidenceSourceId || null,
                    currency: deal.currency,
                  },
                });
                setValueForm({ opportunityId: "", entryType: "realized_savings", amount: "", periodStart: "", periodEnd: "", evidenceSourceId: "", ledgerReference: "", evidenceNote: "" });
              } catch {}
            }}>
              <label className={labelClass}>Linked opportunity<select className={inputClass} value={valueForm.opportunityId} onChange={(e) => setValueForm({ ...valueForm, opportunityId: e.target.value })}><option value="">Deal-level / not allocated</option>{detail.opportunities.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
              <label className={labelClass}>Entry type<select className={inputClass} value={valueForm.entryType} onChange={(e) => setValueForm({ ...valueForm, entryType: e.target.value })}>{["realized_savings", "integration_cost", "forecast", "baseline", "dissynergy", "adjustment"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label className={labelClass}>Amount<input className={inputClass} required type="number" step="0.01" value={valueForm.amount} onChange={(e) => setValueForm({ ...valueForm, amount: e.target.value })} /></label>
              <div className="grid grid-cols-2 gap-3"><label className={labelClass}>Period start<input className={inputClass} type="date" value={valueForm.periodStart} onChange={(e) => setValueForm({ ...valueForm, periodStart: e.target.value })} /></label><label className={labelClass}>Period end<input className={inputClass} type="date" value={valueForm.periodEnd} onChange={(e) => setValueForm({ ...valueForm, periodEnd: e.target.value })} /></label></div>
              <label className={labelClass}>Source document<select className={inputClass} value={valueForm.evidenceSourceId} onChange={(e) => setValueForm({ ...valueForm, evidenceSourceId: e.target.value })}><option value="">Not linked</option>{detail.evidenceSources.map((source) => <option key={source.id} value={source.id}>{source.filename}</option>)}</select></label>
              <label className={labelClass}>Ledger reference<input className={inputClass} value={valueForm.ledgerReference} onChange={(e) => setValueForm({ ...valueForm, ledgerReference: e.target.value })} placeholder="Optional GL or finance-system reference" /></label>
              <label className={labelClass}>Evidence note<textarea className={inputClass} rows={3} value={valueForm.evidenceNote} onChange={(e) => setValueForm({ ...valueForm, evidenceNote: e.target.value })} placeholder="Describe the reconciliation or source" /></label>
              <button className={`${primaryButton} w-full`} disabled={mutation.isPending}>Submit for review</button>
            </form>
          </section>
        </div>
        </>
      )}

      {tab === "evidence" && (
        <div className="space-y-4">
          <MnaCandidateReview dealId={dealId} tenantId={tenantId} onOpenOpportunities={() => setTab("opportunities")} />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Deal evidence" detail="Uploaded source text is retained with row or page context so a reviewer can inspect its origin." />
            <div className="mt-4 space-y-3">
              {detail.evidenceSources.length === 0 ? <EmptyHint text="Upload buyer and target vendor spend CSVs or supporting PDF documents." /> : detail.evidenceSources.map((source) => <div key={source.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-900">{source.filename}</h3><p className="mt-1 text-xs text-slate-500">{titleCase(source.sourceSide)} · {source.sourceKind} · {source.rowCount ? `${source.rowCount} vendor rows` : `${source.pageCount || "?"} pages`} · uploaded {shortDate(source.createdAt)}</p></div><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{titleCase(source.dataClassification)}</span></div>
                <pre className="mt-3 max-h-36 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-[11px] leading-4 text-slate-600">{source.preview || "Text extraction returned no preview."}</pre>
              </div>)}
            </div>
          </section>
          <section className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <SectionTitle title="Upload evidence" detail="PDF text is extracted. Vendor CSVs can be compared across buyer and target; all matches require human review." />
              <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); sourceMutation.mutate(); }}>
               <label className={labelClass}>Source side<select className={inputClass} value={sourceSide} onChange={(e) => setSourceSide(e.target.value)}><option value="acquirer">Acquirer</option><option value="target">Target</option><option value="shared">Shared</option></select></label>
               <label className={labelClass}>Record classification<select className={inputClass} value={sourceClassification} onChange={(e) => setSourceClassification(e.target.value)}>{["owner_entered", "public_source", "modeled_demo"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
                <label className={labelClass}>PDF or CSV file<input className={inputClass} type="file" accept=".pdf,.csv,application/pdf,text/csv" onChange={(e) => setSourceFile(e.target.files?.[0] ?? null)} /></label>
                <p className="text-[11px] leading-4 text-slate-500">Vendor CSV columns: vendor or supplier name; optionally annual spend, category, and currency. Maximum 5,000 rows and 10 MB. For finance actuals, use <button type="button" className="font-semibold text-blue-700 underline" onClick={() => setTab("value ledger")}>Value Ledger → Source-to-ledger reconciliation</button>.</p>
                <button className={`${primaryButton} w-full`} disabled={sourceMutation.isPending || !sourceFile}><FileUp className="h-4 w-4" /> {sourceMutation.isPending ? "Processing…" : "Upload and extract"}</button>
              </form>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <SectionTitle title="Vendor overlap review" detail="Normalized exact matches only; spend totals are not automatically treated as savings." />
              {matchesQuery.isLoading ? <p className="mt-3 text-xs text-slate-500">Comparing vendor rows…</p> : matchesQuery.data?.matches?.length ? <div className="mt-3 space-y-2">{matchesQuery.data.matches.map((match: any) => <div key={match.normalizedVendor} className="rounded-md bg-blue-50 p-3"><p className="text-sm font-semibold text-slate-900">{match.acquirerRows[0]?.vendorName} ↔ {match.targetRows[0]?.vendorName}</p><p className="mt-1 text-[11px] text-blue-900">Source rows {match.acquirerRows.map((row: any) => row.sourceRow).join(", ")} and {match.targetRows.map((row: any) => row.sourceRow).join(", ")}. Review identity before creating an opportunity.</p></div>)}</div> : <EmptyHint text="Upload an acquirer and target vendor CSV to see candidate overlaps." />}
              {matchesQuery.isError && <p role="alert" className="mt-2 text-xs text-red-700">{(matchesQuery.error as Error).message}</p>}
              {matchesQuery.data?.matches?.length ? <p className="mt-3 flex items-center gap-1 text-[11px] font-semibold text-amber-700"><ShieldCheck className="h-3.5 w-3.5" /> Candidate matches are not approved synergies.</p> : null}
            </div>
          </section>
        </div>
        </div>
      )}

      {tab === "risks" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Risks and value at risk" detail="Value at risk is an owner-entered estimate; overdue milestones are separately counted from dates." />
            {detail.risks.length === 0 ? <EmptyHint text="Add an integration risk and mitigation owner or action." /> : <div className="mt-4 space-y-3">{detail.risks.map((risk) => <div key={risk.id} className="rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold text-slate-900">{risk.title}</h3><p className="mt-1 text-xs text-slate-500">{titleCase(risk.severity)} · {shortDate(risk.dueDate)}</p><span className="mt-2 inline-flex rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800">{titleCase(risk.dataClassification || "owner_entered")}</span></div><select aria-label={`Update ${risk.title} status`} className="rounded border border-slate-300 px-2 py-1 text-xs" value={risk.status} onChange={(e) => mutation.mutate({ path: `/api/mna/deals/${dealId}/risks/${risk.id}`, method: "PATCH", body: { status: e.target.value } })}>{["open", "mitigating", "accepted", "closed"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></div>
              <p className="mt-2 text-sm font-semibold text-amber-800">{money(risk.valueAtRisk, risk.currency)} at risk</p>
              {risk.description && <p className="mt-2 text-sm text-slate-600">{risk.description}</p>}{risk.mitigation && <p className="mt-2 text-xs text-slate-600"><strong>Mitigation:</strong> {risk.mitigation}</p>}
            </div>)}</div>}
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <SectionTitle title="Add risk" detail="Record impact and mitigation so risk totals have a traceable source." />
            <form className="mt-4 space-y-3" onSubmit={(event) => {
              submit(event, `/api/mna/deals/${dealId}/risks`, { ...riskForm, valueAtRisk: Number(riskForm.valueAtRisk || 0), workstreamId: riskForm.workstreamId || null, currency: deal.currency });
              setRiskForm({ title: "", workstreamId: "", severity: "medium", valueAtRisk: "", dueDate: "", mitigation: "", description: "", dataClassification: "owner_entered" });
            }}>
              <label className={labelClass}>Risk title<input className={inputClass} required value={riskForm.title} onChange={(e) => setRiskForm({ ...riskForm, title: e.target.value })} /></label>
              <label className={labelClass}>Record classification<select className={inputClass} value={riskForm.dataClassification} onChange={(e) => setRiskForm({ ...riskForm, dataClassification: e.target.value })}>{["owner_entered", "public_source", "modeled_demo"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label className={labelClass}>Linked workstream<select className={inputClass} value={riskForm.workstreamId} onChange={(e) => setRiskForm({ ...riskForm, workstreamId: e.target.value })}><option value="">Unassigned</option>{detail.workstreams.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
              <div className="grid grid-cols-2 gap-3"><label className={labelClass}>Severity<select className={inputClass} value={riskForm.severity} onChange={(e) => setRiskForm({ ...riskForm, severity: e.target.value })}>{["low", "medium", "high", "critical"].map((s) => <option key={s}>{s}</option>)}</select></label><label className={labelClass}>Value at risk<input className={inputClass} type="number" min="0" step="0.01" value={riskForm.valueAtRisk} onChange={(e) => setRiskForm({ ...riskForm, valueAtRisk: e.target.value })} /></label></div>
              <label className={labelClass}>Review date<input className={inputClass} type="date" value={riskForm.dueDate} onChange={(e) => setRiskForm({ ...riskForm, dueDate: e.target.value })} /></label>
              <label className={labelClass}>Risk details<textarea className={inputClass} rows={2} value={riskForm.description} onChange={(e) => setRiskForm({ ...riskForm, description: e.target.value })} /></label>
              <label className={labelClass}>Mitigation<textarea className={inputClass} rows={2} value={riskForm.mitigation} onChange={(e) => setRiskForm({ ...riskForm, mitigation: e.target.value })} /></label>
              <button className={`${primaryButton} w-full`} disabled={mutation.isPending}>Add risk</button>
            </form>
          </section>
        </div>
      )}

      {tab === "audit" && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <SectionTitle title="Audit history" detail="A chronological log of deal, evidence, opportunity, risk, and value decisions." />
          {detail.auditEvents.length === 0 ? <EmptyHint text="No recorded actions yet." /> : <div className="mt-3 divide-y divide-slate-100">{detail.auditEvents.map((event) => <AuditRow key={event.id} event={event} />)}</div>}
        </section>
      )}
      {["ai insights", "agent inbox", "agent rules"].includes(tab) && (
        <MnaAgentConsole
          tenantId={tenantId}
          dealId={dealId}
          view={tab as "ai insights" | "agent inbox" | "agent rules"}
          selectedRuleId={selectedRuleId}
          onOpenRule={(targetDealId, ruleId) => {
            setTab("agent rules");
            onOpenRule(targetDealId, ruleId);
          }}
        />
      )}
      {editingDeal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4">
          <form className="my-8 w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl" onSubmit={async (event) => {
            event.preventDefault();
            try {
              await mutation.mutateAsync({
                path: `/api/mna/deals/${dealId}`,
                method: "PATCH",
                body: {
                  ...dealEditForm,
                  dealValue: dealEditForm.dealValue === "" ? null : Number(dealEditForm.dealValue),
                  synergyTarget: dealEditForm.synergyTarget === "" ? null : Number(dealEditForm.synergyTarget),
                  announcedAt: dealEditForm.announcedAt || null,
                },
              });
              setEditingDeal(false);
            } catch {}
          }}>
            <div className="flex items-start justify-between gap-4"><div><h2 className="text-lg font-bold text-slate-950">Edit deal</h2><p className="mt-1 text-sm text-slate-600">Changes are saved to this tenant’s deal record and audit history.</p></div><button type="button" className="text-sm text-slate-500 hover:text-slate-900" onClick={() => setEditingDeal(false)}>Close</button></div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>Deal name<input className={inputClass} required value={dealEditForm.name} onChange={(e) => setDealEditForm({ ...dealEditForm, name: e.target.value })} /></label>
              <label className={labelClass}>Transaction side<select className={inputClass} value={dealEditForm.transactionSide} onChange={(e) => setDealEditForm({ ...dealEditForm, transactionSide: e.target.value })}>{["buy_side", "sell_side", "merger", "unspecified"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></label>
              <label className={labelClass}>Lifecycle stage<select className={inputClass} value={dealEditForm.stage} onChange={(e) => setDealEditForm({ ...dealEditForm, stage: e.target.value })}>{["sourcing", "screening", "diligence", "valuation", "signing", "regulatory_review", "closing", "day_1", "integration", "optimization", "complete"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></label>
              <label className={labelClass}>Acquirer<input className={inputClass} required value={dealEditForm.acquirer} onChange={(e) => setDealEditForm({ ...dealEditForm, acquirer: e.target.value })} /></label>
              <label className={labelClass}>Target<input className={inputClass} required value={dealEditForm.target} onChange={(e) => setDealEditForm({ ...dealEditForm, target: e.target.value })} /></label>
              <label className={labelClass}>Status<select className={inputClass} value={dealEditForm.status} onChange={(e) => setDealEditForm({ ...dealEditForm, status: e.target.value })}>{["active", "paused", "complete"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></label>
              <label className={labelClass}>Currency<input className={inputClass} maxLength={3} value={dealEditForm.currency} onChange={(e) => setDealEditForm({ ...dealEditForm, currency: e.target.value.toUpperCase() })} /></label>
              <label className={labelClass}>Deal value<input className={inputClass} type="number" min="0" step="0.01" value={dealEditForm.dealValue} onChange={(e) => setDealEditForm({ ...dealEditForm, dealValue: e.target.value })} /></label>
              <label className={labelClass}>Annual synergy target<input className={inputClass} type="number" min="0" step="0.01" value={dealEditForm.synergyTarget} onChange={(e) => setDealEditForm({ ...dealEditForm, synergyTarget: e.target.value })} placeholder="Not disclosed" /></label>
              <label className={labelClass}>Announced date<input className={inputClass} type="date" value={dealEditForm.announcedAt} onChange={(e) => setDealEditForm({ ...dealEditForm, announcedAt: e.target.value })} /></label>
              <label className={labelClass}>Close date<input className={inputClass} type="date" value={dealEditForm.closeDate} onChange={(e) => setDealEditForm({ ...dealEditForm, closeDate: e.target.value })} /></label>
              <label className={labelClass}>Record source<select className={inputClass} value={dealEditForm.dataClassification} onChange={(e) => setDealEditForm({ ...dealEditForm, dataClassification: e.target.value })}>{["owner_entered", "public_source", "modeled_demo"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>
              <label className={`${labelClass} sm:col-span-2`}>Deal context<textarea className={inputClass} rows={3} value={dealEditForm.description} onChange={(e) => setDealEditForm({ ...dealEditForm, description: e.target.value })} /></label>
            </div>
            <div className="mt-5 flex justify-end gap-2"><button type="button" className={secondaryButton} onClick={() => setEditingDeal(false)}>Cancel</button><button className={primaryButton} disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save changes"}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

function LifecycleProgress({ stage }: { stage: string }) {
  const stages = ["sourcing", "screening", "diligence", "valuation", "signing", "regulatory_review", "closing", "day_1", "integration", "optimization", "complete"];
  const index = Math.max(0, stages.indexOf(stage));
  return (
    <section className="mt-5 border-t border-slate-100 pt-4" aria-label={`Lifecycle progression, current stage ${titleCase(stage)}`}>
      <div className="mb-2 flex items-center justify-between gap-3"><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Deal lifecycle</p><p className="text-xs font-semibold text-teal-800">Current: {titleCase(stage)}</p></div>
      <ol className="grid grid-cols-4 gap-1 sm:grid-cols-6 xl:grid-cols-11">
        {stages.map((item, i) => <li key={item} className="min-w-0">
          <div className={`h-1.5 rounded-full ${i < index ? "bg-teal-800" : i === index ? "bg-amber-500" : "bg-slate-200"}`} />
          <span className={`mt-1 block truncate text-[9px] font-semibold ${i === index ? "text-slate-950" : "text-slate-400"}`}>{titleCase(item)}</span>
        </li>)}
      </ol>
    </section>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "amber" }) {
  return <div className={`rounded-lg border p-3 ${tone === "amber" ? "border-amber-200 bg-amber-50" : "border-slate-100 bg-slate-50"}`}><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-1 text-lg font-bold ${tone === "amber" ? "text-amber-900" : "text-slate-950"}`}>{value}</p></div>;
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p><p className="mt-0.5 font-semibold text-slate-800">{value}</p></div>;
}

function SectionTitle({ title, detail }: { title: string; detail: string }) {
  return <div><h2 className="text-base font-bold text-slate-950">{title}</h2><p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p></div>;
}

function EmptyHint({ text }: { text: string }) {
  return <p className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{text}</p>;
}

function ProgressRow({ label, value, total, currency }: { label: string; value: number; total: number | null; currency: string }) {
  if (total == null) {
    return (
      <div>
        <div className="flex justify-between gap-3 text-xs">
          <span className="font-medium text-slate-700">{label}</span>
          <span className="text-slate-500">Target not disclosed</span>
        </div>
        <p className="mt-2 text-xs text-slate-500">Add an owner-approved target and supporting evidence before measuring against a target.</p>
      </div>
    );
  }
  const pct = total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
  return <div><div className="flex justify-between gap-3 text-xs"><span className="font-medium text-slate-700">{label}</span><span className="text-slate-500">{money(value, currency)} / {money(total, currency)}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-700 transition-all" style={{ width: `${pct}%` }} /></div><p className="mt-1 text-right text-[10px] text-slate-400">{Math.round(pct)}%</p></div>;
}

function AuditRow({ event }: { event: any }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-slate-800">{titleCase(event.action)} · {titleCase(event.entityType)}</p><p className="mt-0.5 text-xs text-slate-500">{event.actorId ? `Actor ${event.actorId}` : "Actor not available"}{event.details?.name ? ` · ${event.details.name}` : ""}{event.details?.filename ? ` · ${event.details.filename}` : ""}</p></div><time className="text-xs text-slate-400">{event.createdAt ? new Date(event.createdAt).toLocaleString() : "—"}</time></div>;
}
