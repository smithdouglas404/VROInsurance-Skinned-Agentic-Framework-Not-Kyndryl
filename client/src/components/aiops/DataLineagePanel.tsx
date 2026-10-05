import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search, ExternalLink } from "lucide-react";
import type { DataLineage } from "@shared/dataLineage";

export function DataLineagePanel({ lineage, title = "Data lineage" }: { lineage?: DataLineage; title?: string }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const fields = useMemo(() => (lineage?.fields ?? []).filter((field) =>
    `${field.path} ${field.value} ${field.kind} ${field.basis} ${field.formula ?? ""} ${field.records.map((record) => `${record.table} ${record.id}`).join(" ")}`
      .toLowerCase().includes(search.toLowerCase())
  ), [lineage, search]);
  return (
    <section className="mt-3 rounded-md border border-slate-200 bg-slate-50/70 text-xs" data-testid="data-lineage-panel">
      <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand-primary)]"
        aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="flex items-center gap-2">{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}{title}</span>
        <span className="font-normal text-slate-500">{lineage ? `${lineage.fields.length} fields` : "Unavailable"}</span>
      </button>
      {open && <div className="animate-in fade-in slide-in-from-top-1 duration-150 space-y-2 border-t border-slate-200 p-3">
        {lineage ? <>
          <p className="leading-relaxed text-slate-600"><span className="font-medium">{lineage.scope}.</span> {lineage.description}</p>
          <label className="relative block">
            <Search aria-hidden="true" className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search lineage fields"
              className="h-8 w-full rounded border border-slate-300 bg-white pl-7 pr-2 text-xs outline-none focus:border-[var(--color-brand-primary)] focus:ring-1 focus:ring-[var(--color-brand-primary)]"
              aria-label="Search lineage fields" />
          </label>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {fields.length === 0 && <p className="py-2 text-slate-500">No matching lineage fields.</p>}
            {fields.map((field, index) => <article key={`${field.path}-${index}`} className="rounded border border-slate-200 bg-white p-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <code className="break-all font-semibold text-slate-800">{field.path}</code>
                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 capitalize text-slate-600">{field.kind}</span>
              </div>
              <p className="mt-1 break-words text-slate-700">{field.value}</p>
              <p className="mt-1 text-slate-500"><span className="font-medium text-slate-600">Basis:</span> {field.basis}</p>
              {field.formula && <p className="mt-1 break-words text-slate-500"><span className="font-medium text-slate-600">Formula:</span> {field.formula}</p>}
              {field.records.length > 0 && <div className="mt-1.5 flex flex-wrap gap-2">
                {field.records.map((record, recordIndex) => record.href
                  ? <a key={`${record.table}-${record.id}-${recordIndex}`} href={record.href} className="inline-flex items-center gap-1 text-[var(--color-brand-primary)] underline underline-offset-2" target="_blank" rel="noreferrer">{record.table} · {record.id}<ExternalLink className="h-3 w-3" /></a>
                  : <span key={`${record.table}-${record.id}-${recordIndex}`} className="text-slate-500">{record.table} · {record.id}</span>)}
              </div>}
            </article>)}
          </div>
        </> : <p className="text-slate-500">Field-level lineage was not provided by this response.</p>}
      </div>}
    </section>
  );
}