import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, Network, Plus, RefreshCw, Trash2, Unplug } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetchForConfig } from "@/lib/queryClient";
import { RouteBreadcrumb } from "@/components/RouteBreadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { VroMappingPreviewRows } from "@/components/vro/VroMappingPreviewRows";
import type { VroMappingPreviewSummary } from "@shared/vroMappingPreview";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import type { OpportunityGatekeeperCapture } from "@shared/opportunityGatekeeper";
import { formatFiniteNumber } from "@/lib/formatters";

type SetupResponse = {
  tokenConfigured: boolean;
  callbackConfigured: boolean;
  callbackMode: "development-test" | "published";
  adapters: Array<{
    id: string;
    name: string;
    status: string | null;
    mapping: unknown;
    workForm: { boardId: string; state: string; updatedAt: string; formUrl: string } | null;
  }>;
  boards: Array<{ id: string; name: string; state: string; kind: string; workspaceId: string | null; workspaceName: string | null }>;
  endpoints: Array<{ id: string; name: string; enabled: boolean; endpointPath: string; eventTypes: string | null; createdAt: string | null }>;
};

type WorkFormSetupResponse = {
  state: string;
  boardId: string;
  mappedQuestionCount: number;
  formUrl: string;
  activation: "unverified";
  decisionMirror: "verified";
};

type MondayConnectionVerificationResponse = {
  verified: true;
  userId: string;
  userName: string;
  accountId: string;
  accountName: string;
  verifiedAt: string;
};

type PendingOpportunityReview = {
  id: string;
  board_id: string;
  item_id: string;
  item_name: string;
  status: "pending_review" | "approved";
  approved_entity_id: string | null;
  graph_projection_status: "pending" | "failed" | "succeeded" | "not_required";
  source_revision: string;
  mapping_version: string;
  candidate_snapshot: {
    values?: Array<{ targetField: string; value: unknown; factType?: string }>;
  };
  gatekeeper_output?: OpportunityGatekeeperCapture | null;
  created_at: string;
};

function getPendingOpportunityTitle(review: PendingOpportunityReview): string {
  const title = review.candidate_snapshot.values?.find(value => value.targetField === "title")?.value;
  return typeof title === "string" && title.trim() ? title.trim() : review.item_name;
}

type PendingDecisionSync = {
  id: string;
  item_name: string;
  item_id: string;
  status: "approved" | "rejected";
  decision_sync_status: "pending" | "failed" | "synced";
  decision_sync_error: string | null;
  graph_projection_status: "pending" | "failed" | "succeeded" | "not_required";
  graph_projection_error: string | null;
  reviewed_at: string | null;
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

type GraphResetCounts = {
  entities: number;
  entityVersions: number;
  facts: number;
  relationships: number;
};

type GraphResetPreview = {
  counts: GraphResetCounts;
  approvedReviewsToRequeue: number;
  confirmationPhrase: string;
  scope: string;
  reversible: false;
  preservedData: string[];
};

type GraphResetResponse = {
  ok: boolean;
  deleted: GraphResetCounts;
  approvedReviewsQueuedForReprojection: number;
  message: string;
};

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body as T;
}

const selectClass = "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200";

export default function MondayVroIntegrationPage() {
  return <MondayVroIntegrationView />;
}

export function MondayVroIntegrationView({ embedded = false }: { embedded?: boolean } = {}) {
  const { id: configId } = useCompanyConfig();
  const configResolved = useCompanyConfigResolved();
  const isAllianzWorkspace = configResolved && configId === ALLIANZ_VRO_CONFIG_ID;
  const queryClient = useQueryClient();
  const [adapterId, setAdapterId] = useState("");
  const [boardId, setBoardId] = useState("");
  const [entityType, setEntityType] = useState("opportunity");
  const [methodology, setMethodology] = useState<"waterfall" | "safe" | "">("");
  const [includeItemCreated, setIncludeItemCreated] = useState(true);
  const [modeledColumnId, setModeledColumnId] = useState("");
  const [notesColumnId, setNotesColumnId] = useState("");
  const [extraFieldMappings, setExtraFieldMappings] = useState<ExtraFieldMapping[]>([]);
  const [mappingPreview, setMappingPreview] = useState<VroMappingPreviewSummary | null>(null);
  const [mappingPreviewFingerprint, setMappingPreviewFingerprint] = useState("");
  const [graphResetPreview, setGraphResetPreview] = useState<GraphResetPreview | null>(null);
  const [graphResetConfirmation, setGraphResetConfirmation] = useState("");

  const setupQuery = useQuery({
    queryKey: ["admin", "monday-vro-setup", configId],
    enabled: isAllianzWorkspace,
    queryFn: async () => readJson<SetupResponse>(await tenantFetchForConfig(configId, "/api/vro/monday-integration/setup")),
  });
  const opportunityReviewsQuery = useQuery({
    queryKey: ["admin", "monday-vro-opportunity-reviews", configId],
    enabled: isAllianzWorkspace,
    queryFn: async () => readJson<{ reviews: PendingOpportunityReview[] }>(
      await tenantFetchForConfig(configId, "/api/vro/monday-integration/opportunity-reviews"),
    ),
    refetchInterval: 15_000,
  });
  const decisionSyncsQuery = useQuery({
    queryKey: ["admin", "monday-vro-decision-syncs", configId],
    enabled: isAllianzWorkspace,
    queryFn: async () => readJson<{ decisions: PendingDecisionSync[] }>(
      await tenantFetchForConfig(configId, "/api/vro/monday-integration/decision-syncs"),
    ),
    refetchInterval: 15_000,
  });
  const setup = setupQuery.data;
  const ontologyQuery = useQuery({
    queryKey: ["admin", "vro-import-center-ontology", configId],
    enabled: isAllianzWorkspace,
    queryFn: async () => readJson<ImportOntologyResponse>(await tenantFetchForConfig(configId, "/api/vro/import-center/ontology")),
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
    enabled: isAllianzWorkspace,
    queryFn: async () => readJson<GraphResponse>(await tenantFetchForConfig(configId, "/api/vro-portfolio/graph?limit=50")),
    refetchOnWindowFocus: true,
  });

  const selectedAdapterId = adapterId || setup?.adapters[0]?.id || "";
  const selectedBoardId = boardId ||
    setup?.adapters.find(adapter => adapter.id === selectedAdapterId)?.workForm?.boardId ||
    setup?.boards.find(board => board.name === "VRO Opportunities & Business Cases")?.id ||
    setup?.boards[0]?.id || "";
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
    enabled: Boolean(isAllianzWorkspace && selectedBoardId),
    queryFn: async () => readJson<BoardColumnsResponse>(
      await tenantFetchForConfig(configId, `/api/vro/monday-integration/boards/${encodeURIComponent(selectedBoardId)}/columns`),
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
      includeItemCreated,
    };
  };

  const previewMutation = useMutation({
    mutationFn: async (input: { payload: ReturnType<typeof buildMappingPayload>; fingerprint: string }) => ({
      preview: await readJson<VroMappingPreviewSummary>(
        await tenantFetchForConfig(configId, "/api/vro/monday-integration/preview", {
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
      return readJson<{
        boardName: string;
        webhookCount: number;
        itemCreatedWebhookRegistered: boolean;
        changeWebhookRegistered: boolean;
        mappedColumnCount: number;
      }>(
        await tenantFetchForConfig(configId, "/api/vro/monday-integration/webhooks/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      );
    },
    onSuccess: async result => {
      const coverage = [
        result.changeWebhookRegistered ? `${result.mappedColumnCount} mapped fields` : null,
        result.itemCreatedWebhookRegistered ? "new items and WorkForm submissions" : null,
      ].filter(Boolean).join(" plus ");
      toast.success(`Connected ${result.boardName}: ${coverage} (${result.webhookCount} secure webhooks).`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-setup", configId] });
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not register Monday updates."),
  });

  const connectionVerificationMutation = useMutation({
    mutationFn: async () => readJson<MondayConnectionVerificationResponse>(
      await tenantFetchForConfig(configId, "/api/vro/monday-integration/verify-connection", {
        method: "POST",
      }),
    ),
    onSuccess: result => toast.success(
      `Verified ${result.accountName || "Monday account"} (${result.accountId}) for ${result.userName || result.userId}.`,
    ),
    onError: error => toast.error(error instanceof Error ? error.message : "Could not verify the Monday account."),
  });

  const workFormSetupMutation = useMutation({
    mutationFn: async () => readJson<WorkFormSetupResponse>(
      await tenantFetchForConfig(configId, "/api/vro/monday-integration/workforms/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adapterId: selectedAdapterId }),
      }),
    ),
    onSuccess: async result => {
      toast.success(`${result.mappedQuestionCount} WorkForm questions and human-decision mirror columns verified. Check activation before sharing the form.`);
      await queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-setup", configId] });
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not set up the Allianz VRO WorkForm."),
  });

  const retryDecisionSyncMutation = useMutation({
    mutationFn: async (reviewId: string) => readJson<{
      ok: boolean;
      decisionSync: {
        status: "synced" | "failed";
        message: string;
        decisionSyncStatus: "synced" | "failed" | "pending";
        graphProjectionStatus: "pending" | "failed" | "succeeded" | "not_required";
      };
    }>(
      await tenantFetchForConfig(configId, `/api/vro/monday-integration/opportunity-reviews/${encodeURIComponent(reviewId)}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    ),
    onSuccess: async result => {
      if (result.decisionSync.status === "synced") toast.success(result.decisionSync.message);
      else toast.error(result.decisionSync.message);
      await queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-decision-syncs", configId] });
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not retry the Monday decision mirror."),
  });

  const previewGraphResetMutation = useMutation({
    mutationFn: async () => readJson<GraphResetPreview>(
      await tenantFetchForConfig(configId, "/api/vro/monday-integration/graph-reset-preview"),
    ),
    onSuccess: preview => {
      setGraphResetPreview(preview);
      setGraphResetConfirmation("");
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not preview the graph reset."),
  });

  const resetGraphMutation = useMutation({
    mutationFn: async () => {
      if (!graphResetPreview) throw new Error("Preview the current graph before resetting it.");
      return readJson<GraphResetResponse>(
        await tenantFetchForConfig(configId, "/api/vro/monday-integration/graph-reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            confirmationPhrase: graphResetPreview.confirmationPhrase,
            expectedPreview: {
              counts: graphResetPreview.counts,
              approvedReviewsToRequeue: graphResetPreview.approvedReviewsToRequeue,
            },
          }),
        }),
      );
    },
    onSuccess: async result => {
      toast.success(`${result.message} ${result.approvedReviewsQueuedForReprojection} approved review(s) can be explicitly reprojected.`);
      setGraphResetPreview(null);
      setGraphResetConfirmation("");
      await Promise.all([
        graphQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-decision-syncs", configId] }),
      ]);
    },
    onError: error => {
      setGraphResetPreview(null);
      setGraphResetConfirmation("");
      toast.error(error instanceof Error ? error.message : "The graph was not reset. Preview it again before retrying.");
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: async (endpointId: string) => readJson(
      await tenantFetchForConfig(configId, `/api/vro/monday-integration/webhooks/${encodeURIComponent(endpointId)}`, { method: "DELETE" }),
    ),
    onSuccess: async () => {
      toast.success("Monday webhook disconnected.");
      await queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-setup", configId] });
    },
    onError: error => toast.error(error instanceof Error ? error.message : "Could not disconnect Monday."),
  });

  const setupError = setupQuery.error instanceof Error ? setupQuery.error.message : null;

  return (
    <div className={embedded ? "space-y-6" : "mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8"} data-testid="monday-vro-integration-page">
      {!embedded && <RouteBreadcrumb />}
      {configResolved && !isAllianzWorkspace && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Select the Allianz VRO workspace to use this Monday integration. Requests are paused for other workspaces.
        </p>
      )}
      {!embedded && <header>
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
      </header>}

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
                <CheckCircle2 className="h-3.5 w-3.5" /> Monday boards readable
              </Badge>
              <Badge variant="outline" className={setup?.callbackConfigured
                ? setup.callbackMode === "development-test"
                  ? "gap-1.5 border-amber-200 bg-amber-50 text-amber-800"
                  : "gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-800"
                : "gap-1.5 border-amber-200 bg-amber-50 text-amber-800"}>
                {setup?.callbackConfigured ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                {setup?.callbackConfigured
                  ? setup.callbackMode === "development-test" ? "Development test callback configured" : "Published callback configured"
                  : "Published callback URL missing"}
              </Badge>
              <span className="self-center text-sm text-slate-500">{setup?.boards.length || 0} boards readable by this token</span>
              <Button
                variant="outline"
                onClick={() => connectionVerificationMutation.mutate()}
                disabled={!isAllianzWorkspace || connectionVerificationMutation.isPending}
                data-testid="button-verify-monday-account"
              >
                {connectionVerificationMutation.isPending
                  ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  : <RefreshCw className="mr-2 h-4 w-4" />}
                {connectionVerificationMutation.isPending ? "Verifying account…" : "Verify account identity"}
              </Button>
              {connectionVerificationMutation.data?.verified ? (
                <p className="w-full text-sm text-emerald-800" role="status" data-testid="monday-account-verified">
                  Verified {connectionVerificationMutation.data.userName || connectionVerificationMutation.data.userId}
                  {" · "}{connectionVerificationMutation.data.accountName || "Monday account"}
                  {" · Account ID "}{connectionVerificationMutation.data.accountId}
                </p>
              ) : (
                <p className="w-full text-xs text-slate-500">Account identity has not been verified in this session.</p>
              )}
            </CardContent>
          </Card>

          <Card data-testid="monday-vro-workform-setup">
            <CardHeader>
              <CardTitle className="text-base">Project Opportunity WorkForm</CardTitle>
              <CardDescription>
              Provision or verify the Monday-native intake form. Required fields are title, description, business segment and opportunity type; estimates and supporting material remain optional. Form activation is managed separately in Monday; verify its status before sharing the link.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 text-sm">
                {setup?.adapters.find(adapter => adapter.id === selectedAdapterId)?.workForm ? (
                  <>
                    <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
                      Mapped questions verified · activation not confirmed
                    </Badge>
                    <p className="text-xs text-slate-500">
                      Response board {setup.adapters.find(adapter => adapter.id === selectedAdapterId)?.workForm?.boardId}
                    </p>
                    <a
                      className="text-blue-700 underline"
                      href={setup.adapters.find(adapter => adapter.id === selectedAdapterId)!.workForm!.formUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open WorkForm
                    </a>
                  </>
                ) : (
                  <p className="text-slate-600">No verified WorkForm is saved for this Monday connection.</p>
                )}
              </div>
              <Button
                variant="outline"
                onClick={() => workFormSetupMutation.mutate()}
                disabled={!isAllianzWorkspace || !selectedAdapterId || workFormSetupMutation.isPending}
              >
                {workFormSetupMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                {workFormSetupMutation.isPending ? "Verifying…" : "Set up / verify WorkForm"}
              </Button>
            </CardContent>
          </Card>

          <Card data-testid="monday-vro-pending-opportunities">
            <CardHeader>
              <CardTitle className="text-base">Opportunity review and intake</CardTitle>
              <CardDescription>
                Pending submissions wait for human review. Approved submissions are projected into the graph and remain here until VRO Opportunity intake is complete.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {opportunityReviewsQuery.isError ? (
                <p role="alert" className="text-sm text-amber-800">
                  {opportunityReviewsQuery.error instanceof Error ? opportunityReviewsQuery.error.message : "Could not load staged submissions."}
                </p>
              ) : opportunityReviewsQuery.isLoading ? (
                <p className="text-sm text-slate-500">Loading staged submissions…</p>
              ) : opportunityReviewsQuery.data?.reviews.length ? (
                <div className="space-y-3">
                  {opportunityReviewsQuery.data.reviews.map(review => (
                    <article
                      key={review.id}
                      className={`rounded-md border p-3 ${review.status === "approved"
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-amber-200 bg-amber-50/50"}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-medium text-slate-900">{getPendingOpportunityTitle(review)}</h3>
                          <p className="mt-1 text-xs text-slate-600">
                            {review.status === "approved"
                              ? "Approved · in graph · VRO intake incomplete"
                              : "Pending human review"}
                            {" · Monday item "}{review.item_id}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={review.status === "approved"
                            ? "border-emerald-300 text-emerald-800"
                            : "border-amber-300 text-amber-800"}
                        >
                          {review.status === "approved" && review.graph_projection_status === "succeeded"
                            ? `In graph · ${review.approved_entity_id || "projected"}`
                            : review.graph_projection_status === "failed"
                              ? "Graph projection failed"
                              : review.status === "approved"
                                ? "Graph projection pending"
                                : "Not projected"}
                        </Badge>
                      </div>
                      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                        {(review.candidate_snapshot.values || [])
                          .filter(value => ["description", "businessSegment", "opportunityType", "agentFindings"].includes(value.targetField))
                          .slice(0, 4)
                          .map(value => (
                            <div key={value.targetField} className="min-w-0">
                              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{value.targetField}</dt>
                              <dd className="line-clamp-3 break-words text-xs text-slate-700">{String(value.value ?? "")}</dd>
                            </div>
                          ))}
                      </dl>
                      {review.gatekeeper_output && <div className="mt-3 rounded-md border border-amber-200 bg-white/70 p-3 text-xs text-slate-700">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <b>Gatekeeper output · advisory only</b>
                          <span className="text-[10px]">Execution not verified</span>
                        </div>
                        {review.gatekeeper_output.status === "validated"
                          ? <p className="mt-2">{review.gatekeeper_output.output.summary}
                              {" · Strategic fit: "}
                              {review.gatekeeper_output.output.strategicFit.score === null
                                ? "not scored"
                                : `${review.gatekeeper_output.output.strategicFit.score}/5`}
                              {" · "}
                              {review.gatekeeper_output.output.duplicateCandidates.length} duplicate candidate(s) require human review
                            </p>
                          : <p className="mt-2">Captured output did not match the approved Gatekeeper schema and is not used as a decision.</p>}
                      </div>}
                      <p className="mt-2 text-[10px] text-slate-500">
                        Mapping {review.mapping_version} · source revision {review.source_revision}
                      </p>
                      <Link
                        href={`/value-office?tab=opportunities&create=opportunity&mondayReview=${encodeURIComponent(review.id)}`}
                        className="mt-3 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        {review.status === "approved" ? "Continue Opportunity intake" : "Complete human review in Opportunity intake"}
                        {" "}<ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No opportunity submissions are waiting for review.</p>
              )}
            </CardContent>
          </Card>

          <Card data-testid="monday-vro-decision-syncs">
            <CardHeader>
              <CardTitle className="text-base">Human decision mirrors</CardTitle>
              <CardDescription>
                VRO approval and rejection are recorded separately from AI pre-validation. Unmirrored decisions remain visible here and can be retried.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {decisionSyncsQuery.isError ? (
                <p role="alert" className="text-sm text-amber-800">
                  {decisionSyncsQuery.error instanceof Error ? decisionSyncsQuery.error.message : "Could not load decision mirrors."}
                </p>
              ) : decisionSyncsQuery.isLoading ? (
                <p className="text-sm text-slate-500">Loading decision mirrors…</p>
              ) : decisionSyncsQuery.data?.decisions.length ? (
                <div className="space-y-3">
                  {decisionSyncsQuery.data.decisions.map(decision => (
                    <article key={decision.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50/50 p-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-medium text-slate-900">{decision.item_name}</h3>
                          <Badge variant="outline" className="border-amber-300 text-amber-800">
                            {decision.status} · Monday {decision.decision_sync_status} · graph {decision.graph_projection_status}
                          </Badge>
                        </div>
                        <p className="mt-1 break-words text-xs text-slate-600">
                          {decision.graph_projection_error || decision.decision_sync_error ||
                            `Monday item ${decision.item_id} is waiting for a retry.`}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => retryDecisionSyncMutation.mutate(decision.id)}
                        disabled={!isAllianzWorkspace || retryDecisionSyncMutation.isPending}
                      >
                        {retryDecisionSyncMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                        Retry mirror
                      </Button>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">All recorded human decisions are mirrored to Monday.</p>
              )}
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
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={includeItemCreated}
                    onChange={event => setIncludeItemCreated(event.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    data-testid="checkbox-monday-item-created-webhook"
                  />
                  Capture new items and WorkForm submissions
                </label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={previewMapping}
                  disabled={!isAllianzWorkspace || previewMutation.isPending || !setup?.adapters.length || !selectedBoardId ||
                    (!modeledColumnId && !notesColumnId && !extraFieldMappings.some(mapping => mapping.columnId && mapping.targetField)) ||
                    Boolean(modeledColumnId && modeledColumnId === notesColumnId)}
                  data-testid="button-preview-monday-mapping"
                >
                  {previewMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                  Preview mapping
                </Button>
                <Button
                  onClick={() => registerMutation.mutate()}
                  disabled={!isAllianzWorkspace || registerMutation.isPending || !setup?.adapters.length || !selectedBoardId ||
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
                  {mappingPreview.limited && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This preview reached the {mappingPreview.sourceLimit == null ? "configured" : formatFiniteNumber(mappingPreview.sourceLimit)}-item safety limit. Remaining board items were not checked.</p>}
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
                      <Button variant="outline" size="sm" onClick={() => disconnectMutation.mutate(endpoint.id)} disabled={!isAllianzWorkspace || disconnectMutation.isPending}>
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

          <Card data-testid="vro-temporal-graph-reset">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base text-red-800">
                <AlertCircle className="h-4 w-4" /> Reset projected graph
              </CardTitle>
              <CardDescription>
                This is a tenant-scoped, irreversible deletion of graph entities, versions, facts, and relationships. It preserves Monday submissions, source items, mappings, and human decisions. Approved Monday reviews will be queued for explicit reprojection, not replayed automatically.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {!graphResetPreview ? (
                <>
                  <p className="text-xs text-slate-600">
                    Scope: the selected Allianz development workspace only. Graph deletion is disabled in production.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => previewGraphResetMutation.mutate()}
                    disabled={!isAllianzWorkspace || previewGraphResetMutation.isPending}
                  >
                    {previewGraphResetMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                    Preview graph reset
                  </Button>
                </>
              ) : (
                <div className="space-y-3 rounded-md border border-red-200 bg-red-50 p-3">
                  <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                    <Badge variant="outline">{graphResetPreview.counts.entities} entities</Badge>
                    <Badge variant="outline">{graphResetPreview.counts.entityVersions} entity versions</Badge>
                    <Badge variant="outline">{graphResetPreview.counts.facts} facts</Badge>
                    <Badge variant="outline">{graphResetPreview.counts.relationships} relationships</Badge>
                    <Badge variant="outline">{graphResetPreview.approvedReviewsToRequeue} approved reviews to requeue</Badge>
                  </div>
                  <p className="text-xs font-medium text-red-900">
                    Scope: {graphResetPreview.scope}. This cannot be undone. Source submissions and mappings remain; approved review records will be marked for explicit reprojection.
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
                    {graphResetPreview.preservedData.map(value => <li key={value}>{value}</li>)}
                  </ul>
                  <label className="block text-xs font-medium text-slate-700">
                    Type {graphResetPreview.confirmationPhrase} to confirm
                    <input
                      className={selectClass}
                      value={graphResetConfirmation}
                      onChange={event => setGraphResetConfirmation(event.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => resetGraphMutation.mutate()}
                      disabled={!isAllianzWorkspace || graphResetConfirmation !== graphResetPreview.confirmationPhrase || resetGraphMutation.isPending}
                    >
                      {resetGraphMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                      Delete projected graph
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setGraphResetPreview(null);
                        setGraphResetConfirmation("");
                      }}
                      disabled={!isAllianzWorkspace || resetGraphMutation.isPending}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
