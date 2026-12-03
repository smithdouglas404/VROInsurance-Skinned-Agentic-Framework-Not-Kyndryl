import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { activeSkillPins, defaultValueSkillPins, suggestValueSkills, valueSkillProfile } from "@shared/valueSkillLibrary";
import type { ValueSkill } from "@shared/valueOperations";
import { calculateCaseFinancials, isOpportunityRecord, canCreateBusinessCaseFromOpportunity, hasCompletedGuidedDiscovery, canContinueGuidedDiscovery, projectOpportunityValidationIssues } from "@shared/businessCaseLifecycle";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { Link, useLocation, useSearch } from "wouter";
import { ALLIANZ_VRO_CONFIG_ID } from "@shared/vroAgent";
import { projectOpportunityTypeSchema } from "@shared/businessCaseLifecycle";
import type { BusinessCaseFinancials, BusinessCaseIntake, BusinessCaseLifecycle } from "@shared/businessCaseLifecycle";
import { getValueProjectPlanTemplate, VALUE_PROJECT_PLAN_TEMPLATES } from "@shared/valueProjectPlanTemplates";
import { DemoPersonaSwitcher } from "@/components/DemoPersonaSwitcher";
import { AsanaOpportunityIntake } from "@/components/value/AsanaOpportunityIntake";
import { useAsanaPlanningSync, AsanaCaseLink, linkAsanaOpportunity } from "@/components/value/AsanaPlanningSync";
import { applyAsanaPlanningFields } from "@shared/asanaOpportunitySync";
import { formatFiniteFixed, formatFiniteNumber, formatFinitePercent } from "@/lib/formatters";
import type { AsanaOpportunityPreview } from "@shared/asanaProjectOpportunity";
import { BusinessCaseProductDefinition } from "./BusinessCaseProductDefinition";
import { Activity, ArrowRight, ArrowUpRight, BookOpen, Check, CircleAlert, Download, FilePlus2, FileSpreadsheet, FileText, RefreshCw, Sparkles, Upload, Workflow } from "lucide-react";
import { LiveProjectKpis } from "@/components/value/LiveProjectKpis";
import { VroPlanningWorkbook } from "@/components/value/VroPlanningWorkbook";
import type { WorkbookCaseReview } from "@/lib/vroPlanningWorkbook";
import { unifiedWorkbenchRecordPath } from "@/lib/unifiedWorkbenchNavigation";
import { LifecycleWorkspaceProgress, LifecycleWorkspaceTabs, type LifecycleWorkspaceTab } from "@/components/value/LifecycleWorkspaceNavigation";
import { ProductManagementProjectCard } from "@/components/value/ProductManagementProjectCard";
import { BusinessCaseWorkbookMapper, type WorkbookMappingPayload, type WorkbookMappingTarget } from "@/components/value/BusinessCaseWorkbookMapper";
import {
  BUSINESS_CASE_WORKBOOK_TARGETS, applyBusinessCaseWorkbookMappings, businessCaseWorkbookIntakeValue,
  type BusinessCaseWorkbookCellMapping, type BusinessCaseWorkbookFieldPath,
} from "@shared/businessCaseWorkbook";

type ScenarioInputs = BusinessCaseFinancials & Required<Pick<BusinessCaseFinancials,
  "adoptionPct" | "containmentPct" | "handlingReductionPct" | "aiRunCostPerUnit" | "monthsToLaunch">>;
const scenarioBaseInputs = (financials: BusinessCaseFinancials): ScenarioInputs => ({
  ...financials,
  adoptionPct: financials.adoptionPct ?? 100,
  containmentPct: financials.containmentPct ?? 0,
  handlingReductionPct: financials.handlingReductionPct ?? 100,
  aiRunCostPerUnit: financials.aiRunCostPerUnit ?? 0,
  monthsToLaunch: financials.monthsToLaunch ?? 0,
});
const scenarioFieldGroups = [
  { title: "Financial assumptions", fields: [
    { key: "volume", label: "Annual eligible volume", min: 0, max: 1e9, step: 1 },
    { key: "unitCost", label: "Value per unit", min: 0, max: 1e6, step: 0.01 },
    { key: "expectedBenefitPct", label: "Expected benefit rate (%)", min: 0, max: 100, step: 1 },
    { key: "operatingCost", label: "Annual operating cost", min: 0, max: 1e12, step: 1 },
    { key: "cashConversionPct", label: "Cash conversion (%)", min: 0, max: 100, step: 1 },
    { key: "implementationCost", label: "Implementation investment", min: 0, max: 1e12, step: 1 },
  ] as const },
  { title: "Delivery and adoption", fields: [
    { key: "adoptionPct", label: "Adoption at scale (%)", min: 0, max: 100, step: 1 },
    { key: "containmentPct", label: "Contained / automated volume (%)", min: 0, max: 100, step: 1 },
    { key: "handlingReductionPct", label: "Handling reduction on remaining volume (%)", min: 0, max: 100, step: 1 },
    { key: "aiRunCostPerUnit", label: "AI run cost per contained unit", min: 0, max: 1e6, step: 0.01 },
    { key: "monthsToLaunch", label: "Months to go-live", min: 0, max: 60, step: 1 },
  ] as const },
];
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
    projectApprovalReviewId?: string;
    sourceDocuments: { id: string; filename: string; mimeType: string; fileSize: number; pageCount: number | null; originalAvailable: boolean; createdAt: string }[];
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
  canContribute: boolean;
  demoPersonaModeEnabled: boolean;
  demoPersonas: { id: string; actorId: string; name: string; title: string; role: "admin" | "cfo" | "editor" }[];
  activeDemoPersonaId: string | null;
};
type OpportunityChoice = {
  id: string;
  name: string;
  stage: string;
  version: number;
  intake: BusinessCaseIntake;
};
type OpportunityChoicesReply = {
  configId: string;
  canEdit: boolean;
  opportunities: OpportunityChoice[];
};

type PendingSourceDocument = {
  uploadId: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  pageCount: number | null;
  extractedText: string;
};
type PendingWorkbookImport = {
  sourceDocumentUploadId: string;
  sourceFileName: string;
  fileSha256: string;
  sheetName: string;
  headerRow: number;
  rowNumber: number;
  mappings: BusinessCaseWorkbookCellMapping[];
};
type WorkbookGraphProjectionStatus = {
  caseId: string;
  expectedVersion: number;
  status: "pending" | "projected" | "failed";
  projectedFields?: number;
  message?: string;
};

const newId = () => globalThis.crypto.randomUUID();
const OPPORTUNITY_TYPES = [
  ["innovation", "Innovation"],
  ["revenue-generating", "Revenue-generating"],
  ["cost-reduction", "Cost reduction"],
  ["efficiency", "Efficiency"],
] as const;
function emptyIntake(currency: string, library?: Pick<LifecycleReply, "skills" | "activeSkills">): BusinessCaseIntake {
  const skillBundle = library ? defaultValueSkillPins(library.skills, library.activeSkills) : [
    { skillId: "opportunity-discovery", version: "1.0", trigger: "After submission and material saved changes", dependsOn: [], responsibility: "Project Opportunity and Business Case planning" },
    { skillId: "benefit-assurance", version: "1", trigger: "Prepare the investment packet", dependsOn: ["opportunity-discovery"], responsibility: "Baseline, benefits and financial bridge" },
  ];
  return {
    name: "", problem: "", opportunityType: null, isRegulatory: false, indicativeReturnEstimate: "", valueRealizationStatement: "", valueMetricIdeas: "",
    intendedOutcome: "", sponsor: "", businessOwner: "", divisionId: "",
    portfolioId: null, valueStreamId: null, scope: "", alternatives: "Do nothing: maintain the current operating model.",
    dependencies: "", risksAndMitigations: "", regulatoryContext: [], accountingType: "undecided", investment: null, currency, documents: [],
    criteria: [
      { id: "strategic", name: "Strategic fit and investment objective", weight: 35, score: null, minimumScore: null, evidence: "" },
      { id: "economics", name: "Financial and total-cost case", weight: 35, score: null, minimumScore: null, evidence: "" },
      { id: "outcomes", name: "Customer, resilience or regulatory outcomes", weight: 30, score: null, minimumScore: null, evidence: "" },
    ],
    measures: [{
      id: newId(), objective: "", keyResult: "", kpi: "", category: "strategic",
      improvementDirection: "higher",
      baseline: 0, baselinePeriod: "", baselineReference: "", current: 0, target: 1, unit: "%", period: "Annual", targetDate: new Date().toISOString().slice(0, 10),
      owner: "", cadence: "quarterly", formula: "Define the numerator, denominator and reporting population.",
    }],
    financials: null,
    skillBundle,
    primarySkillId: skillBundle[0]?.skillId || null,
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
    "executive-review": "Executive review",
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

export function BusinessCaseLifecycle({ view = "all", workbench = false }: { view?: "all" | "opportunities" | "business-cases"; workbench?: boolean } = {}) {
  const company = useCompanyConfig();
  const configResolved = useCompanyConfigResolved();
  const queryClient = useQueryClient();
  const key = ["/api/business-case-lifecycle", { configId: company.id }];
  const [, setLocation] = useLocation();
  const search = useSearch();
  const mondayReviewId = new URLSearchParams(search).get("mondayReview");
  const data = useQuery<LifecycleReply>({
    queryKey: key,
    queryFn: () => requestJson("/api/business-case-lifecycle", undefined, company.id),
    enabled: configResolved && company.id === ALLIANZ_VRO_CONFIG_ID,
    staleTime: 10000,
  });
  const mondayReviewQuery = useQuery<{
    reviews: Array<{
      id: string;
      item_name: string;
      source_revision: string;
      mapping_version: string;
      candidate_snapshot?: { values?: Array<{ targetField: string; value: unknown }> };
    }>;
  }>({
    queryKey: ["monday-opportunity-reviews", company.id],
    queryFn: () => requestJson("/api/vro/monday-integration/opportunity-reviews", undefined, company.id),
    enabled: Boolean(mondayReviewId) && view === "opportunities" && configResolved && company.id === ALLIANZ_VRO_CONFIG_ID,
    staleTime: 0,
  });
  const opportunityChoices = useQuery<OpportunityChoicesReply>({
    queryKey: ["business-case-opportunities", company.id],
    queryFn: () => requestJson("/api/business-case-lifecycle/opportunities", undefined, company.id),
    enabled: configResolved && company.id === ALLIANZ_VRO_CONFIG_ID,
    staleTime: 10_000,
  });
  const [form, setForm] = useState<BusinessCaseIntake>(() => ({ ...emptyIntake(data.data?.currency || "EUR", data.data), entryPoint: view === "business-cases" ? "business-case" : "opportunity" }));
  const initialPinsLoaded = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("case"));
  const [selectedOpportunityId, setSelectedOpportunityId] = useState("");
  const [editing, setEditing] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<LifecycleWorkspaceTab>("overview");
  const [showRecordPicker, setShowRecordPicker] = useState(false);
  useEffect(() => { setWorkspaceTab("overview"); }, [selectedId, editing]);
  const [pendingAsanaSource, setPendingAsanaSource] = useState<{ taskGid: string; fingerprint: string } | null>(null);
  const [pendingAsanaReviewId, setPendingAsanaReviewId] = useState<string | null>(null);
  const [pendingMondayReviewId, setPendingMondayReviewId] = useState<string | null>(null);
  const [pendingMondayReview, setPendingMondayReview] = useState<{
    item_name: string;
    source_revision: string;
    mapping_version: string;
  } | null>(null);
  const [mondayReviewError, setMondayReviewError] = useState("");
  const [createAsanaAfterSave, setCreateAsanaAfterSave] = useState(false);
  const [asanaReviewError, setAsanaReviewError] = useState("");
  const asanaReviewId = new URLSearchParams(window.location.search).get("asanaReview");
  const reviewedAsanaId = useRef<string | null>(null);
  const asanaSync = useAsanaPlanningSync(company.id, company.id === ALLIANZ_VRO_CONFIG_ID && configResolved);
  const [pendingSourceDocuments, setPendingSourceDocuments] = useState<PendingSourceDocument[]>([]);
  const [showWorkbookMapper, setShowWorkbookMapper] = useState(false);
  const [pendingWorkbookImport, setPendingWorkbookImport] = useState<PendingWorkbookImport | null>(null);
  const [workbookGraphStatus, setWorkbookGraphStatus] = useState<WorkbookGraphProjectionStatus | null>(null);
  const [retryingWorkbookGraph, setRetryingWorkbookGraph] = useState(false);
  const [sourceUploadError, setSourceUploadError] = useState("");
  const [uploadingSource, setUploadingSource] = useState(false);
  const [sourceDocumentText, setSourceDocumentText] = useState<Record<string, string>>({});
  const [loadingSourceId, setLoadingSourceId] = useState<string | null>(null);
  const [downloadingSourceId, setDownloadingSourceId] = useState<string | null>(null);
  const [automaticDiscovery, setAutomaticDiscovery] = useState<{ caseId: string; status: "running" | "complete" | "failed"; message?: string } | null>(null);
  const processedMondayReview = useRef<string | null>(null);
  useEffect(() => {
    const reply = data.data;
    if (!reply || initialPinsLoaded.current) return;
    initialPinsLoaded.current = true;
    if (!selectedId) {
      const defaults = emptyIntake(reply.currency, reply);
      setForm(current => ({ ...current, skillBundle: defaults.skillBundle, primarySkillId: defaults.primarySkillId }));
      setSkillBundleConfirmed(false);
    }
  }, [data.data, selectedId, form.entryPoint]);
  const [addLink, setAddLink] = useState({ title: "", url: "", note: "" });
  const [scenarioInputs, setScenarioInputs] = useState<ScenarioInputs | null>(null);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [answerEvidenceDrafts, setAnswerEvidenceDrafts] = useState<Record<string, string>>({});
  const [answerSourceDrafts, setAnswerSourceDrafts] = useState<Record<string, string>>({});
  const [bundleError, setBundleError] = useState("");
  const [classificationConfirmed, setClassificationConfirmed] = useState(false);
  const [classificationError, setClassificationError] = useState("");
  const [selectedMeasureId, setSelectedMeasureId] = useState("");
  const [skillBundleConfirmed, setSkillBundleConfirmed] = useState(false);
  const [decisionNotes, setDecisionNotes] = useState("");
  const [contributionVote, setContributionVote] = useState<"approve" | "defer" | "reject" | "">("");
  const [contributionComment, setContributionComment] = useState("");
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
  const sourceOpportunityName = (id: string) =>
    data.data?.cases.find(item => item.lifecycle.caseId === id)?.businessCase.name || id;
  const selected = cases.find(c => c.lifecycle.caseId === selectedId) || (!editing ? cases[0] : undefined);
  const lifecycle = selected?.lifecycle;
  useEffect(() => {
    if (!lifecycle) {
      setWorkbookGraphStatus(null);
      return;
    }
    const event = lifecycle.events.find(item => item.type === "excel_workbook_mapped");
    const projection = (event?.snapshot as { workbookGraphProjection?: { status?: string; projectedFields?: number; message?: string } } | undefined)?.workbookGraphProjection;
    if (!event || !projection || !["pending", "projected", "failed"].includes(projection.status || "")) {
      setWorkbookGraphStatus(current => current?.caseId === lifecycle.caseId ? null : current);
      return;
    }
    setWorkbookGraphStatus({
      caseId: lifecycle.caseId,
      expectedVersion: lifecycle.version,
      status: projection.status as WorkbookGraphProjectionStatus["status"],
      projectedFields: projection.projectedFields,
      message: projection.message,
    });
  }, [lifecycle?.caseId, lifecycle?.version, lifecycle?.revision]);
  useEffect(() => {
    const prior = lifecycle?.contributions.find(item => item.actorId === data.data?.actorId);
    setContributionVote(prior?.vote || "");
    setContributionComment(prior?.comment || "");
  }, [lifecycle?.caseId, data.data?.actorId]);
  const earlyOpportunity = form.entryPoint === "opportunity" && (!lifecycle || isOpportunityRecord(lifecycle));
  const previouslyAttachedSourceCount = editing && lifecycle ? selected?.sourceDocuments.length || 0 : 0;
  const availableSourceSlots = Math.max(0, 5 - previouslyAttachedSourceCount - pendingSourceDocuments.length);
  const canEdit = data.data?.canEdit === true;
  const discoveryComplete = lifecycle ? hasCompletedGuidedDiscovery(lifecycle) : false;
  const canContinueDiscovery = lifecycle ? canContinueGuidedDiscovery(lifecycle) : false;
  const error = data.error?.message || operation.error?.message;
  const divisionName = (id: string) => data.data?.divisions.find(d => d.id === id)?.name || id;
  const valueStreamName = (id: string | null) => id ? data.data?.valueStreams.find(stream => stream.id === id)?.name || id : "";
  const linkedProject = useMemo(() => lifecycle?.projectId
    ? data.data?.projects.find(project => project.id === lifecycle.projectId) : undefined,
  [data.data?.projects, lifecycle?.projectId]);
  const editingAllowed = !lifecycle || (lifecycle.ownerActorId === data.data?.actorId &&
    !["approved", "converted"].includes(lifecycle.stage));
  const selectedMeasure = form.measures.find(measure => measure.id === selectedMeasureId) || form.measures[0];
  const workbookTargets: WorkbookMappingTarget[] = BUSINESS_CASE_WORKBOOK_TARGETS.map(target => ({
    key: target.key,
    label: target.label,
    kind: target.kind,
    options: target.key === "divisionId"
      ? (data.data?.divisions || []).map(item => ({ value: item.id, label: item.name }))
      : target.key === "portfolioId"
        ? (data.data?.portfolios || []).map(item => ({ value: item.id, label: item.name }))
      : target.key === "valueStreamId"
        ? (data.data?.valueStreams || []).map(item => ({ value: item.id, label: item.name }))
        : target.key === "currency"
          ? [{ value: form.currency, label: form.currency }]
          : "options" in target ? [...target.options] : undefined,
  }));
  const workbookCurrentValues = Object.fromEntries(BUSINESS_CASE_WORKBOOK_TARGETS.map(target => [
    target.key, businessCaseWorkbookIntakeValue(form, target.key),
  ]));
  const updateSelectedMeasure = (changes: Partial<BusinessCaseIntake["measures"][number]>) => {
    if (!selectedMeasure) return;
    updateForm("measures", form.measures.map(measure => measure.id === selectedMeasure.id ? { ...measure, ...changes } : measure));
  };
  const financials = form.financials;
  const skillSuggestions = data.data ? suggestValueSkills(data.data.skills, data.data.activeSkills, form) : [];
  const updateForm = <K extends keyof BusinessCaseIntake>(field: K, value: BusinessCaseIntake[K]) => {
    setForm(previous => {
      const next = { ...previous, [field]: value };
      if (field === "skillBundle" && next.primarySkillId &&
          !(value as BusinessCaseIntake["skillBundle"]).some(pin => pin.skillId === next.primarySkillId)) next.primarySkillId = null;
      return next;
    });
   if (["divisionId", "accountingType", "regulatoryContext", "opportunityType", "isRegulatory", "skillBundle", "primarySkillId"].includes(String(field))) setSkillBundleConfirmed(false);
  };
  const moveSkill = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= form.skillBundle.length) return;
    const moving = form.skillBundle[index], crossed = form.skillBundle[targetIndex];
    const breaksDependencyOrder = direction < 0
      ? moving.dependsOn.includes(crossed.skillId)
      : crossed.dependsOn.includes(moving.skillId);
    if (breaksDependencyOrder) {
      setBundleError("Keep each required skill dependency before the skill that depends on it.");
      return;
    }
    const next = [...form.skillBundle];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    updateForm("skillBundle", next);
    setBundleError("");
  };
  const uploadSourceDocument = async (file: File): Promise<PendingSourceDocument | null> => {
    setSourceUploadError("");
    if (previouslyAttachedSourceCount + pendingSourceDocuments.length >= 5) {
      setSourceUploadError("A Business Case can include up to five source documents.");
      return null;
    }
    setUploadingSource(true);
    try {
      const body = new FormData();
      body.append("document", file);
      const headers = new Headers({ "x-config-id": company.id });
      const response = await tenantFetch("/api/business-case-lifecycle/source-documents/parse", { method: "POST", headers, body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Upload failed (${response.status})`);
      const pending = result as PendingSourceDocument;
      setPendingSourceDocuments(previous => [...previous, pending]);
      return pending;
    } catch (error) {
      setSourceUploadError(error instanceof Error ? error.message : "Could not read the uploaded document.");
      return null;
    } finally {
      setUploadingSource(false);
    }
  };
  const applyWorkbookMapping = async (payload: WorkbookMappingPayload) => {
    const typedMappings: BusinessCaseWorkbookCellMapping[] = payload.mappings.map(mapping => ({
      ...mapping, targetField: mapping.targetField as BusinessCaseWorkbookFieldPath,
    }));
    const merged = applyBusinessCaseWorkbookMappings(form, typedMappings, {
      divisions: data.data?.divisions || [],
      portfolios: data.data?.portfolios || [],
      valueStreams: data.data?.valueStreams || [],
    });
    if (merged.errors.length) throw new Error(merged.errors.join(" "));
    if (!merged.mappings.length) throw new Error("Map at least one nonblank workbook cell before applying the preview.");
    if (availableSourceSlots < 1) throw new Error("Remove or attach a source document before adding another workbook. Each Business Case supports five documents.");
    const uploaded = await uploadSourceDocument(payload.file);
    if (!uploaded) throw new Error(sourceUploadError || "The workbook could not be attached as source evidence.");
    setForm(merged.intake);
    setSelectedMeasureId(merged.intake.measures[0]?.id || "");
    setPendingWorkbookImport({
      sourceDocumentUploadId: uploaded.uploadId,
      sourceFileName: payload.sourceFileName,
      fileSha256: payload.fileSha256,
      sheetName: payload.sheetName,
      headerRow: payload.headerRow,
      rowNumber: payload.rowNumber,
      mappings: typedMappings.map(mapping => ({
        ...mapping,
        appliedValue: payload.values[mapping.targetField],
      })),
    });
    setClassificationConfirmed(false);
    setSkillBundleConfirmed(false);
    setShowWorkbookMapper(false);
    setSourceUploadError("");
    toast.success("Workbook values are staged in the Business Case form. Review them before saving.");
  };
  const removePendingSourceDocument = async (uploadId: string) => {
    setSourceUploadError("");
    try {
      const response = await tenantFetch(`/api/business-case-lifecycle/source-documents/${encodeURIComponent(uploadId)}`, {
        method: "DELETE", headers: { "x-config-id": company.id },
      });
      if (!response.ok) {
        let message = `Could not remove the pending file (${response.status})`;
        try { message = (await response.json()).error || message; } catch { /* retain status message */ }
        throw new Error(message);
      }
      setPendingSourceDocuments(previous => previous.filter(document => document.uploadId !== uploadId));
    } catch (error) {
      setSourceUploadError(error instanceof Error ? error.message : "Could not remove the pending file.");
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
  const downloadSourceDocument = async (caseId: string, documentId: string, filename: string) => {
    setDownloadingSourceId(documentId);
    setSourceUploadError("");
    try {
      const response = await tenantFetch(`/api/business-case-lifecycle/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/original`, {
        headers: { "x-config-id": company.id },
      });
      if (!response.ok) {
        let message = `Download failed (${response.status})`;
        try { message = (await response.json()).error || message; } catch { /* retain status message */ }
        throw new Error(message);
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = window.document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setSourceUploadError(error instanceof Error ? error.message : "Could not download the original file.");
    } finally {
      setDownloadingSourceId(null);
    }
  };
  const editCase = (item: BusinessCaseLifecycle) => {
    setCreateAsanaAfterSave(false);
    setPendingAsanaReviewId(null);
    setPendingAsanaSource(null);
    setSelectedId(item.caseId);
    setSelectedOpportunityId(item.sourceOpportunityId || "");
    setForm(structuredClone(item.intake));
    setSelectedMeasureId(item.intake.measures[0]?.id || "");
    setPendingSourceDocuments([]);
    setPendingWorkbookImport(null);
    setShowWorkbookMapper(false);
    setWorkbookGraphStatus(current => current?.caseId === item.caseId ? current : null);
    setSourceUploadError("");
    setClassificationConfirmed(true);
    setClassificationError("");
    setSkillBundleConfirmed(true);
    setEditing(true);
  };
  const reviewWorkbookCase = (proposal: WorkbookCaseReview) => {
    const record = cases.find(item => item.lifecycle.caseId === proposal.caseId)?.lifecycle;
    if (!record || !proposal.intake || proposal.error || record.version !== proposal.expectedVersion ||
        ["approved", "converted"].includes(record.stage)) {
      setAsanaReviewError("The workbook proposal is stale or not editable. Download current data and review it again.");
      return;
    }
    editCase(record);
    setForm(structuredClone(proposal.intake));
    setSkillBundleConfirmed(false);
    setClassificationConfirmed(false);
    window.requestAnimationFrame(() => document.querySelector('[data-testid="strategic-opportunity-intake"]')?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  useEffect(() => {
    if (!asanaReviewId || !asanaSync.data || !data.data || !canEdit || reviewedAsanaId.current === asanaReviewId) return;
    const review = asanaSync.data.reviews.find(item => item.id === asanaReviewId);
    if (!review) { setAsanaReviewError("The Asana planning review was not found in this company."); return; }
    const record = data.data.cases.find(item => item.lifecycle?.caseId === review.caseId)?.lifecycle;
    if (!record) return;
    reviewedAsanaId.current = review.id;
    if (review.status !== "pending" || record.version !== review.caseVersion || !review.editable) {
      setAsanaReviewError("This proposal is decided, outdated or belongs to an approved baseline. Refresh synchronization or use the approved-amendment workflow.");
      return;
    }
    const segments = data.data.divisions.filter(item => item.name.trim().toLowerCase() === review.proposed.segmentName.trim().toLowerCase());
    if (segments.length !== 1) { setAsanaReviewError("The proposed segment must match one current Allianz business segment."); return; }
    editCase(record);
    setForm(applyAsanaPlanningFields(record.intake, review.proposed, segments[0].id));
    setSkillBundleConfirmed(false);
    setPendingAsanaReviewId(review.id);
  }, [asanaReviewId, asanaSync.data, data.data, canEdit]);
  const submit = async () => {
    const selectedOpportunity = opportunityChoices.data?.opportunities.find(item => item.id === selectedOpportunityId);
    if (!editing || !lifecycle) {
      if (form.entryPoint === "business-case" && !selectedOpportunity) {
        setClassificationError("Choose a saved, eligible Project Opportunity before creating a Business Case.");
        return;
      }
    }
    const isEarlyOpportunity = form.entryPoint === "opportunity" && (!lifecycle || isOpportunityRecord(lifecycle));
    if (isEarlyOpportunity) {
      const issues = projectOpportunityValidationIssues(form);
      if (issues.length) {
        setClassificationError(issues.join(" "));
        return;
      }
    }
    if (!isEarlyOpportunity && !classificationConfirmed) {
      setClassificationError("Confirm that this case belongs in strategic value tracking before saving.");
      return;
    }
    if (!isEarlyOpportunity && !skillBundleConfirmed) {
      setBundleError("Review and confirm the pinned skill bundle before saving this assessment.");
      return;
    }
    if (isEarlyOpportunity && !skillBundleConfirmed) {
      setBundleError("Review and confirm the suggested planning skills before submitting this opportunity.");
      return;
    }
    const intakeForSave = isEarlyOpportunity && !form.primarySkillId
      ? { ...form, primarySkillId: form.skillBundle[0]?.skillId || null }
      : form;
    if (!intakeForSave.primarySkillId || !intakeForSave.skillBundle.some(pin => pin.skillId === intakeForSave.primarySkillId)) {
      setBundleError("Select the primary responsibility from the pinned skill bundle.");
      return;
    }
    const method = editing && lifecycle ? `/api/business-case-lifecycle/${lifecycle.caseId}/update` : "/api/business-case-lifecycle";
    const body = editing && lifecycle
      ? { expectedVersion: lifecycle.version, intake: intakeForSave, sourceDocuments: pendingSourceDocuments.map(document => ({ uploadId: document.uploadId })), skillBundleConfirmed: true, classificationConfirmed: true,
        ...(pendingWorkbookImport ? { workbookImport: pendingWorkbookImport } : {}),
        ...(pendingAsanaReviewId ? { asanaReviewId: pendingAsanaReviewId } : {}) }
      : { intake: intakeForSave, sourceDocuments: pendingSourceDocuments.map(document => ({ uploadId: document.uploadId })), skillBundleConfirmed: true, classificationConfirmed: true,
        ...(pendingWorkbookImport ? { workbookImport: pendingWorkbookImport } : {}),
        ...(selectedOpportunity ? {
          sourceOpportunityId: selectedOpportunity.id,
          expectedOpportunityVersion: selectedOpportunity.version,
        } : {}),
        ...(pendingAsanaSource ? { asanaSource: pendingAsanaSource } : {}),
        ...(pendingMondayReviewId ? { mondayReviewId: pendingMondayReviewId } : {}) };
    const result = await operation.mutateAsync({ url: method, body });
    const workbookProjection = result.workbookGraphProjection as Omit<WorkbookGraphProjectionStatus, "caseId" | "expectedVersion"> | undefined;
    const savedLifecycle = result.lifecycle as BusinessCaseLifecycle | undefined;
    if (workbookProjection && savedLifecycle) {
      setWorkbookGraphStatus({
        ...workbookProjection,
        caseId: savedLifecycle.caseId,
        expectedVersion: savedLifecycle.version,
      });
      if (workbookProjection.status === "failed")
        toast.error(workbookProjection.message || "The workbook was saved, but graph projection needs a retry.");
      else
        toast.success(`Workbook values were projected to the knowledge graph (${workbookProjection.projectedFields || 0} mapped fields).`);
    }
    const decisionSync = (result as { decisionSync?: { status?: string; message?: string } }).decisionSync;
    if (decisionSync?.status === "failed") {
      toast.error(decisionSync.message || "The Opportunity draft was saved, but its Monday decision mirror needs a retry.");
    }
    setEditing(false);
    setPendingSourceDocuments([]);
    setPendingWorkbookImport(null);
    setShowWorkbookMapper(false);
    setPendingAsanaSource(null);
    setPendingAsanaReviewId(null);
    setPendingMondayReviewId(null);
    setPendingMondayReview(null);
    const caseId = result.lifecycle?.caseId || result.caseId;
    setSelectedId(caseId);
    setSelectedOpportunityId("");
    const shouldLinkAsana = !editing && createAsanaAfterSave && !pendingAsanaSource;
    setCreateAsanaAfterSave(false);
    if (shouldLinkAsana) {
      try { await linkAsanaOpportunity(company.id, caseId, result.lifecycle.version); }
      catch (error) { setAsanaReviewError(`Opportunity saved. Asana linking needs attention: ${error instanceof Error ? error.message : "Unable to link."}`); }
    }
    await queryClient.invalidateQueries({ queryKey: key });
    await queryClient.invalidateQueries({ queryKey: ["monday-opportunity-reviews", company.id] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "monday-vro-decision-syncs", company.id] });
    const shouldRunDiscovery = !lifecycle || JSON.stringify(intakeForSave) !== JSON.stringify(lifecycle.intake) || pendingSourceDocuments.length > 0;
    if (shouldRunDiscovery && !result.alreadyLinked && result.lifecycle?.version) void runAutomaticDiscovery(caseId, result.lifecycle.version);
    await queryClient.invalidateQueries({ queryKey: ["/api/vro/asana/intake", company.id] });
    await queryClient.invalidateQueries({ queryKey: ["/api/vro/asana/sync", company.id] });
  };
  const call = (url: string, body: unknown) => operation.mutate({ url, body });
  const retryWorkbookGraphProjection = async () => {
    if (!workbookGraphStatus) return;
    setRetryingWorkbookGraph(true);
    try {
      const result = await requestJson(
        `/api/business-case-lifecycle/${encodeURIComponent(workbookGraphStatus.caseId)}/workbook-graph/retry`,
        {}, company.id,
      );
      setWorkbookGraphStatus({
        caseId: workbookGraphStatus.caseId,
        expectedVersion: result.lifecycle.version,
        status: result.workbookGraphProjection.status,
        projectedFields: result.workbookGraphProjection.projectedFields,
        message: result.workbookGraphProjection.message,
      });
      if (result.workbookGraphProjection.status === "failed")
        toast.error(result.workbookGraphProjection.message || "Graph projection still needs attention.");
      else toast.success("Workbook graph projection completed.");
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Workbook graph projection could not be retried.");
    } finally {
      setRetryingWorkbookGraph(false);
    }
  };
  const workbookGraphBanner = workbookGraphStatus && selectedId === workbookGraphStatus.caseId && (
    <div role={workbookGraphStatus.status !== "projected" ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm ${workbookGraphStatus.status !== "projected" ? "border-amber-300 bg-amber-50 text-amber-950" : "border-emerald-200 bg-emerald-50 text-emerald-950"}`}>
      <span>{workbookGraphStatus.status !== "projected"
        ? workbookGraphStatus.message || "Workbook graph projection is pending. Retry to complete it."
        : `Workbook values are in the knowledge graph (${workbookGraphStatus.projectedFields || 0} mapped fields).`}</span>
      {workbookGraphStatus.status !== "projected" && canEdit && <Button type="button" size="sm" variant="outline" disabled={retryingWorkbookGraph}
        onClick={() => void retryWorkbookGraphProjection()}>{retryingWorkbookGraph ? "Retrying…" : "Retry graph projection"}</Button>}
    </div>
  );
  const runAutomaticDiscovery = async (caseId: string, expectedVersion: number) => {
    setAutomaticDiscovery({ caseId, status: "running" });
    try {
      await requestJson(`/api/business-case-lifecycle/${encodeURIComponent(caseId)}/discover`, { expectedVersion }, company.id);
      setAutomaticDiscovery({ caseId, status: "complete" });
    } catch (error) {
      setAutomaticDiscovery({
        caseId, status: "failed",
        message: error instanceof Error ? error.message : "Planning review could not complete.",
      });
    }
    await queryClient.invalidateQueries({ queryKey: key });
  };
  const saveStakeholderInput = async () => {
    if (!lifecycle || !contributionVote) return;
    const result = await operation.mutateAsync({
      url: `/api/business-case-lifecycle/${encodeURIComponent(lifecycle.caseId)}/contributions`,
      body: { expectedVersion: lifecycle.version, vote: contributionVote, comment: contributionComment },
    });
    if (result.lifecycle?.version) void runAutomaticDiscovery(lifecycle.caseId, result.lifecycle.version);
  };
  const saveDiscoveryAnswer = async (questionId: string, answered: string, evidence: string, sourceDetails: string) => {
    if (!lifecycle) return;
    const result = await operation.mutateAsync({
      url: `/api/business-case-lifecycle/${lifecycle.caseId}/answer`,
      body: {
        expectedVersion: lifecycle.version, questionId, answer: answered, evidence, sourceDetails,
      },
    });
    if (result.lifecycle?.version) void runAutomaticDiscovery(lifecycle.caseId, result.lifecycle.version);
  };
  const startNew = (entryPoint: "opportunity" | "business-case" = view === "business-cases" ? "business-case" : "opportunity") => {
    setCreateAsanaAfterSave(false);
    setPendingAsanaReviewId(null);
    setAsanaReviewError("");
    setPendingAsanaSource(null);
    setPendingMondayReviewId(null);
    setPendingMondayReview(null);
    setMondayReviewError("");
    setSelectedId(null);
    setSelectedOpportunityId("");
    const nextIntake = { ...emptyIntake(data.data?.currency || "EUR", data.data), entryPoint };
    setForm(nextIntake);
    setSelectedMeasureId(nextIntake.measures[0]?.id || "");
    setPendingSourceDocuments([]);
    setPendingWorkbookImport(null);
    setShowWorkbookMapper(false);
    setWorkbookGraphStatus(null);
    setPendingWorkbookImport(null);
    setShowWorkbookMapper(false);
    setWorkbookGraphStatus(null);
    setSourceUploadError("");
    setClassificationConfirmed(entryPoint === "opportunity");
    setClassificationError("");
    setSkillBundleConfirmed(false);
    setScenarioInputs(null);
    setEditing(true);
  };
  const processedCreateAction = useRef("");
  useEffect(() => {
    const create = new URLSearchParams(search).get("create");
    if (!create || editing || data.isLoading || data.isError || !data.data) return;
    if (create === "opportunity" && view === "opportunities") {
      if (processedCreateAction.current === `${view}:${create}`) return;
      processedCreateAction.current = `${view}:${create}`;
      startNew("opportunity");
      const nextSearch = new URLSearchParams(search);
      nextSearch.delete("create");
      setLocation(`${window.location.pathname}${nextSearch.toString() ? `?${nextSearch}` : ""}`);
    } else if (create === "business-case" && view === "business-cases" && opportunityChoices.data) {
      if (processedCreateAction.current === `${view}:${create}`) return;
      processedCreateAction.current = `${view}:${create}`;
      const sourceId = new URLSearchParams(search).get("sourceOpportunity");
      const source = sourceId ? opportunityChoices.data.opportunities.find(item => item.id === sourceId) : undefined;
      if (sourceId && !source) {
        toast.error("This Opportunity is not eligible for a new Business Case. A current sponsor GO and no existing linked Business Case are required.");
        return;
      }
      startNew("business-case");
      if (source) {
        const copied = { ...structuredClone(source.intake), entryPoint: "business-case" as const };
        setSelectedOpportunityId(source.id);
        setForm(copied);
        setSelectedMeasureId(copied.measures[0]?.id || "");
      }
      const nextSearch = new URLSearchParams(search);
      nextSearch.delete("create");
      nextSearch.delete("sourceOpportunity");
      setLocation(`${window.location.pathname}${nextSearch.toString() ? `?${nextSearch}` : ""}`);
    }
  }, [search, view, editing, data.isLoading, data.isError, data.data, opportunityChoices.data, setLocation]);
  const reviewAsanaIntake = (source: AsanaOpportunityPreview) => {
    const fields = source.fields;
    if (!fields || source.issues.length) return;
    const matches = (data.data?.divisions || []).filter(segment =>
      segment.name.trim().toLowerCase() === fields.segmentName.trim().toLowerCase());
    if (matches.length !== 1) {
      throw new Error("Use an exact current Allianz segment name in the Asana task, then refresh its intake.");
    }
    startNew("opportunity");
    const documents = [...fields.documents,
      ...(source.attachments || []).filter(file => file.view_url).map(file => ({
        title: file.name, url: file.view_url!, note: "Supporting attachment in the originating Asana opportunity.",
      }))];
    setForm({ ...emptyIntake(data.data?.currency || "EUR", data.data), entryPoint: "opportunity",
      name: fields.name, problem: fields.description, divisionId: matches[0].id,
      opportunityType: fields.opportunityType, isRegulatory: fields.isRegulatory === true,
      investment: fields.investment, indicativeReturnEstimate: fields.indicativeReturnEstimate,
      valueRealizationStatement: fields.valueRealizationStatement, valueMetricIdeas: fields.valueMetricIdeas,
      documents: documents.slice(0, 20) });
    setPendingAsanaSource({ taskGid: source.taskGid, fingerprint: source.fingerprint });
    if (documents.length > 20) setSourceUploadError(
      "The first 20 document links are included in the form. Every source attachment remains in the saved Asana import evidence.");
  };

  useEffect(() => {
    if (!mondayReviewId || processedMondayReview.current === mondayReviewId || !data.data) return;
    if (mondayReviewQuery.isError) {
      processedMondayReview.current = mondayReviewId;
      setMondayReviewError(mondayReviewQuery.error instanceof Error
        ? mondayReviewQuery.error.message : "The Monday submission could not be loaded.");
      return;
    }
    if (!mondayReviewQuery.isSuccess) return;
    const review = mondayReviewQuery.data.reviews.find(item => item.id === mondayReviewId);
    processedMondayReview.current = mondayReviewId;
    if (!review) {
      setMondayReviewError("This Monday submission is no longer pending review. Refresh the Action Inbox.");
      return;
    }
    const values = review.candidate_snapshot?.values ?? [];
    const sourceValue = (targetField: string) => values.find(item => item.targetField === targetField)?.value;
    const sourceText = (targetField: string) => {
      const value = sourceValue(targetField);
      return typeof value === "string" || typeof value === "number" ? String(value) : "";
    };
    const segmentName = sourceText("businessSegment").trim();
    const matchingSegments = data.data.divisions.filter(segment =>
      segment.name.trim().toLowerCase() === segmentName.toLowerCase());
    const opportunityTypeResult = projectOpportunityTypeSchema.safeParse(sourceValue("opportunityType"));
    const opportunityTitle = sourceText("title").trim() || review.item_name;
    const description = sourceText("description") || sourceText("problem");
    const regulatoryValue = sourceValue("regulatoryNature");
    const isRegulatory = typeof regulatoryValue === "boolean"
      ? regulatoryValue
      : typeof regulatoryValue === "string" && /^(true|yes|regulatory)$/i.test(regulatoryValue.trim());
    const base = emptyIntake(data.data.currency || "EUR", data.data);
    startNew("opportunity");
    setForm({
      ...base,
      entryPoint: "opportunity",
      name: opportunityTitle,
      problem: description,
      divisionId: matchingSegments.length === 1 ? matchingSegments[0].id : "",
      opportunityType: opportunityTypeResult.success ? opportunityTypeResult.data : null,
      isRegulatory,
      indicativeReturnEstimate: sourceText("indicativeRoi"),
      valueRealizationStatement: sourceText("valueRealizationStatement"),
    });
    setPendingMondayReviewId(review.id);
    setPendingMondayReview({
      item_name: opportunityTitle,
      source_revision: review.source_revision,
      mapping_version: review.mapping_version,
    });
    const issues: string[] = [];
    if (matchingSegments.length !== 1) issues.push("Select the exact current business segment; the source value did not match uniquely.");
    if (!opportunityTypeResult.success) issues.push("Choose an Opportunity type; the source value was missing or unsupported.");
    if (description.trim().length < 10) issues.push("Complete a description of at least 10 characters.");
    setMondayReviewError(issues.join(" "));
    setClassificationConfirmed(false);
    setSkillBundleConfirmed(false);
    const nextSearch = new URLSearchParams(search);
    nextSearch.delete("create");
    nextSearch.delete("mondayReview");
    setLocation(`${window.location.pathname}${nextSearch.toString() ? `?${nextSearch}` : ""}`);
  }, [mondayReviewId, mondayReviewQuery.data, mondayReviewQuery.isError, mondayReviewQuery.isSuccess, data.data, search, setLocation]);

  if (company.id !== ALLIANZ_VRO_CONFIG_ID) {
    return <Card><CardContent className="p-6 text-sm text-muted-foreground">
      Strategic value-tracking intake is currently enabled in the Allianz workspace. Other companies and their project inventories are unchanged.
    </CardContent></Card>;
  }
  if (data.isLoading) return <Card className={workbench ? "uv2-lifecycle-state" : ""}><CardContent className="p-6 text-sm text-muted-foreground">Loading the strategic business-case pipeline…</CardContent></Card>;
  if (data.isError) return <Card className={workbench ? "uv2-lifecycle-state" : ""}><CardContent className="p-6">
    <p className="text-sm text-destructive">{error || "The business-case pipeline could not be loaded."}</p>
    <Button className="mt-3" variant="outline" onClick={() => data.refetch()}><RefreshCw className="mr-2 h-4 w-4" />Retry</Button>
  </CardContent></Card>;

  if (mondayReviewError && !editing) return <Card className={workbench ? "uv2-lifecycle-state" : ""}><CardContent className="space-y-3 p-6">
    <p role="alert" className="text-sm text-destructive">{mondayReviewError}</p>
    <Button variant="outline" onClick={() => setLocation("/value-office?tab=inbox")}>Back to Action Inbox</Button>
  </CardContent></Card>;

  if (editing) return <div className={`space-y-5 ${workbench ? "uv2-lifecycle-view" : ""}`} data-testid="strategic-opportunity-intake">
      {workbookGraphBanner}
     {pendingMondayReview && <Card className="border-amber-200 bg-amber-50">
       <CardContent className="space-y-2 p-4">
         <p className="text-sm font-semibold text-amber-950">Reviewing Monday submission: {pendingMondayReview.item_name}</p>
         <p className="text-xs leading-5 text-amber-900">Review and complete these values before saving. This creates an Opportunity draft only; it does not make a GO/no-go decision, create a Business Case, or apply the source row to the graph.</p>
         <p className="text-[10px] text-amber-800">Source revision {pendingMondayReview.source_revision} · mapping {pendingMondayReview.mapping_version}</p>
         {mondayReviewError && <p role="alert" className="text-xs font-medium text-red-800">{mondayReviewError}</p>}
       </CardContent>
     </Card>}
     {mondayReviewError && !pendingMondayReview && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{mondayReviewError}</p>}
     <div className="flex flex-wrap items-center justify-between gap-3">
       <div><h2 className="text-xl font-semibold">{earlyOpportunity ? lifecycle ? "Update Project Opportunity" : "Project Opportunity" : lifecycle ? "Revise assessment inputs" : form.entryPoint === "business-case" ? "New Business Case" : "Business Case planning"}</h2>
         <p className="mt-1 text-sm text-muted-foreground">{earlyOpportunity
           ? "Start with the essentials. The planning skill and contributors can add detail before the Business Case review."
           : "Complete the assessment inputs before sponsor and funding review. CapEx/OpEx describes accounting, not value-tracking eligibility."}</p></div>
       <Button variant="outline" onClick={() => { setEditing(false); setPendingSourceDocuments([]); setSourceUploadError(""); }}>Back to pipeline</Button>
    </div>
    {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
    {workbench && <>
      <div className="lifecycle-workspace-progress"><strong>Capture → confirmed Skills → human review → governed handoff</strong><p className="text-sm mt-2">Save the information available now. Skills raise questions and recommendations; only the authorized person in Action Inbox advances the record. Saving does not approve funding or activate a project.</p></div>
      <LifecycleWorkspaceTabs active={workspaceTab} onChange={setWorkspaceTab} editing opportunity={earlyOpportunity} />
    </>}
    {!lifecycle && form.entryPoint === "business-case" && <Card>
      <CardHeader><CardTitle>Start from a saved Project Opportunity</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <label className="block space-y-1.5 text-sm">
          <Label htmlFor="business-case-source-opportunity">Project Opportunity</Label>
          <select id="business-case-source-opportunity" data-testid="business-case-source-opportunity"
            className="h-10 w-full rounded-md border bg-background px-3 text-sm"
            value={selectedOpportunityId}
            disabled={opportunityChoices.isLoading || !opportunityChoices.data?.opportunities.length}
            onChange={event => {
              const id = event.target.value;
              setSelectedOpportunityId(id);
              const source = opportunityChoices.data?.opportunities.find(item => item.id === id);
              if (!source) return;
              const copied = structuredClone(source.intake);
              copied.entryPoint = "business-case";
              setForm(copied);
              setSelectedMeasureId(copied.measures[0]?.id || "");
              setClassificationConfirmed(false);
              setClassificationError("");
              setSkillBundleConfirmed(false);
              setBundleError("");
              setPendingSourceDocuments([]);
            }}>
            <option value="">{opportunityChoices.isLoading ? "Loading saved opportunities…" : "Choose an eligible Project Opportunity"}</option>
            {opportunityChoices.data?.opportunities.map(opportunity =>
              <option key={opportunity.id} value={opportunity.id}>{opportunity.name} · {labelForStage(opportunity.stage)}</option>)}
          </select>
        </label>
        <p className="text-sm text-muted-foreground">Opportunity details and uploaded source files are carried into the Business Case. The original opportunity remains unchanged; sponsor, human review and funding approvals still apply.</p>
        {!opportunityChoices.isLoading && !opportunityChoices.isError && !opportunityChoices.data?.opportunities.length &&
          <p className="text-sm text-amber-800">Save an eligible Project Opportunity first. A rejected, deferred or already-progressed record cannot start a second Business Case.</p>}
        {opportunityChoices.isError && <p role="alert" className="text-sm text-destructive">Saved opportunities could not be checked. Refresh and try again.</p>}
      </CardContent>
    </Card>}
     {earlyOpportunity ? <>
     <div hidden={workbench && workspaceTab !== "overview"}><Card><CardHeader><CardTitle>Project Opportunity</CardTitle></CardHeader><CardContent className="space-y-4">
       <label className="block space-y-1.5"><Label htmlFor="opportunity-title">Title</Label><Input id="opportunity-title" required maxLength={180} value={form.name} onChange={e => updateForm("name", e.target.value)} /></label>
       <label className="block space-y-1.5"><Label htmlFor="opportunity-description">Basic description</Label><Textarea id="opportunity-description" required rows={4} maxLength={4000} value={form.problem} onChange={e => updateForm("problem", e.target.value)} /></label>
       <label className="block space-y-1.5"><Label htmlFor="opportunity-segment">Business segment</Label><select id="opportunity-segment" required className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.divisionId} onChange={e => updateForm("divisionId", e.target.value)}>
         <option value="">Choose a segment</option>{data.data?.divisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
       <label className="block space-y-1.5"><Label htmlFor="opportunity-type">Opportunity type</Label><select id="opportunity-type" required className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.opportunityType || ""} onChange={e => updateForm("opportunityType", (e.target.value || null) as BusinessCaseIntake["opportunityType"])}>
         <option value="">Choose a type</option>{OPPORTUNITY_TYPES.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
       </select></label>
       <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isRegulatory} onChange={e => updateForm("isRegulatory", e.target.checked)} />This opportunity is regulatory in nature</label>
       {classificationError && <p role="alert" className="text-sm text-destructive">{classificationError}</p>}
     </CardContent></Card>
       {workbench && <Card className="mt-4"><CardHeader><CardTitle>Progressive planning detail</CardTitle><p className="text-xs text-muted-foreground">Add what is known now. These optional fields carry into the linked Business Case; they do not add mandatory intake requirements.</p></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
         {([
           ["sponsor", "Business sponsor"], ["businessOwner", "Business owner"], ["intendedOutcome", "Intended business outcome"],
           ["scope", "Scope and exclusions"], ["alternatives", "Alternatives, including doing nothing"],
           ["dependencies", "Dependencies"], ["risksAndMitigations", "Risks and mitigations"],
         ] as const).map(([key, label]) => <label key={key} className="space-y-1"><Label>{label}</Label><Textarea value={form[key]} onChange={event => updateForm(key, event.target.value)} /></label>)}
         <label className="space-y-1"><Label>Value Stream</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.valueStreamId || ""} onChange={event => updateForm("valueStreamId", event.target.value || null)}><option value="">Not yet selected</option>{data.data?.valueStreams.map(stream => <option key={stream.id} value={stream.id}>{stream.name}</option>)}</select></label>
         <label className="space-y-1 md:col-span-2"><Label>Applicable regulations and controls · comma separated</Label><Textarea value={(form.regulatoryContext || []).join(", ")} onChange={event => updateForm("regulatoryContext", event.target.value.split(",").map(tag => tag.trim()).filter(Boolean))} /></label>
       </CardContent></Card>}
     </div>
     <div hidden={workbench && workspaceTab !== "investment"}><Card><CardHeader><CardTitle>Optional estimates and supporting information</CardTitle></CardHeader><CardContent className="space-y-4">
       <div className="grid gap-3 md:grid-cols-2">
         <label className="space-y-1.5"><Label htmlFor="opportunity-investment">Requested investment ({form.currency})</Label><Input id="opportunity-investment" type="number" min="0" step="any" placeholder="Optional" value={form.investment ?? ""} onChange={e => updateForm("investment", e.target.value === "" ? null : Number(e.target.value))} /></label>
         <label className="space-y-1.5"><Label htmlFor="opportunity-roi">Indicative return estimate</Label><Input id="opportunity-roi" placeholder="Optional; include value, percentage or range" value={form.indicativeReturnEstimate} onChange={e => updateForm("indicativeReturnEstimate", e.target.value)} /></label>
       </div>
       <label className="block space-y-1.5"><Label htmlFor="opportunity-value-statement">Value Realization statement</Label><Textarea id="opportunity-value-statement" rows={3} maxLength={2000} placeholder="Optional: describe the operating improvement and how it may create value." value={form.valueRealizationStatement} onChange={e => updateForm("valueRealizationStatement", e.target.value)} /></label>
       <label className="block space-y-1.5"><Label htmlFor="opportunity-metrics">Value metrics or KPI ideas</Label><Textarea id="opportunity-metrics" rows={3} maxLength={3000} placeholder="Optional: include any measures, baseline ideas, targets or units already known." value={form.valueMetricIdeas} onChange={e => updateForm("valueMetricIdeas", e.target.value)} /></label>
       <div className="rounded-md border p-3">
         <div className="flex flex-wrap items-center justify-between gap-3">
           <div><p className="text-sm font-medium">Supporting files</p><p className="mt-1 text-xs text-muted-foreground">Add up to five PDF, PowerPoint, Excel, Word, JPEG/PNG image, CSV or text files (10 MB each). Original files and extracted content stay linked to this opportunity for planning review.</p></div>
           <label className="inline-flex h-9 cursor-pointer items-center rounded-md border px-3 text-xs font-medium hover:bg-muted">
             <Upload className="mr-2 h-4 w-4" />{uploadingSource ? "Reading…" : "Choose files"}
              <input className="sr-only" type="file" multiple accept=".pdf,.pptx,.xlsx,.docx,.jpg,.jpeg,.png,.txt,.md,.csv" disabled={uploadingSource || availableSourceSlots === 0}
               onChange={event => {
                 const files = Array.from(event.currentTarget.files || []);
                  const available = availableSourceSlots;
                 if (files.length > available) setSourceUploadError("Only five source documents can be attached to one case.");
                 void (async () => { for (const file of files.slice(0, available)) await uploadSourceDocument(file); })();
                 event.currentTarget.value = "";
               }} />
           </label>
         </div>
         {sourceUploadError && <p role="alert" className="mt-2 text-sm text-destructive">{sourceUploadError}</p>}
         {pendingSourceDocuments.length > 0 && <div className="mt-3 space-y-2">
             {pendingSourceDocuments.map((document, index) => <div key={document.uploadId} className="flex flex-wrap items-center justify-between gap-2 rounded border bg-muted/20 p-2 text-sm">
             <span className="flex items-center gap-2"><FileText className="h-4 w-4 shrink-0" />{document.filename}</span>
             <Button type="button" size="sm" variant="outline" onClick={() => setPendingSourceDocuments(previous => previous.filter((_, i) => i !== index))}>Remove</Button>
           </div>)}
         </div>}
       </div>
     </CardContent></Card></div>
     <div hidden={workbench}><Card><CardHeader><CardTitle>Planning Skills and confirmation</CardTitle></CardHeader><CardContent>
       <div className="rounded-md border p-3">
         <div className="flex flex-wrap items-start justify-between gap-3">
           <div><p className="text-sm font-medium">Planning skills</p><p className="mt-1 text-xs text-muted-foreground">Suggested from the selected segment, opportunity type and regulatory flag. A person confirms the skills before they run.</p></div>
           <Button type="button" variant={skillBundleConfirmed ? "secondary" : "outline"} disabled={!form.divisionId || !form.opportunityType} onClick={() => {
             if (!data.data) return;
             try {
               const additions = activeSkillPins(data.data.skills, data.data.activeSkills, skillSuggestions.map(item => item.skill.skillId));
               const next = [...form.skillBundle, ...additions.filter(pin => !form.skillBundle.some(item => item.skillId === pin.skillId))];
               if (next.length > 6) throw new Error("The suggested skills exceed the six-skill limit. Remove one before confirming.");
               updateForm("skillBundle", next);
               setSkillBundleConfirmed(true);
               setBundleError("");
             } catch (error) { setBundleError(error instanceof Error ? error.message : "Review the suggested skill dependencies."); }
           }}>{skillBundleConfirmed ? "Skills confirmed" : "Confirm suggested skills"}</Button>
         </div>
         {skillSuggestions.length > 0 ? <ul className="mt-3 space-y-1 text-sm">
           {skillSuggestions.map(({ skill, reasons }) => <li key={skill.id}><strong>{skill.name}</strong> · v{skill.version}<span className="block text-xs text-muted-foreground">{reasons.join(" · ")}</span></li>)}
         </ul> : <p className="mt-3 text-xs text-muted-foreground">No additional skills match this intake yet. The standard discovery, benefit and measurement skills remain available.</p>}
         {bundleError && <p role="alert" className="mt-2 text-sm text-destructive">{bundleError}</p>}
         <p className="mt-3 text-xs text-muted-foreground">After submission, the confirmed discovery skill reviews the saved opportunity and new evidence, raises questions and makes recommendations. It does not edit the submission.</p>
       </div>
     </CardContent></Card></div>
     </> : <div hidden={workbench && workspaceTab !== "overview"}><Card><CardHeader><CardTitle>{form.entryPoint === "business-case" ? "Business Case details and placement" : "Business Case details and placement"}</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <label className="space-y-1.5"><Label>{form.entryPoint === "business-case" ? "Business Case name" : "Opportunity name"}</Label><Input value={form.name} onChange={e => updateForm("name", e.target.value)} /></label>
      <label className="space-y-1.5"><Label>Sponsor</Label><Input value={form.sponsor} onChange={e => updateForm("sponsor", e.target.value)} /></label>
      <label className="space-y-1.5"><Label>Business owner</Label><Input value={form.businessOwner} onChange={e => updateForm("businessOwner", e.target.value)} /></label>
       <label className="space-y-1.5"><Label>Business segment</Label><select data-testid="business-case-source-segment" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.divisionId} disabled={form.entryPoint === "business-case" && !!selectedOpportunityId} aria-describedby={form.entryPoint === "business-case" && selectedOpportunityId ? "business-case-source-segment-note" : undefined} onChange={e => updateForm("divisionId", e.target.value)}>
         <option value="">Choose a segment</option>{data.data?.divisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
         {form.entryPoint === "business-case" && selectedOpportunityId && <span id="business-case-source-segment-note" className="text-xs text-muted-foreground">Business segment is retained from the source Opportunity.</span>}</label>
      <label className="space-y-1.5"><Label>Portfolio</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.portfolioId || ""} onChange={e => updateForm("portfolioId", e.target.value || null)}>
        <option value="">Choose later</option>{data.data?.portfolios.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="space-y-1.5"><Label>Value stream</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.valueStreamId || ""} onChange={e => updateForm("valueStreamId", e.target.value || null)}>
        <option value="">Choose later</option>{data.data?.valueStreams.filter(s => !form.portfolioId || s.portfolioId === form.portfolioId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="space-y-1.5"><Label>Accounting treatment</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.accountingType} onChange={e => updateForm("accountingType", e.target.value as BusinessCaseIntake["accountingType"])}>
        {["undecided", "capex", "opex", "mixed"].map(t => <option value={t} key={t}>{t.toUpperCase()}</option>)}</select></label>
       <label className="space-y-1.5"><Label>Investment amount ({form.currency})</Label><Input type="number" min="0" placeholder="Optional during assessment" value={form.investment ?? ""} onChange={e => updateForm("investment", e.target.value === "" ? null : Number(e.target.value))} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Problem or opportunity</Label><Textarea rows={3} value={form.problem} onChange={e => updateForm("problem", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Intended strategic outcome</Label><Textarea rows={2} value={form.intendedOutcome} onChange={e => updateForm("intendedOutcome", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Scope</Label><Textarea rows={2} value={form.scope} onChange={e => updateForm("scope", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Alternatives, including do nothing</Label><Textarea rows={2} value={form.alternatives} onChange={e => updateForm("alternatives", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Dependencies</Label><Textarea rows={2} value={form.dependencies} onChange={e => updateForm("dependencies", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Key risks and mitigation approach</Label><Textarea rows={2} value={form.risksAndMitigations} onChange={e => updateForm("risksAndMitigations", e.target.value)} /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Applicable regulations and control areas · comma separated</Label><Textarea rows={2} value={(form.regulatoryContext || []).join(", ")} onChange={e => updateForm("regulatoryContext", e.target.value.split(",").map(tag => tag.trim()).filter(Boolean))} placeholder="Enter the applicable regulations or control areas" /></label>
      <label className="space-y-1.5 md:col-span-2"><Label>Attach an existing project, if this opportunity assesses work already underway</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.existingProjectId || ""} onChange={e => { const projectId = e.target.value || null; updateForm("existingProjectId", projectId); updateForm("existingBenefitId", null); if (projectId) updateForm("projectTemplateId", null); }}>
        <option value="">Create exactly one project after approval</option>{data.data?.projects.filter(p => !form.divisionId || p.divisionId === form.divisionId).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
       {!form.existingProjectId && <label className="space-y-1.5 md:col-span-2"><Label>Project plan template</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.projectTemplateId || ""} onChange={e => updateForm("projectTemplateId", (e.target.value || null) as BusinessCaseIntake["projectTemplateId"])}>
         <option value="">Choose a plan for the project created after funding approval</option>{VALUE_PROJECT_PLAN_TEMPLATES.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}</select>
         <span className="block text-xs text-muted-foreground">{getValueProjectPlanTemplate(form.projectTemplateId)?.description || "The selected plan fills in the project workplan before it appears under the business segment."}</span></label>}
      {form.existingProjectId && <label className="space-y-1.5 md:col-span-2"><Label>Existing adopted VRO benefit (optional)</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.existingBenefitId || ""} onChange={e => updateForm("existingBenefitId", e.target.value || null)}>
        <option value="">Create a new value case for this project and period</option>{data.data?.existingBenefits.filter(b => b.projectId === form.existingProjectId).map(b => <option key={b.id} value={b.id}>{b.name} · {b.baselinePeriod}</option>)}</select></label>}
       <div className="md:col-span-2 rounded-md border p-3 text-sm">
        <label className="flex items-start gap-2"><input type="checkbox" checked={classificationConfirmed} onChange={e => { setClassificationConfirmed(e.target.checked); setClassificationError(""); }} aria-label="Strategic and value-tracked" />
          <span><strong>Strategic and value-tracked</strong><span className="block text-muted-foreground">This explicit intake decision includes the case in the focused value pipeline. Accounting treatment does not determine eligibility.</span></span></label>
        {classificationError && <p role="alert" className="mt-2 text-sm text-destructive">{classificationError}</p>}
      </div>
     </CardContent></Card></div>}

     {(workbench || !earlyOpportunity) && <>
     <div hidden={workbench && workspaceTab !== "measures"}><Card><CardHeader><CardTitle>Investment criteria and measurement contract</CardTitle></CardHeader><CardContent className="space-y-5">
      <div className="space-y-3">{form.criteria.map((criterion, index) => <div key={criterion.id} className="grid gap-2 rounded-md border p-3 md:grid-cols-[1.4fr_100px_120px_2fr]">
        <div className="text-sm font-medium">{criterion.name}<div className="text-xs text-muted-foreground">Weight {criterion.weight}%</div></div>
        <label className="space-y-1 text-xs"><Label>Score / 100</Label><Input type="number" min="0" max="100" value={criterion.score ?? ""} onChange={e => updateForm("criteria", form.criteria.map((item, i) => i === index ? { ...item, score: e.target.value === "" ? null : Number(e.target.value) } : item))} /></label>
        <label className="space-y-1 text-xs"><Label>Minimum score</Label><Input type="number" min="0" max="100" placeholder="Optional" value={criterion.minimumScore ?? ""} onChange={e => updateForm("criteria", form.criteria.map((item, i) => i === index ? { ...item, minimumScore: e.target.value === "" ? null : Number(e.target.value) } : item))} /></label>
        <label className="space-y-1 text-xs"><Label>Rationale and evidence</Label><Input value={criterion.evidence} onChange={e => updateForm("criteria", form.criteria.map((item, i) => i === index ? { ...item, evidence: e.target.value } : item))} /></label>
      </div>)}</div>
      {selectedMeasure && <div className="grid gap-3 rounded-md border p-4 md:grid-cols-3">
        <div className="md:col-span-3"><p className="font-medium">Objectives, key results and measurement contract</p><p className="text-sm text-muted-foreground">Each measure keeps its own baseline period, source, owner and target history.</p></div>
        {form.measures.length > 1 && <label className="space-y-1"><Label>Measure</Label><select data-testid="measure-selector" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={selectedMeasure.id} onChange={e => setSelectedMeasureId(e.target.value)}>
          {form.measures.map((measure, index) => <option key={measure.id} value={measure.id}>{measure.kpi || measure.keyResult || `Measure ${index + 1}`}</option>)}
        </select></label>}
        <label className="space-y-1"><Label>Objective</Label><Input value={selectedMeasure.objective} onChange={e => updateSelectedMeasure({ objective: e.target.value })} /></label>
        <label className="space-y-1"><Label>Key result</Label><Input value={selectedMeasure.keyResult} onChange={e => updateSelectedMeasure({ keyResult: e.target.value })} /></label>
        <label className="space-y-1"><Label>KPI</Label><Input value={selectedMeasure.kpi} onChange={e => updateSelectedMeasure({ kpi: e.target.value })} /></label>
        <label className="space-y-1"><Label>Baseline</Label><Input type="number" value={selectedMeasure.baseline} onChange={e => updateSelectedMeasure({ baseline: Number(e.target.value) })} /></label>
        <label className="space-y-1"><Label>Baseline period / version</Label><Input value={selectedMeasure.baselinePeriod || ""} onChange={e => updateSelectedMeasure({ baselinePeriod: e.target.value })} placeholder="For example, FY2025 close" /></label>
        <label className="space-y-1"><Label>Baseline source reference</Label><Input value={selectedMeasure.baselineReference || ""} onChange={e => updateSelectedMeasure({ baselineReference: e.target.value })} placeholder="Document and page, report section or owner record" /></label>
        <label className="space-y-1"><Label>Current</Label><Input type="number" value={selectedMeasure.current} onChange={e => updateSelectedMeasure({ current: Number(e.target.value) })} /></label>
        <label className="space-y-1"><Label>Target</Label><Input type="number" value={selectedMeasure.target} onChange={e => updateSelectedMeasure({ target: Number(e.target.value) })} /></label>
        <label className="space-y-1"><Label>Target direction</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={selectedMeasure.improvementDirection} onChange={e => updateSelectedMeasure({ improvementDirection: e.target.value as "higher" | "lower" })}><option value="higher">Higher is better</option><option value="lower">Lower is better</option></select></label>
        <label className="space-y-1"><Label>Unit</Label><Input value={selectedMeasure.unit} onChange={e => updateSelectedMeasure({ unit: e.target.value })} /></label>
        <label className="space-y-1"><Label>Target date</Label><Input type="date" value={selectedMeasure.targetDate} onChange={e => updateSelectedMeasure({ targetDate: e.target.value })} /></label>
        <label className="space-y-1"><Label>Measure owner</Label><Input value={selectedMeasure.owner} onChange={e => updateSelectedMeasure({ owner: e.target.value })} /></label>
        <label className="space-y-1"><Label>Measurement period</Label><Input value={selectedMeasure.period} onChange={e => updateSelectedMeasure({ period: e.target.value })} placeholder="FY2026" /></label>
        <label className="space-y-1"><Label>Update cadence</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={selectedMeasure.cadence} onChange={e => updateSelectedMeasure({ cadence: e.target.value as typeof selectedMeasure.cadence })}>
          <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annual</option>
        </select></label>
        <label className="space-y-1"><Label>Measure category</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={selectedMeasure.category} onChange={e => updateSelectedMeasure({ category: e.target.value as typeof selectedMeasure.category })}>
          {["financial", "capacity", "customer", "regulatory", "resilience", "strategic", "delivery"].map(category => <option key={category} value={category}>{category}</option>)}
        </select></label>
        <label className="space-y-1 md:col-span-3"><Label>Calculation rule</Label><Input value={selectedMeasure.formula} onChange={e => updateSelectedMeasure({ formula: e.target.value })} /></label>
        <div className="flex flex-wrap gap-2 md:col-span-3">
          <Button variant="outline" onClick={() => {
            const measure: BusinessCaseIntake["measures"][number] = {
              ...selectedMeasure, id: newId(), objective: "", keyResult: "", kpi: "", baseline: 0,
              baselinePeriod: "", baselineReference: "", current: 0, target: 1, unit: "", period: "",
              targetDate: "", owner: "", formula: "",
            };
            updateForm("measures", [...form.measures, measure]);
            setSelectedMeasureId(measure.id);
          }}>Add another KPI / key result</Button>
          {form.measures.length > 1 && <Button variant="outline" onClick={() => {
            const remaining = form.measures.filter(measure => measure.id !== selectedMeasure.id);
            updateForm("measures", remaining);
            setSelectedMeasureId(remaining[0]?.id || "");
          }}>Remove this measure</Button>}
        </div>
      </div>}
    </CardContent></Card></div>

    <div hidden={workbench && workspaceTab !== "investment"}><Card><CardHeader><CardTitle>Financial assumptions and supporting sources</CardTitle></CardHeader><CardContent className="space-y-4">
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={!!financials} onChange={e => updateForm("financials", e.target.checked
        ? { volume: 0, unitCost: 0, expectedBenefitPct: 0, operatingCost: 0, cashConversionPct: 0, implementationCost: form.investment ?? 0, currency: form.currency, period: "Annual" }
        : null)} /><span>Include an explicit operating-to-cash bridge</span></label>
      {financials && <div className="grid gap-3 md:grid-cols-3">
        {([
          ["volume", "Annual operating volume"], ["unitCost", "Cost per unit"], ["expectedBenefitPct", "Expected benefit rate (%)"],
          ["operatingCost", "Annual operating cost"], ["cashConversionPct", "Cash conversion (%)"], ["implementationCost", "Implementation cost"],
        ] as const).map(([field, title]) => <label className="space-y-1" key={field}><Label>{title}</Label><Input type="number" min="0" value={financials[field]} onChange={e => updateForm("financials", { ...financials, [field]: Number(e.target.value) })} /></label>)}
        <label className="space-y-1"><Label>Cash period</Label><Input value={financials.period} onChange={e => updateForm("financials", { ...financials, period: e.target.value })} /></label>
        {([
          ["adoptionPct", "Adoption (%)"], ["containmentPct", "Containment (%)"], ["handlingReductionPct", "Handling reduction (%)"],
          ["aiRunCostPerUnit", "AI operating cost per unit"], ["monthsToLaunch", "Months to launch"],
        ] as const).map(([field, label]) => <label key={field} className="space-y-1"><Label>{label}</Label><Input type="number" min="0" max={field.endsWith("Pct") ? 100 : undefined} value={financials[field] ?? ""} onChange={event => {
          const next = { ...financials };
          if (event.target.value === "") delete next[field];
          else next[field] = Number(event.target.value);
          updateForm("financials", next);
        }} /></label>)}
      </div>}
      {workbench && form.entryPoint === "business-case" && <section className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4" aria-label="Import Business Case workbook">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Import Business Case data from Excel</h3>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600">
              Map one workbook row to the fields below, review the populated form, then save. Blank and unmapped cells keep the values already copied from the linked Opportunity. Download the blank template from the mapper.
            </p>
          </div>
          <Button type="button" variant="outline" disabled={uploadingSource || availableSourceSlots < 1}
            onClick={() => setShowWorkbookMapper(true)}>
            <FileSpreadsheet className="mr-2 h-4 w-4" />Map workbook
          </Button>
        </div>
        {pendingWorkbookImport && <p className="rounded-md border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
          {pendingWorkbookImport.sourceFileName} · {pendingWorkbookImport.sheetName} · row {pendingWorkbookImport.rowNumber} is staged. Review the populated fields and save to attach the source and project the mapped values to the knowledge graph.
        </p>}
        {showWorkbookMapper && <BusinessCaseWorkbookMapper
          targets={workbookTargets}
          currentValues={workbookCurrentValues}
          sourceOpportunityName={selectedOpportunityId || lifecycle?.sourceOpportunityId
            ? sourceOpportunityName(selectedOpportunityId || lifecycle!.sourceOpportunityId!)
            : undefined}
          onApply={applyWorkbookMapping}
          onCancel={() => setShowWorkbookMapper(false)}
        />}
      </section>}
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
              <p className="mt-1 text-xs text-muted-foreground">PDF, PowerPoint, Excel, Word, JPEG/PNG image, Markdown, CSV or text (10 MB each). Original files and extracted content are attached to this case after you save.</p></div>
          <label className="inline-flex h-9 cursor-pointer items-center rounded-md border px-3 text-xs font-medium hover:bg-muted">
            <Upload className="mr-2 h-4 w-4" />{uploadingSource ? "Reading…" : "Choose file"}
              <input className="sr-only" type="file" multiple accept=".pdf,.pptx,.xlsx,.docx,.jpg,.jpeg,.png,.txt,.md,.csv" disabled={uploadingSource || availableSourceSlots === 0}
               onChange={event => {
                 const files = Array.from(event.currentTarget.files || []);
                  const available = availableSourceSlots;
                 if (files.length > available) setSourceUploadError("Only five source documents can be attached to one case.");
                 void (async () => { for (const file of files.slice(0, available)) await uploadSourceDocument(file); })();
                 event.currentTarget.value = "";
               }} />
          </label>
        </div>
        {sourceUploadError && <p role="alert" className="mt-2 text-sm text-destructive">{sourceUploadError}</p>}
        {pendingSourceDocuments.length > 0 && <div className="mt-3 space-y-2">
          {pendingSourceDocuments.map(document => <div key={document.uploadId} className="flex flex-wrap items-center justify-between gap-2 rounded border bg-muted/20 p-2 text-sm">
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
              <Button type="button" size="sm" variant="outline" disabled={uploadingSource}
                onClick={() => void removePendingSourceDocument(document.uploadId)}>Remove</Button>
            </div>
          </div>)}
        </div>}
      </div>
    </CardContent></Card></div>

    <div hidden={workbench && workspaceTab !== "skills"}><Card><CardHeader><CardTitle>Proposed expertise bundle</CardTitle></CardHeader><CardContent className="space-y-3">
      {skillSuggestions.length > 0 && <div className="rounded-md border border-[#dce7dc] bg-[#f5f8f3] p-3" data-testid="business-case-skill-suggestions">
        <h3 className="text-sm font-semibold">Suggested from this case</h3>
        <p className="mt-1 text-xs text-muted-foreground">Suggestions use the selected segment, work type and regulation tags. They are not attached until you add them.</p>
        <div className="mt-2 space-y-2">{skillSuggestions.map(({ skill, reasons }) => <div key={skill.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{skill.name} · v{skill.version}</span><span className="text-xs text-muted-foreground">{reasons.join(" · ")}</span>
        </div>)}</div>
        <Button type="button" className="mt-3" variant="outline" onClick={() => {
          if (!data.data) return;
          try {
            const additions = activeSkillPins(data.data.skills, data.data.activeSkills, skillSuggestions.map(item => item.skill.skillId));
            const next = [...form.skillBundle, ...additions.filter(pin => !form.skillBundle.some(item => item.skillId === pin.skillId))];
            if (next.length > 6) throw new Error("A case supports up to six pinned skills, including dependencies.");
            updateForm("skillBundle", next); setBundleError("");
          } catch (error) { setBundleError(error instanceof Error ? error.message : "Check the suggested skill dependencies."); }
        }}>Add suggested skills</Button>
      </div>}
      {!form.skillBundle.some(pin => data.data?.skills.find(skill => skill.id === `${pin.skillId}:${Number(pin.version)}`)?.triggers.includes("measurement")) &&
        <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Add an active measurement skill before creating or amending this case. It connects KPI changes to review; unchanged legacy pins stay intact.
        </p>}
      <div className="grid gap-3 md:grid-cols-2">{form.skillBundle.map((item, index) => {
        const skill = data.data?.skills.find(candidate => candidate.id === `${item.skillId}:${Number(item.version)}`);
        const profile = skill ? valueSkillProfile(skill) : null;
        return <div key={item.skillId} data-testid={`skill-bundle-item-${item.skillId}`} className="rounded-md border p-3">
          <div className="flex items-center justify-between gap-2"><strong className="capitalize">{index + 1}. {item.skillId.replaceAll("-", " ")}</strong><div className="flex items-center gap-2">{form.primarySkillId === item.skillId && <Badge>Primary</Badge>}<Badge variant="outline">v{item.version}</Badge></div></div>
          <p className="mt-1 text-sm"><strong>Responsibility:</strong> {item.responsibility}</p>
          <p className="mt-2 text-xs text-muted-foreground">Trigger: {item.trigger} · Depends on: {item.dependsOn.join(", ") || "none"}</p>
          {profile && <div className="mt-2 grid gap-2 border-t pt-2 text-xs text-muted-foreground">
            <p><strong>Inputs:</strong> {profile.inputs.join(" · ")}</p>
            <p><strong>Outputs:</strong> {profile.outputs.join(" · ")}</p>
          </div>}
          <div className="mt-2 flex gap-2"><Button type="button" size="sm" variant="ghost" aria-label={`Move ${item.skillId} earlier`} disabled={index === 0} onClick={() => moveSkill(index, -1)}>Move earlier</Button>
            <Button type="button" size="sm" variant="ghost" aria-label={`Move ${item.skillId} later`} disabled={index === form.skillBundle.length - 1} onClick={() => moveSkill(index, 1)}>Move later</Button></div>
        </div>;
      })}</div>
      <label className="block text-sm">Primary skill responsibility
        <select aria-label="Primary skill responsibility" data-testid="primary-skill-responsibility" className="mt-1 w-full rounded border bg-white p-2" value={form.primarySkillId || ""} onChange={event => updateForm("primarySkillId", event.target.value || null)}>
          <option value="">Choose the primary responsibility</option>
          {form.skillBundle.map(pin => <option key={pin.skillId} value={pin.skillId}>{pin.skillId} · {pin.responsibility}</option>)}
        </select>
      </label>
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
      <div className="flex flex-wrap gap-2">{form.skillBundle.map(pin => <Button type="button" variant="outline" size="sm" key={pin.skillId} onClick={() => {
        const next = form.skillBundle.filter(item => item.skillId !== pin.skillId);
        updateForm("skillBundle", next);
        if (form.primarySkillId === pin.skillId) updateForm("primarySkillId", null);
      }}>Remove {pin.skillId}</Button>)}</div>
      <Button type="button" variant="outline" onClick={() => {
        if (data.data) try {
          const next = activeSkillPins(data.data.skills, data.data.activeSkills, form.skillBundle.map(pin => pin.skillId));
          if (next.length > 6) throw new Error("A case supports up to six pinned skills, including dependencies.");
          updateForm("skillBundle", next); setBundleError("");
        } catch (error) { setBundleError(error instanceof Error ? error.message : "Choose active skill versions."); }
      }}>Explicitly adopt current active versions</Button>
      <Button type="button" disabled={!form.skillBundle.length} variant={skillBundleConfirmed ? "secondary" : "default"} onClick={() => { setSkillBundleConfirmed(true); setBundleError(""); }} data-testid="confirm-skill-bundle">
        {skillBundleConfirmed ? "Skill bundle confirmed" : "Confirm selected skill bundle"}
      </Button>
      {bundleError && <p role="alert" className="text-sm text-red-700">{bundleError}</p>}
      <a className="inline-flex items-center gap-2 text-sm underline" href={workbench ? "/value-office?tab=skills" : "/value-operations?tab=skills"}><BookOpen className="h-4 w-4" />Inspect VRO skill versions and validation history</a>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="rounded border px-2 py-1">Opportunity fields</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Discovery</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Benefit validation</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Human review</span><ArrowRight size={13} /><span className="rounded border px-2 py-1">Project + KPI</span>
      </div>
      <p className="text-sm text-muted-foreground">Create the opportunity with the details available now. Guided discovery and reviewer feedback can fill gaps; incomplete measures and evidence block funding approval.</p>
     </CardContent></Card></div>
     </>}
     {!lifecycle && form.entryPoint === "opportunity" && !pendingAsanaSource && <label className="flex items-center gap-3 rounded-md border bg-white p-3 text-sm">
       <input type="checkbox" checked={createAsanaAfterSave} disabled={!canEdit || !asanaSync.data?.settings.enabled}
         onChange={event => setCreateAsanaAfterSave(event.target.checked)} />
       Create a linked Asana opportunity when saved (planning fields only)
       {!asanaSync.data?.settings.enabled && <span className="text-slate-500">Enable planning sync first.</span>}
     </label>}
     {workbench && <p className="text-xs text-muted-foreground">Overview captures scope, ownership, segment and project template. Investment includes financial assumptions and files. KPIs & OKRs captures the measurement contract. Confirm Skills before saving.</p>}
     <div className={`flex flex-wrap gap-2 ${workbench ? "lifecycle-capture-actions" : ""}`}><Button disabled={operation.isPending || uploadingSource ||
       (!lifecycle && form.entryPoint === "business-case" && !opportunityChoices.data?.opportunities.some(item => item.id === selectedOpportunityId)) ||
        (earlyOpportunity
          ? (!skillBundleConfirmed || !form.primarySkillId)
          : (!classificationConfirmed || !skillBundleConfirmed || !form.primarySkillId ||
            (!form.skillBundle.some(pin => data.data?.skills.find(skill => skill.id === `${pin.skillId}:${Number(pin.version)}`)?.triggers.includes("measurement")) && !lifecycle)))}
        onClick={() => void submit()}>{operation.isPending ? "Saving…" : earlyOpportunity ? lifecycle ? "Save Project Opportunity" : "Submit Project Opportunity" : lifecycle ? "Save revised assessment" : "Create Business Case"}</Button><Button variant="outline" onClick={() => { setEditing(false); setPendingSourceDocuments([]); setSourceUploadError(""); }}>Cancel</Button></div>
  </div>;

  const casesList = cases;
  return <div className={`allianz-lifecycle-pipeline ${view === "business-cases" ? "is-business-cases" : ""} ${workbench ? "uv2-lifecycle-view" : ""} space-y-6`} data-testid="strategic-value-pipeline">
    {view === "business-cases" && company.id === ALLIANZ_VRO_CONFIG_ID &&
      <details className="rounded-lg border bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold">Excel · Business Case data and technology costs</summary>
        <VroPlanningWorkbook configId={company.id} onReviewCase={reviewWorkbookCase} />
      </details>}
    {asanaReviewError && <p role="alert" className="rounded-md border border-red-200 p-3 text-sm text-red-700">{asanaReviewError}</p>}
     {workbookGraphBanner}
    {pendingAsanaReviewId && <p className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">Reviewing an Asana planning proposal. Confirm the applicable skill bundle before saving. Saving applies your reviewed fields and requires renewal of prior approvals.</p>}
    {view !== "business-cases" && <AsanaOpportunityIntake companyId={company.id} canEdit={canEdit} canManage={data.data?.role === "admin"}
      onReview={reviewAsanaIntake} onOpen={caseId => { setPendingAsanaSource(null); setPendingAsanaReviewId(null); setEditing(false); setSelectedId(caseId); }} />}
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
    <div className={`flex flex-wrap items-center justify-between gap-3 ${workbench ? "uv2-lifecycle-toolbar" : ""}`}>
      <div>{workbench
        ? <p className="uv2-lifecycle-intro">Opportunity → sponsor review → Business Case → funding approval → project → value monitoring. Every new Business Case starts from a saved eligible Project Opportunity.</p>
        : <><div className="flex items-center gap-2"><Activity className="h-5 w-5 text-primary" /><h2 className="text-xl font-semibold">Strategic value pipeline</h2></div>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Opportunity → sponsor review → Business Case → funding approval → project → value monitoring. Every new Business Case starts from a saved eligible Project Opportunity. Routine projects remain in Segments and PMO unless explicitly included in value tracking.</p></>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => data.refetch()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
        {!workbench && <Link href="/value-operations" className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted">Value operations</Link>}
        <Link href={workbench ? "/value-office?tab=inbox" : "/value-operations?tab=inbox"} className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted"><Workflow className="mr-2 h-4 w-4" />Action Inbox</Link>
      </div>
    </div>
     {!canEdit && data.data?.role !== "cfo" && <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm text-muted-foreground">
       <span>Read-only company view. Sign in with an editor account to create or change cases; funding decisions require an assigned company administrator or CFO.</span>
       <a className="inline-flex h-9 shrink-0 items-center rounded-md border px-3 text-xs font-semibold text-foreground transition hover:bg-muted" href="/api/login">Sign in with an editor account</a>
     </div>}
     {!canEdit && data.data?.role === "cfo" && <div className="rounded-md border border-[#d8e1d9] bg-[#f0f4ed] p-3 text-sm text-[#586b60]">
        Finance review: you can decide assigned funding packets. Creating or editing cases requires an Editor or Admin.
     </div>}
    {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
    {workbench && <Button variant="outline" aria-expanded={showRecordPicker} onClick={() => setShowRecordPicker(open => !open)}>Choose {view === "opportunities" ? "Opportunity" : "Business Case"} · {casesList.length} records</Button>}
    <div className={`grid gap-5 ${workbench || view === "business-cases" ? "grid-cols-1" : "xl:grid-cols-[minmax(320px,0.95fr)_minmax(0,1.65fr)]"}`}>
      <div className={`space-y-3 ${workbench ? "lifecycle-workspace-record-picker" : ""}`} hidden={workbench && Boolean(lifecycle) && !showRecordPicker}>
        <Card className="lifecycle-records-card"><CardHeader><CardTitle className="text-base">{view === "opportunities" ? "Opportunity records" : "Business Case records"} <Badge variant="secondary">{casesList.length}</Badge></CardTitle></CardHeader><CardContent className="lifecycle-record-list">
          {casesList.length === 0 && <p className="py-4 text-sm text-muted-foreground">{view === "business-cases" ? "No Business Cases yet. Create one from a saved Project Opportunity using the Value Realization menu." : "No Project Opportunities yet. Create one from the Value Realization menu."}</p>}
          {casesList.map(item => {
            const linkedBusinessCase = isOpportunityRecord(item.lifecycle)
              ? data.data?.cases.find(candidate => candidate.lifecycle.sourceOpportunityId === item.lifecycle.caseId)
              : undefined;
            return <article key={item.lifecycle.caseId} className={`lifecycle-record ${selected?.lifecycle.caseId === item.lifecycle.caseId ? "is-selected" : ""}`}>
              <button data-testid={`lifecycle-case-${item.lifecycle.caseId}`}
                aria-current={selected?.lifecycle.caseId === item.lifecycle.caseId ? "true" : undefined}
                onClick={() => {
                  setSelectedId(item.lifecycle.caseId);
                  setShowRecordPicker(false);
                  setScenarioInputs(item.lifecycle.intake.financials ? scenarioBaseInputs(item.lifecycle.intake.financials) : null);
                }}
                className="lifecycle-record-select">
                <span className="lifecycle-record-top"><span className="lifecycle-record-type">{isOpportunityRecord(item.lifecycle) ? "Project Opportunity" : "Business Case"}</span><Badge variant="outline" className="shrink-0">{labelForStage(item.lifecycle.stage)}</Badge></span>
                <strong className="lifecycle-record-name">{item.businessCase.name}</strong>
                <span className="lifecycle-record-meta">{divisionName(item.lifecycle.intake.divisionId)}{valueStreamName(item.lifecycle.intake.valueStreamId) ? ` · ${valueStreamName(item.lifecycle.intake.valueStreamId)}` : ""}</span>
                <span className="lifecycle-record-summary">
                  <span><small>Investment</small><b>{item.lifecycle.intake.investment == null ? "Not recorded" : compactMoney(item.lifecycle.intake.investment, item.lifecycle.intake.currency)}</b></span>
                  <span><small>Sponsor</small><b>{item.lifecycle.intake.sponsor || "Not assigned"}</b></span>
                  {linkedBusinessCase && <span className="lifecycle-linked-case">Business Case linked <ArrowRight size={12} /></span>}
                </span>
              </button>
              {linkedBusinessCase && <Link
                data-testid={`linked-business-case-${item.lifecycle.caseId}`}
                aria-label={`Open Business Case ${linkedBusinessCase.businessCase.name}, ${labelForStage(linkedBusinessCase.lifecycle.stage)}`}
                href={workbench ? `/value-office?tab=business-cases&view=value-pipeline&case=${encodeURIComponent(linkedBusinessCase.lifecycle.caseId)}` : `/dashboard?tab=business-cases&view=value-pipeline&case=${encodeURIComponent(linkedBusinessCase.lifecycle.caseId)}`}
                className="lifecycle-linked-case-link mb-3 ml-3 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1 text-sm font-medium text-primary underline underline-offset-2">
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Business Case: {linkedBusinessCase.businessCase.name} · {labelForStage(linkedBusinessCase.lifecycle.stage)}</span>
              </Link>}
            </article>;
          })}
        </CardContent></Card>
      </div>

      {lifecycle ? <div className="space-y-4">
        <Card><CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div><CardTitle>{lifecycle.intake.name}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{lifecycle.intake.intendedOutcome}</p>
            {lifecycle.sourceOpportunityId && <Link className="mt-2 inline-flex text-sm text-primary underline" href={workbench ? unifiedWorkbenchRecordPath("opportunity", lifecycle.sourceOpportunityId) : `/dashboard?tab=opportunities&case=${encodeURIComponent(lifecycle.sourceOpportunityId)}`}>
              From Project Opportunity: {sourceOpportunityName(lifecycle.sourceOpportunityId)}
            </Link>}
          </div>
          <div className="flex gap-2"><Badge>{workbench && lifecycle.stage === "converted"
            ? lifecycle.projectApproval?.status === "approved" ? "Project approved" : lifecycle.projectApproval ? "Project linked · approval required" : "Project linked · approval evidence unavailable"
            : labelForStage(lifecycle.stage)}</Badge><Badge variant="outline">v{lifecycle.revision}</Badge></div>
        </CardHeader><CardContent className="space-y-4">
           {workbench && <><LifecycleWorkspaceProgress record={lifecycle} />
             <LifecycleWorkspaceTabs active={workspaceTab} onChange={setWorkspaceTab} />
           </>}
           <div hidden={workbench && workspaceTab !== "evidence"}>
           {!editing && <AsanaCaseLink companyId={company.id} record={lifecycle} canEdit={canEdit} />}
           </div>
           <div hidden={workbench && workspaceTab !== "measures"}>
           {company.id === ALLIANZ_VRO_CONFIG_ID && lifecycle.projectId && <section aria-label="Linked project KPIs">
             <p className="mb-2 text-sm text-muted-foreground">Live measures from the linked project. The approved Business Case baseline remains unchanged.</p>
             <LiveProjectKpis configId={company.id} projectId={(lifecycle.projectId || lifecycle.intake.existingProjectId)!} />
           </section>}
           </div>
           <div hidden={workbench && workspaceTab !== "overview"}>
           {workbench && isOpportunityRecord(lifecycle) && <div className="lifecycle-workspace-progress">
             <strong>Opportunity → linked Business Case</strong>
             <p className="mt-2 text-sm">Complete the Opportunity, review its Skills and answers, then record the sponsor's GO in Action Inbox. The linked case preserves the source Opportunity, segment, planning details and evidence; it is not an unrelated new case.</p>
             {canEdit && canCreateBusinessCaseFromOpportunity(lifecycle) && opportunityChoices.data?.opportunities.some(item => item.id === lifecycle.caseId)
               ? <Link className="mt-3 inline-flex rounded border bg-white px-3 py-2 text-sm" href={`/value-office?tab=business-cases&create=business-case&sourceOpportunity=${encodeURIComponent(lifecycle.caseId)}`}>Prepare linked Business Case <ArrowRight className="ml-2 h-4 w-4" /></Link>
               : <p className="mt-2 text-xs text-muted-foreground">A current sponsor GO and an eligible Opportunity without a linked case are required. Open an existing linked Business Case from Choose Opportunity when one already exists.</p>}
           </div>}
           <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Sponsor / business owner</p><p className="mt-1 text-sm">{lifecycle.intake.sponsor} / {lifecycle.intake.businessOwner}</p></div>
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Business segment</p><p className="mt-1 text-sm">{divisionName(lifecycle.intake.divisionId)}</p></div>
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Value Stream</p><p className="mt-1 text-sm">{valueStreamName(lifecycle.intake.valueStreamId) || "Choose a Value Stream"}</p></div>
            <div className="rounded border p-3"><p className="text-xs text-muted-foreground">Investment estimate</p><p className="mt-1 text-sm">{lifecycle.intake.investment == null ? "—" : compactMoney(lifecycle.intake.investment, lifecycle.intake.currency)}</p></div>
             <div className="rounded border p-3"><p className="text-xs text-muted-foreground">{lifecycle.projectId ? "Approved project" : lifecycle.intake.existingProjectId ? "Proposed existing project" : "Project plan template"}</p><p className="mt-1 text-sm">{lifecycle.projectId
               ? data.data?.projects.find(project => project.id === lifecycle.projectId)?.name || getValueProjectPlanTemplate(lifecycle.intake.projectTemplateId)?.name || "Approved project"
               : lifecycle.intake.existingProjectId
                 ? `${data.data?.projects.find(project => project.id === lifecycle.intake.existingProjectId)?.name || "Selected existing project"} · linked after funding approval`
                 : getValueProjectPlanTemplate(lifecycle.intake.projectTemplateId)?.name || "Choose before funding approval"}</p></div>
          </div>
           <div className="rounded-md bg-muted/40 p-3 text-sm">
             {lifecycle.intake.opportunityType && <p><strong>Opportunity type:</strong> {lifecycle.intake.opportunityType.replaceAll("-", " ")}{lifecycle.intake.isRegulatory ? " · Regulatory" : ""}</p>}
             {lifecycle.intake.indicativeReturnEstimate && <p className="mt-1"><strong>Indicative return estimate:</strong> {lifecycle.intake.indicativeReturnEstimate}</p>}
             <strong>Problem:</strong> {lifecycle.intake.problem}
             {lifecycle.intake.valueRealizationStatement && <p className="mt-1"><strong>Value Realization statement:</strong> {lifecycle.intake.valueRealizationStatement}</p>}
             {lifecycle.intake.valueMetricIdeas && <p className="mt-1"><strong>Value metric ideas:</strong> {lifecycle.intake.valueMetricIdeas}</p>}
             <p className="mt-1"><strong>Scope:</strong> {lifecycle.intake.scope}</p><p className="mt-1"><strong>Alternatives:</strong> {lifecycle.intake.alternatives}</p><p className="mt-1"><strong>Dependencies:</strong> {lifecycle.intake.dependencies || "—"}</p><p className="mt-1"><strong>Risks and mitigations:</strong> {lifecycle.intake.risksAndMitigations}</p>{lifecycle.intake.regulatoryContext?.length ? <p className="mt-1"><strong>Applicable regulations:</strong> {lifecycle.intake.regulatoryContext.join(", ")}</p> : null}
           </div>
          </div>
          <div hidden={workbench && workspaceTab !== "measures"}>
          <div className="grid gap-2 md:grid-cols-2"><div className="rounded border p-3"><h3 className="text-sm font-semibold">Investment criteria</h3>{lifecycle.intake.criteria.map(c => <div key={c.id} className="mt-2 flex justify-between gap-3 text-sm"><span>{c.name} <span className="text-xs text-muted-foreground">({c.weight}%{c.minimumScore != null ? ` · minimum ${c.minimumScore}` : ""})</span></span><span className={c.minimumScore != null && c.score != null && c.score < c.minimumScore ? "font-medium text-red-700" : ""}>{c.score === null ? "Pending" : `${c.score}/100${c.minimumScore != null && c.score < c.minimumScore ? " · below minimum" : ""}`}</span></div>)}</div>
            <div className="rounded border p-3"><h3 className="text-sm font-semibold">Business Case assessment measures</h3><p className="mt-1 text-xs text-muted-foreground">Saved assessment. Live project KPI values are shown separately above when a project is linked.</p>{lifecycle.intake.measures.map(m => <div key={m.id} className="mt-2 text-sm"><strong>{m.objective}</strong><p>{m.keyResult}</p><p className="text-xs text-muted-foreground">{m.kpi}: baseline {m.baseline}{m.unit} → assessed value {m.current}{m.unit} → target {m.target}{m.unit} by {m.targetDate} · Owner: {m.owner} · {m.formula}</p>{m.baselinePeriod && <p className="text-xs text-muted-foreground">Baseline period: {m.baselinePeriod}</p>}{m.baselineReference && <p className="text-xs text-muted-foreground">Baseline reference: {m.baselineReference}</p>}</div>)}</div></div>
          </div>
           <div hidden={workbench && workspaceTab !== "stakeholders"} className="rounded-md border p-4">
             <div className="flex flex-wrap items-start justify-between gap-3">
               <div>
                 <h3 className="text-sm font-semibold">Stakeholder review</h3>
                 <p className="mt-1 text-sm text-muted-foreground">Advisory input is recorded separately; it does not replace sponsor or funding approval.</p>
               </div>
               <Badge variant="outline">{lifecycle.contributions.length} submitted</Badge>
             </div>
             <div className="mt-3 grid gap-2 sm:grid-cols-3">
               {(["approve", "defer", "reject"] as const).map(vote => (
                 <div key={vote} className="rounded border bg-muted/20 p-2 text-center">
                   <p className="text-lg font-semibold">{lifecycle.contributions.filter(item => item.vote === vote).length}</p>
                   <p className="text-sm capitalize text-muted-foreground">{vote}</p>
                 </div>
               ))}
             </div>
             {lifecycle.contributions.length > 0 ? <div className="mt-3 space-y-2">
               {lifecycle.contributions.map(item => (
                 <div key={item.id} className="rounded border p-3">
                   <div className="flex flex-wrap items-center justify-between gap-2">
                     <p className="text-sm font-medium">{item.actorRole.replaceAll("_", " ")} · {item.vote}</p>
                     <p className="text-xs text-muted-foreground">{new Date(item.updatedAt).toLocaleString()}</p>
                   </div>
                   {item.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{item.comment}</p>}
                 </div>
               ))}
               {lifecycle.events.some(event => event.type === "stakeholder_input_saved") && <details className="rounded border p-3">
                 <summary className="cursor-pointer text-sm font-medium">Stakeholder input history</summary>
                 <div className="mt-2 space-y-2">
                   {lifecycle.events.filter(event => event.type === "stakeholder_input_saved").map(event => {
                     const saved = (event.snapshot as { current?: { actorRole?: string; vote?: string; comment?: string } } | undefined)?.current;
                     return <div key={event.id} className="border-t pt-2 text-sm">
                       <p className="font-medium">{saved?.actorRole?.replaceAll("_", " ") || "Contributor"} · {saved?.vote || "Position"} · {new Date(event.at).toLocaleString()}</p>
                       {saved?.comment && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{saved.comment}</p>}
                     </div>;
                   })}
                 </div>
               </details>}
             </div> : <p className="mt-3 text-sm text-muted-foreground">No stakeholder input yet.</p>}
             {data.data?.canContribute ? <div className="mt-4 grid gap-3 border-t pt-4 md:grid-cols-[minmax(180px,0.45fr)_minmax(0,1fr)_auto] md:items-end">
               <label className="block text-sm font-medium">Your position
                 <select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={contributionVote}
                   onChange={event => setContributionVote(event.target.value as typeof contributionVote)} disabled={!["draft", "assessment-approved", "returned"].includes(lifecycle.stage)}>
                   <option value="">Choose a position</option>
                   <option value="approve">Approve</option>
                   <option value="defer">Defer</option>
                   <option value="reject">Reject</option>
                 </select>
               </label>
               <label className="block text-sm font-medium">Comment
                 <Textarea className="mt-1" rows={2} maxLength={3000} value={contributionComment}
                   onChange={event => setContributionComment(event.target.value)} placeholder="Add context or conditions for your position"
                   disabled={!["draft", "assessment-approved", "returned"].includes(lifecycle.stage)} />
               </label>
               <Button size="sm" variant="outline" disabled={!contributionVote || !data.data?.canContribute || operation.isPending ||
                 !["draft", "assessment-approved", "returned"].includes(lifecycle.stage)}
                 onClick={() => void saveStakeholderInput()}>{operation.isPending ? "Saving…" : "Save input"}</Button>
             </div> : <p className="mt-3 text-sm text-muted-foreground"><a className="underline" href="/api/login">Sign in</a> to submit stakeholder input.</p>}
           </div>
           <div hidden={workbench && workspaceTab !== "governance"} className="rounded-md border p-3"><div className="mb-2 flex items-center gap-2"><Workflow className="h-4 w-4" /><h3 className="text-sm font-semibold">Go / No-Go decision gates</h3></div>
             <div className="grid gap-3 md:grid-cols-3"><div className="rounded border p-3 text-sm"><strong>1. Business sponsor review</strong><p className="my-1 text-xs text-muted-foreground">The assigned business sponsor reviews the assessment scope. This does not authorize funding or project delivery.</p>
                 {lifecycle.stage === "draft" || lifecycle.stage === "returned" ? <div className="space-y-2"><p className="text-xs text-muted-foreground">Assign and decide this gate in the Action Inbox so the reviewer, due date, and rationale are recorded together.</p>
                   <Link className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted" href={workbench ? `/value-office?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}` : `/value-operations?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}`}>Open sponsor review</Link></div>
                   : <Badge variant="outline">{lifecycle.decisions.find(d => d.gate === "sponsor")?.decision || "Pending"}</Badge>}</div>
               <div className="rounded border p-3 text-sm"><strong>2. Executive review</strong><p className="my-1 text-xs text-muted-foreground">The executive records a version-bound decision and comments after assessment. Approval advances to funding review; it does not authorize funding.</p>
                 {lifecycle.stage === "executive-review"
                   ? <div className="space-y-2"><p className="text-xs text-muted-foreground">The executive decision is waiting in the Action Inbox.</p>
                     <Link className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted" href={workbench ? `/value-office?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}` : `/value-operations?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}`}>Open executive review</Link></div>
                   : <Badge variant="outline">{lifecycle.decisions.find(d => d.gate === "executive")?.decision || "After discovery"}</Badge>}</div>
               <div className="rounded border p-3 text-sm"><strong>3. CFO / Finance funding review</strong><p className="my-1 text-xs text-muted-foreground">An assigned company Admin or CFO reviews the version-bound funding packet. An Admin may approve the same case they sponsored.</p>
                {(lifecycle.stage === "draft" || lifecycle.stage === "assessment-approved") && !discoveryComplete && <Button size="sm" variant="outline" disabled={operation.isPending} onClick={() => void runAutomaticDiscovery(lifecycle.caseId, lifecycle.version)}><Sparkles className="mr-1 h-4 w-4" />Run planning review</Button>}
                  {(lifecycle.stage === "draft" || lifecycle.stage === "assessment-approved") && discoveryComplete && canContinueDiscovery && <Button size="sm" variant="outline" disabled={operation.isPending || automaticDiscovery?.status === "running"} onClick={() => void runAutomaticDiscovery(lifecycle.caseId, lifecycle.version)}><Sparkles className="mr-1 h-4 w-4" />Continue planning review</Button>}
                 {lifecycle.stage === "assessment-approved" && discoveryComplete && !canContinueDiscovery && <p className="text-xs text-muted-foreground">Save a new answer, correction or supporting source to enable another discovery pass.</p>}
                {lifecycle.stage === "assessment-approved" && lifecycle.questions.some(q => q.required && !q.answered.trim()) && <p className="mt-2 text-xs text-amber-700">Answer the required discovery questions below before preparing a decision packet.</p>}
                 {lifecycle.stage === "assessment-approved" && !lifecycle.projectId && !lifecycle.intake.existingProjectId && !lifecycle.intake.projectTemplateId && <p className="mt-2 text-xs text-amber-700">Choose a project plan template before submitting for executive review.</p>}
                {lifecycle.stage === "assessment-approved" && canEdit && <div className="mt-2"><Textarea className="mb-2" placeholder="Assessment findings for executive review" value={decisionNotes} onChange={e => setDecisionNotes(e.target.value)} /><Button size="sm" variant="outline" disabled={operation.isPending} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/ready`, { expectedVersion: lifecycle.version })}>Submit for executive review</Button></div>}
                 {lifecycle.stage === "executive-review" && <div><p className="mb-2 text-xs text-muted-foreground">Executive review is open for revision {lifecycle.revision}. Approval moves this case to the separate funding review.</p>
                     <Link className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted" href={workbench ? `/value-office?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}` : `/value-operations?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}`}>Open executive review</Link></div>}
                 {lifecycle.stage === "investment-ready" && <div><p className="mb-2 text-xs text-muted-foreground">Packet prepared for revision {lifecycle.revision}. Funding is decided by the assigned Admin or CFO in the Action Inbox; approval creates or links the project.</p>
                   {(data.data?.canEdit || data.data?.canApproveInvestment) && <Link className="inline-flex h-9 items-center rounded-md border px-3 text-xs font-medium transition hover:bg-muted" href={workbench ? `/value-office?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}` : `/value-operations?tab=inbox&case=${encodeURIComponent(lifecycle.caseId)}`}>Open funding review</Link>}
                   {!data.data?.canEdit && !data.data?.canApproveInvestment && <p className="text-xs">Waiting for the assigned company Admin or CFO to review this funding packet.</p>}</div>}
              </div></div>
          </div>
           <div hidden={workbench && workspaceTab !== "skills"}>
           {!lifecycle.skillRuns.length && <p className="lifecycle-workspace-empty">No Skill execution is recorded for this assessment yet. Confirm the applicable Skills in the assessment form and explicitly run planning review. No readiness or approval is inferred.</p>}
           <div className="flex flex-wrap gap-2">
             {lifecycle.intake.skillBundle.map(pin => <Badge variant="outline" key={pin.skillId}>{pin.skillId} · v{pin.version}</Badge>)}
             {canEdit && ["draft", "assessment-approved"].includes(lifecycle.stage) && <Button variant="outline" disabled={operation.isPending || automaticDiscovery?.status === "running"}
               onClick={() => void runAutomaticDiscovery(lifecycle.caseId, lifecycle.version)}>Run planning review</Button>}
           </div>
           {automaticDiscovery?.caseId === lifecycle.caseId && <div role="status" className={`rounded border p-3 text-sm ${automaticDiscovery.status === "failed" ? "border-amber-300 bg-amber-50 text-amber-900" : "bg-muted/30"}`}>
             {automaticDiscovery.status === "running" ? "Planning review is running on the saved opportunity." : automaticDiscovery.status === "complete" ? "Planning review completed. Questions, findings, recommendations and the opportunity planning draft are ready for human review." : `Planning review did not complete: ${automaticDiscovery.message || "Try again when ready."}`}
           </div>}
           {lifecycle.skillRuns.some(run => run.skillId === "assessment-orchestration" && run.status === "completed") && <details className="rounded border p-3">
             <summary className="cursor-pointer text-sm font-semibold">Planning review findings and recommendations</summary>
             {(() => {
               const run = lifecycle.skillRuns.find(item => item.skillId === "assessment-orchestration" && item.status === "completed");
               if (!run) return null;
               return <div className="mt-3 space-y-3 text-sm">
                 <p>{run.summary}</p>
                 {run.findings.length > 0 && <div><h4 className="font-medium">Findings</h4><ul className="mt-1 list-disc space-y-1 pl-5">{run.findings.map((finding, index) => <li key={index}>{finding}</li>)}</ul></div>}
                 {(run.recommendations ?? []).length > 0 && <div><h4 className="font-medium">Recommendations</h4><ul className="mt-1 list-disc space-y-1 pl-5">{(run.recommendations ?? []).map((recommendation, index) => <li key={index}>{recommendation}</li>)}</ul></div>}
                 {(run.proposedChanges ?? []).length > 0 && <div><h4 className="font-medium">Proposed field changes</h4><div className="mt-2 space-y-2">
                   {(run.proposedChanges ?? []).map((proposal, index) => {
                     const availableInOpportunity = ["problem", "indicativeReturnEstimate", "valueRealizationStatement", "valueMetricIdeas"].includes(proposal.field);
                     const canApply = canEdit && editingAllowed && (!earlyOpportunity || availableInOpportunity);
                     return <div key={`${proposal.field}-${index}`} className="rounded border bg-background p-3">
                       <div className="flex flex-wrap items-start justify-between gap-3">
                         <div className="min-w-0 flex-1">
                           <p className="font-medium">{proposal.field.replace(/([A-Z])/g, " $1").replace(/^./, letter => letter.toUpperCase())}</p>
                           <p className="mt-1 whitespace-pre-wrap">{proposal.value}</p>
                           <p className="mt-1 text-xs text-muted-foreground">{proposal.rationale}</p>
                           <p className="mt-1 text-xs text-muted-foreground">Sources: {proposal.sourceReferences.join(" · ") || "No source reference provided"}</p>
                         </div>
                         <Button size="sm" variant="outline" disabled={!canApply} onClick={() => {
                           setForm(current => ({ ...current, [proposal.field]: proposal.value }));
                           setSelectedId(lifecycle.caseId);
                           setEditing(true);
                           setPendingSourceDocuments([]);
                           setSkillBundleConfirmed(true);
                           setClassificationConfirmed(true);
                         }}>{canApply ? "Review in form" : earlyOpportunity && !availableInOpportunity ? "Available in Business Case" : "Read only"}</Button>
                       </div>
                     </div>;
                   })}
                 </div></div>}
               </div>;
             })()}
           </details>}
           {(() => {
             const planningRuns = lifecycle.skillRuns
               .filter(item => item.skillId === "opportunity-planning" && item.status === "completed" && item.productDefinition)
               .sort((a, b) => b.inputRevision - a.inputRevision || b.at.localeCompare(a.at));
             const run = planningRuns[0];
             if (!run?.productDefinition) return null;
             const measures = (run.inputSnapshot as { intake?: BusinessCaseIntake }).intake?.measures ?? [];
             return <BusinessCaseProductDefinition productDefinition={run.productDefinition}
               skillVersion={run.skillVersion} inputRevision={run.inputRevision} measures={measures}
               previousVersions={planningRuns.slice(1).flatMap(version => version.productDefinition ? [{
                 productDefinition: version.productDefinition,
                 skillVersion: version.skillVersion,
                 inputRevision: version.inputRevision,
               }] : [])} />;
           })()}
           {lifecycle.questions.length > 0 && <div className="rounded border p-3"><h3 className="mb-1 text-sm font-semibold">Planning questions and answers</h3><p className="mb-3 text-xs text-muted-foreground">Contributors can add answers and supporting evidence before sponsor review. Each saved response triggers a new planning review.</p>
            {lifecycle.questions.map(q => {
              const answerEvents = lifecycle.events.filter(event => event.type === "discovery_answered" &&
                (event.snapshot as { questionId?: string } | undefined)?.questionId === q.id);
              return <div key={q.id} className="mb-4 rounded border p-3">
                <p className="text-sm font-medium">{q.question}{q.required && <span className="ml-2 text-xs font-normal text-muted-foreground">Required for funding review</span>}</p>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  <label className="block text-sm">Answer
                    <Textarea className="mt-1" aria-label={`Answer: ${q.question}`} disabled={!canEdit || !["draft", "assessment-approved"].includes(lifecycle.stage)} placeholder="Record the owner's response" onChange={e => setAnswerDrafts(previous => ({ ...previous, [q.id]: e.target.value }))} value={answerDrafts[q.id] ?? q.answered} />
                  </label>
                  <label className="block text-sm">Supporting evidence
                    <Textarea className="mt-1" aria-label={`Evidence: ${q.question}`} rows={2} disabled={!canEdit || !["draft", "assessment-approved"].includes(lifecycle.stage)} placeholder="Add the evidence or correction that supports the answer" onChange={e => setAnswerEvidenceDrafts(previous => ({ ...previous, [q.id]: e.target.value }))} value={answerEvidenceDrafts[q.id] ?? q.evidence ?? ""} />
                  </label>
                  <label className="block text-sm md:col-span-2">Source details
                    <Input className="mt-1" aria-label={`Source details: ${q.question}`} disabled={!canEdit || !["draft", "assessment-approved"].includes(lifecycle.stage)} placeholder="Document, page, owner or link" onChange={e => setAnswerSourceDrafts(previous => ({ ...previous, [q.id]: e.target.value }))} value={answerSourceDrafts[q.id] ?? q.sourceDetails ?? ""} />
                  </label>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">Saved by {q.answeredBy || "—"}{q.answeredAt ? ` · ${new Date(q.answeredAt).toLocaleString()}` : ""}</p>
                  <Button size="sm" variant="outline" disabled={!canEdit || operation.isPending || !["draft", "assessment-approved"].includes(lifecycle.stage) || !(answerDrafts[q.id] ?? q.answered).trim()}
                    onClick={() => void saveDiscoveryAnswer(q.id,
                      answerDrafts[q.id] ?? q.answered,
                      answerEvidenceDrafts[q.id] ?? q.evidence ?? "",
                      answerSourceDrafts[q.id] ?? q.sourceDetails ?? "")}>Save answer and evidence</Button>
                </div>
                {answerEvents.length > 0 && <details className="mt-2 rounded border p-2">
                  <summary className="cursor-pointer text-xs font-medium">Answer history ({answerEvents.length})</summary>
                  {answerEvents.map(event => {
                    const snapshot = event.snapshot as { current?: { answer?: string; evidence?: string; sourceDetails?: string } } | undefined;
                    return <div key={event.id} className="border-t py-2 text-xs">
                      <p className="font-medium">{new Date(event.at).toLocaleString()} · {event.summary}</p>
                      <p><strong>Answer:</strong> {snapshot?.current?.answer || "—"}</p>
                      {!!snapshot?.current?.evidence && <p><strong>Evidence:</strong> {snapshot.current.evidence}</p>}
                      {!!snapshot?.current?.sourceDetails && <p><strong>Source:</strong> {snapshot.current.sourceDetails}</p>}
                    </div>;
                  })}
                </details>}
              </div>;
            })}
          </div>}
          {lifecycle.skillRuns.length > 0 && <div className="rounded border p-3"><h3 className="mb-2 text-sm font-semibold">Skill execution history</h3>{lifecycle.skillRuns.map(run => <div key={run.id} className="border-t py-2 text-sm">
            <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{run.skillId} v{run.skillVersion}</Badge><span>{run.status}</span><span className="text-xs text-muted-foreground">{new Date(run.at).toLocaleString()}</span></div>
            <p className="mt-1">{run.summary}</p>
            {(run.inputSnapshot || run.controlIds?.length || run.toolsInvoked?.length || run.findings.length || run.recommendations?.length) && <details className="mt-2 rounded border p-2">
              <summary className="cursor-pointer text-xs font-medium">Execution evidence · revision {run.inputRevision}{run.inputRevision !== lifecycle.revision ? " · Historical — not current revision" : " · Current revision"}</summary>
              <div className="mt-2 space-y-2 text-xs">
                {!!run.controlIds?.length && <p><strong>Controls:</strong> {run.controlIds.join(" · ")}</p>}
                {!!run.toolsInvoked?.length && <p><strong>Tools and validators:</strong> {run.toolsInvoked.join(" · ")}</p>}
                {!!run.findings.length && <p><strong>Findings:</strong> {run.findings.join(" · ")}</p>}
                {!!run.recommendations?.length && <p><strong>Recommendations:</strong> {run.recommendations.join(" · ")}</p>}
                {run.inputSnapshot && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted/50 p-2">{JSON.stringify(run.inputSnapshot, null, 2)}</pre>}
              </div>
            </details>}
          </div>)}</div>}
          </div>
          <div hidden={workbench && workspaceTab !== "investment"}>
          {!lifecycle.intake.financials ? <p className="lifecycle-workspace-empty">No operating-to-cash bridge has been recorded. Edit the Investment section to capture assumptions and supporting sources. Indicative returns are not validated savings.</p> : (() => {
            const financials = lifecycle.intake.financials;
            const result = calculateCaseFinancials(financials);
            return <section className="rounded border p-4"><h3 className="text-sm font-semibold">Saved investment and operating-to-cash bridge</h3>
              <p className="mt-1 text-xs text-muted-foreground">Planning estimates from the saved assessment; capacity and cash are distinct. These figures are not realized value.</p>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {([
                  ["Implementation cost", compactMoney(financials.implementationCost, financials.currency)],
                  ["Operating cost", compactMoney(financials.operatingCost, financials.currency)],
                  ["Net annual capacity value", compactMoney(result.netAnnualCapacity, financials.currency)],
                  ["Annual cash benefit", compactMoney(result.annualCashBenefit, financials.currency)],
                  ["First-year net cash", compactMoney(result.firstYearNetCash, financials.currency)],
                  ["Payback", result.paybackMonths == null ? "Not established" : Number.isFinite(result.paybackMonths) ? `${formatFiniteFixed(result.paybackMonths, 1)} months` : "—"],
                ] as const).map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-sm font-medium">{value}</dd></div>)}
              </dl><p className="mt-3 text-xs text-muted-foreground">Volume {formatFiniteNumber(financials.volume)} · Cost per unit {compactMoney(financials.unitCost, financials.currency)} · Expected benefit {formatFinitePercent(financials.expectedBenefitPct, 1)} · Cash conversion {formatFinitePercent(financials.cashConversionPct, 1)} · Period {financials.period}</p>
            </section>;
          })()}
          {lifecycle.scenarios.length > 0 && <div className="rounded border p-3"><h3 className="mb-2 text-sm font-semibold">Saved what-if scenarios · approval unchanged</h3>{lifecycle.scenarios.map(s => {
            const base = lifecycle.intake.financials ? calculateCaseFinancials(lifecycle.intake.financials) : null;
            const cashDelta = base ? s.result.annualCashBenefit - base.annualCashBenefit : null;
            return <div key={s.id} className="border-t py-2 text-sm">
              <b>{s.name}</b> · annual cash {compactMoney(s.result.annualCashBenefit, s.inputs.currency)}
              {cashDelta !== null && <> · vs case {cashDelta >= 0 ? "+" : ""}{compactMoney(cashDelta, s.inputs.currency)}</>}
              <div className="mt-1 text-xs text-muted-foreground">Capacity {compactMoney(s.result.netAnnualCapacity, s.inputs.currency)} · year-one net {compactMoney(s.result.firstYearNetCash, s.inputs.currency)} · payback {s.result.paybackMonths == null || !Number.isFinite(s.result.paybackMonths) ? "—" : `${formatFiniteFixed(s.result.paybackMonths, 1)} months`}</div>
            </div>;
          })}</div>}
          </div>
          <div hidden={workbench && workspaceTab !== "handoff"}>
          <p className="text-sm text-muted-foreground">Funding acceptance creates or links the project. A use case is a project type—not a bypass around project planning, human approval or publishing controls. Segment, Value Stream and KPI links stay attached to the same records.</p>
          {workbench && lifecycle.stage === "converted" && lifecycle.projectApproval && <ProductManagementProjectCard
            key={lifecycle.projectId} lifecycle={lifecycle} project={linkedProject || undefined} workbench
            projectApprovalReviewId={selected?.projectApprovalReviewId} companyId={company.id} canEdit={canEdit}
            divisionName={divisionName(lifecycle.intake.divisionId)} valueStreamName={valueStreamName(lifecycle.intake.valueStreamId)} />}
          {!lifecycle.projectId && <p className="lifecycle-workspace-empty">No project has been created from this case. Complete the required assessment, executive and funding decisions in Go / No-Go and Action Inbox first. This screen cannot bypass those decisions.</p>}
          {linkedProject && <div className="flex flex-wrap gap-2 rounded-md bg-primary/5 p-3">
            <Link className="inline-flex items-center gap-2 text-sm font-medium underline" href={workbench ? unifiedWorkbenchRecordPath("project", linkedProject.id) : `/project/${encodeURIComponent(linkedProject.id)}`}>Open linked project <ArrowUpRight className="h-4 w-4" /></Link>
            <Link className="inline-flex items-center gap-2 text-sm font-medium underline" href={workbench ? "/value-office?tab=program" : `/segment/${encodeURIComponent(lifecycle.intake.divisionId)}`}>Open business segment <ArrowUpRight className="h-4 w-4" /></Link>
            {lifecycle.vroBenefitId && <a className="inline-flex items-center gap-2 text-sm font-medium underline" href={workbench ? `/value-office?tab=program&benefit=${encodeURIComponent(lifecycle.vroBenefitId)}` : `/dashboard/vro?benefit=${encodeURIComponent(lifecycle.vroBenefitId)}`}>Open VRO value case <ArrowUpRight className="h-4 w-4" /></a>}
          </div>}
          </div>
          <div hidden={workbench && workspaceTab !== "evidence"}>
           {!lifecycle.intake.documents.length && !selected?.sourceDocuments.length && <p className="lifecycle-workspace-empty">No supporting documents are attached. Use Edit assessment inputs to add files or source references; missing evidence is not treated as verified.</p>}
           {lifecycle.intake.documents.length > 0 && <div className="rounded border p-3"><h3 className="mb-2 text-sm font-semibold">Supporting links</h3>{lifecycle.intake.documents.map(document => <a key={document.url} target="_blank" rel="noreferrer" className="block text-sm underline" href={document.url}>{document.title} {document.note && `· ${document.note}`}</a>)}</div>}
           {selected?.sourceDocuments?.length > 0 && <div className="rounded border p-3">
             <h3 className="mb-2 text-sm font-semibold">Uploaded case details</h3>
             <div className="space-y-2">{selected.sourceDocuments.map(document => <div key={document.id} className="rounded border p-2">
               <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                 <span className="flex items-center gap-2"><FileText className="h-4 w-4" />{document.filename}
                   <span className="text-xs text-muted-foreground">{document.pageCount ? `${document.pageCount} pages / slides` : `${Math.ceil(document.fileSize / 1024)} KB`}</span></span>
                  {canEdit && document.originalAvailable && <Button size="sm" variant="outline" disabled={downloadingSourceId === document.id}
                    onClick={() => void downloadSourceDocument(lifecycle.caseId, document.id, document.filename)}>
                    <Download className="mr-1 h-3.5 w-3.5" />{downloadingSourceId === document.id ? "Downloading…" : "Download original"}
                  </Button>}
                 <Button size="sm" variant="outline" disabled={loadingSourceId === document.id || !!sourceDocumentText[document.id]}
                   onClick={() => void loadSourceDocumentText(lifecycle.caseId, document.id)}>
                   {sourceDocumentText[document.id] ? "Text loaded" : loadingSourceId === document.id ? "Loading…" : "View extracted text"}
                 </Button>
               </div>
               {sourceDocumentText[document.id] && <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-muted/30 p-2 text-xs">{sourceDocumentText[document.id]}</pre>}
             </div>)}</div>
           </div>}
           {sourceUploadError && !editing && <p role="alert" className="text-sm text-destructive">{sourceUploadError}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit && editingAllowed && lifecycle.stage !== "converted" && <Button variant="outline" onClick={() => editCase(lifecycle)}>Edit assessment inputs</Button>}
            {lifecycle.stage === "approved" && <Badge variant="secondary">Investment approved · project conversion pending</Badge>}
            {lifecycle.stage === "converted" && <Badge variant="secondary"><Check className="mr-1 h-3 w-3" />Project and VRO case linked</Badge>}
          </div>
        </CardContent></Card>

        {lifecycle.intake.financials && <div hidden={workbench && workspaceTab !== "investment"}><Card><CardHeader><CardTitle>Scenario comparison</CardTitle></CardHeader><CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">Change adoption, containment, handling, AI run cost and go-live timing to compare value outcomes. Saving records a separate what-if and never changes the approved case.</p>
          {scenarioFieldGroups.map(group => <section key={group.title} className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</h3>
            <div className="grid gap-3 md:grid-cols-3">{group.fields.map(field => <label key={field.key} className="space-y-1 text-sm">
              <Label>{field.label}</Label>
              <Input type="number" min={field.min} max={field.max} step={field.step}
                value={scenarioInputs?.[field.key] ?? scenarioBaseInputs(lifecycle.intake.financials!)[field.key]}
                onChange={event => setScenarioInputs(previous => ({
                  ...scenarioBaseInputs(previous ?? lifecycle.intake.financials!), [field.key]: Number(event.target.value),
                }))} />
            </label>)}</div>
          </section>)}
          <div className="flex flex-wrap gap-2">
            <Button disabled={operation.isPending} onClick={() => call(`/api/business-case-lifecycle/${lifecycle.caseId}/scenarios`, {
              expectedVersion: lifecycle.version, id: newId(), name: `Scenario ${lifecycle.scenarios.length + 1}`,
              inputs: scenarioInputs ?? scenarioBaseInputs(lifecycle.intake.financials!),
            })}>Save comparison</Button>
            <Button variant="outline" onClick={() => setScenarioInputs(null)}>Reset to case assumptions</Button>
          </div>
        </CardContent></Card></div>}

        <div hidden={workbench && workspaceTab !== "history"}><Card><CardHeader><CardTitle className="text-base">Case activity and decision history</CardTitle></CardHeader><CardContent className="space-y-2">
          {lifecycle.decisions.map(decision => <div key={decision.id} className="rounded border p-2 text-sm"><Badge variant="outline">{decision.gate} · {decision.decision}</Badge><span className="ml-2 text-xs text-muted-foreground">revision {decision.revision} · {new Date(decision.at).toLocaleString()} · {decision.actorRole}</span><p className="mt-1">{decision.notes}</p></div>)}
          {lifecycle.events.map(event => <div key={event.id} className="flex items-start gap-2 border-t py-2 text-sm"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /><div>{event.summary}<div className="text-xs text-muted-foreground">{new Date(event.at).toLocaleString()} · revision {event.revision}</div></div></div>)}
        </CardContent></Card></div>
      </div> : <Card><CardContent className="flex min-h-72 flex-col items-center justify-center gap-3 p-6 text-center">
        <Workflow className="h-8 w-8 text-muted-foreground" /><h3 className="text-lg font-semibold">Start a strategic assessment</h3>
        <p className="max-w-md text-sm text-muted-foreground">Create opportunities from the Value Realization menu. A Business Case can be started only from a saved eligible opportunity, and carries its segment and supporting details forward.</p>
      </CardContent></Card>}
    </div>
  </div>;

}
