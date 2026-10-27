import { useState } from "react";
import { AlertCircle, CheckCircle2, Download, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { tenantFetch } from "@/lib/queryClient";

type PlannedRecord = {
  sourceTable: string;
  sourceId: string;
  entityType: string;
  displayName: string;
  facts: Array<{ sourceField: string; targetField: string; value: unknown }>;
  relationships: Array<{ predicate: string; targetType: string; targetId: string; targetName: string }>;
};

type ProjectionPreview = {
  configId: string;
  mappingVersion: string;
  ontologyVersion: string;
  fingerprint: string;
  entityCounts: Record<string, number>;
  totalEntities: number;
  totalFacts: number;
  totalRelationships: number;
  unresolvedReferenceCount: number;
  unresolvedReferences: Array<{
    sourceTable: string;
    sourceId: string;
    sourceField: string;
    targetType: string;
    targetId: string;
  }>;
  conflictCount: number;
  conflicts: Array<{
    entityType: string;
    canonicalKey: string;
    existingSourceSystem: string | null;
    existingSourceRecordKey: string | null;
  }>;
  graphSchemaAvailable: boolean;
  records: PlannedRecord[];
  sourceRowsWillBeUpdated: false;
};

type ApplyResult = {
  fingerprint: string;
  appliedEntities: number;
  facts: number;
  relationships: number;
  sourceRowsUpdated: 0;
};

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body as T;
}

function previewValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value.length > 160 ? `${value.slice(0, 157)}…` : value;
  const text = JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

export function SafeRelationalProjectionCard({
  configId,
  canAdmin,
}: {
  configId: string | null | undefined;
  canAdmin: boolean;
}) {
  const [preview, setPreview] = useState<ProjectionPreview | null>(null);
  const [applied, setApplied] = useState<ApplyResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"preview" | "apply" | "">("");
  const [reviewed, setReviewed] = useState(false);

  const createPreview = async () => {
    setBusy("preview");
    setError("");
    setApplied(null);
    setReviewed(false);
    try {
      const result = await readJson<ProjectionPreview>(
        await tenantFetch("/api/admin/import-center/safe-relational/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }),
      );
      setPreview(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The SAFe projection preview failed.");
    } finally {
      setBusy("");
    }
  };

  const applyProjection = async () => {
    if (!preview || !reviewed || !canAdmin || preview.conflictCount > 0) return;
    setBusy("apply");
    setError("");
    try {
      const result = await readJson<ApplyResult>(
        await tenantFetch("/api/admin/import-center/safe-relational/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fingerprint: preview.fingerprint, reviewed: true }),
        }),
      );
      setApplied(result);
      setReviewed(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The SAFe graph projection failed.");
    } finally {
      setBusy("");
    }
  };

  const downloadPreview = () => {
    if (!preview) return;
    const blob = new Blob([JSON.stringify(preview, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `safe-graph-projection-preview-${preview.configId}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const previewSample = preview?.records.slice(0, 25) || [];
  const hasBlockers = Boolean(preview?.conflictCount);

  return (
    <Card data-testid="safe-relational-projection-card">
      <CardHeader>
        <CardTitle className="text-base">Existing SAFe records → knowledge graph</CardTitle>
        <CardDescription>
          Preview the tenant’s existing SAFe hierarchy and proposed typed links. Preview is read-only; applying adds graph projections only and never updates source rows.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => void createPreview()} disabled={!configId || !!busy}>
            {busy === "preview" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {preview ? "Refresh preview" : "Preview existing records"}
          </Button>
          {preview && (
            <Button variant="outline" onClick={downloadPreview}>
              <Download className="mr-2 h-4 w-4" />Download full preview
            </Button>
          )}
          {preview && (
            <Badge variant="outline">
              {preview.ontologyVersion} · {preview.mappingVersion}
            </Badge>
          )}
        </div>

        {error && (
          <div role="alert" className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {applied && (
          <div role="status" className="flex gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Added {applied.appliedEntities} graph entities, {applied.facts} facts, and {applied.relationships} links. Source rows updated: 0.</span>
          </div>
        )}

        {preview && (
          <div className="space-y-4" aria-live="polite">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Graph entities", preview.totalEntities],
                ["Source facts", preview.totalFacts],
                ["Typed links", preview.totalRelationships],
                ["Unresolved IDs", preview.unresolvedReferenceCount],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(preview.entityCounts).filter(([, count]) => count > 0).map(([type, count]) => (
                <div key={type} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-sm">
                  <span className="capitalize text-slate-700">{type.replaceAll("_", " ")}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{count}</span>
                </div>
              ))}
            </div>

            {hasBlockers && (
              <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                <strong>{preview.conflictCount} existing graph identity conflict(s).</strong>
                <p className="mt-1">Resolve these before applying; this preview will not overwrite an entity from another source.</p>
                <ul className="mt-2 list-inside list-disc">
                  {preview.conflicts.slice(0, 10).map(conflict => (
                    <li key={`${conflict.entityType}:${conflict.canonicalKey}`}>
                      {conflict.entityType} · {conflict.canonicalKey} · {conflict.existingSourceSystem || "unknown source"}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.unresolvedReferenceCount > 0 && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                <strong>{preview.unresolvedReferenceCount} source relationship reference(s) could not be linked.</strong>
                <p className="mt-1">They remain visible in the full preview; no missing target nodes are fabricated.</p>
                <ul className="mt-2 list-inside list-disc">
                  {preview.unresolvedReferences.slice(0, 8).map((item, index) => (
                    <li key={`${item.sourceTable}:${item.sourceId}:${item.sourceField}:${index}`}>
                      {item.sourceTable} {item.sourceId} · {item.sourceField} → {item.targetType} {item.targetId}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Source record</th>
                    <th className="px-3 py-2">Graph entity</th>
                    <th className="px-3 py-2">Mapped fields</th>
                    <th className="px-3 py-2">Proposed links</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewSample.map(record => (
                    <tr key={`${record.sourceTable}:${record.sourceId}`} className="align-top">
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{record.displayName}</div>
                        <div className="text-xs text-slate-500">{record.sourceTable} · {record.sourceId}</div>
                      </td>
                      <td className="px-3 py-2 text-slate-700">{record.entityType.replaceAll("_", " ")}</td>
                      <td className="max-w-md px-3 py-2 text-xs text-slate-600">
                        {record.facts.slice(0, 5).map(fact => (
                          <div key={`${fact.sourceField}:${fact.targetField}`}>
                            {fact.sourceField} → {fact.targetField}: {previewValue(fact.value)}
                          </div>
                        ))}
                        {record.facts.length > 5 && <div className="mt-1 text-slate-400">+{record.facts.length - 5} fields in full preview</div>}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-600">
                        {record.relationships.length
                          ? record.relationships.map(link => (
                            <div key={`${link.predicate}:${link.targetType}:${link.targetId}`}>
                              {link.predicate} → {link.targetName} ({link.targetType})
                            </div>
                          ))
                          : <span className="text-slate-400">No resolved links</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.records.length > previewSample.length && (
                <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
                  Showing {previewSample.length} of {preview.records.length} records. Download the full preview to review every field and relationship.
                </p>
              )}
            </div>

            {canAdmin && preview.totalEntities > 0 && (
              <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4">
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    onChange={event => setReviewed(event.target.checked)}
                    disabled={!!busy || hasBlockers}
                    className="mt-0.5"
                  />
                  <span>I reviewed the complete preview. Apply graph nodes and links only; leave all source records unchanged.</span>
                </label>
                <Button onClick={() => void applyProjection()} disabled={!reviewed || !!busy || hasBlockers}>
                  {busy === "apply" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                  Apply reviewed projection
                </Button>
              </div>
            )}

            {!canAdmin && preview.totalEntities > 0 && (
              <p className="text-xs text-slate-500">An administrator must review and apply the graph projection.</p>
            )}

            <p className="text-xs text-slate-500">
              Snapshot fingerprint: <code className="break-all">{preview.fingerprint}</code>
              {" · "}Graph schema {preview.graphSchemaAvailable ? "available" : "will be initialized only when an administrator applies"}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
