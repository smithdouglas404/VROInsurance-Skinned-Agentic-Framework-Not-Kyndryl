import { useEffect, useState } from "react";

export interface MetricEvidenceUpdate {
  source: string | null;
  sourceUrl: string | null;
  reportingPeriod: string | null;
  measuredScope: string | null;
  evidenceVerified: boolean;
}

interface MetricEvidenceEditorProps {
  sourceTitle?: string | null;
  sourceUrl?: string | null;
  reportingPeriod?: string | null;
  measuredScope?: string | null;
  evidenceVerified?: boolean;
  evidenceStatus?: "modeled" | "unverified" | "verified";
  canEdit: boolean;
  onSave: (update: MetricEvidenceUpdate) => Promise<void>;
}

export function MetricEvidenceEditor({
  sourceTitle,
  sourceUrl,
  reportingPeriod,
  measuredScope,
  evidenceVerified,
  evidenceStatus,
  canEdit,
  onSave,
}: MetricEvidenceEditorProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(sourceTitle ?? "");
  const [url, setUrl] = useState(sourceUrl ?? "");
  const [period, setPeriod] = useState(reportingPeriod ?? "");
  const [scope, setScope] = useState(measuredScope ?? "");
  const [verified, setVerified] = useState(evidenceVerified === true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setTitle(sourceTitle ?? "");
    setUrl(sourceUrl ?? "");
    setPeriod(reportingPeriod ?? "");
    setScope(measuredScope ?? "");
    setVerified(evidenceVerified === true);
  }, [sourceTitle, sourceUrl, reportingPeriod, measuredScope, evidenceVerified]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setError("");
    if (verified && (!(title.trim() || url.trim()) || !period.trim() || !scope.trim())) {
      setError("Add a source title or URL, reporting period, and measured entity or scope before marking verified.");
      return;
    }
    if (url.trim()) {
      try {
        const parsed = new URL(url.trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
      } catch {
        setError("Enter a valid HTTP or HTTPS source URL.");
        return;
      }
    }
    setSaving(true);
    try {
      await onSave({
        source: title.trim() || null,
        sourceUrl: url.trim() || null,
        reportingPeriod: period.trim() || null,
        measuredScope: scope.trim() || null,
        evidenceVerified: verified,
      });
      setOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Evidence could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 text-[10px] leading-4 text-gray-600" onClick={(event) => event.stopPropagation()}>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <span>Period: {reportingPeriod || "not recorded"}</span>
        <span>Measured scope: {measuredScope || "not recorded"}</span>
        {(sourceTitle || sourceUrl) && (
          <span>
            Source: {sourceTitle || sourceUrl}
            {sourceTitle && sourceUrl && <> · <a className="underline" href={sourceUrl} target="_blank" rel="noreferrer">open source</a></>}
          </span>
        )}
        {evidenceStatus && (
          <span className={evidenceStatus === "verified" ? "font-semibold text-emerald-700" : "text-amber-700"}>
            {evidenceStatus === "verified" ? "Verified evidence" : evidenceStatus === "modeled" ? "Modeled" : "Unverified evidence"}
          </span>
        )}
      </div>
      {canEdit && (
        <div className="mt-1">
          <button
            type="button"
            className="font-medium text-blue-700 underline underline-offset-2"
            onClick={() => { setError(""); setOpen((value) => !value); }}
          >
            {open ? "Close evidence editor" : "Add or update evidence"}
          </button>
          {open && (
            <form onSubmit={submit} className="mt-2 space-y-2 rounded-md border border-slate-200 bg-white p-3 text-xs">
              <label className="block">
                <span className="mb-1 block font-medium">Source title</span>
                <input className="w-full rounded border px-2 py-1.5" maxLength={500} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Report or source name" />
              </label>
              <label className="block">
                <span className="mb-1 block font-medium">Source URL</span>
                <input className="w-full rounded border px-2 py-1.5" maxLength={2000} type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" />
              </label>
              <label className="block">
                <span className="mb-1 block font-medium">Reporting period</span>
                <input className="w-full rounded border px-2 py-1.5" maxLength={120} value={period} onChange={(event) => setPeriod(event.target.value)} placeholder="FY2025 or Q2 2026" />
              </label>
              <label className="block">
                <span className="mb-1 block font-medium">Measured entity or scope</span>
                <input className="w-full rounded border px-2 py-1.5" maxLength={500} value={scope} onChange={(event) => setScope(event.target.value)} placeholder="Group, division, geography, or population measured" />
              </label>
              <label className="flex items-start gap-2">
                <input className="mt-0.5" type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} />
                <span>Evidence has been reviewed and supports this metric, period, and scope.</span>
              </label>
              {error && <p role="alert" className="text-red-700">{error}</p>}
              <button className="rounded bg-slate-900 px-3 py-1.5 font-medium text-white disabled:opacity-50" type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save evidence"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
