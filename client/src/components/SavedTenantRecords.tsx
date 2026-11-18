import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { BUPA_GROUP_ID } from "@shared/bupaGroupReport";
import type { SavedRecordGroup, TenantModuleRecords, TenantRecordModule } from "@shared/tenantModuleRecords";

const labels: Record<TenantRecordModule, string> = {
  segments: "business segments and their linked records",
  projects: "projects and delivery details", aiops: "AIOps records", ocm: "change-management records",
  okrs: "objectives and key results", risk: "risk registers", governance: "governance records",
  "business-cases": "business cases and financial inputs", kpis: "KPIs and value metrics",
};
function label(key: string) {
  return key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").replace(/^./, c => c.toUpperCase());
}
function Value({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value == null || value === "") return <span className="text-muted-foreground">Not recorded</span>;
  if (typeof value === "boolean") return <>{value ? "Yes" : "No"}</>;
  if (typeof value === "string" && /^[\[{]/.test(value.trim())) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object") return <Value value={parsed} depth={depth + 1} />;
    } catch { /* Non-JSON text is displayed unchanged. */ }
  }
  if (typeof value !== "object") return <span className="whitespace-pre-wrap break-words">{String(value)}</span>;
  if (depth > 8) return <pre className="whitespace-pre-wrap break-words">{JSON.stringify(value, null, 2)}</pre>;
  if (Array.isArray(value)) return value.length ? (
    <ol className="space-y-3">{value.map((entry, index) => <li key={index} className="border-l-2 pl-3"><Value value={entry} depth={depth + 1} /></li>)}</ol>
  ) : <span className="text-muted-foreground">No entries saved</span>;
  return <dl className="space-y-2">{Object.entries(value).map(([key, entry]) => (
    <div key={key} className="grid gap-1 sm:grid-cols-[180px_minmax(0,1fr)]">
      <dt className="font-medium text-muted-foreground">{label(key)}</dt><dd className="min-w-0"><Value value={entry} depth={depth + 1} /></dd>
    </div>
  ))}</dl>;
}
function RecordGroup({ group, initiallyOpen = false }: { group: SavedRecordGroup; initiallyOpen?: boolean }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const filtered = group.records.filter(row => JSON.stringify(row).toLowerCase().includes(search.toLowerCase()));
  const pageSize = 10;
  useEffect(() => { setPage(0); }, [search, group.key]);
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  return <details open={initiallyOpen} className="rounded-lg border bg-white" data-testid={`saved-group-${group.key}`}>
    <summary className="cursor-pointer px-4 py-3 font-medium">{group.label} <span className="ml-2 text-muted-foreground">{group.records.length}</span></summary>
    <div className="space-y-3 border-t p-4">
      {group.records.length > 0 && <input type="search" value={search} onChange={event => setSearch(event.target.value)} aria-label={`Search ${group.label}`} placeholder="Search saved records…" className="w-full rounded border px-3 py-2 text-sm" />}
      {filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((row, index) => {
        const title = row.name ?? row.objective ?? row.title ?? row.metric_name ?? row.label ?? row.id ?? `Record ${currentPage * pageSize + index + 1}`;
        return <details open={group.records.length === 1} key={String(row.id ?? index)} className="rounded border">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium break-words">{String(title)}</summary>
          <div className="border-t p-3 text-sm"><Value value={row} /></div>
        </details>;
      })}
      {!filtered.length && <p className="text-sm text-muted-foreground">{search ? "No matching records." : "No records are saved in this section."}</p>}
      {filtered.length > pageSize && <div className="flex items-center gap-3 text-sm">
        <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</Button>
        <span>{currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, filtered.length)} of {filtered.length}</span>
        <Button variant="outline" size="sm" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</Button>
      </div>}
    </div>
  </details>;
}
export function SavedTenantRecords({ module }: { module: TenantRecordModule }) {
  const config = useCompanyConfig();
  const enabled = config.companySlug.toLowerCase().includes("bupa");
  const query = useQuery<TenantModuleRecords>({
    queryKey: ["saved-tenant-records", config.id, module], enabled,
    queryFn: async () => {
      const response = await tenantFetch(`/api/tenant-records/${module}`, { headers: { "x-config-id": config.id } });
      if (!response.ok) throw new Error("Saved records could not be loaded.");
      const result: TenantModuleRecords = await response.json();
      if (result.configId !== config.id) throw new Error("Company mismatch: records were not displayed.");
      return result;
    },
  });
  if (!enabled) return null;
  const content = <section className="mb-6 rounded-xl border bg-slate-50 p-4 md:p-5 space-y-3" data-testid={`saved-records-${module}`}>
    <header>
      <h2 className="text-lg font-semibold">{config.companyName} · Saved {labels[module]}</h2>
      <p className="mt-1 text-sm text-muted-foreground">Browse the saved records behind this screen. Expand a section and a record to see every stored field. Simulation labels and missing values are retained; these records do not trigger actions.</p>
    </header>
    {query.isLoading && <p role="status">Loading saved records…</p>}
    {query.isError && <div role="alert" className="text-sm text-red-700">{query.error.message} <Button variant="outline" size="sm" onClick={() => query.refetch()}>Retry</Button></div>}
    {query.data?.groups.map((group, index) => <RecordGroup key={`${config.id}-${group.key}`} group={group} initiallyOpen={index === 0} />)}
  </section>;
  return config.id === BUPA_GROUP_ID
    ? <details className="mb-4 rounded-lg border bg-white p-3" data-testid={`source-records-disclosure-${module}`}>
        <summary className="cursor-pointer text-sm font-medium">Source records and audit details</summary>
        <div className="mt-3">{content}</div>
      </details>
    : content;
}
