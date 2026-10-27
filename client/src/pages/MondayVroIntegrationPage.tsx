import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, Network, Plus, RefreshCw, Trash2, Unplug } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { VroMappingPreviewRows } from "@/components/vro/VroMappingPreviewRows";
import type { VroMappingPreviewSummary } from "@shared/vroMappingPreview";

type SetupResponse = {
  tokenConfigured: boolean;
  callbackConfigured: boolean;
  adapters: Array<{ id: string; name: string; status: string | null; mapping: unknown }>;
  boards: Array<{ id: string; name: string; state: string; kind: string }>;
  endpoints: Array<{ id: string; name: string; enabled: boolean; endpointPath: string; eventTypes: string | null; createdAt: string | null }>;
};

type BoardColumnsResponse = {
  board: { id: string; name: string };
  columns: Array<{ id: string; title: string; type: string }>;
};

type OntologyField = { key: string; label: string; kind: "text" | "number" | "date" | "boolean" | "json"; metadata?: { protected: boolean } | null };
type OntologyRelationship = { field: string; entityType: string; label: string; multiple?: boolean };
type ImportOntologyResponse = { entityTypes: Array<{ entityType: string; fields: OntologyField[]; relationships: OntologyRelationship[] }> };
type ExtraFieldMapping = { columnId: string; targetField: string };

type GraphResponse = {
  entities: Array<{ id: string; entity_type: string; canonical_key: string; display_name: string; source_system: string | null; updated_at: string }>;
  facts: Array<{ id: string; entity_id: string; fact_type: string; property_key: string; value: unknown; source_system: string; source_record_key: string; source_revision: string; mapping_version: string; recorded_at: string; evidence: Record<string, unknown> }>;
  relationships: Array<{ id: string; subject_entity_id: string; predicate: string; object_entity_id: string; source_system: string; recorded_at: string; mapping_version: string }>;
  recordedAsOf: string | null;
  scope: string;
};

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body as T;
}

const selectClass = "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200";

export default function MondayVroIntegrationPage() {
  const { id: configId } = useCompanyConfig();
  const queryClient = useQueryClient();
  const [adapterId, setAdapterId] = useState("");
  const [boardId, setBoardId] = useState("");
  const [entityType, setEntityType] = useState("business_case");
  const [methodology, setMethodology] = useState<"waterfall" | "safe" | "">("");
  const [modeledColumnId, setModeledColumnId] = useState("");
  const [notesColumnId, setNotesColumnId] = useState("");
  const [extraFieldMappings, setExtraFieldMappings] = useState<ExtraFieldMapping[]>([]);
  const [mappingPreview, setMappingPreview] = useState<VroMappingPreviewSummary | null>(null);
  const [mappingPreviewFingerprint, setMappingPreviewFingerprint] = useState("");

  const setupQuery = useQuery({
    queryKey: ["admin", "monday-vro-setup", configId],
    enabled: Boolean(configId),
    queryFn: async () => readJson<SetupResponse>(await tenantFetch("/api/admin/monday-vro/setup")),
  });
  const setup = setupQuery.data;
  const ontologyQuery = useQuery({
    queryKey: ["admin", "vro-import-center-ontology", configId],
    enabled: Boolean(configId),
    queryFn: async () => readJson<ImportOntologyResponse>(await tenantFetch("/api/admin/import-center/ontology")),
  });
  const selectedOntologyEntity = ontologyQuery.data?.entityTypes.find(entity => entity.entityType === entityType);
  const waterfallFields = new Set(["waterfall_phase", "waterfall_milestone", "wbs_code"]);
  const safeFields = new Set(["art_id", "pi_id", "feature_id", "story_id"]);
  const excludedProfileFields = methodology === "waterfall" ? safeFields
    : methodology === "safe" ? waterfallFields
      : new Set([...waterfallFields, ...safeFields]);
  const methodologyRequired = entityType === "project" || entityType.startsWith("waterfall_") || entityType.startsWith("safe_");
  const entityTargets = [
    ...(selectedOntologyEntity?.fields.map(field => ({
      key: field.key, label: field.label, kind: field.kind, protected: Boolean(field.metadata?.protected),
    })).filter(field => entityType !== "project" || !excludedProfileFields.has(field.key)) || []),
    ...(selectedOntologyEntity?.relationships.map(relation => ({
      key: relation.field,
      label: relation.label,
      kind: relation.multiple ? "relationship · multiple source IDs" : "relationship · source ID",
      entityType: relation.entityType,
      protected: false,
    })).filter(relation => entityType !== "project" || !(
      (methodology === "waterfall" && relation.entityType.startsWith("safe_")) ||
      (methodology === "safe" && relation.entityType.startsWith("waterfall_"))
    )) || []),
  ];
  const graphQuery = useQuery({
    queryKey: ["admin", "vro-temporal-graph", configId],
    enabled: Boolean(configId),
    queryFn: async () => readJson<GraphResponse>(await tenantFetch("/api/vro-portfolio/graph?limit=50")),
    refetchOnWindowFocus: true,
  });

  const selectedAdapterId = adapterId || setup?.adapters[0]?.id || "";
  const selectedBoardId = boardId || setup?.boards.find(board => board.name === "VRO Opportunities & Business Cases")?.id || setup?.boards[0]?.id || "";
  const mappingFingerprint = JSON.stringify({
    adapterId: selectedAdapterId,
    boardId: selectedBoardId,
    entityType,
    methodology: methodologyRequired ? methodology : null,
    modeledColumnId,
    notesColumnId,
    extraFieldMappings,
  });

  const columnsQuery = useQuery({
    queryKey: ["admin", "monday-vro-board-columns", configId, selectedBoardId],
    enabled: Boolean(configId && selectedBoardId),
    queryFn: async () => readJson<BoardColumnsResponse>(
      await tenantFetch(`/api/admin/monday-vro/boards/${encodeURIComponent(selectedBoardId)}/columns`),
    ),
  });
  const columns = columnsQuery.data?.columns || [];
  const modeledValueColumns = columns.filter(column =>
    ["numbers", "numeric", "formula", "rating"].includes(column.type.toLowerCase()) &&
    !/^(realized financial value|finance[- ]validated cash|actual realized value)(?:\s*\([^)]*\))?$/i.test(column.title.trim()),
  );
  const evaluationNoteColumns = columns.filter(column =>
    ["text", "long_text", "rich_text", "status"].includes(column.type.toLowerCase()),
  );

  useEffect(() => {
    if (!modeledColumnId && columns.length) {
      const match = columns.find(column => column.title === "Modeled Value at Current Delivery Health");
      if (match) setModeledColumnId(match.id);
    }
    if (!notesColumnId && columns.length) {
      const match = columns.find(column => column.title === "Evaluation Summary & AI Notes");
      if (match) setNotesColumnId(match.id);
    }
  }, [columns, modeledColumnId, notesColumnId]);

  const activeEndpointForBoard = useMemo(() => setup?.endpoints.find(endpoint => {
    if (!endpoint.enabled) return false;
    try { return JSON.parse(endpoint.eventTypes || "{}").boardId === selectedBoardId; }
    catch { return false; }
  }), [setup?.endpoints, selectedBoardId]);

  const buildMappingPayload = () => {
    if (!selectedAdapterId || !selectedBoardId) throw new Error("Choose a Monday connection and board.");
    const columns: Record<string, { targetField: string }> = {};
    if (modeledColumnId) columns[modeledColumnId] = { targetField: "modeledValue" };
    if (notesColumnId) {
      if (columns[notesColumnId]) throw new Error("A Monday column can only be mapped once.");
      columns[notesColumnId] = { targetField: "evaluationNotes" };
    }
    for (const mapping of extraFieldMappings) {
      if (!mapping.columnId || !mapping.targetField) continue;
      if (columns[mapping.columnId]) throw new Error("A Monday column can only be mapped once.");
      if (Object.values(columns).some(entry => entry.targetField === mapping.targetField)) {
        throw new Error("An ontology field can only be mapped once.");
      }
      columns[mapping.columnId] = { targetField: mapping.targetField };
    }
    if (!Object.keys(columns).length) throw new Error("Choose at least one Monday column mapping.");
    return {
      adapterId: selectedAdapterId,
      boardId: selectedBoardId,
      entityType,
      ...(methodologyRequired && methodology ? { methodology } : {}),
      columns,
    };
  };

  const previewMutation = useMutation({
    mutationFn: async (input: { payload: ReturnType<typeof buildMappingPayload>; fingerprint: string }) => ({
      preview: await readJson<VroMappingPreviewSummary>(
        await tenantFetch("/api/admin/monday-vro/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input.payload),
        }),
      ),
      fingerprint: input.fingerprint,
    }),
    onSuccess: result => {
      setMappingPreview(result.preview);
      setMappingPreviewFingerprint(result.fingerprint);
      toast.success("Read-only Monday mapping preview is ready.");
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not preview the Monday mapping."),
  });
  const mappingPreviewIsCurrent = Boolean(mappingPreview && mappingPreviewFingerprint === mappingFingerprint);
  const previewMapping = () => {
    try {
      previewMutation.mutate({ payload: buildMappingPayload(), fingerprint: mappingFingerprint });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not prepare the Monday mapping.");
    }
  };

  const registerMutation = useMutation({
    mutationFn: async () => {
      const payload = buildMappingPayload();
      return readJson<{ boardName: string; webhookCount: number }>(
        await tenantFetch("/api/admin/monday-vro/webhooks/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      );
    },
    onSuccess: async result => {
      toast.success(`Connected ${result.boardName}: ${result.webhookCount} column updates registered.`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-setup", configId] });
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not register Monday updates."),
  });

  const disconnectMutation = useMutation({
    mutationFn: async (endpointId: string) => readJson(
      await tenantFetch(`/api/admin/monday-vro/webhooks/${encodeURIComponent(endpointId)}`, { method: "DELETE" }),
    ),
    onSuccess: async () => {
      toast.success("Monday webhook disconnected.");
      await queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-setup", configId] });
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not disconnect Monday."),
  });

  const setupError = setupQuery.error instanceof Error ? setupQuery.error.message : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8" data-testid="monday-vro-integration-page">
      <RouteBreadcrumb />
      <header>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-2 text-blue-700"><Network className="h-5 w-5" /></div>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Monday API</h1>
              <p className="text-sm text-slate-600">Manage the live Monday connection and temporal updates.</p>
            </div>
          </div>
          <Link href="/admin/import-center" className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
            Open Import Center
          </Link>
        </div>
      </header>

      {setupQuery.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Reading Monday boards and connection status…</div>
      ) : setupError ? (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div><strong>Monday setup could not be loaded.</strong><p className="mt-1">{setupError}</p></div>
        </div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Connection status</CardTitle>
              <CardDescription>The API token is used server-side. It is never shown in this screen or saved in the mapping.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Badge variant="outline" className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Monday API connected
              </Badge>
              <Badge variant="outline" className={setup?.callbackConfigured
                ? "gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-800"
                : "gap-1.5 border-amber-200 bg-amber-50 text-amber-800"}>
                {setup?.callbackConfigured ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                {setup?.callbackConfigured ? "Published callback configured" : "Published callback URL missing"}
              </Badge>
              <span className="self-center text-sm text-slate-500">{setup?.boards.length || 0} boards available to this Monday account</span>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Board and field mapping</CardTitle>
              <CardDescription>Map Monday columns to shared VRO ontology fields. Values are stored as source evidence; Finance actuals, approval decisions, and lifecycle status are not overwritten.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Monday API connection
                <select className={selectClass} value={selectedAdapterId} onChange={event => setAdapterId(event.target.value)} data-testid="select-monday-adapter">
                  {setup?.adapters.map(adapter => <option key={adapter.id} value={adapter.id}>{adapter.name}</option>)}
                </select>
              </label>
              {methodologyRequired ? (
                <label className="text-sm font-medium text-slate-700">
                  {entityType === "project" ? "Project delivery methodology (optional for general projects)" : "Native plan methodology"}
                  <select className={selectClass} value={methodology} onChange={event => {
                    const next = event.target.value as typeof methodology;
                    setMethodology(next);
                    setExtraFieldMappings(current => current.filter(mapping =>
                      !(next === "waterfall" ? safeFields : waterfallFields).has(mapping.targetField),
                    ));
                  }} data-testid="select-monday-project-methodology">
                    {entityType === "project" && <option value="">No native plan profile</option>}
                    {!entityType.startsWith("safe_") && <option value="waterfall">Waterfall</option>}
                    {!entityType.startsWith("waterfall_") && <option value="safe">SAFe</option>}
                  </select>
                </label>
              ) : null}
              <label className="text-sm font-medium text-slate-700">
                Monday board
                <select className={selectClass} value={selectedBoardId} onChange={event => {
                  setBoardId(event.target.value);
                  setModeledColumnId("");
                  setNotesColumnId("");
                  setExtraFieldMappings([]);
                }} data-testid="select-monday-board">
                  {setup?.boards.map(board => <option key={board.id} value={board.id}>{board.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">
                Monday records represent
                <select className={selectClass} value={entityType} onChange={event => {
                  const next = event.target.value;
                  setEntityType(next);
                  if (next.startsWith("waterfall_")) setMethodology("waterfall");
                  else if (next.startsWith("safe_")) setMethodology("safe");
                  setExtraFieldMappings([]);
                }} data-testid="select-monday-entity-type">
                  {ontologyQuery.data?.entityTypes.map(entity => (
                    <option key={entity.entityType} value={entity.entityType}>{entity.entityType.replaceAll("_", " ")}</option>
                  ))}
                </select>
              </label>
              <div className="text-sm text-slate-600 md:pt-6">
                {columnsQuery.isLoading ? "Loading board columns…" : columnsQuery.error instanceof Error ? columnsQuery.error.message : `${columns.length} columns found`}
                {ontologyQuery.error instanceof Error ? <span className="block text-amber-800">{ontologyQuery.error.message}</span> : null}
              </div>
              <label className="text-sm font-medium text-slate-700">
                Modeled value
                <select className={selectClass} value={modeledColumnId} onChange={event => setModeledColumnId(event.target.value)} disabled={columnsQuery.isLoading || !columns.length} data-testid="select-modeled-value-column">
                  <option value="">Choose a Monday column</option>
                  {modeledValueColumns.map(column => <option key={column.id} value={column.id}>{column.title} · {column.type}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">
                Evaluation notes
                <select className={selectClass} value={notesColumnId} onChange={event => setNotesColumnId(event.target.value)} disabled={columnsQuery.isLoading || !columns.length} data-testid="select-evaluation-notes-column">
                  <option value="">Choose a Monday column</option>
                  {evaluationNoteColumns.map(column => <option key={column.id} value={column.id}>{column.title} · {column.type}</option>)}
                </select>
              </label>
              <section className="space-y-3 md:col-span-2" aria-label="Additional Monday to VRO field mappings">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">Additional ontology fields</h3>
                    <p className="text-xs text-slate-500">
                      Use the shared ontology catalog. Relationship values must resolve to one exact canonical ID or stable source locator in this tenant.
                      {entityType === "project" ? " Waterfall and SAFe fields and typed links remain profile-specific." : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setExtraFieldMappings(current => [...current, { columnId: "", targetField: "" }])}
                    disabled={!columns.length || !entityTargets.length || extraFieldMappings.length >= 18}
                  >
                    <Plus className="mr-2 h-4 w-4" />Add field mapping
                  </Button>
                </div>
                {extraFieldMappings.map((mapping, index) => {
                  const takenFields = extraFieldMappings
                    .filter((_, mappingIndex) => mappingIndex !== index)
                    .map(entry => entry.targetField)
                    .filter(Boolean);
                  const usedColumns = [
                    modeledColumnId,
                    notesColumnId,
                    ...extraFieldMappings.filter((_, mappingIndex) => mappingIndex !== index).map(entry => entry.columnId),
                  ].filter(Boolean);
                  return (
                    <div key={index} className="grid items-end gap-3 rounded-md border border-slate-200 p-3 md:grid-cols-[1fr_1fr_auto]">
                      <label className="text-sm font-medium text-slate-700">
                        Monday column
                        <select className={selectClass} value={mapping.columnId} onChange={event => setExtraFieldMappings(current => current.map((entry, mappingIndex) => mappingIndex === index ? { ...entry, columnId: event.target.value } : entry))}>
                          <option value="">Choose a column</option>
                          {columns.map(column => <option key={column.id} value={column.id} disabled={usedColumns.includes(column.id)}>{column.title} · {column.type}</option>)}
                        </select>
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        VRO field
                        <select className={selectClass} value={mapping.targetField} onChange={event => setExtraFieldMappings(current => current.map((entry, mappingIndex) => mappingIndex === index ? { ...entry, targetField: event.target.value } : entry))}>
                          <option value="">Choose a VRO field</option>
                          {entityTargets.map(field => <option key={field.key} value={field.key} disabled={takenFields.includes(field.key)}>{field.label}{field.protected ? " · protected review" : ""} · {field.kind}</option>)}
                        </select>
                      </label>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setExtraFieldMappings(current => current.filter((_, mappingIndex) => mappingIndex !== index))} aria-label={`Remove field mapping ${index + 1}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </section>
              <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={previewMapping}
                  disabled={previewMutation.isPending || !setup?.adapters.length || !selectedBoardId ||
                    (!modeledColumnId && !notesColumnId && !extraFieldMappings.some(mapping => mapping.columnId && mapping.targetField)) ||
                    Boolean(modeledColumnId && modeledColumnId === notesColumnId)}
                  data-testid="button-preview-monday-mapping"
                >
                  {previewMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                  Preview mapping
                </Button>
                <Button
                  onClick={() => registerMutation.mutate()}
                  disabled={registerMutation.isPending || !setup?.adapters.length || !selectedBoardId ||
                    (!modeledColumnId && !notesColumnId && !extraFieldMappings.some(mapping => mapping.columnId && mapping.targetField)) ||
                    (modeledColumnId && modeledColumnId === notesColumnId) || Boolean(activeEndpointForBoard) ||
                    !mappingPreviewIsCurrent}
                  data-testid="button-register-monday-webhooks"
                >
                  {registerMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                  Register mapped updates
                </Button>
                {activeEndpointForBoard && <span className="text-sm text-emerald-700">This board already has an active webhook.</span>}
                {!setup?.adapters.length && <span role="alert" className="text-sm text-amber-800">No Monday API connection is registered for this workspace.</span>}
              </div>
              {mappingPreview && (
                <section className="space-y-4 rounded-lg border border-slate-200 p-4 md:col-span-2" aria-labelledby="monday-mapping-preview-heading" data-testid="monday-mapping-preview">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 id="monday-mapping-preview-heading" className="font-semibold text-slate-900">Read-only mapping preview</h3>
                      <p className="mt-1 text-sm text-slate-600">
                        {mappingPreview.boardName ?? "Monday board"} · {mappingPreview.totalRows} items scanned · ontology {mappingPreview.ontologyVersion ?? "current"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline">{mappingPreview.totalRows} total</Badge>
                      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">{mappingPreview.mappedRows} mapped</Badge>
                      <Badge variant="outline" className={mappingPreview.rejectedRows ? "border-red-200 bg-red-50 text-red-800" : ""}>{mappingPreview.rejectedRows} quarantined</Badge>
                    </div>
                  </div>
                  {!mappingPreviewIsCurrent && <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">The board or mapping changed after this preview. Preview again before registering.</p>}
                  {mappingPreview.limited && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This preview reached the {mappingPreview.sourceLimit?.toLocaleString() ?? "configured"}-item safety limit. Remaining board items were not checked.</p>}
                  <p className="text-sm text-slate-600">No source data, Business Case lifecycle state, attachments, or Finance approvals are changed by preview. Empty mapped values are left out; rows with unresolved relationships or missing measurement context are quarantined.</p>
                  <VroMappingPreviewRows rows={mappingPreview.preview} />
                </section>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Webhook registrations</CardTitle>
              <CardDescription>Webhook events are authenticated, re-read from Monday, and recorded as tenant-scoped VRO updates.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {!setup?.endpoints.length ? (
                <p className="text-sm text-slate-500">No Monday webhook is registered yet.</p>
              ) : setup.endpoints.map(endpoint => (
                <div key={endpoint.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                  <div>
                    <div className="font-medium text-slate-900">{endpoint.name}</div>
                    <div className="text-xs text-slate-500">{endpoint.endpointPath}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={endpoint.enabled ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200"}>
                      {endpoint.enabled ? "Connected" : "Disconnected"}
                    </Badge>
                    {endpoint.enabled && (
                      <Button variant="outline" size="sm" onClick={() => disconnectMutation.mutate(endpoint.id)} disabled={disconnectMutation.isPending}>
                        {disconnectMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unplug className="mr-2 h-4 w-4" />}
                        Disconnect
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card data-testid="vro-temporal-graph-inspector">
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle className="text-base">VRO temporal graph</CardTitle>
                <CardDescription>
                  Inspect source records, mapped facts, relationships, and recorded history in this Allianz workspace.
                  This view shows persisted records only; it does not treat unmapped Monday items as approved VRO records.
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={() => graphQuery.refetch()} disabled={graphQuery.isFetching}>
                {graphQuery.isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                Refresh graph
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {graphQuery.isError ? (
                <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {graphQuery.error instanceof Error ? graphQuery.error.message : "The graph could not be loaded."}
                </p>
              ) : graphQuery.isLoading ? (
                <p className="text-sm text-slate-500">Loading persisted graph records…</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2 text-sm">
                    <Badge variant="outline">{graphQuery.data?.entities.length || 0} entities</Badge>
                    <Badge variant="outline">{graphQuery.data?.relationships.length || 0} relationships</Badge>
                    <Badge variant="outline">{graphQuery.data?.facts.length || 0} facts</Badge>
                    <span className="self-center text-xs text-slate-500">{graphQuery.data?.scope}</span>
                  </div>
                  {!graphQuery.data?.entities.length ? (
                    <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                      No graph entities have been projected yet. A saved Monday mapping alone does not create graph records.
                    </p>
                  ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-800">Entities</h3>
                        {graphQuery.data.entities.map(entity => (
                          <div key={entity.id} className="rounded-md border border-slate-200 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-slate-900">{entity.display_name}</span>
                              <Badge variant="outline">{entity.entity_type.replaceAll("_", " ")}</Badge>
                            </div>
                            <p className="mt-1 break-all text-xs text-slate-500">{entity.canonical_key}</p>
                          </div>
                        ))}
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-800">Recorded facts</h3>
                        {!graphQuery.data.facts.length ? (
                          <p className="text-sm text-slate-500">No facts are recorded for these entities yet.</p>
                        ) : graphQuery.data.facts.map(fact => (
                          <div key={fact.id} className="rounded-md border border-slate-200 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-slate-900">{fact.property_key.replaceAll(/([A-Z])/g, " $1")}</span>
                              <Badge variant="outline">{fact.fact_type.replaceAll("_", " ")}</Badge>
                            </div>
                            <p className="mt-1 break-words text-sm text-slate-700">
                              {typeof fact.value === "string" || typeof fact.value === "number" ? String(fact.value) : JSON.stringify(fact.value)}
                            </p>
                            <p className="mt-1 break-all text-xs text-slate-500">
                              {fact.source_system} · {fact.source_record_key} · mapping {fact.mapping_version} · recorded {new Date(fact.recorded_at).toLocaleString()}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {graphQuery.data?.relationships.length ? (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-slate-800">Relationships</h3>
                      {graphQuery.data.relationships.map(relationship => (
                        <div key={relationship.id} className="break-all rounded-md border border-slate-200 p-3 text-xs text-slate-600">
                          {relationship.subject_entity_id} <span className="font-semibold text-slate-900">{relationship.predicate}</span> {relationship.object_entity_id}
                          <span className="ml-2 text-slate-500">· {relationship.source_system} · {new Date(relationship.recorded_at).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
