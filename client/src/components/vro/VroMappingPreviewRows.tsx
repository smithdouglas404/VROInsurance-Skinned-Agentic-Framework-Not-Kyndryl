import type { VroMappingPreviewRow } from "@shared/vroMappingPreview";

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  try { return JSON.stringify(value); } catch { return String(value); }
}

function humanize(value: string): string {
  return value.replaceAll("_", " ").replaceAll("-", " ");
}

function ValueList({ title, values }: { title: string; values: Record<string, unknown> }) {
  const entries = Object.entries(values);
  if (!entries.length) return null;
  return (
    <div className="min-w-0 rounded-md bg-slate-50 p-3">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h4>
      <dl className="grid gap-x-4 gap-y-1 text-sm">
        {entries.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="inline font-medium text-slate-600">{humanize(key)}: </dt>
            <dd className="inline break-words text-slate-800">{display(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function VroMappingPreviewRows({ rows }: { rows: VroMappingPreviewRow[] }) {
  if (!rows.length) return <p className="text-sm text-slate-500">The preview returned no source rows.</p>;
  return (
    <div className="space-y-3">
      {rows.map(row => {
        const isRejected = row.action === "quarantined" || row.errors.length > 0;
        return (
          <article key={`${row.sourceKey}-${row.rowNumber}`} className="rounded-md border border-slate-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 font-medium text-slate-900">Row {row.rowNumber} · {row.title || "No title"}</div>
              <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${isRejected
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
                {humanize(row.action)}
              </span>
            </div>
            <p className="mt-1 break-all text-xs text-slate-500">Source locator: {row.sourceKey || "missing"}</p>
            {(Object.keys(row.before ?? {}).length > 0 || Object.keys(row.mapped ?? {}).length > 0) && (
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <ValueList title="Before" values={row.before ?? {}} />
                <ValueList title="Mapped preview" values={row.mapped ?? {}} />
              </div>
            )}
            {row.errors.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-800">
                {row.errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}
              </ul>
            )}
            {(row.warnings?.length ?? 0) > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-amber-800">
                {row.warnings?.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}
              </ul>
            )}
            {row.evidence && (
              <details className="mt-3 text-xs text-slate-600">
                <summary className="cursor-pointer font-medium">Source evidence and lineage</summary>
                <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-50 p-2">{JSON.stringify(row.evidence, null, 2)}</pre>
              </details>
            )}
          </article>
        );
      })}
    </div>
  );
}
