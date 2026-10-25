import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { AlertCircle, RefreshCw } from "lucide-react";
import type { BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { AgentSidebar, MobileMenuButton } from "@/components/AgentSidebar";
import { CompanyLogo } from "@/components/CompanyLogo";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { ProductManagementProjectCard } from "@/components/value/ProductManagementProjectCard";
import "@/components/value/value-workflows.css";

type Reply = {
  cases: { lifecycle: BusinessCaseLifecycle; projectApprovalReviewId?: string }[];
  projects: { id: string; name: string; divisionId: string | null; valueStreamId?: string | null }[];
  divisions: { id: string; name: string }[];
  valueStreams: { id: string; name: string }[];
  role: string;
  canEdit: boolean;
};
const request = async <T,>(path: string, configId: string, body?: unknown): Promise<T> => {
  const response = await tenantFetch(path, { method: body ? "POST" : "GET",
    headers: { "x-config-id": configId, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result as T;
};

export default function ProductManagementPage() {
  const company = useCompanyConfig();
  const query = useQuery<Reply>({
    queryKey: ["/api/business-case-lifecycle", { configId: company.id }],
    queryFn: () => request<Reply>("/api/business-case-lifecycle", company.id),
    enabled: company.id === ALLIANZ_VRO_CONFIG_ID,
  });
  if (company.id !== ALLIANZ_VRO_CONFIG_ID) return <main className="mx-auto max-w-3xl p-8"><h1 className="text-2xl font-semibold">Product Management</h1><p className="mt-2 text-sm text-muted-foreground">This view is available only in the Allianz workspace.</p></main>;
  const projects = query.data?.projects ?? [];
  const selectedProjectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("projectId") : null;
  const rows = (query.data?.cases ?? []).flatMap(({ lifecycle, projectApprovalReviewId }) => {
    const approval = lifecycle.projectApproval;
    if (!approval || !["draft", "pending-approval", "returned", "deferred"].includes(approval.status) || !lifecycle.projectId) return [];
    const project = projects.find(item => item.id === lifecycle.projectId);
    if (selectedProjectId && project?.id !== selectedProjectId) return [];
    return [{ lifecycle, project, projectApprovalReviewId }];
  });
  const draftCount = rows.filter(({ lifecycle }) => lifecycle.projectApproval?.status === "draft").length;
  const pendingCount = rows.filter(({ lifecycle }) => lifecycle.projectApproval?.status === "pending-approval").length;
  const returnedCount = rows.filter(({ lifecycle }) => ["returned", "deferred"].includes(lifecycle.projectApproval?.status || "")).length;
  return <div className="allianz-product-management min-h-screen bg-[#f6f8f5]">
    <header className="flex h-16 items-center gap-3 border-b bg-white px-4"><MobileMenuButton /><CompanyLogo /><span className="font-semibold text-[#29463b]">Product Management</span><span className="ml-auto hidden text-xs font-medium text-[#718078] sm:block">Allianz Value Office</span></header>
    <div className="flex">
      <AgentSidebar activeTab="value-projects" />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-[#638174]">Allianz · Product Management</p><h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#294238]">Draft &amp; pending projects</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#718078]">Projects created from approved Business Cases stay in this workspace until submitted and independently approved. Approval activates the project in its selected segment.</p>{selectedProjectId && <Link href="/product-management" className="mt-2 inline-block text-xs font-semibold text-[#426c5e] hover:underline">Show all draft and pending projects</Link>}</div>
          <button onClick={() => void query.refetch()} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-semibold"><RefreshCw size={14} className={query.isFetching ? "animate-spin" : ""} />Refresh</button>
        </div>
        {query.isError && <div role="alert" className="mb-4 flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle size={16} />{query.error.message}</div>}
        {!query.isError && !query.isLoading && <div className="pm-project-summary" aria-label="Live project approval counts">
          <section><span>Draft projects</span><strong>{draftCount}</strong><small>Created from approved Business Cases</small></section>
          <section><span>Pending approval</span><strong>{pendingCount}</strong><small>Awaiting an independent human decision</small></section>
          <section><span>Returned / deferred</span><strong>{returnedCount}</strong><small>Live records requiring follow-up</small></section>
          <section><span>Projects in view</span><strong>{rows.length}</strong><small>Live lifecycle records · not a portfolio forecast</small></section>
        </div>}
        {query.isLoading ? <p className="rounded-xl border bg-white p-6 text-sm text-slate-500">Loading draft and pending projects…</p> : rows.length ? <div className="pm-project-list">
          {rows.map(({ lifecycle, project, projectApprovalReviewId }) => <ProductManagementProjectCard key={lifecycle.caseId}
            lifecycle={lifecycle} project={project} projectApprovalReviewId={projectApprovalReviewId}
            companyId={company.id} canEdit={query.data?.canEdit === true}
            divisionName={query.data?.divisions.find(item => item.id === lifecycle.projectApproval?.divisionId)?.name || ""}
            valueStreamName={query.data?.valueStreams.find(item => item.id === lifecycle.projectApproval?.valueStreamId)?.name || ""} />)}
        </div> : <section className="rounded-xl border border-dashed bg-white p-8 text-center"><h2 className="font-semibold text-[#40564b]">No draft or pending projects</h2><p className="mt-2 text-sm text-[#718078]">Newly created projects from approved Business Cases will appear here until submitted and independently approved.</p></section>}
      </main>
    </div>
  </div>;
}
