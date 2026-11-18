import { discloseLegacyKpi, discloseRecordedProfits, discloseRecordedClimate } from "../shared/dataProvenance";
import { createKpiWithHistory, updateKpiWithHistory, getKpiHistory } from "./kpiHistory";
import type { KpiChangeActor, KpiChangeHistory } from "@shared/schema";
import { 
  type User, type UpsertUser, 
  type Policy, type InsertPolicy,
  type BusinessUnit, type InsertBusinessUnit,
  type Project, type InsertProject,
  type ProjectTemplate, type InsertProjectTemplate,
  type PolicyBusinessUnitLink, type InsertPolicyBusinessUnitLink,
  type PolicyProjectLink, type InsertPolicyProjectLink,
  type AgentMemory, type InsertAgentMemory,
  type AgentPattern, type InsertAgentPattern,
  type AgentTaskQueue, type InsertAgentTaskQueue,
  type Intervention, type InsertIntervention,
  type AgentDiscussion, type InsertAgentDiscussion,
  type DiscussionMessage, type InsertDiscussionMessage,
  type ProjectMetric, type InsertProjectMetric,
  type AgentActivityLog, type InsertAgentActivityLog,
  type Alert, type InsertAlert,
  type Feature, type InsertFeature,
  type Story, type InsertStory,
  type Task, type InsertTask,
  type Resource, type InsertResource,
  type Milestone, type InsertMilestone,
  type Dependency, type InsertDependency,
  type ProjectFinancials, type InsertProjectFinancials,
  type Risk, type InsertRisk,
  type Okr, type InsertOkr,
  type KeyResult, type InsertKeyResult,
  type Kpi, type InsertKpi,
  type Portfolio, type InsertPortfolio,
  type ValueStream, type InsertValueStream,
  type Art, type InsertArt,
  type Team, type InsertTeam,
  type ProgramIncrement, type InsertProgramIncrement,
  type Epic, type InsertEpic,
  type Capability, type InsertCapability,
  type Sprint, type InsertSprint,
  type StrategicTheme, type InsertStrategicTheme,
  type SourceSystem, type InsertSourceSystem,
  type McpAdapter, type InsertMcpAdapter,
  type FieldMapping, type InsertFieldMapping,
  type IngestionJob, type InsertIngestionJob,
  type McpToolMapping, type InsertMcpToolMapping,
  type Division, type InsertDivision,
  type DivisionKpi, type InsertDivisionKpi,
  type DivisionOkr, type InsertDivisionOkr,
  type DivisionRisk, type InsertDivisionRisk,
  type CompanyOverview, type InsertCompanyOverview,
  type ClimateMetric, type InsertClimateMetric,
  type EnterpriseRiskCategory, type InsertEnterpriseRiskCategory,
  type EnterpriseRisk, type InsertEnterpriseRisk,
  type SyncJob, type InsertSyncJob,
  type SyncJobRun, type InsertSyncJobRun,
  type WebhookEndpoint, type InsertWebhookEndpoint,
  type WebhookEvent, type InsertWebhookEvent,
  type IngestionSession, type InsertIngestionSession,
  type QaReview, type InsertQaReview,
  type ClarifyingQuestion, type InsertClarifyingQuestion,
  type VroMetric, type InsertVroMetric,
  type Benchmark, type InsertBenchmark,
  type AppConfig, type InsertAppConfig,
  type DashboardWidget, type InsertDashboardWidget,
  type Notification, type InsertNotification,
  type UserRole, type InsertUserRole,
  type ScheduledReport, type InsertScheduledReport,
  type ExportJob, type InsertExportJob,
  type TutorialProgress, type InsertTutorialProgress,
  type AuditTrail, type InsertAuditTrail,
  type ChatMessage, type InsertChatMessage,
  type Conversation, type InsertConversation,
  type Message, type InsertMessage,
  type ExecutiveInsightRecord, type InsertExecutiveInsight,
  type ImpactAnalysisRecord, type InsertImpactAnalysis,
  type PodcastRecord, type InsertPodcast,
  type DashboardLayout, type InsertDashboardLayout,
  type Service, type InsertService,
  type ServiceDependency, type InsertServiceDependency,
  type Incident, type InsertIncident,
  type DeployGate, type InsertDeployGate,
  type AgentMessage, type InsertAgentMessage,
  type Sop, type InsertSop,
  services, serviceDependencies, incidents, deployGates, agentMessages, sops,
  users, policies, businessUnits, projects, projectTemplates, policyBusinessUnitLinks, policyProjectLinks,
  agentMemory, agentPatterns, agentTaskQueue, interventions, businessCases, agentDiscussions, discussionMessages,
  projectMetrics, agentActivityLog, alerts, features, stories, tasks, resources, milestones, dependencies, projectFinancials, risks,
  okrs, keyResults, kpis,
  portfolios, valueStreams, arts, teams, programIncrements, epics, capabilities, sprints, strategicThemes,
  sourceSystems, mcpAdapters, fieldMappings, ingestionJobs, mcpToolMappings,
  divisions, divisionKpis, divisionOkrs, divisionRisks,
  companyOverview, climateMetrics, enterpriseRiskCategories, enterpriseRisks,
  syncJobs, syncJobRuns, webhookEndpoints, webhookEvents,
  ingestionSessions, qaReviews, clarifyingQuestions,
  vroMetrics, benchmarks, appConfig, dashboardWidgets,
  notifications, userRoles, scheduledReports, exportJobs, tutorialProgress, auditTrail,
  chatMessages, conversations, messages, executiveInsights, impactAnalyses, podcasts,
  dashboardLayouts,
  whiteLabelConfigs
} from "@shared/schema";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, ne, desc, and, or, inArray, gte, isNotNull, isNull, sql, notLike, ilike } from "drizzle-orm";
import pkg from "pg";
import { createHash } from "crypto";
import {
  reservedSectionLayoutSpecSchema,
  type DashboardSection,
  type ReservedSectionLayoutSpec,
} from "@shared/dashboardSectionLayouts";
const { Pool } = pkg;

let cachedConfigId: string | null = null;
let cachedConfigIdTime = 0;
const CONFIG_CACHE_MS = 5000;

// Test tenants (created by tests/applyWhiteLabel.test.ts with the `wl-int-`
// company-name prefix) can leak into the dev DB when a test run is interrupted
// before its best-effort teardown runs. A leaked, *applied* test tenant would
// otherwise become the most-recently-applied row and silently hijack the active
// dashboard / company list. This predicate excludes them from every "active
// tenant" + list query so a user can never see or land on a test tenant.
export const excludeTestTenants = sql`${whiteLabelConfigs.companyName} NOT ILIKE 'wl-int-%'`;

export async function getActiveConfigId(): Promise<string> {
  const now = Date.now();
  if (cachedConfigId && (now - cachedConfigIdTime) < CONFIG_CACHE_MS) {
    return cachedConfigId;
  }
  try {
    const result = await db.select({ id: whiteLabelConfigs.id })
      .from(whiteLabelConfigs)
      .where(and(isNotNull(whiteLabelConfigs.appliedAt), excludeTestTenants))
      .orderBy(desc(whiteLabelConfigs.appliedAt))
      .limit(1);
    cachedConfigId = result.length > 0 ? result[0].id : "default";
    cachedConfigIdTime = now;
    return cachedConfigId;
  } catch {
    return "default";
  }
}

export function invalidateConfigCache() {
  cachedConfigId = null;
  cachedConfigIdTime = 0;
  cachedCurrencySymbol = null;
  cachedCurrencySymbolTime = 0;
  knownConfigIds.clear();
  knownConfigIdsTime = 0;
}

// ────────────────────────────────────────────────────────────────────────────
// Per-request tenant resolver (Task #121)
//
// `getActiveConfigId()` above returns the most-recently-applied white-label
// config — a global singleton suitable for background jobs, cron, and the
// white-label wizard, none of which have a request context.
//
// `getRequestConfigId(req)` is the request-scoped variant. It reads the
// `x-config-id` request header (the tenant transport), validates that the
// supplied id corresponds to a real white-label config (so the header can't
// be used to inject arbitrary strings into `WHERE config_id = $1`), and
// falls back to the global active config if no header is present. This is
// what every `/api/*` handler that touches tenant-scoped data should call.
//
// The whitelist of valid configIds is cached for 30s so we don't pay an
// extra round-trip on every request. The cache is invalidated whenever a
// new white-label config is applied (`invalidateConfigCache`).
// ────────────────────────────────────────────────────────────────────────────

const knownConfigIds = new Set<string>();
let knownConfigIdsTime = 0;
const KNOWN_CONFIG_TTL_MS = 30_000;

async function isKnownConfigId(candidate: string): Promise<boolean> {
  const now = Date.now();
  if (knownConfigIds.has(candidate) && (now - knownConfigIdsTime) < KNOWN_CONFIG_TTL_MS) {
    return true;
  }
  if ((now - knownConfigIdsTime) >= KNOWN_CONFIG_TTL_MS) {
    try {
      const rows = await db.select({ id: whiteLabelConfigs.id }).from(whiteLabelConfigs);
      knownConfigIds.clear();
      for (const r of rows) knownConfigIds.add(r.id);
      knownConfigIds.add('default');
      knownConfigIdsTime = now;
    } catch {
      // If the lookup fails, refuse to validate and let the caller fall back
      // to the global active config — never echo the header through unchecked.
      return false;
    }
  }
  return knownConfigIds.has(candidate);
}

export interface TenantRequestLike {
  headers?: Record<string, string | string[] | undefined> | { [key: string]: any };
}

export async function getRequestConfigId(req: TenantRequestLike | undefined | null): Promise<string> {
  const headers = req?.headers as Record<string, string | string[] | undefined> | undefined;
  const raw = headers?.['x-config-id'] ?? headers?.['X-Config-Id'];
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (trimmed && /^[a-zA-Z0-9_\-]+$/.test(trimmed)) {
      if (await isKnownConfigId(trimmed)) {
        return trimmed;
      }
    }
  }
  return getActiveConfigId();
}

export async function getExplicitRequestConfigId(req: TenantRequestLike | undefined | null): Promise<string> {
  const headers = req?.headers as Record<string, string | string[] | undefined> | undefined;
  const raw = headers?.['x-config-id'] ?? headers?.['X-Config-Id'];
  const candidate = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (!candidate || !/^[a-zA-Z0-9_-]+$/.test(candidate) || !(await isKnownConfigId(candidate))) {
    throw new Error('A valid x-config-id tenant header is required');
  }
  return candidate;
}

let cachedCurrencySymbol: string | null = null;
let cachedCurrencySymbolTime = 0;

export async function warmCurrencyCache(): Promise<void> {
  try {
    const active = await db.select().from(whiteLabelConfigs)
      .where(and(isNotNull(whiteLabelConfigs.appliedAt), excludeTestTenants))
      .orderBy(desc(whiteLabelConfigs.appliedAt))
      .limit(1);
    const row = active[0];
    const currency = (row && typeof row === 'object' && 'currency' in row) ? String(row.currency) : "USD";
    cachedCurrencySymbol = SERVER_CURRENCY_SYMBOLS[currency.toUpperCase()] || currency;
    cachedCurrencySymbolTime = Date.now();
  } catch {
    cachedCurrencySymbol = "$";
    cachedCurrencySymbolTime = Date.now();
  }
}

export function getServerCurrencySymbol(): string {
  if (cachedCurrencySymbol && Date.now() - cachedCurrencySymbolTime < 30000) {
    return cachedCurrencySymbol;
  }
  // Only opportunistically refresh once the cache has been seeded at boot.
  // Avoids a stray import-time DB query when prompts evaluate `${cs()}`.
  if (cachedCurrencySymbol !== null) {
    warmCurrencyCache();
  }
  return cachedCurrencySymbol || "$";
}

const cs = "\u20AC";

const SERVER_CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$", EUR: "\u20AC", GBP: "\u00A3", JPY: "\u00A5", CNY: "\u00A5",
  CHF: "CHF", CAD: "CA$", AUD: "A$", INR: "\u20B9", KRW: "\u20A9",
  BRL: "R$", MXN: "MX$", SEK: "kr", NOK: "kr", DKK: "kr",
  PLN: "z\u0142", CZK: "K\u010D", HUF: "Ft", TRY: "\u20BA", ZAR: "R",
  SGD: "S$", HKD: "HK$", TWD: "NT$", THB: "\u0E3F", IDR: "Rp",
  MYR: "RM", PHP: "\u20B1", VND: "\u20AB", AED: "AED", SAR: "SAR",
  ILS: "\u20AA", RUB: "\u20BD", NZD: "NZ$", CLP: "CL$", COP: "CO$",
  ARS: "AR$", PEN: "S/ ", EGP: "E\u00A3", NGN: "\u20A6",
};

export async function getActiveCurrencySymbol(): Promise<string> {
  try {
    const active = await db.select().from(whiteLabelConfigs)
      .where(and(isNotNull(whiteLabelConfigs.appliedAt), excludeTestTenants))
      .orderBy(desc(whiteLabelConfigs.appliedAt))
      .limit(1);
    const row = active[0];
    const currency = (row && typeof row === 'object' && 'currency' in row) ? String(row.currency) : "USD";
    return SERVER_CURRENCY_SYMBOLS[currency.toUpperCase()] || currency;
  } catch {
    return "$";
  }
}

export async function getActiveCurrencyCode(): Promise<string> {
  try {
    const active = await db.select().from(whiteLabelConfigs)
      .where(isNotNull(whiteLabelConfigs.appliedAt))
      .orderBy(desc(whiteLabelConfigs.appliedAt))
      .limit(1);
    const row = active[0];
    return (row && typeof row === 'object' && 'currency' in row) ? String(row.currency) : "USD";
  } catch {
    return "USD";
  }
}

export function getCurrencySymbolForCode(code: string): string {
  return SERVER_CURRENCY_SYMBOLS[code.toUpperCase()] || code;
}

export function serverLocalizeText(text: string, currencySymbol: string): string {
  return text.replace(/\u20AC/g, currencySymbol);
}

// ────────────────────────────────────────────────────────────────────────────
// Tenant-scoped write surface (Task #123)
//
// A small, deliberately narrow view over the most data-leak-prone write
// methods. The companion `IStorage` versions accept an *optional* `configId`
// so background jobs (which run without a request context) can keep working,
// but that optionality has historically tempted request-handler code to omit
// the tenant id and silently fall back to the global active config.
//
// `TenantScopedStorage` removes the temptation by making the scoping mandatory
// at the type level: every method takes its domain arguments only — the
// `configId` is captured once via `storage.scoped(cfgId)` and threaded through
// internally. New request handlers should call `storage.scoped(cfgId).foo(...)`
// instead of `storage.foo(..., cfgId)` so the type system, not code review,
// guards against future leaks. The `tests/scopedStorageGuardrail.test.ts`
// guardrail enforces this in CI for `server/routes.ts`.
// ────────────────────────────────────────────────────────────────────────────
export interface TenantScopedStorage {
  /** The configId all calls on this view are bound to. */
  readonly configId: string;
  // Originally locked down in Task #123.
  createProject(project: InsertProject): Promise<Project>;
  createIntervention(intervention: InsertIntervention): Promise<Intervention>;
  updateInterventionStatus(id: string, status: string, userId?: string): Promise<Intervention>;
  createDiscussion(discussion: InsertAgentDiscussion): Promise<AgentDiscussion>;
  createAlert(alert: InsertAlert): Promise<Alert>;
  updateAlertStatus(id: string, status: string, userId?: string): Promise<Alert>;
  // Added in Task #125 — the rest of the tenant-scoped writes that previously
  // defaulted to `getActiveConfigId()` if a request handler forgot to thread
  // the configId. Same contract: domain arguments only; configId is bound
  // once via `storage.scoped(cfgId)` and threaded through internally.
  createPolicy(policy: InsertPolicy): Promise<Policy>;
  createBusinessUnit(bu: InsertBusinessUnit): Promise<BusinessUnit>;
  createKpi(kpi: InsertKpi): Promise<Kpi>;
  updateKpi(id: string, updates: Partial<InsertKpi>): Promise<Kpi | null>;
  createKpiWithHistory(kpi: InsertKpi, actor: KpiChangeActor): Promise<Kpi>;
  updateKpiWithHistory(id: string, updates: Partial<InsertKpi>, actor: KpiChangeActor): Promise<Kpi | null>;
  getKpiHistory(id: string): Promise<KpiChangeHistory[]>;
  createOkr(okr: InsertOkr): Promise<Okr>;
  createKeyResult(kr: InsertKeyResult): Promise<KeyResult>;
  upsertProjectMetric(metric: InsertProjectMetric): Promise<ProjectMetric>;
  createAuditTrail(entry: InsertAuditTrail): Promise<AuditTrail>;
  createChatMessage(message: InsertChatMessage): Promise<ChatMessage>;
  createConversation(input: InsertConversation): Promise<Conversation>;
  addMessage(input: InsertMessage): Promise<Message>;
  saveExecutiveInsight(insight: InsertExecutiveInsight): Promise<ExecutiveInsightRecord>;
  createDashboardLayout(input: Omit<InsertDashboardLayout, 'configId'>): Promise<DashboardLayout>;
  updateDashboardLayout(
    id: string,
    userId: string,
    updates: Partial<Pick<InsertDashboardLayout, 'name' | 'spec' | 'pinned' | 'isDefaultTemplate'>>,
  ): Promise<DashboardLayout | undefined>;
  // Task #20 — Observability / AIOps demo writes.
  createService(input: Omit<InsertService, 'configId'>): Promise<Service>;
  updateServiceStatus(id: string, status: string): Promise<Service | undefined>;
  createServiceDependency(input: Omit<InsertServiceDependency, 'configId'>): Promise<ServiceDependency>;
  createIncident(input: Omit<InsertIncident, 'configId'>): Promise<Incident>;
  updateIncident(id: string, patch: Partial<InsertIncident>): Promise<Incident | undefined>;
  resolveIncidentAtomic(id: string, rootCause: string): Promise<{ incident: Incident; service: Service | undefined } | undefined>;
  createDeployGate(input: Omit<InsertDeployGate, 'configId'>): Promise<DeployGate>;
  createAgentMessage(input: Omit<InsertAgentMessage, 'configId'>): Promise<AgentMessage>;
  createSop(input: Omit<InsertSop, 'configId'>): Promise<Sop>;
}

export interface IStorage {
  /**
   * Returns a tenant-scoped view of the most-sensitive write methods. The
   * returned object's methods all require the configId to be threaded —
   * which has already been done for you by binding it once here. Pass the
   * configId resolved from `getRequestConfigId(req)`.
   */
  scoped(configId: string): TenantScopedStorage;

  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  getPolicies(): Promise<Policy[]>;
  getPolicy(id: string): Promise<Policy | undefined>;
  createPolicy(policy: InsertPolicy, configId?: string): Promise<Policy>;
  deletePolicy(id: string): Promise<void>;
  getBusinessUnits(): Promise<BusinessUnit[]>;
  getBusinessUnit(id: string): Promise<BusinessUnit | undefined>;
  createBusinessUnit(bu: InsertBusinessUnit, configId?: string): Promise<BusinessUnit>;
  // Tenant-scoped reads/writes. Pass an explicit `configId` from a request
  // handler (via `getRequestConfigId(req)`) to scope to that tenant; omit it
  // and the implementation falls back to the global active config (background
  // jobs, single-tenant demo).
  getProjects(configId?: string): Promise<Project[]>;
  getProject(id: string, configId?: string): Promise<Project | undefined>;
  createProject(project: InsertProject, configId?: string): Promise<Project>;
  deleteProject(id: string, configId?: string): Promise<void>;
  getProjectsByBusinessUnit(businessUnitId: string, configId?: string): Promise<Project[]>;
  linkPolicyToBusinessUnit(link: InsertPolicyBusinessUnitLink): Promise<PolicyBusinessUnitLink>;
  unlinkPolicyFromBusinessUnit(policyId: string, businessUnitId: string): Promise<void>;
  getBusinessUnitsForPolicy(policyId: string): Promise<BusinessUnit[]>;
  getPoliciesForBusinessUnit(businessUnitId: string): Promise<Policy[]>;
  linkPolicyToProject(link: InsertPolicyProjectLink): Promise<PolicyProjectLink>;
  unlinkPolicyFromProject(policyId: string, projectId: string): Promise<void>;
  getProjectsForPolicy(policyId: string): Promise<(Project & { impactLevel: string })[]>;
  getPoliciesForProject(projectId: string): Promise<Policy[]>;
  seedDemoData(): Promise<void>;
  
  getAgentMemory(agentId?: string, limit?: number): Promise<AgentMemory[]>;
  createAgentMemory(memory: InsertAgentMemory): Promise<AgentMemory>;
  getAgentPatterns(targetType?: string): Promise<AgentPattern[]>;
  createOrUpdateAgentPattern(pattern: InsertAgentPattern): Promise<AgentPattern>;
  getAgentTasks(agentId?: string, status?: string): Promise<AgentTaskQueue[]>;
  createAgentTask(task: InsertAgentTaskQueue): Promise<AgentTaskQueue>;
  updateAgentTaskStatus(taskId: string, status: string): Promise<void>;
  
  getInterventions(status?: string, configId?: string): Promise<Intervention[]>;
  getBusinessCases(configId?: string): Promise<any[]>;
  getBusinessCase(id: string, configId?: string): Promise<any | undefined>;
  createBusinessCase(bc: any): Promise<any>;
  createIntervention(intervention: InsertIntervention, configId?: string): Promise<Intervention>;
  updateInterventionStatus(id: string, status: string, userId?: string, configId?: string): Promise<Intervention>;
  
  getDiscussions(status?: string, configId?: string): Promise<AgentDiscussion[]>;
  createDiscussion(discussion: InsertAgentDiscussion, configId?: string): Promise<AgentDiscussion>;
  getDiscussionMessages(discussionId: string): Promise<DiscussionMessage[]>;
  addDiscussionMessage(message: InsertDiscussionMessage): Promise<DiscussionMessage>;
  
  getProjectMetrics(projectId: string): Promise<ProjectMetric[]>;
  getAllProjectMetrics(): Promise<ProjectMetric[]>;
  upsertProjectMetric(metric: InsertProjectMetric, configId?: string): Promise<ProjectMetric>;
  
  getOkrs(businessUnitId?: string, configId?: string): Promise<Okr[]>;
  getOkr(id: string): Promise<Okr | undefined>;
  createOkr(okr: InsertOkr, configId?: string): Promise<Okr>;
  getKeyResults(okrId: string, configId?: string): Promise<KeyResult[]>;
  createKeyResult(kr: InsertKeyResult, configId?: string): Promise<KeyResult>;
  getOkrsWithKeyResults(configId?: string): Promise<(Okr & { keyResults: KeyResult[] })[]>;
  
  getKpis(projectId?: string, businessUnitId?: string, configId?: string): Promise<Kpi[]>;
  createKpi(kpi: InsertKpi, configId?: string): Promise<Kpi>;
  updateKpi(id: string, updates: Partial<InsertKpi>, configId?: string): Promise<Kpi | null>;
  
  getAgentActivityLog(limit?: number): Promise<AgentActivityLog[]>;
  createAgentActivityLog(activity: InsertAgentActivityLog): Promise<AgentActivityLog>;
  clearAgentActivityLog(): Promise<void>;
  
  getAlerts(status?: string, category?: string, configId?: string): Promise<Alert[]>;
  createAlert(alert: InsertAlert, configId?: string): Promise<Alert>;
  updateAlertStatus(id: string, status: string, userId?: string, configId?: string): Promise<Alert>;
  
  seedDemoInterventions(): Promise<void>;
  clearInterventions(): Promise<void>;
  clearDivisions(): Promise<void>;
  forceSeedDivisions(): Promise<void>;
  
  getFeatures(projectId: string, configId?: string): Promise<Feature[]>;
  createFeature(feature: InsertFeature): Promise<Feature>;
  getStories(featureId: string): Promise<Story[]>;
  getStoriesByProject(projectId: string, configId?: string): Promise<Story[]>;
  createStory(story: InsertStory): Promise<Story>;
  getTasks(storyId: string): Promise<Task[]>;
  getTasksByProject(projectId: string, configId?: string): Promise<Task[]>;
  createTask(task: InsertTask): Promise<Task>;
  getResources(projectId: string, configId?: string): Promise<Resource[]>;
  createResource(resource: InsertResource): Promise<Resource>;
  getMilestones(projectId: string, configId?: string): Promise<Milestone[]>;
  createMilestone(milestone: InsertMilestone): Promise<Milestone>;
  getDependencies(projectId: string, configId?: string): Promise<Dependency[]>;
  getAllDependencies(): Promise<Dependency[]>;
  createDependency(dependency: InsertDependency): Promise<Dependency>;
  getProjectFinancials(projectId: string): Promise<ProjectFinancials | undefined>;
  upsertProjectFinancials(financials: InsertProjectFinancials): Promise<ProjectFinancials>;
  getRisks(projectId: string, configId?: string): Promise<Risk[]>;
  createRisk(risk: InsertRisk): Promise<Risk>;
  getFullProject(projectId: string, configId?: string): Promise<{
    project: Project;
    features: Feature[];
    stories: Story[];
    tasks: Task[];
    resources: Resource[];
    milestones: Milestone[];
    dependencies: Dependency[];
    financials: ProjectFinancials | undefined;
    risks: Risk[];
  } | undefined>;
  
  // SAFe Ontology Methods
  getStrategicThemes(portfolioId?: string, configId?: string): Promise<StrategicTheme[]>;
  createStrategicTheme(theme: InsertStrategicTheme): Promise<StrategicTheme>;
  backfillStrategicThemesPortfolioId(): Promise<number>;
  getPortfolios(configId?: string): Promise<Portfolio[]>;
  getPortfolio(id: string): Promise<Portfolio | undefined>;
  createPortfolio(portfolio: InsertPortfolio): Promise<Portfolio>;
  getValueStreams(portfolioId?: string, configId?: string): Promise<ValueStream[]>;
  createValueStream(vs: InsertValueStream): Promise<ValueStream>;
  getArts(valueStreamId?: string, configId?: string): Promise<Art[]>;
  createArt(art: InsertArt): Promise<Art>;
  getTeams(artId?: string, configId?: string): Promise<Team[]>;
  createTeam(team: InsertTeam): Promise<Team>;
  getProgramIncrements(artId?: string, configId?: string): Promise<ProgramIncrement[]>;
  createProgramIncrement(pi: InsertProgramIncrement): Promise<ProgramIncrement>;
  getEpics(portfolioId?: string, valueStreamId?: string, configId?: string): Promise<Epic[]>;
  createEpic(epic: InsertEpic): Promise<Epic>;
  getCapabilities(epicId?: string): Promise<Capability[]>;
  createCapability(cap: InsertCapability): Promise<Capability>;
  getSprints(piId?: string, teamId?: string): Promise<Sprint[]>;
  createSprint(sprint: InsertSprint): Promise<Sprint>;
  
  // MCP & Integration Methods
  getSourceSystems(): Promise<SourceSystem[]>;
  getSourceSystem(id: string): Promise<SourceSystem | undefined>;
  createSourceSystem(ss: InsertSourceSystem): Promise<SourceSystem>;
  updateSourceSystemStatus(id: string, status: string): Promise<void>;
  updateSourceSystem(id: string, updates: Partial<InsertSourceSystem>): Promise<void>;
  updateMcpAdapter(id: string, updates: Partial<InsertMcpAdapter>): Promise<void>;
  getMcpAdapters(sourceSystemId?: string): Promise<McpAdapter[]>;
  createMcpAdapter(adapter: InsertMcpAdapter): Promise<McpAdapter>;
  getFieldMappings(sourceSystemId?: string): Promise<FieldMapping[]>;
  createFieldMapping(mapping: InsertFieldMapping): Promise<FieldMapping>;
  getIngestionJobs(sourceSystemId?: string): Promise<IngestionJob[]>;
  createIngestionJob(job: InsertIngestionJob): Promise<IngestionJob>;
  updateIngestionJobStatus(id: string, status: string, stats?: { processed?: number; created?: number; updated?: number; failed?: number }): Promise<void>;
  getMcpToolMappings(adapterId?: string): Promise<McpToolMapping[]>;
  createMcpToolMapping(mapping: InsertMcpToolMapping): Promise<McpToolMapping>;
  
  // Full SAFe Hierarchy Query
  getSafeHierarchy(portfolioId: string): Promise<{
    portfolio: Portfolio;
    valueStreams: (ValueStream & { arts: (Art & { teams: Team[]; programIncrements: ProgramIncrement[] })[] })[];
    epics: Epic[];
  } | undefined>;
  
  // Division Methods (Business Segments)
  getDivisions(configId?: string): Promise<Division[]>;
  getDivision(id: string): Promise<Division | undefined>;
  createDivision(division: InsertDivision): Promise<Division>;
  getDivisionKpis(divisionId: string): Promise<DivisionKpi[]>;
  getDivisionKpisByConfig(configId: string): Promise<DivisionKpi[]>;
  createDivisionKpi(kpi: InsertDivisionKpi): Promise<DivisionKpi>;
  updateDivisionKpi(id: string, configId: string, updates: Partial<DivisionKpi>): Promise<DivisionKpi | undefined>;
  getDivisionOkrs(divisionId: string): Promise<DivisionOkr[]>;
  createDivisionOkr(okr: InsertDivisionOkr): Promise<DivisionOkr>;
  getDivisionRisks(divisionId: string): Promise<DivisionRisk[]>;
  createDivisionRisk(risk: InsertDivisionRisk): Promise<DivisionRisk>;
  getFullDivision(divisionId: string): Promise<{
    division: Division;
    kpis: DivisionKpi[];
    okrs: DivisionOkr[];
    risks: DivisionRisk[];
  } | undefined>;
  seedDivisions(): Promise<void>;
  
  // Company Overview Methods (Corporate Info)
  getCompanyOverview(configId?: string): Promise<CompanyOverview | undefined>;
  createCompanyOverview(overview: InsertCompanyOverview): Promise<CompanyOverview>;
  
  // Climate Metrics Methods (Sustainability Data)
  getClimateMetrics(category?: string, configId?: string): Promise<ClimateMetric[]>;
  createClimateMetric(metric: InsertClimateMetric): Promise<ClimateMetric>;
  
  // Enterprise Risk Methods (Corporate Risk Registry)
  getEnterpriseRiskCategories(configId?: string): Promise<EnterpriseRiskCategory[]>;
  createEnterpriseRiskCategory(category: InsertEnterpriseRiskCategory): Promise<EnterpriseRiskCategory>;
  getEnterpriseRisks(categoryId?: string, configId?: string): Promise<EnterpriseRisk[]>;
  createEnterpriseRisk(risk: InsertEnterpriseRisk): Promise<EnterpriseRisk>;
  getFullEnterpriseRiskProfile(configId?: string): Promise<{
    categories: (EnterpriseRiskCategory & { risks: EnterpriseRisk[] })[];
  }>;
  
  // Seed company/climate/risk data
  seedCompanyData(): Promise<void>;
  
  // Sync Job Methods (MCP Scheduling)
  getSyncJobs(mcpAdapterId?: string): Promise<SyncJob[]>;
  getSyncJob(id: string): Promise<SyncJob | undefined>;
  createSyncJob(job: InsertSyncJob): Promise<SyncJob>;
  updateSyncJob(id: string, updates: Partial<SyncJob>): Promise<SyncJob | undefined>;
  deleteSyncJob(id: string): Promise<void>;
  getEnabledSyncJobs(): Promise<SyncJob[]>;
  updateSyncJobLastRun(id: string, status: string, error?: string): Promise<void>;
  
  // Sync Job Run Methods (Execution History)
  getSyncJobRuns(syncJobId?: string, limit?: number): Promise<SyncJobRun[]>;
  getSyncJobRun(id: string): Promise<SyncJobRun | undefined>;
  createSyncJobRun(run: InsertSyncJobRun): Promise<SyncJobRun>;
  updateSyncJobRun(id: string, updates: Partial<SyncJobRun>): Promise<SyncJobRun | undefined>;
  
  // Webhook Endpoint Methods
  getWebhookEndpoints(sourceSystemId?: string): Promise<WebhookEndpoint[]>;
  getWebhookEndpoint(id: string): Promise<WebhookEndpoint | undefined>;
  getWebhookEndpointByPath(path: string): Promise<WebhookEndpoint | undefined>;
  createWebhookEndpoint(endpoint: InsertWebhookEndpoint): Promise<WebhookEndpoint>;
  updateWebhookEndpoint(id: string, updates: Partial<WebhookEndpoint>): Promise<WebhookEndpoint | undefined>;
  deleteWebhookEndpoint(id: string): Promise<void>;
  incrementWebhookStats(id: string, processed: boolean): Promise<void>;
  
  // Webhook Event Methods
  getWebhookEvents(webhookEndpointId?: string, limit?: number): Promise<WebhookEvent[]>;
  createWebhookEvent(event: InsertWebhookEvent): Promise<WebhookEvent>;
  updateWebhookEventStatus(id: string, status: string, error?: string, syncJobRunId?: string): Promise<void>;
  
  // Ingestion Session Methods (AI-powered ingestion workflow)
  getIngestionSessions(status?: string): Promise<IngestionSession[]>;
  getIngestionSession(id: string): Promise<IngestionSession | undefined>;
  createIngestionSession(session: InsertIngestionSession): Promise<IngestionSession>;
  updateIngestionSession(id: string, updates: Partial<IngestionSession>): Promise<IngestionSession | undefined>;
  deleteIngestionSession(id: string): Promise<void>;
  
  // QA Review Methods
  getQaReviews(ingestionSessionId?: string): Promise<QaReview[]>;
  getQaReview(id: string): Promise<QaReview | undefined>;
  createQaReview(review: InsertQaReview): Promise<QaReview>;
  updateQaReview(id: string, updates: Partial<QaReview>): Promise<QaReview | undefined>;
  
  // Clarifying Question Methods
  getClarifyingQuestions(ingestionSessionId?: string, status?: string): Promise<ClarifyingQuestion[]>;
  getClarifyingQuestion(id: string): Promise<ClarifyingQuestion | undefined>;
  createClarifyingQuestion(question: InsertClarifyingQuestion): Promise<ClarifyingQuestion>;
  answerClarifyingQuestion(id: string, answer: string, answeredBy: string): Promise<ClarifyingQuestion | undefined>;
  
  // VRO Metrics Methods
  getVroMetrics(category?: string, configId?: string): Promise<VroMetric[]>;
  getVroMetric(id: string): Promise<VroMetric | undefined>;
  createVroMetric(metric: InsertVroMetric): Promise<VroMetric>;
  updateVroMetric(id: string, configId: string, updates: Partial<VroMetric>): Promise<VroMetric | undefined>;
  
  // Benchmarks Methods
  getBenchmarks(category?: string, configId?: string): Promise<Benchmark[]>;
  getBenchmark(id: string): Promise<Benchmark | undefined>;
  createBenchmark(benchmark: InsertBenchmark): Promise<Benchmark>;
  
  // App Config Methods
  getAppConfig(key: string): Promise<AppConfig | undefined>;
  getAllAppConfig(category?: string): Promise<AppConfig[]>;
  setAppConfig(key: string, value: string, description?: string, category?: string): Promise<AppConfig>;
  
  // Dashboard Widget Methods
  getDashboardWidgets(category?: string, visibleOnly?: boolean): Promise<DashboardWidget[]>;
  getDashboardWidget(id: string): Promise<DashboardWidget | undefined>;
  createDashboardWidget(widget: InsertDashboardWidget): Promise<DashboardWidget>;
  updateDashboardWidget(id: string, updates: Partial<DashboardWidget>): Promise<DashboardWidget | undefined>;
  deleteDashboardWidget(id: string): Promise<void>;
  reorderDashboardWidgets(widgetOrders: { id: string; sortOrder: number }[]): Promise<void>;
  
  // Project Template Methods
  getProjectTemplates(category?: string): Promise<ProjectTemplate[]>;
  getProjectTemplate(id: string): Promise<ProjectTemplate | undefined>;
  getProjectTemplateBySlug(slug: string): Promise<ProjectTemplate | undefined>;
  createProjectTemplate(template: InsertProjectTemplate): Promise<ProjectTemplate>;
  updateProjectTemplate(id: string, updates: Partial<ProjectTemplate>): Promise<ProjectTemplate | undefined>;
  deleteProjectTemplate(id: string): Promise<void>;
  
  // Audit Trail Methods
  createAuditTrail(entry: InsertAuditTrail, configId?: string): Promise<AuditTrail>;
  getAuditTrailByCode(confirmationCode: string): Promise<AuditTrail | undefined>;
  getRecentAuditTrail(limit?: number): Promise<AuditTrail[]>;

  // Chat Message Methods (AI PM Chat persistence)
  getChatMessages(sessionId: string, limit?: number, configId?: string): Promise<ChatMessage[]>;
  createChatMessage(message: InsertChatMessage, configId?: string): Promise<ChatMessage>;
  getChatSessions(limit?: number, configId?: string): Promise<{ sessionId: string; lastMessage: string; createdAt: Date | null }[]>;

  // AI Chat (conversations + messages — Vercel AI SDK rebuild). Tenant-scoped
  // via the optional `configId` parameter; if omitted, scoping falls back to
  // the global active config (legacy callers, single-tenant demo).
  createConversation(input: InsertConversation, configId?: string): Promise<Conversation>;
  getConversation(id: number, userId?: string | null, configId?: string): Promise<Conversation | undefined>;
  listConversations(userId: string, limit?: number, configId?: string): Promise<Conversation[]>;
  deleteConversation(id: number, userId: string, configId?: string): Promise<boolean>;
  renameConversation(id: number, userId: string, title: string, configId?: string): Promise<Conversation | undefined>;
  addMessage(input: InsertMessage, configId?: string): Promise<Message>;
  getMessages(conversationId: number, limit?: number, configId?: string): Promise<Message[]>;

  // Executive Insight Methods (AI-generated reports persistence)
  getLatestExecutiveInsight(configId?: string): Promise<ExecutiveInsightRecord | undefined>;
  getExecutiveInsightHistory(limit?: number, configId?: string): Promise<ExecutiveInsightRecord[]>;
  saveExecutiveInsight(insight: InsertExecutiveInsight, configId?: string): Promise<ExecutiveInsightRecord>;

  // Impact Analysis Methods (what-if analysis persistence)
  getImpactAnalyses(entityId?: string, limit?: number): Promise<ImpactAnalysisRecord[]>;
  saveImpactAnalysis(analysis: InsertImpactAnalysis): Promise<ImpactAnalysisRecord>;

  // Podcast Methods
  getPodcasts(limit?: number): Promise<PodcastRecord[]>;
  getPodcast(id: string): Promise<PodcastRecord | undefined>;
  getLatestPodcast(): Promise<PodcastRecord | undefined>;
  savePodcast(podcast: InsertPodcast): Promise<PodcastRecord>;
  updatePodcast(id: string, updates: Partial<InsertPodcast>): Promise<PodcastRecord | undefined>;
  deletePodcast(id: string): Promise<boolean>;
  deleteOldPodcasts(keepCount: number): Promise<number>;
  getTodayPodcastCount(): Promise<number>;

  // Dashboard Layouts (agent-composed multi-widget surfaces). Tenant-scoped
  // via the optional `configId` parameter.
  listDashboardLayouts(userId: string, opts?: { pinnedOnly?: boolean; limit?: number }, configId?: string): Promise<DashboardLayout[]>;
  getDashboardLayout(id: string, userId: string, configId?: string): Promise<DashboardLayout | undefined>;
  /** Returns the user's tenant-scoped default-template layout, if any. */
  getDefaultDashboardLayout(userId: string, configId?: string): Promise<DashboardLayout | undefined>;
  createDashboardLayout(input: Omit<InsertDashboardLayout, 'configId'>, configId?: string): Promise<DashboardLayout>;
  updateDashboardLayout(
    id: string,
    userId: string,
    updates: Partial<Pick<InsertDashboardLayout, 'name' | 'spec' | 'pinned' | 'isDefaultTemplate'>>,
    configId?: string,
  ): Promise<DashboardLayout | undefined>;
  deleteDashboardLayout(id: string, userId: string, configId?: string): Promise<boolean>;
  getSectionLayout(section: DashboardSection, ownerId: string, configId: string): Promise<DashboardLayout | undefined>;
  upsertSectionLayout(section: DashboardSection, ownerId: string, spec: ReservedSectionLayoutSpec, configId: string): Promise<DashboardLayout>;
  deleteSectionLayout(section: DashboardSection, ownerId: string, configId: string): Promise<boolean>;
  enforceSectionPolicy(section: DashboardSection, availableWidgets: string[], configId: string): Promise<void>;

  // Observability (Task #20) — reads + write helpers.
  getServices(configId?: string): Promise<Service[]>;
  getService(id: string, configId?: string): Promise<Service | undefined>;
  createService(input: InsertService, configId?: string): Promise<Service>;
  getServiceDependencies(configId?: string): Promise<ServiceDependency[]>;
  createServiceDependency(input: InsertServiceDependency, configId?: string): Promise<ServiceDependency>;
  getIncidents(status?: string, configId?: string): Promise<Incident[]>;
  getIncident(id: string, configId?: string): Promise<Incident | undefined>;
  createIncident(input: InsertIncident, configId?: string): Promise<Incident>;
  updateIncident(id: string, patch: Partial<InsertIncident>, configId?: string): Promise<Incident | undefined>;
  resolveIncidentAtomic(id: string, rootCause: string, configId?: string): Promise<{ incident: Incident; service: Service | undefined } | undefined>;
  getDeployGates(configId?: string): Promise<DeployGate[]>;
  getLatestDeployGateForProject(projectId: string, configId?: string): Promise<DeployGate | undefined>;
  createDeployGate(input: InsertDeployGate, configId?: string): Promise<DeployGate>;
  getAgentMessages(channel: string, configId?: string): Promise<AgentMessage[]>;
  createAgentMessage(input: InsertAgentMessage, configId?: string): Promise<AgentMessage>;
  getSops(configId?: string): Promise<Sop[]>;
  createSop(input: InsertSop, configId?: string): Promise<Sop>;
  simulateIncidentAtomic(payload: {
    configId: string;
    incident: Omit<InsertIncident, 'configId'>;
    messages: Array<Omit<InsertAgentMessage, 'configId'>>;
    interventions: Array<Omit<InsertIntervention, 'configId'>>;
    auditTrail: Omit<InsertAuditTrail, 'configId'>;
  }): Promise<{ incident: Incident; messages: AgentMessage[]; interventions: Intervention[] }>;
  clearObservabilityData(configId?: string): Promise<void>;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);

export class DatabaseStorage implements IStorage {
  scoped(configId: string): TenantScopedStorage {
    if (typeof configId !== 'string' || configId.length === 0) {
      // Fail loud and immediately; the whole point of `.scoped()` is that the
      // tenant id can never be silently dropped. Callers must resolve a real
      // configId via `getRequestConfigId(req)` before binding.
      throw new Error('storage.scoped(configId) requires a non-empty configId');
    }
    return {
      configId,
      // Task #123 — original six.
      createProject: (project) => this.createProject(project, configId),
      createIntervention: (intervention) => this.createIntervention(intervention, configId),
      updateInterventionStatus: (id, status, userId) =>
        this.updateInterventionStatus(id, status, userId, configId),
      createDiscussion: (discussion) => this.createDiscussion(discussion, configId),
      createAlert: (alert) => this.createAlert(alert, configId),
      updateAlertStatus: (id, status, userId) =>
        this.updateAlertStatus(id, status, userId, configId),
      // Task #125 — the rest of the leak-prone tenant writes.
      createPolicy: (policy) => this.createPolicy(policy, configId),
      createBusinessUnit: (bu) => this.createBusinessUnit(bu, configId),
      createKpi: (kpi) => this.createKpi(kpi, configId),
      updateKpi: (id, updates) => this.updateKpi(id, updates, configId),
      createKpiWithHistory: (kpi, actor) => createKpiWithHistory(configId, kpi, actor),
      updateKpiWithHistory: (id, updates, actor) => updateKpiWithHistory(configId, id, updates, actor),
      getKpiHistory: (id) => getKpiHistory(configId, id),
      createOkr: (okr) => this.createOkr(okr, configId),
      createKeyResult: (kr) => this.createKeyResult(kr, configId),
      upsertProjectMetric: (metric) => this.upsertProjectMetric(metric, configId),
      createAuditTrail: (entry) => this.createAuditTrail(entry, configId),
      createChatMessage: (message) => this.createChatMessage(message, configId),
      createConversation: (input) => this.createConversation(input, configId),
      addMessage: (input) => this.addMessage(input, configId),
      saveExecutiveInsight: (insight) => this.saveExecutiveInsight(insight, configId),
      createDashboardLayout: (input) => this.createDashboardLayout(input, configId),
      updateDashboardLayout: (id, userId, updates) =>
        this.updateDashboardLayout(id, userId, updates, configId),
      // Task #20 — Observability writes.
      createService: (input) => this.createService({ ...(input as InsertService), configId }, configId),
      updateServiceStatus: (id, status) => this.updateServiceStatus(id, status, configId),
      createServiceDependency: (input) => this.createServiceDependency({ ...(input as InsertServiceDependency), configId }, configId),
      createIncident: (input) => this.createIncident({ ...(input as InsertIncident), configId }, configId),
      updateIncident: (id, patch) => this.updateIncident(id, patch, configId),
      resolveIncidentAtomic: (id, rootCause) => this.resolveIncidentAtomic(id, rootCause, configId),
      createDeployGate: (input) => this.createDeployGate({ ...(input as InsertDeployGate), configId }, configId),
      createAgentMessage: (input) => this.createAgentMessage({ ...(input as InsertAgentMessage), configId }, configId),
      createSop: (input) => this.createSop({ ...(input as InsertSop), configId }, configId),
    };
  }

  async getUser(id: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return result[0];
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async getPolicies(): Promise<Policy[]> {
    const cfgId = await getActiveConfigId();
    return await db.select().from(policies).where(eq(policies.configId, cfgId)).orderBy(desc(policies.createdAt));
  }

  async getPolicy(id: string): Promise<Policy | undefined> {
    const result = await db.select().from(policies).where(eq(policies.id, id)).limit(1);
    return result[0];
  }

  async createPolicy(insertPolicy: InsertPolicy, configId?: string): Promise<Policy> {
    const cfgId = configId ?? insertPolicy.configId ?? await getActiveConfigId();
    const result = await db.insert(policies).values({ ...insertPolicy, configId: cfgId }).returning();
    return result[0];
  }

  async deletePolicy(id: string): Promise<void> {
    await db.delete(policyBusinessUnitLinks).where(eq(policyBusinessUnitLinks.policyId, id));
    await db.delete(policyProjectLinks).where(eq(policyProjectLinks.policyId, id));
    await db.delete(policies).where(eq(policies.id, id));
  }

  async getBusinessUnits(): Promise<any[]> {
    const cfgId = await getActiveConfigId();
    const divs = await db.select().from(divisions).where(eq(divisions.configId, cfgId));
    return divs.map(d => ({
      id: d.id,
      name: d.name,
      description: d.description || '',
      department: d.name,
      owner: d.ceo || '',
    }));
  }

  async getBusinessUnit(id: string): Promise<any | undefined> {
    const cfgId = await getActiveConfigId();
    const result = await db.select().from(divisions).where(and(eq(divisions.id, id), eq(divisions.configId, cfgId))).limit(1);
    if (!result[0]) return undefined;
    const d = result[0];
    return {
      id: d.id,
      name: d.name,
      description: d.description || '',
      department: d.name,
      owner: d.ceo || '',
    };
  }

  async createBusinessUnit(bu: InsertBusinessUnit, configId?: string): Promise<BusinessUnit> {
    const cfgId = configId ?? bu.configId ?? await getActiveConfigId();
    const result = await db.insert(businessUnits).values({ ...bu, configId: cfgId }).returning();
    return result[0];
  }

  async getProjects(configId?: string): Promise<Project[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const rows = await db.select().from(projects).where(eq(projects.configId, cfgId));
    const { withProjectHealth } = await import("./projectHealth");
    return withProjectHealth(rows, cfgId);
  }

  async getProject(id: string, configId?: string): Promise<Project | undefined> {
    // When `configId` is provided, gate the lookup so a foreign-tenant
    // projectId returns undefined rather than leaking the row. When omitted
    // (background jobs, legacy callers), the historical un-scoped lookup
    // behaviour is preserved.
    if (configId) {
      const result = await db.select().from(projects)
        .where(and(eq(projects.id, id), eq(projects.configId, configId)))
        .limit(1);
      const { withProjectHealth } = await import("./projectHealth");
      return (await withProjectHealth(result, configId))[0];
    }
    const result = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    if (!result[0]) return undefined;
    const { withProjectHealth } = await import("./projectHealth");
    return (await withProjectHealth(result, result[0].configId))[0];
  }

  async createProject(proj: InsertProject, configId?: string): Promise<Project> {
    const cfgId = configId ?? proj.configId ?? await getActiveConfigId();
    const result = await db.insert(projects).values({ ...proj, configId: cfgId }).returning();
    return result[0];
  }

  async deleteProject(id: string, configId?: string): Promise<void> {
    // If a configId is supplied, refuse to delete a project that doesn't
    // belong to that tenant. Background callers (no configId) preserve the
    // existing un-scoped behaviour.
    if (configId) {
      const owned = await db.select({ id: projects.id }).from(projects)
        .where(and(eq(projects.id, id), eq(projects.configId, configId)))
        .limit(1);
      if (owned.length === 0) return;
    }
    await db.delete(tasks).where(eq(tasks.projectId, id));
    await db.delete(stories).where(eq(stories.projectId, id));
    await db.delete(features).where(eq(features.projectId, id));
    await db.delete(resources).where(eq(resources.projectId, id));
    await db.delete(dependencies).where(eq(dependencies.projectId, id));
    await db.delete(milestones).where(eq(milestones.projectId, id));
    await db.delete(risks).where(eq(risks.projectId, id));
    await db.delete(alerts).where(eq(alerts.sourceEntityId, id));
    await db.delete(interventions).where(eq(interventions.projectId, id));
    await db.delete(policyProjectLinks).where(eq(policyProjectLinks.projectId, id));
    await db.delete(projectFinancials).where(eq(projectFinancials.projectId, id));
    await db.delete(projectMetrics).where(eq(projectMetrics.projectId, id));
    await db.delete(projects).where(eq(projects.id, id));
  }

  async getProjectsByBusinessUnit(businessUnitId: string, configId?: string): Promise<Project[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const rows = await db.select().from(projects).where(and(eq(projects.businessUnitId, businessUnitId), eq(projects.configId, cfgId)));
    const { withProjectHealth } = await import("./projectHealth");
    return withProjectHealth(rows, cfgId);
  }

  async linkPolicyToBusinessUnit(link: InsertPolicyBusinessUnitLink): Promise<PolicyBusinessUnitLink> {
    const existing = await db.select().from(policyBusinessUnitLinks)
      .where(and(
        eq(policyBusinessUnitLinks.policyId, link.policyId),
        eq(policyBusinessUnitLinks.businessUnitId, link.businessUnitId)
      )).limit(1);
    if (existing[0]) return existing[0];
    
    const result = await db.insert(policyBusinessUnitLinks).values(link).returning();
    return result[0];
  }

  async unlinkPolicyFromBusinessUnit(policyId: string, businessUnitId: string): Promise<void> {
    await db.delete(policyBusinessUnitLinks).where(and(
      eq(policyBusinessUnitLinks.policyId, policyId),
      eq(policyBusinessUnitLinks.businessUnitId, businessUnitId)
    ));
  }

  async getBusinessUnitsForPolicy(policyId: string): Promise<any[]> {
    const links = await db.select().from(policyBusinessUnitLinks)
      .where(eq(policyBusinessUnitLinks.policyId, policyId));
    if (links.length === 0) return [];
    
    const cfgId = await getActiveConfigId();
    const buIds = links.map(l => l.businessUnitId);
    const divs = await db.select().from(divisions).where(and(inArray(divisions.id, buIds), eq(divisions.configId, cfgId)));
    return divs.map(d => ({
      id: d.id,
      name: d.name,
      description: d.description || '',
      department: d.name,
      owner: d.ceo || '',
    }));
  }

  async getPoliciesForBusinessUnit(businessUnitId: string): Promise<Policy[]> {
    const links = await db.select().from(policyBusinessUnitLinks)
      .where(eq(policyBusinessUnitLinks.businessUnitId, businessUnitId));
    if (links.length === 0) return [];
    
    const policyIds = links.map(l => l.policyId);
    return await db.select().from(policies).where(inArray(policies.id, policyIds));
  }

  async linkPolicyToProject(link: InsertPolicyProjectLink): Promise<PolicyProjectLink> {
    const existing = await db.select().from(policyProjectLinks)
      .where(and(
        eq(policyProjectLinks.policyId, link.policyId),
        eq(policyProjectLinks.projectId, link.projectId)
      )).limit(1);
    if (existing[0]) return existing[0];
    
    const result = await db.insert(policyProjectLinks).values(link).returning();
    return result[0];
  }

  async unlinkPolicyFromProject(policyId: string, projectId: string): Promise<void> {
    await db.delete(policyProjectLinks).where(and(
      eq(policyProjectLinks.policyId, policyId),
      eq(policyProjectLinks.projectId, projectId)
    ));
  }

  async getProjectsForPolicy(policyId: string): Promise<(Project & { impactLevel: string })[]> {
    const links = await db.select().from(policyProjectLinks)
      .where(eq(policyProjectLinks.policyId, policyId));
    if (links.length === 0) return [];
    
    const projectIds = links.map(l => l.projectId);
    const projs = await db.select().from(projects).where(inArray(projects.id, projectIds));
    
    return projs.map(p => {
      const link = links.find(l => l.projectId === p.id);
      return { ...p, impactLevel: link?.impactLevel || 'medium' };
    });
  }

  async getPoliciesForProject(projectId: string): Promise<Policy[]> {
    const links = await db.select().from(policyProjectLinks)
      .where(eq(policyProjectLinks.projectId, projectId));
    if (links.length === 0) return [];
    
    const policyIds = links.map(l => l.policyId);
    return await db.select().from(policies).where(inArray(policies.id, policyIds));
  }

  async seedDemoData(): Promise<void> {
    const appliedCfg = await db.select({ id: whiteLabelConfigs.id }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.status, "applied")).limit(1);
    if (appliedCfg.length > 0) return;
    const existingDivs = await db.select().from(divisions).limit(1);
    if (existingDivs.length > 0) return;
    
    await this.seedPortfolioMetrics();
  }
  
  async seedPortfolioMetrics(): Promise<void> {
    const existingMetrics = await db.select().from(projectMetrics).limit(1);
    if (existingMetrics.length > 0) return;
    
    const portfolioMetrics = [
      { projectId: 'portfolio-enterprise', projectName: 'Enterprise Portfolio', metricKey: 'combined_ratio', metricName: 'Combined Ratio (%)', currentValue: '93.2', threshold: '95.0', criticalThreshold: '98.0', direction: 'lower_is_better', agentOwner: 'planning' },
      { projectId: 'portfolio-enterprise', projectName: 'Enterprise Portfolio', metricKey: 'solvency_ratio', metricName: 'Solvency Ratio', currentValue: '198', threshold: '150', criticalThreshold: '130', direction: 'higher_is_better', agentOwner: 'finops' },
      { projectId: 'portfolio-enterprise', projectName: 'Enterprise Portfolio', metricKey: 'customer_retention', metricName: 'Customer Retention Rate', currentValue: '94.2', threshold: '92.0', criticalThreshold: '88.0', direction: 'higher_is_better', agentOwner: 'okr' },
      { projectId: 'portfolio-enterprise', projectName: 'Enterprise Portfolio', metricKey: 'change_adoption', metricName: 'Change Adoption Rate', currentValue: '0.78', threshold: '0.75', criticalThreshold: '0.60', direction: 'higher_is_better', agentOwner: 'ocm' },
      { projectId: 'portfolio-enterprise', projectName: 'Enterprise Portfolio', metricKey: 'sprint_velocity', metricName: 'Sprint Velocity Variance', currentValue: '0.08', threshold: '0.15', criticalThreshold: '0.25', direction: 'lower_is_better', agentOwner: 'planning' },
      { projectId: 'proj-claims-platform', projectName: 'Claims Platform Modernization', metricKey: 'spi', metricName: 'Schedule Performance Index', currentValue: '0.94', threshold: '0.95', criticalThreshold: '0.85', direction: 'higher_is_better', agentOwner: 'planning' },
      { projectId: 'proj-claims-platform', projectName: 'Claims Platform Modernization', metricKey: 'cpi', metricName: 'Cost Performance Index', currentValue: '0.88', threshold: '0.92', criticalThreshold: '0.80', direction: 'higher_is_better', agentOwner: 'finops' },
      { projectId: 'proj-digital-underwriting', projectName: 'Digital Underwriting Platform', metricKey: 'spi', metricName: 'Schedule Performance Index', currentValue: '0.91', threshold: '0.95', criticalThreshold: '0.85', direction: 'higher_is_better', agentOwner: 'planning' },
      { projectId: 'proj-digital-underwriting', projectName: 'Digital Underwriting Platform', metricKey: 'cpi', metricName: 'Cost Performance Index', currentValue: '0.82', threshold: '0.92', criticalThreshold: '0.80', direction: 'higher_is_better', agentOwner: 'finops' },
      { projectId: 'proj-distribution', projectName: 'Distribution Platform', metricKey: 'sprint_velocity', metricName: 'Sprint Velocity Variance', currentValue: '0.12', threshold: '0.15', criticalThreshold: '0.25', direction: 'lower_is_better', agentOwner: 'planning' },
    ];
    
    for (const metric of portfolioMetrics) {
      await db.insert(projectMetrics).values(metric);
    }
    console.log('[Storage] Seeded portfolio metrics');
  }

  async getAgentMemory(agentId?: string, limit: number = 100): Promise<AgentMemory[]> {
    const cfgId = await getActiveConfigId();
    if (agentId) {
      return await db.select().from(agentMemory)
        .where(and(eq(agentMemory.agentId, agentId), eq(agentMemory.configId, cfgId)))
        .orderBy(desc(agentMemory.createdAt))
        .limit(limit);
    }
    return await db.select().from(agentMemory)
      .where(eq(agentMemory.configId, cfgId))
      .orderBy(desc(agentMemory.createdAt))
      .limit(limit);
  }

  async createAgentMemory(memory: InsertAgentMemory): Promise<AgentMemory> {
    const cfgId = await getActiveConfigId();
    const result = await db.insert(agentMemory).values({ ...memory, configId: cfgId }).returning();
    return result[0];
  }

  async getAgentPatterns(targetType?: string): Promise<AgentPattern[]> {
    const cfgId = await getActiveConfigId();
    if (targetType) {
      return await db.select().from(agentPatterns)
        .where(and(eq(agentPatterns.targetType, targetType), eq(agentPatterns.configId, cfgId)))
        .orderBy(desc(agentPatterns.lastObserved));
    }
    return await db.select().from(agentPatterns)
      .where(eq(agentPatterns.configId, cfgId))
      .orderBy(desc(agentPatterns.lastObserved));
  }

  async createOrUpdateAgentPattern(pattern: InsertAgentPattern): Promise<AgentPattern> {
    const cfgId = await getActiveConfigId();
    const patternWithConfig = { ...pattern, configId: cfgId };
    const existing = await db.select().from(agentPatterns)
      .where(and(
        eq(agentPatterns.patternType, pattern.patternType),
        eq(agentPatterns.targetType, pattern.targetType),
        eq(agentPatterns.targetIdentifier, pattern.targetIdentifier),
        eq(agentPatterns.configId, cfgId)
      ))
      .limit(1);
    
    if (existing.length > 0) {
      const updated = await db.update(agentPatterns)
        .set({
          occurrences: String(parseInt(existing[0].occurrences || '1') + 1),
          confidence: String(Math.min(0.95, parseFloat(existing[0].confidence || '0.5') + 0.05)),
          lastObserved: new Date()
        })
        .where(eq(agentPatterns.id, existing[0].id))
        .returning();
      return updated[0];
    }
    
    const result = await db.insert(agentPatterns).values(patternWithConfig).returning();
    return result[0];
  }

  async getAgentTasks(agentId?: string, status?: string): Promise<AgentTaskQueue[]> {
    const cfgId = await getActiveConfigId();
    const conditions = [eq(agentTaskQueue.configId, cfgId)];
    if (agentId) conditions.push(eq(agentTaskQueue.assignedAgent, agentId));
    if (status) conditions.push(eq(agentTaskQueue.status, status));
    
    return await db.select().from(agentTaskQueue)
      .where(and(...conditions))
      .orderBy(desc(agentTaskQueue.createdAt));
  }

  async createAgentTask(task: InsertAgentTaskQueue): Promise<AgentTaskQueue> {
    const cfgId = await getActiveConfigId();
    const result = await db.insert(agentTaskQueue).values({ ...task, configId: cfgId }).returning();
    return result[0];
  }

  async updateAgentTaskStatus(taskId: string, status: string): Promise<void> {
    await db.update(agentTaskQueue)
      .set({ 
        status,
        resolvedAt: status === 'completed' || status === 'cancelled' ? new Date() : undefined
      })
      .where(eq(agentTaskQueue.id, taskId));
  }

  async getInterventions(status?: string, configId?: string, agent?: string): Promise<Intervention[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const conditions = [eq(interventions.configId, cfgId)];
    if (status) conditions.push(eq(interventions.status, status));
    if (agent?.trim()) {
      const escapedAgent = agent.trim().replace(/[\\%_]/g, "\\$&");
      conditions.push(ilike(interventions.agentSource, `%${escapedAgent}%`));
    }
    return await db.select().from(interventions)
      .where(and(...conditions))
      .orderBy(desc(interventions.createdAt));
  }

  async createIntervention(intervention: InsertIntervention, configId?: string): Promise<Intervention> {
    const cfgId = configId ?? intervention.configId ?? await getActiveConfigId();
    const result = await db.insert(interventions).values({ ...intervention, configId: cfgId }).returning();
    return result[0];
  }

  async getBusinessCases(configId?: string): Promise<any[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(businessCases)
      .where(eq(businessCases.configId, cfgId))
      .orderBy(desc(businessCases.createdAt));
  }

  async getBusinessCase(id: string, configId?: string): Promise<any | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const r = await db.select().from(businessCases)
      .where(and(eq(businessCases.id, id), eq(businessCases.configId, cfgId)))
      .limit(1);
    return r[0];
  }

  async createBusinessCase(bc: any): Promise<any> {
    const cfgId = await getActiveConfigId();
    const result = await db.insert(businessCases).values({ ...bc, configId: bc.configId || cfgId }).returning();
    return result[0];
  }

  async updateInterventionStatus(id: string, status: string, userId?: string, configId?: string): Promise<Intervention> {
    const cfgId = configId ?? await getActiveConfigId();
    const updates: any = { status };
    if (status === 'approved') {
      updates.approvedAt = new Date();
      updates.approvedBy = userId || 'system';
    } else if (status === 'dismissed') {
      updates.dismissedAt = new Date();
      updates.dismissedBy = userId || 'system';
    }
    // Tenant guard: refuse cross-tenant writes by including configId in the
    // WHERE. Returns empty when the row belongs to another tenant.
    const result = await db.update(interventions)
      .set(updates)
      .where(and(eq(interventions.id, id), eq(interventions.configId, cfgId)))
      .returning();
    if (!result[0]) {
      throw new Error('Intervention not found in active tenant');
    }
    return result[0];
  }

  async getDiscussions(status?: string, configId?: string): Promise<AgentDiscussion[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (status) {
      return await db.select().from(agentDiscussions)
        .where(and(eq(agentDiscussions.status, status), eq(agentDiscussions.configId, cfgId)))
        .orderBy(desc(agentDiscussions.createdAt));
    }
    return await db.select().from(agentDiscussions)
      .where(eq(agentDiscussions.configId, cfgId))
      .orderBy(desc(agentDiscussions.createdAt));
  }

  async createDiscussion(discussion: InsertAgentDiscussion, configId?: string): Promise<AgentDiscussion> {
    const cfgId = configId ?? discussion.configId ?? await getActiveConfigId();
    const result = await db.insert(agentDiscussions).values({ ...discussion, configId: cfgId }).returning();
    return result[0];
  }

  async getDiscussionMessages(discussionId: string): Promise<DiscussionMessage[]> {
    return await db.select().from(discussionMessages)
      .where(eq(discussionMessages.discussionId, discussionId))
      .orderBy(discussionMessages.createdAt);
  }

  async addDiscussionMessage(message: InsertDiscussionMessage): Promise<DiscussionMessage> {
    const result = await db.insert(discussionMessages).values(message).returning();
    return result[0];
  }

  async getProjectMetrics(projectId: string): Promise<ProjectMetric[]> {
    return await db.select().from(projectMetrics)
      .where(eq(projectMetrics.projectId, projectId))
      .orderBy(projectMetrics.metricKey);
  }

  async getAllProjectMetrics(): Promise<ProjectMetric[]> {
    const cfgId = await getActiveConfigId();
    return await db.select().from(projectMetrics)
      .where(eq(projectMetrics.configId, cfgId))
      .orderBy(desc(projectMetrics.lastUpdated));
  }

  async upsertProjectMetric(metric: InsertProjectMetric, configId?: string): Promise<ProjectMetric> {
    const cfgId = configId ?? metric.configId ?? await getActiveConfigId();
    const existing = await db.select().from(projectMetrics)
      .where(and(
        eq(projectMetrics.projectId, metric.projectId),
        eq(projectMetrics.metricKey, metric.metricKey),
        eq(projectMetrics.configId, cfgId)
      ))
      .limit(1);
    
    if (existing.length > 0) {
      const result = await db.update(projectMetrics)
        .set({
          ...metric,
          configId: cfgId,
          previousValue: existing[0].currentValue,
          lastUpdated: new Date()
        })
        .where(eq(projectMetrics.id, existing[0].id))
        .returning();
      return result[0];
    } else {
      const result = await db.insert(projectMetrics).values({ ...metric, configId: cfgId }).returning();
      return result[0];
    }
  }

  async getAgentActivityLog(limit?: number): Promise<AgentActivityLog[]> {
    const cfgId = await getActiveConfigId();
    const query = db.select().from(agentActivityLog)
      .where(eq(agentActivityLog.configId, cfgId))
      .orderBy(desc(agentActivityLog.createdAt));
    if (limit) {
      return await query.limit(limit);
    }
    return await query;
  }

  async createAgentActivityLog(activity: InsertAgentActivityLog): Promise<AgentActivityLog> {
    const cfgId = await getActiveConfigId();
    const result = await db.insert(agentActivityLog).values({ ...activity, configId: cfgId }).returning();
    return result[0];
  }

  async clearAgentActivityLog(): Promise<void> {
    const cfgId = await getActiveConfigId();
    await db.delete(agentActivityLog).where(eq(agentActivityLog.configId, cfgId));
  }

  async getAlerts(status?: string, category?: string, configId?: string): Promise<Alert[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const cfgFilter = eq(alerts.configId, cfgId);
    if (status && category) {
      return await db.select().from(alerts)
        .where(and(eq(alerts.status, status), eq(alerts.category, category), cfgFilter))
        .orderBy(desc(alerts.createdAt));
    } else if (status) {
      return await db.select().from(alerts)
        .where(and(eq(alerts.status, status), cfgFilter))
        .orderBy(desc(alerts.createdAt));
    } else if (category) {
      return await db.select().from(alerts)
        .where(and(eq(alerts.category, category), cfgFilter))
        .orderBy(desc(alerts.createdAt));
    }
    return await db.select().from(alerts).where(cfgFilter).orderBy(desc(alerts.createdAt));
  }

  async createAlert(alert: InsertAlert, configId?: string): Promise<Alert> {
    const cfgId = configId ?? alert.configId ?? await getActiveConfigId();
    const result = await db.insert(alerts).values({ ...alert, configId: cfgId }).returning();
    return result[0];
  }

  async updateAlertStatus(id: string, status: string, userId?: string, configId?: string): Promise<Alert> {
    const updates: any = { status };
    if (status === 'acknowledged') {
      updates.acknowledgedBy = userId;
      updates.acknowledgedAt = new Date();
    } else if (status === 'resolved') {
      updates.resolvedBy = userId;
      updates.resolvedAt = new Date();
    }
    // When configId is supplied, refuse to update alerts owned by another
    // tenant. Background callers preserve un-scoped behaviour.
    const where = configId
      ? and(eq(alerts.id, id), eq(alerts.configId, configId))
      : eq(alerts.id, id);
    const result = await db.update(alerts)
      .set(updates)
      .where(where)
      .returning();
    return result[0];
  }

  async clearInterventions(): Promise<void> {
    const cfgId = await getActiveConfigId();
    await db.delete(interventions).where(eq(interventions.configId, cfgId));
  }

  async clearDivisions(): Promise<void> {
    const cfgId = await getActiveConfigId();
    await db.delete(divisionRisks).where(eq(divisionRisks.configId, cfgId));
    await db.delete(divisionOkrs).where(eq(divisionOkrs.configId, cfgId));
    await db.delete(divisionKpis).where(eq(divisionKpis.configId, cfgId));
    await db.delete(divisions).where(eq(divisions.configId, cfgId));
    console.log(`[Storage] Cleared division data for config ${cfgId}`);
  }

  async forceSeedDivisions(): Promise<void> {
    await this.clearDivisions();
    // 9M25 Actuals from Enterprise 9M25 Consolidated Results
    const divisionData: InsertDivision[] = [
      {
        id: "motor-insurance",
        name: "Motor Insurance",
        ceo: "Enrico San Pietro",
        profit2023: 3165,
        profit2024: 3301,
        changePercent: 4.3,
        description: `Italy's largest motor insurer with 10M+ policies and ~84% MTPL retention. MTPL ${cs}2,438m + Motor Other Damage ${cs}863m. CoR 94.2% (9M25). Source: Enterprise 9M25 Results.`,
        color: "#1E40AF"
      },
      {
        id: "non-motor-insurance",
        name: "Non-Motor Insurance",
        ceo: "Matteo Laterza",
        profit2023: 2504,
        profit2024: 2560,
        changePercent: 4.8,
        description: `Property, liability, and specialty lines excl. Health. Fire/Property ${cs}1,018m, General TPL ${cs}518m, Accident ${cs}485m, Other ${cs}538m. CoR 94.6% (9M25). Source: Enterprise 9M25 Results.`,
        color: "#059669"
      },
      {
        id: "health-insurance",
        name: "Health Insurance",
        ceo: "Roberto Giay",
        profit2023: 819,
        profit2024: 923,
        changePercent: 12.7,
        description: `Integrated health ecosystem: Health Platform ${cs}844m + Enterprise Ass. Health ${cs}30m + Arca Health ${cs}48m. CoR 87.7% (9M25). ~11m Health customers. Source: Enterprise 9M25 Results.`,
        color: "#DC2626"
      },
      {
        id: "agency-network",
        name: "Agency Network",
        ceo: "Giacomo Campora",
        profit2023: 1078,
        profit2024: 1249,
        changePercent: 15.9,
        description: `2,400+ exclusive agencies distributing ${cs}1,249m Life premiums (+15.9% YoY). 1,800 Insurance Family Specialists. Italy's largest exclusive agency network. Source: Enterprise 9M25 Results.`,
        color: "#EA580C"
      },
      {
        id: "bancassurance",
        name: "Distribution",
        ceo: "Isabella Fumagalli",
        profit2023: 2361,
        profit2024: 2564,
        changePercent: 8.5,
        description: `Distribution channel ${cs}2,564m Life premiums (+8.5% YoY) via Partner Bank. Arca Assicurazioni ${cs}257m Non-Life (+11.6%). Source: Enterprise 9M25 Results.`,
        color: "#0891B2"
      }
    ];

    for (const div of divisionData) {
      await db.insert(divisions).values(div);
    }

    // Seed KPIs for Motor Insurance
    const motorKpis: InsertDivisionKpi[] = [
      { divisionId: "motor-insurance", name: "Combined Ratio", value2023: "102.6%", value2024: "94.2%", target2025: "~95% (2027)", unit: "%", trend: "up", status: "on-track" },
      { divisionId: "motor-insurance", name: "Motor Premiums (9M25)", value2023: `${cs}3,165m`, value2024: `${cs}3,301m`, target2025: `${cs}4,900m (2027)`, unit: `${cs}m`, trend: "up", status: "on-track" },
      { divisionId: "motor-insurance", name: "Loss Ratio (Motor)", value2023: "80.4%", value2024: "71.0%", target2025: "<70%", unit: "%", trend: "up", status: "on-track" },
      { divisionId: "motor-insurance", name: "MTPL Retention", value2023: "~83%", value2024: "~84%", target2025: ">85%", unit: "%", trend: "up", status: "on-track" }
    ];

    for (const kpi of motorKpis) {
      await db.insert(divisionKpis).values(kpi);
    }

    // Seed KPIs for Non-Motor Insurance
    const nonMotorKpis: InsertDivisionKpi[] = [
      { divisionId: "non-motor-insurance", name: "Combined Ratio (excl. Health)", value2023: "86.1%", value2024: "94.6%", target2025: "~90% (2027)", unit: "%", trend: "down", status: "at-risk" },
      { divisionId: "non-motor-insurance", name: "Non-Motor Premiums (excl. Health)", value2023: `${cs}2,504m`, value2024: `${cs}2,560m`, target2025: `${cs}4,200m (2027)`, unit: `${cs}m`, trend: "up", status: "on-track" },
      { divisionId: "non-motor-insurance", name: "Fire/Property Premiums", value2023: `${cs}1,001m`, value2024: `${cs}1,018m`, target2025: "+1.7% YoY", unit: `${cs}m`, trend: "up", status: "on-track" },
      { divisionId: "non-motor-insurance", name: "Non-Motor Retention", value2023: "~87%", value2024: "~88%", target2025: ">88%", unit: "%", trend: "up", status: "on-track" }
    ];

    for (const kpi of nonMotorKpis) {
      await db.insert(divisionKpis).values(kpi);
    }

    // Seed OKRs
    const divOkrs: InsertDivisionOkr[] = [
      { 
        divisionId: "motor-insurance", 
        objective: "Accelerate claims processing through digital automation",
        keyResults: JSON.stringify([
          { result: "Reduce average claims cycle time", progress: 10, target: 8, unit: "days" },
          { result: "Increase digital claims filing rate", progress: 72, target: 90, unit: "%" },
          { result: "Automate fraud detection coverage", progress: 75, target: 95, unit: "%" }
        ]),
        owner: "Matteo Laterza",
        dueDate: "Q4 2025"
      },
      { 
        divisionId: "non-motor-insurance", 
        objective: "Expand digital underwriting and product innovation",
        keyResults: JSON.stringify([
          { result: "Launch new digital insurance products", progress: 4, target: 8, unit: "products" },
          { result: "Increase online policy sales", progress: 35, target: 50, unit: "%" },
          { result: "Reduce underwriting cycle time", progress: 5, target: 3, unit: "days" }
        ]),
        owner: "Enrico Zoboli",
        dueDate: "2026"
      }
    ];

    for (const okr of divOkrs) {
      await db.insert(divisionOkrs).values(okr);
    }

    // Seed Risks
    const divRisks: InsertDivisionRisk[] = [
      { divisionId: "motor-insurance", type: "Catastrophe", level: "high", description: "Exposure to natural catastrophe events affecting motor claims volume", mitigation: "Reinsurance programs and geographic risk diversification" },
      { divisionId: "motor-insurance", type: "Regulatory", level: "medium", description: "Regulatory changes and solvency compliance requirements", mitigation: "Proactive regulatory engagement and compliance monitoring" },
      { divisionId: "non-motor-insurance", type: "Underwriting", level: "medium", description: "Pricing adequacy and loss ratio volatility in property lines", mitigation: "Advanced actuarial models and dynamic pricing" },
      { divisionId: "non-motor-insurance", type: "Competition", level: "medium", description: "Increasing competition from digital insurers and InsurTech startups", mitigation: "Digital transformation and customer experience innovation" }
    ];

    for (const risk of divRisks) {
      await db.insert(divisionRisks).values(risk);
    }

    console.log("[Storage] Force reseeded 5 divisions with KPIs, OKRs, and risks");
  }

  async seedDemoInterventions(): Promise<void> {
    const demoInterventions: InsertIntervention[] = [
      {
        type: 'budget',
        severity: 'critical',
        title: '[AUTONOMOUS] Budget Overrun Detected',
        description: 'FinOps Agent detected CPI dropped below 0.85 threshold on claims platform modernization. Automatic cost analysis triggered.',
        projectId: 'motor-claims-001',
        projectName: 'Motor Insurance Claims Platform Modernization',
        confidence: '0.95',
        suggestedAction: `Reallocate ${cs}2M from contingency reserve and renegotiate platform vendor contracts.`,
        impact: `Without intervention, project will exceed budget by ${cs}8M by Q2.`,
        status: 'pending',
        agentSource: 'FinOps Agent',
        isAutonomous: 'true',
        triggerSource: 'metric_breach'
      },
      {
        type: 'timeline',
        severity: 'critical',
        title: '[AUTONOMOUS] Regulatory Compliance Deadline Risk',
        description: 'TMO Agent detected SPI at 0.78 - Solvency II reporting automation must complete before regulatory deadline.',
        projectId: 'compliance-solvency-001',
        projectName: 'Solvency II Compliance Automation Program',
        confidence: '0.92',
        suggestedAction: 'Fast-track critical path activities and add parallel development teams for reporting modules.',
        impact: 'Current trajectory shows 4-week delay to Regulatory regulatory deadline.',
        status: 'pending',
        agentSource: 'TMO Agent',
        isAutonomous: 'true',
        triggerSource: 'metric_breach'
      },
      {
        type: 'dependency',
        severity: 'high',
        title: '[AGENT→AGENT] Cross-ART Dependency Risk',
        description: 'Planning Agent escalated to Governance Agent: Core policy system integration blocking 3 downstream underwriting projects.',
        projectId: 'motor-claims-001',
        projectName: 'Motor Insurance Claims Platform Modernization',
        confidence: '0.88',
        suggestedAction: 'Convene emergency dependency resolution meeting with Claims Processing and Underwriting ARTs.',
        impact: 'Blocking 18 story points across Underwriting and Agency Portal teams.',
        status: 'pending',
        agentSource: 'Governance Agent',
        isAutonomous: 'true',
        triggerSource: 'agent_escalation',
        escalatedFromAgentId: 'planning'
      },
      {
        type: 'quality',
        severity: 'high',
        title: '[AUTONOMOUS] Quality Gate Failure - Regulatory Compliance',
        description: 'Integrated Management Agent detected cybersecurity test coverage dropped to 62%, below Regulatory 80% threshold.',
        projectId: 'corp-cyber-002',
        projectName: 'Enterprise Cybersecurity Enhancement Program',
        confidence: '0.91',
        suggestedAction: 'Pause feature development and allocate sprint capacity to security test coverage for Regulatory audit.',
        impact: 'Risk of Regulatory audit findings increased by 40%.',
        status: 'pending',
        agentSource: 'Integrated Management Agent',
        isAutonomous: 'true',
        triggerSource: 'metric_breach'
      },
      {
        type: 'resource',
        severity: 'medium',
        title: '[AUTONOMOUS] Underwriting Team Utilization Warning',
        description: 'OCM Agent detected Digital Underwriting Team velocity declining 15% over last 3 sprints.',
        projectId: 'nonmotor-underwriting-001',
        projectName: 'Non-Motor Insurance Digital Underwriting',
        confidence: '0.85',
        suggestedAction: 'Review team capacity and address regulatory approval delay fatigue.',
        impact: 'Continued decline will delay product launch by 2 sprints.',
        status: 'pending',
        agentSource: 'OCM Agent',
        isAutonomous: 'true',
        triggerSource: 'agent_detection'
      },
      // Pre-approved self-approved agent actions (Agent Actions tab)
      {
        type: 'budget',
        severity: 'medium',
        title: '[Agent Self Approved] Cloud Infrastructure Optimization',
        description: `FinOps Agent autonomously renegotiated AWS reserved instances for claims analytics, saving ${cs}120K/quarter.`,
        projectId: 'corp-data-001',
        projectName: 'Enterprise Enterprise Data Platform',
        confidence: '0.96',
        suggestedAction: 'Applied 3-year reserved instance commitment for claims data processing workloads.',
        impact: `Annual savings of ${cs}480K with no service impact.`,
        status: 'approved',
        agentSource: 'FinOps Agent',
        isAutonomous: 'true',
        selfApproved: 'true',
        triggerSource: 'agent_detection',
        approvedBy: 'FinOps Agent (Autonomous)'
      },
      {
        type: 'timeline',
        severity: 'medium',
        title: '[Agent Self Approved] Sprint Rebalancing - Distribution',
        description: 'TMO Agent automatically redistributed 8 story points from overloaded Distribution Team to Claims Platform Team.',
        projectId: 'bancassurance-001',
        projectName: 'Distribution Integration Platform',
        confidence: '0.93',
        suggestedAction: 'Moved non-critical commissioning stories to available capacity.',
        impact: 'Prevented 2-day delay on critical path items.',
        status: 'approved',
        agentSource: 'TMO Agent',
        isAutonomous: 'true',
        selfApproved: 'true',
        triggerSource: 'agent_detection',
        approvedBy: 'TMO Agent (Autonomous)'
      },
      {
        type: 'quality',
        severity: 'low',
        title: '[Agent Self Approved] Automated Test Suite Expansion',
        description: 'Integrated Management Agent added 23 unit tests to critical policy system integration module.',
        projectId: 'motor-claims-001',
        projectName: 'Motor Insurance Claims Platform Modernization',
        confidence: '0.97',
        suggestedAction: 'Generated test cases for uncovered edge cases in claims adjudication workflow.',
        impact: 'Test coverage increased from 62% to 78%.',
        status: 'approved',
        agentSource: 'Integrated Management Agent',
        isAutonomous: 'true',
        selfApproved: 'true',
        triggerSource: 'agent_detection',
        approvedBy: 'Integrated Management Agent (Autonomous)'
      },
      {
        type: 'resource',
        severity: 'low',
        title: '[Agent Self Approved] Team Communication Optimization',
        description: 'OCM Agent consolidated 3 redundant daily standups into one cross-team sync for underwriting development.',
        projectId: 'nonmotor-underwriting-001',
        projectName: 'Non-Motor Insurance Digital Underwriting',
        confidence: '0.89',
        suggestedAction: 'Merged overlapping ceremonies to reduce meeting fatigue.',
        impact: 'Recovered 4.5 hours/week of developer time across teams.',
        status: 'approved',
        agentSource: 'OCM Agent',
        isAutonomous: 'true',
        selfApproved: 'true',
        triggerSource: 'agent_detection',
        approvedBy: 'OCM Agent (Autonomous)'
      }
    ];

    for (const intervention of demoInterventions) {
      await db.insert(interventions).values(intervention);
    }

    const demoActivities: InsertAgentActivityLog[] = [
      // Stream 1: FinOps detecting and acting on budget issues
      {
        eventType: 'detection',
        primaryAgentId: 'finops',
        primaryAgentName: 'FinOps Agent',
        summary: 'Scanning 21 portfolio projects for financial anomalies...',
      },
      {
        eventType: 'detection',
        primaryAgentId: 'finops',
        primaryAgentName: 'FinOps Agent',
        summary: 'Detected CPI breach on Enterprise Data Platform (0.82 < 0.85)',
        details: JSON.stringify({ metric: 'CPI', value: 0.82, threshold: 0.85 })
      },
      {
        eventType: 'agent_to_agent',
        primaryAgentId: 'finops',
        primaryAgentName: 'FinOps Agent',
        secondaryAgentId: 'tmo',
        secondaryAgentName: 'TMO Agent',
        summary: 'Notifying TMO Agent of budget variance - may impact schedule',
      },
      {
        eventType: 'autonomous_action',
        primaryAgentId: 'finops',
        primaryAgentName: 'FinOps Agent',
        summary: 'Created intervention for budget overrun - awaiting human approval',
      },
      // Stream 2: TMO detecting schedule slippage
      {
        eventType: 'detection',
        primaryAgentId: 'tmo',
        primaryAgentName: 'TMO Agent',
        summary: 'Analyzing sprint velocity trends across Climate Analytics...',
      },
      {
        eventType: 'detection',
        primaryAgentId: 'tmo',
        primaryAgentName: 'TMO Agent',
        summary: 'Detected SPI breach on Climate Analytics (0.78 < 0.85)',
        details: JSON.stringify({ metric: 'SPI', value: 0.78, threshold: 0.85 })
      },
      {
        eventType: 'agent_to_agent',
        primaryAgentId: 'tmo',
        primaryAgentName: 'TMO Agent',
        secondaryAgentId: 'governance',
        secondaryAgentName: 'Governance Agent',
        summary: 'Alerting Governance - regulatory deadline at risk',
      },
      {
        eventType: 'autonomous_action',
        primaryAgentId: 'tmo',
        primaryAgentName: 'TMO Agent',
        summary: 'Auto-generated schedule recovery plan for review',
      },
      // Stream 3: Cross-ART dependency chain
      {
        eventType: 'detection',
        primaryAgentId: 'planning',
        primaryAgentName: 'Planning Agent',
        summary: 'Scanning inter-team dependencies across 5 ARTs...',
      },
      {
        eventType: 'agent_to_agent',
        primaryAgentId: 'planning',
        primaryAgentName: 'Planning Agent',
        secondaryAgentId: 'governance',
        secondaryAgentName: 'Governance Agent',
        summary: 'Escalated cross-ART dependency blocking 3 teams',
      },
      {
        eventType: 'agent_to_agent',
        primaryAgentId: 'governance',
        primaryAgentName: 'Governance Agent',
        secondaryAgentId: 'ocm',
        secondaryAgentName: 'OCM Agent',
        summary: 'Requesting change impact assessment for dependency resolution',
      },
      {
        eventType: 'autonomous_action',
        primaryAgentId: 'governance',
        primaryAgentName: 'Governance Agent',
        summary: 'Created high-priority intervention for dependency resolution',
      },
      // Stream 4: Quality monitoring
      {
        eventType: 'detection',
        primaryAgentId: 'integrated',
        primaryAgentName: 'Integrated Management Agent',
        summary: 'Running quality gate checks on Customer 360 Platform...',
      },
      {
        eventType: 'detection',
        primaryAgentId: 'integrated',
        primaryAgentName: 'Integrated Management Agent',
        summary: 'Test coverage dropped to 62% - below 80% threshold',
      },
      {
        eventType: 'agent_to_agent',
        primaryAgentId: 'integrated',
        primaryAgentName: 'Integrated Management Agent',
        secondaryAgentId: 'ocm',
        secondaryAgentName: 'OCM Agent',
        summary: 'Notifying OCM - team may need capacity reallocation',
      },
      // Stream 5: Resource monitoring
      {
        eventType: 'detection',
        primaryAgentId: 'ocm',
        primaryAgentName: 'OCM Agent',
        summary: 'Analyzing team velocity patterns for change fatigue signals...',
      },
      {
        eventType: 'agent_to_agent',
        primaryAgentId: 'ocm',
        primaryAgentName: 'OCM Agent',
        secondaryAgentId: 'finops',
        secondaryAgentName: 'FinOps Agent',
        summary: 'Velocity decline detected - may impact cost projections',
      },
      {
        eventType: 'autonomous_action',
        primaryAgentId: 'ocm',
        primaryAgentName: 'OCM Agent',
        summary: 'Generated change fatigue assessment report',
      }
    ];

    for (const activity of demoActivities) {
      await db.insert(agentActivityLog).values(activity);
    }
    
    // Seed agent discussions and messages
    await this.seedAgentDiscussions();
    await this.seedAgentTaskQueue();
  }

  async seedAgentDiscussions(): Promise<void> {
    // Check if discussions already exist
    const existing = await db.select().from(agentDiscussions).limit(1);
    if (existing.length > 0) return;

    const demoDiscussions = [
      {
        id: 'disc-001',
        topic: 'Q1 Budget Reallocation for Digital Claims Platform',
        projectId: 'uni-claims-001',
        projectName: 'Motor Insurance Claims Platform Modernization',
        priority: 'critical',
        status: 'active',
        consensusReached: 'false'
      },
      {
        id: 'disc-002',
        topic: 'Cross-ART Dependency Resolution - API Platform Blocking Teams',
        projectId: 'uni-banca-001',
        projectName: 'Distribution Integration Platform',
        priority: 'high',
        status: 'active',
        consensusReached: 'false'
      },
      {
        id: 'disc-003',
        topic: 'Claims Season Preparedness - Resource Allocation',
        projectId: 'uni-claims-001',
        projectName: 'Motor Insurance Claims Hardening Phase III',
        priority: 'high',
        status: 'resolved',
        consensusReached: 'true',
        resolution: 'Approved 15% contingency increase with phased resource deployment'
      },
      {
        id: 'disc-004',
        topic: 'AI/ML Model Governance for Pricing Analytics',
        projectId: 'uni-ai-pricing',
        projectName: 'AI-Powered Insurance Pricing Platform',
        priority: 'medium',
        status: 'active',
        consensusReached: 'false'
      },
      {
        id: 'disc-005',
        topic: 'Sprint Velocity Decline - Change Fatigue Assessment',
        projectId: 'uni-digital-001',
        projectName: 'Digital Transformation Program',
        priority: 'medium',
        status: 'resolved',
        consensusReached: 'true',
        resolution: 'Implemented team wellness check and reduced meeting load by 30%'
      }
    ];

    for (const disc of demoDiscussions) {
      await db.insert(agentDiscussions).values(disc);
    }

    const demoMessages = [
      // Discussion 1: Budget reallocation
      { discussionId: 'disc-001', agentId: 'finops', agentName: 'FinOps Agent', messageType: 'analysis', content: `Current spend rate on Motor Insurance Claims Platform Modernization is 18% above forecast. Q1 burn rate at ${cs}127M vs ${cs}107M planned. Recommend immediate cost review.` },
      { discussionId: 'disc-001', agentId: 'planning', agentName: 'Planning Agent', messageType: 'analysis', content: 'Accelerated timeline is driving the overspend. We pulled forward 3 workstreams to meet claims platform milestone dates. This was approved in December steering committee.' },
      { discussionId: 'disc-001', agentId: 'tmo', agentName: 'TMO Agent', messageType: 'recommendation', content: 'Based on velocity data, we can absorb 60% of the overspend through efficiency gains in PI-4. Remaining 40% needs budget reallocation from contingency.' },
      { discussionId: 'disc-001', agentId: 'governance', agentName: 'Governance Agent', messageType: 'question', content: 'What is the risk to other portfolio projects if we reallocate contingency? Need approval threshold analysis.' },
      { discussionId: 'disc-001', agentId: 'finops', agentName: 'FinOps Agent', messageType: 'analysis', content: 'Reallocation from contingency would reduce portfolio buffer from 15% to 11%. Still within policy guidelines but at lower comfort level.' },
      
      // Discussion 2: Cross-ART dependency
      { discussionId: 'disc-002', agentId: 'planning', agentName: 'Planning Agent', messageType: 'analysis', content: 'API Platform team blocking 3 downstream teams: Claims Analytics, Underwriting Platform, and Customer Portal. Total of 34 story points blocked.' },
      { discussionId: 'disc-002', agentId: 'tmo', agentName: 'TMO Agent', messageType: 'analysis', content: 'API team is at 110% capacity utilization. Cannot absorb additional work without impacting their own commitments.' },
      { discussionId: 'disc-002', agentId: 'ocm', agentName: 'OCM Agent', messageType: 'recommendation', content: 'Recommend temporary resource augmentation. Have identified 2 contractors with relevant API experience available within 2 weeks.' },
      { discussionId: 'disc-002', agentId: 'finops', agentName: 'FinOps Agent', messageType: 'analysis', content: `Contractor augmentation would cost ${cs}85K for 8-week engagement. Cost of delay to downstream teams is estimated at ${cs}240K in opportunity cost.` },
      { discussionId: 'disc-002', agentId: 'governance', agentName: 'Governance Agent', messageType: 'action', content: 'Escalating to Portfolio Steering Committee for emergency resource approval. ROI clearly supports intervention.' },
      
      // Discussion 3: Claims season preparedness (resolved)
      { discussionId: 'disc-003', agentId: 'planning', agentName: 'Planning Agent', messageType: 'analysis', content: 'Claims surge season starts June 1. Current claims hardening progress at 67%. Need to accelerate critical path activities.' },
      { discussionId: 'disc-003', agentId: 'finops', agentName: 'FinOps Agent', messageType: 'analysis', content: `Acceleration requires ${cs}12M additional investment. Propose 15% contingency increase funded from FY25 CapEx reserve.` },
      { discussionId: 'disc-003', agentId: 'ocm', agentName: 'OCM Agent', messageType: 'recommendation', content: 'Phased resource deployment recommended: Critical circuits first (May), secondary circuits (July), tertiary (September).' },
      { discussionId: 'disc-003', agentId: 'governance', agentName: 'Governance Agent', messageType: 'agreement', content: 'Approved phased approach with 15% contingency. Aligns with Regulatory regulatory requirements for claims resilience.' },
      
      // Discussion 4: AI/ML Governance
      { discussionId: 'disc-004', agentId: 'governance', agentName: 'Governance Agent', messageType: 'analysis', content: 'AI models for insurance pricing prediction need governance framework. Current models operating without formal model risk management.' },
      { discussionId: 'disc-004', agentId: 'tmo', agentName: 'TMO Agent', messageType: 'question', content: 'What validation requirements are needed before production deployment? Regulatory/Solvency II compliance implications?' },
      { discussionId: 'disc-004', agentId: 'planning', agentName: 'Planning Agent', messageType: 'recommendation', content: 'Propose adding Model Validation Sprint before each major release. 2-week cycle with defined acceptance criteria.' },
      
      // Discussion 5: Change fatigue (resolved)
      { discussionId: 'disc-005', agentId: 'ocm', agentName: 'OCM Agent', messageType: 'analysis', content: 'Team velocity declined 15% over last 3 sprints. Survey data indicates meeting overload and unclear priorities.' },
      { discussionId: 'disc-005', agentId: 'tmo', agentName: 'TMO Agent', messageType: 'analysis', content: 'Teams have 8.5 hours of recurring meetings per week on average. Industry benchmark is 5-6 hours.' },
      { discussionId: 'disc-005', agentId: 'planning', agentName: 'Planning Agent', messageType: 'recommendation', content: 'Consolidate 3 daily standups into 1 cross-team sync. Cancel duplicate status meetings.' },
      { discussionId: 'disc-005', agentId: 'ocm', agentName: 'OCM Agent', messageType: 'action', content: 'Implementing wellness checks and reducing meeting load by 30%. Will monitor velocity recovery over next 2 sprints.' }
    ];

    for (const msg of demoMessages) {
      await db.insert(discussionMessages).values(msg);
    }
  }

  async seedAgentTaskQueue(): Promise<void> {
    const existing = await db.select().from(agentTaskQueue).limit(1);
    if (existing.length > 0) return;

    const demoTasks = [
      {
        id: 'task-001',
        assignedAgent: 'finops',
        taskType: 'investigate',
        priority: 'high',
        status: 'in_progress',
        targetType: 'project',
        targetId: 'uni-claims-001',
        targetName: 'Motor Insurance Claims Platform Modernization',
        description: 'Investigate Q1 budget variance and provide cost optimization recommendations',
        reasoning: 'CPI dropped below 0.90 threshold, triggering automatic investigation',
        delegatedBy: 'VRO Orchestrator'
      },
      {
        id: 'task-002',
        assignedAgent: 'tmo',
        taskType: 'mitigate',
        priority: 'critical',
        status: 'pending',
        targetType: 'project',
        targetId: 'uni-banca-001',
        targetName: 'Distribution Integration Platform',
        description: 'Develop schedule recovery plan for API platform delay impact',
        reasoning: 'SPI at 0.78, critical dependencies at risk',
        delegatedBy: 'Planning Agent',
        conflictsWith: '["task-003"]'
      },
      {
        id: 'task-003',
        assignedAgent: 'ocm',
        taskType: 'notify',
        priority: 'medium',
        status: 'pending',
        targetType: 'team',
        targetId: 'team-api-platform',
        targetName: 'API Platform Team',
        description: 'Communicate capacity constraints and available support options to team leads',
        reasoning: 'Team at 110% utilization, change fatigue signals detected',
        delegatedBy: 'TMO Agent'
      },
      {
        id: 'task-004',
        assignedAgent: 'governance',
        taskType: 'escalate',
        priority: 'high',
        status: 'completed',
        targetType: 'portfolio',
        targetId: 'portfolio-motor',
        targetName: 'Insurance Group Enterprise Transformation',
        description: 'Escalate contractor augmentation request to Portfolio Steering Committee',
        reasoning: 'Emergency resource need with clear ROI justification',
        delegatedBy: 'FinOps Agent'
      },
      {
        id: 'task-005',
        assignedAgent: 'planning',
        taskType: 'investigate',
        priority: 'medium',
        status: 'in_progress',
        targetType: 'epic',
        targetId: 'epic-uni-001',
        targetName: 'Digital Insurance Infrastructure Development',
        description: 'Analyze feature completion trends and update PI forecast',
        reasoning: 'Quarterly planning cycle requires updated projections',
        delegatedBy: 'VRO Orchestrator'
      }
    ];

    const cfgId = await getActiveConfigId();
    for (const task of demoTasks) {
      await db.insert(agentTaskQueue).values({ ...task, configId: cfgId });
    }
  }

  async getFeatures(projectId: string, configId?: string): Promise<Feature[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(features).where(and(eq(features.projectId, projectId), eq(features.configId, cfgId)));
  }

  async createFeature(feature: InsertFeature): Promise<Feature> {
    const result = await db.insert(features).values(feature).returning();
    return result[0];
  }

  async getStories(featureId: string): Promise<Story[]> {
    return await db.select().from(stories).where(eq(stories.featureId, featureId));
  }

  async getStoriesByProject(projectId: string, configId?: string): Promise<Story[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(stories).where(and(eq(stories.projectId, projectId), eq(stories.configId, cfgId)));
  }

  async createStory(story: InsertStory): Promise<Story> {
    const result = await db.insert(stories).values(story).returning();
    return result[0];
  }

  async getTasks(storyId: string): Promise<Task[]> {
    return await db.select().from(tasks).where(eq(tasks.storyId, storyId));
  }

  async getTasksByProject(projectId: string, configId?: string): Promise<Task[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(tasks).where(and(eq(tasks.projectId, projectId), eq(tasks.configId, cfgId)));
  }

  async createTask(task: InsertTask): Promise<Task> {
    const result = await db.insert(tasks).values(task).returning();
    return result[0];
  }

  async getResources(projectId: string, configId?: string): Promise<Resource[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(resources).where(and(eq(resources.projectId, projectId), eq(resources.configId, cfgId)));
  }

  async createResource(resource: InsertResource): Promise<Resource> {
    const result = await db.insert(resources).values(resource).returning();
    return result[0];
  }

  async getMilestones(projectId: string, configId?: string): Promise<Milestone[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(milestones).where(and(eq(milestones.projectId, projectId), eq(milestones.configId, cfgId)));
  }

  async createMilestone(milestone: InsertMilestone): Promise<Milestone> {
    const result = await db.insert(milestones).values(milestone).returning();
    return result[0];
  }

  async getDependencies(projectId: string, configId?: string): Promise<Dependency[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const [outgoing, incoming] = await Promise.all([
      db.select().from(dependencies).where(and(eq(dependencies.projectId, projectId), eq(dependencies.configId, cfgId))),
      db.select().from(dependencies).where(and(eq(dependencies.targetProjectId, projectId), eq(dependencies.configId, cfgId))),
    ]);
    const incomingMapped = incoming.map(d => ({
      ...d,
      id: `incoming-${d.id}`,
      dependencyType: 'blocked-by',
      name: d.name ? `[Incoming] ${d.name}` : '[Incoming dependency]',
      targetProjectId: d.projectId,
      projectId: projectId,
    }));
    return [...outgoing, ...incomingMapped];
  }

  async getAllDependencies(): Promise<Dependency[]> {
    const cfgId = await getActiveConfigId();
    return await db.select().from(dependencies).where(eq(dependencies.configId, cfgId));
  }

  async createDependency(dependency: InsertDependency): Promise<Dependency> {
    const result = await db.insert(dependencies).values(dependency).returning();
    return result[0];
  }

  async getProjectFinancials(projectId: string): Promise<ProjectFinancials | undefined> {
    const result = await db.select().from(projectFinancials).where(eq(projectFinancials.projectId, projectId)).limit(1);
    return result[0];
  }

  async upsertProjectFinancials(fin: InsertProjectFinancials): Promise<ProjectFinancials> {
    const existing = await this.getProjectFinancials(fin.projectId);
    if (existing) {
      const result = await db.update(projectFinancials).set(fin).where(eq(projectFinancials.projectId, fin.projectId)).returning();
      return result[0];
    }
    const result = await db.insert(projectFinancials).values(fin).returning();
    return result[0];
  }

  async getRisks(projectId: string, configId?: string): Promise<Risk[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(risks).where(and(eq(risks.projectId, projectId), eq(risks.configId, cfgId)));
  }

  async createRisk(risk: InsertRisk): Promise<Risk> {
    const result = await db.insert(risks).values(risk).returning();
    return result[0];
  }

  async getFullProject(projectId: string, configId?: string): Promise<{
    project: Project;
    features: Feature[];
    stories: Story[];
    tasks: Task[];
    resources: Resource[];
    milestones: Milestone[];
    dependencies: Dependency[];
    financials: ProjectFinancials | undefined;
    risks: Risk[];
    businessCase: any | undefined;
  } | undefined> {
    const project = await this.getProject(projectId, configId);
    if (!project) return undefined;

    const [projectFeatures, projectStories, projectTasks, projectResources, projectMilestones, projectDependencies, projectFinancialsData, projectRisks, allBcs] = await Promise.all([
      this.getFeatures(projectId, configId),
      this.getStoriesByProject(projectId, configId),
      this.getTasksByProject(projectId, configId),
      this.getResources(projectId, configId),
      this.getMilestones(projectId, configId),
      this.getDependencies(projectId, configId),
      this.getProjectFinancials(projectId),
      this.getRisks(projectId, configId),
      this.getBusinessCases(configId),
    ]);

    // Find the BC linked to this project (linked_projects is text[] of project ids or names)
    const businessCase = (allBcs || []).find((bc: any) => {
      const linked = (bc.linked_projects ?? bc.linkedProjects ?? []) as any[];
      if (!Array.isArray(linked)) return false;
      return linked.some((lp: any) => {
        if (typeof lp === 'string') return lp === projectId || lp === project.name;
        return lp?.id === projectId || lp?.projectId === projectId || lp?.name === project.name;
      });
    });

    return {
      project,
      features: projectFeatures,
      stories: projectStories,
      tasks: projectTasks,
      resources: projectResources,
      milestones: projectMilestones,
      dependencies: projectDependencies,
      financials: projectFinancialsData,
      risks: projectRisks,
      businessCase,
    };
  }

  async getOkrs(businessUnitId?: string, configId?: string): Promise<Okr[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (businessUnitId) {
      return await db.select().from(okrs).where(and(eq(okrs.businessUnitId, businessUnitId), eq(okrs.configId, cfgId)));
    }
    return await db.select().from(okrs).where(eq(okrs.configId, cfgId));
  }

  async getOkr(id: string): Promise<Okr | undefined> {
    const result = await db.select().from(okrs).where(eq(okrs.id, id)).limit(1);
    return result[0];
  }

  async createOkr(okr: InsertOkr, configId?: string): Promise<Okr> {
    const cfgId = configId ?? okr.configId ?? await getActiveConfigId();
    const result = await db.insert(okrs).values({ ...okr, configId: cfgId }).returning();
    return result[0];
  }

  async getKeyResults(okrId: string, configId?: string): Promise<KeyResult[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(keyResults)
      .where(and(eq(keyResults.okrId, okrId), eq(keyResults.configId, cfgId)));
  }

  async createKeyResult(kr: InsertKeyResult, configId?: string): Promise<KeyResult> {
    const cfgId = configId ?? kr.configId ?? await getActiveConfigId();
    const result = await db.insert(keyResults).values({ ...kr, configId: cfgId }).returning();
    return result[0];
  }

  async getOkrsWithKeyResults(configId?: string): Promise<(Okr & { keyResults: KeyResult[] })[]> {
    const allOkrs = await this.getOkrs(undefined, configId);
    const result = await Promise.all(
      allOkrs.map(async (okr) => ({
        ...okr,
        keyResults: await this.getKeyResults(okr.id, configId)
      }))
    );
    return result;
  }

  async getKpis(projectId?: string, businessUnitId?: string, configId?: string): Promise<Kpi[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (projectId) {
      return await db.select().from(kpis).where(and(eq(kpis.projectId, projectId), eq(kpis.configId, cfgId)));
    }
    if (businessUnitId) {
      return await db.select().from(kpis).where(and(eq(kpis.businessUnitId, businessUnitId), eq(kpis.configId, cfgId)));
    }
    return await db.select().from(kpis).where(eq(kpis.configId, cfgId));
  }

  async createKpi(kpi: InsertKpi, configId?: string): Promise<Kpi> {
    const cfgId = configId ?? kpi.configId ?? await getActiveConfigId();
    const result = await db.insert(kpis).values({ ...kpi, configId: cfgId }).returning();
    return result[0];
  }

  async updateKpi(id: string, updates: Partial<InsertKpi>, configId?: string): Promise<Kpi | null> {
    // When configId is supplied, refuse to update KPIs owned by another tenant.
    const where = configId
      ? and(eq(kpis.id, id), eq(kpis.configId, configId))
      : eq(kpis.id, id);
    const result = await db.update(kpis).set({ ...updates, updatedAt: new Date() }).where(where).returning();
    return result[0] || null;
  }

  // SAFe Ontology Methods
  async getStrategicThemes(portfolioId?: string, configId?: string): Promise<StrategicTheme[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (portfolioId) {
      return await db.select().from(strategicThemes).where(and(eq(strategicThemes.portfolioId, portfolioId), eq(strategicThemes.configId, cfgId)));
    }
    return await db.select().from(strategicThemes).where(eq(strategicThemes.configId, cfgId));
  }

  async createStrategicTheme(theme: InsertStrategicTheme): Promise<StrategicTheme> {
    const result = await db.insert(strategicThemes).values(theme).returning();
    return result[0];
  }

  async backfillStrategicThemesPortfolioId(): Promise<number> {
    const allThemes = await this.getStrategicThemes();
    const orphanThemes = allThemes.filter(t => !t.portfolioId);
    if (orphanThemes.length === 0) return 0;
    
    const allPortfolios = await this.getPortfolios();
    const primaryPortfolio = allPortfolios[0];
    if (!primaryPortfolio) return 0;
    
    for (const theme of orphanThemes) {
      await db.update(strategicThemes).set({ portfolioId: primaryPortfolio.id }).where(eq(strategicThemes.id, theme.id));
    }
    return orphanThemes.length;
  }

  async getPortfolios(configId?: string): Promise<Portfolio[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(portfolios).where(eq(portfolios.configId, cfgId));
  }

  async getPortfolio(id: string): Promise<Portfolio | undefined> {
    const result = await db.select().from(portfolios).where(eq(portfolios.id, id)).limit(1);
    return result[0];
  }

  async createPortfolio(portfolio: InsertPortfolio): Promise<Portfolio> {
    const result = await db.insert(portfolios).values(portfolio).returning();
    return result[0];
  }

  async getValueStreams(portfolioId?: string, configId?: string): Promise<ValueStream[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (portfolioId) {
      return await db.select().from(valueStreams).where(and(eq(valueStreams.portfolioId, portfolioId), eq(valueStreams.configId, cfgId)));
    }
    return await db.select().from(valueStreams).where(eq(valueStreams.configId, cfgId));
  }

  async createValueStream(vs: InsertValueStream): Promise<ValueStream> {
    const result = await db.insert(valueStreams).values(vs).returning();
    return result[0];
  }

  async getArts(valueStreamId?: string, configId?: string): Promise<Art[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (valueStreamId) {
      return await db.select().from(arts).where(and(eq(arts.valueStreamId, valueStreamId), eq(arts.configId, cfgId)));
    }
    return await db.select().from(arts).where(eq(arts.configId, cfgId));
  }

  async createArt(art: InsertArt): Promise<Art> {
    const result = await db.insert(arts).values(art).returning();
    return result[0];
  }

  async getTeams(artId?: string, configId?: string): Promise<Team[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (artId) {
      return await db.select().from(teams).where(and(eq(teams.artId, artId), eq(teams.configId, cfgId)));
    }
    return await db.select().from(teams).where(eq(teams.configId, cfgId));
  }

  async createTeam(team: InsertTeam): Promise<Team> {
    const result = await db.insert(teams).values(team).returning();
    return result[0];
  }

  async getProgramIncrements(artId?: string, configId?: string): Promise<ProgramIncrement[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (artId) {
      return await db.select().from(programIncrements).where(and(eq(programIncrements.artId, artId), eq(programIncrements.configId, cfgId)));
    }
    return await db.select().from(programIncrements).where(eq(programIncrements.configId, cfgId));
  }

  async createProgramIncrement(pi: InsertProgramIncrement): Promise<ProgramIncrement> {
    const result = await db.insert(programIncrements).values(pi).returning();
    return result[0];
  }

  async getEpics(portfolioId?: string, valueStreamId?: string, configId?: string): Promise<Epic[]> {
    const cfgId = configId || await getActiveConfigId();
    const cfgFilter = eq(epics.configId, cfgId);
    if (portfolioId && valueStreamId) {
      return await db.select().from(epics).where(and(eq(epics.portfolioId, portfolioId), eq(epics.valueStreamId, valueStreamId), cfgFilter));
    }
    if (portfolioId) {
      return await db.select().from(epics).where(and(eq(epics.portfolioId, portfolioId), cfgFilter));
    }
    if (valueStreamId) {
      return await db.select().from(epics).where(and(eq(epics.valueStreamId, valueStreamId), cfgFilter));
    }
    return await db.select().from(epics).where(cfgFilter);
  }

  async createEpic(epic: InsertEpic): Promise<Epic> {
    const result = await db.insert(epics).values(epic).returning();
    return result[0];
  }

  async getCapabilities(epicId?: string): Promise<Capability[]> {
    const cfgId = await getActiveConfigId();
    if (epicId) {
      return await db.select().from(capabilities).where(and(eq(capabilities.epicId, epicId), eq(capabilities.configId, cfgId)));
    }
    return await db.select().from(capabilities).where(eq(capabilities.configId, cfgId));
  }

  async createCapability(cap: InsertCapability): Promise<Capability> {
    const result = await db.insert(capabilities).values(cap).returning();
    return result[0];
  }

  async getSprints(piId?: string, teamId?: string): Promise<Sprint[]> {
    const cfgId = await getActiveConfigId();
    const cfgFilter = eq(sprints.configId, cfgId);
    if (piId && teamId) {
      return await db.select().from(sprints).where(and(eq(sprints.programIncrementId, piId), eq(sprints.teamId, teamId), cfgFilter));
    }
    if (piId) {
      return await db.select().from(sprints).where(and(eq(sprints.programIncrementId, piId), cfgFilter));
    }
    if (teamId) {
      return await db.select().from(sprints).where(and(eq(sprints.teamId, teamId), cfgFilter));
    }
    return await db.select().from(sprints).where(cfgFilter);
  }

  async createSprint(sprint: InsertSprint): Promise<Sprint> {
    const result = await db.insert(sprints).values(sprint).returning();
    return result[0];
  }

  // MCP & Integration Methods
  async getSourceSystems(): Promise<SourceSystem[]> {
    return await db.select().from(sourceSystems);
  }

  async getSourceSystem(id: string): Promise<SourceSystem | undefined> {
    const results = await db.select().from(sourceSystems).where(eq(sourceSystems.id, id));
    return results[0];
  }

  async createSourceSystem(ss: InsertSourceSystem): Promise<SourceSystem> {
    const result = await db.insert(sourceSystems).values(ss).returning();
    return result[0];
  }

  async updateSourceSystemStatus(id: string, status: string): Promise<void> {
    await db.update(sourceSystems).set({ status, lastConnectedAt: new Date() }).where(eq(sourceSystems.id, id));
  }

  async updateSourceSystem(id: string, updates: Partial<InsertSourceSystem>): Promise<void> {
    await db.update(sourceSystems).set({ ...updates, updatedAt: new Date() }).where(eq(sourceSystems.id, id));
  }

  async updateMcpAdapter(id: string, updates: Partial<InsertMcpAdapter>): Promise<void> {
    await db.update(mcpAdapters).set(updates).where(eq(mcpAdapters.id, id));
  }

  async getMcpAdapters(sourceSystemId?: string): Promise<McpAdapter[]> {
    if (sourceSystemId) {
      return await db.select().from(mcpAdapters).where(eq(mcpAdapters.sourceSystemId, sourceSystemId));
    }
    return await db.select().from(mcpAdapters);
  }

  async createMcpAdapter(adapter: InsertMcpAdapter): Promise<McpAdapter> {
    const result = await db.insert(mcpAdapters).values(adapter).returning();
    return result[0];
  }

  async getFieldMappings(sourceSystemId?: string): Promise<FieldMapping[]> {
    if (sourceSystemId) {
      return await db.select().from(fieldMappings).where(eq(fieldMappings.sourceSystemId, sourceSystemId));
    }
    return await db.select().from(fieldMappings);
  }

  async createFieldMapping(mapping: InsertFieldMapping): Promise<FieldMapping> {
    const result = await db.insert(fieldMappings).values(mapping).returning();
    return result[0];
  }

  async getIngestionJobs(sourceSystemId?: string): Promise<IngestionJob[]> {
    if (sourceSystemId) {
      return await db.select().from(ingestionJobs).where(eq(ingestionJobs.sourceSystemId, sourceSystemId)).orderBy(desc(ingestionJobs.createdAt));
    }
    return await db.select().from(ingestionJobs).orderBy(desc(ingestionJobs.createdAt));
  }

  async createIngestionJob(job: InsertIngestionJob): Promise<IngestionJob> {
    const result = await db.insert(ingestionJobs).values(job).returning();
    return result[0];
  }

  async updateIngestionJobStatus(id: string, status: string, stats?: { processed?: number; created?: number; updated?: number; failed?: number }): Promise<void> {
    const updates: any = { status };
    if (status === 'running') updates.startedAt = new Date();
    if (status === 'completed' || status === 'failed') updates.completedAt = new Date();
    if (stats) {
      if (stats.processed !== undefined) updates.itemsProcessed = String(stats.processed);
      if (stats.created !== undefined) updates.itemsCreated = String(stats.created);
      if (stats.updated !== undefined) updates.itemsUpdated = String(stats.updated);
      if (stats.failed !== undefined) updates.itemsFailed = String(stats.failed);
    }
    await db.update(ingestionJobs).set(updates).where(eq(ingestionJobs.id, id));
  }

  async getMcpToolMappings(adapterId?: string): Promise<McpToolMapping[]> {
    if (adapterId) {
      return await db.select().from(mcpToolMappings).where(eq(mcpToolMappings.mcpAdapterId, adapterId));
    }
    return await db.select().from(mcpToolMappings);
  }

  async createMcpToolMapping(mapping: InsertMcpToolMapping): Promise<McpToolMapping> {
    const result = await db.insert(mcpToolMappings).values(mapping).returning();
    return result[0];
  }

  async getSafeHierarchy(portfolioId: string): Promise<{
    portfolio: Portfolio;
    valueStreams: (ValueStream & { arts: (Art & { teams: Team[]; programIncrements: ProgramIncrement[] })[] })[];
    epics: Epic[];
  } | undefined> {
    const portfolio = await this.getPortfolio(portfolioId);
    if (!portfolio) return undefined;

    const portfolioValueStreams = await this.getValueStreams(portfolioId);
    const portfolioEpics = await this.getEpics(portfolioId);

    const valueStreamsWithArts = await Promise.all(
      portfolioValueStreams.map(async (vs) => {
        const vsArts = await this.getArts(vs.id);
        const artsWithTeamsAndPIs = await Promise.all(
          vsArts.map(async (art) => ({
            ...art,
            teams: await this.getTeams(art.id),
            programIncrements: await this.getProgramIncrements(art.id)
          }))
        );
        return {
          ...vs,
          arts: artsWithTeamsAndPIs
        };
      })
    );

    return {
      portfolio,
      valueStreams: valueStreamsWithArts,
      epics: portfolioEpics
    };
  }

  // Division Methods
  async getDivisions(configId?: string): Promise<Division[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const rows = await db.select().from(divisions).where(eq(divisions.configId, cfgId));
    return rows.map(discloseRecordedProfits);
  }

  async getDivision(id: string): Promise<Division | undefined> {
    const result = await db.select().from(divisions).where(eq(divisions.id, id)).limit(1);
    return result[0] ? discloseRecordedProfits(result[0]) : undefined;
  }

  async createDivision(division: InsertDivision): Promise<Division> {
    const result = await db.insert(divisions).values(division).returning();
    return result[0];
  }

  async getDivisionKpis(divisionId: string): Promise<DivisionKpi[]> {
    const rows = await db.select().from(divisionKpis).where(eq(divisionKpis.divisionId, divisionId));
    return rows.map(discloseLegacyKpi);
  }

  async getDivisionKpisByConfig(configId: string): Promise<DivisionKpi[]> {
    const rows = await db.select().from(divisionKpis).where(eq(divisionKpis.configId, configId));
    return rows.map(discloseLegacyKpi);
  }

  async createDivisionKpi(kpi: InsertDivisionKpi): Promise<DivisionKpi> {
    const result = await db.insert(divisionKpis).values(kpi).returning();
    return result[0];
  }

  async updateDivisionKpi(id: string, configId: string, updates: Partial<DivisionKpi>): Promise<DivisionKpi | undefined> {
    const result = await db.update(divisionKpis).set(updates)
      .where(and(eq(divisionKpis.id, id), eq(divisionKpis.configId, configId))).returning();
    return result[0];
  }

  async getDivisionOkrs(divisionId: string): Promise<DivisionOkr[]> {
    return await db.select().from(divisionOkrs).where(eq(divisionOkrs.divisionId, divisionId));
  }

  async createDivisionOkr(okr: InsertDivisionOkr): Promise<DivisionOkr> {
    const result = await db.insert(divisionOkrs).values(okr).returning();
    return result[0];
  }

  async getDivisionRisks(divisionId: string): Promise<DivisionRisk[]> {
    return await db.select().from(divisionRisks).where(eq(divisionRisks.divisionId, divisionId));
  }

  async createDivisionRisk(risk: InsertDivisionRisk): Promise<DivisionRisk> {
    const result = await db.insert(divisionRisks).values(risk).returning();
    return result[0];
  }

  async getFullDivision(divisionId: string): Promise<{
    division: Division;
    kpis: DivisionKpi[];
    okrs: DivisionOkr[];
    risks: DivisionRisk[];
  } | undefined> {
    const division = await this.getDivision(divisionId);
    if (!division) return undefined;
    
    const [kpis, okrs, risks] = await Promise.all([
      this.getDivisionKpis(divisionId),
      this.getDivisionOkrs(divisionId),
      this.getDivisionRisks(divisionId)
    ]);
    
    return { division, kpis, okrs, risks };
  }

  async seedDivisions(): Promise<void> {
    const appliedCfg = await db.select({ id: whiteLabelConfigs.id }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.status, "applied")).limit(1);
    if (appliedCfg.length > 0) return;
    const existing = await db.select().from(divisions).limit(1);
    if (existing.length > 0) return;

    const divisionData: InsertDivision[] = [
      {
        id: "motor-insurance",
        name: "Motor Insurance",
        ceo: "Enrico San Pietro",
        profit2023: 3165,
        profit2024: 3301,
        changePercent: 4.3,
        description: `Italy's largest motor insurer with 10M+ policies and ~84% MTPL retention. MTPL ${cs}2,438m + Motor Other Damage ${cs}863m. CoR 94.2% (9M25). Source: Enterprise 9M25 Results.`,
        color: "#1E40AF"
      },
      {
        id: "non-motor-insurance",
        name: "Non-Motor Insurance",
        ceo: "Matteo Laterza",
        profit2023: 2504,
        profit2024: 2560,
        changePercent: 4.8,
        description: `Property, liability, and specialty lines excl. Health. Fire/Property ${cs}1,018m, General TPL ${cs}518m, Accident ${cs}485m, Other ${cs}538m. CoR 94.6% (9M25). Source: Enterprise 9M25 Results.`,
        color: "#059669"
      },
      {
        id: "health-insurance",
        name: "Health Insurance",
        ceo: "Roberto Giay",
        profit2023: 819,
        profit2024: 923,
        changePercent: 12.7,
        description: `Integrated health ecosystem: Health Platform ${cs}844m + Enterprise Ass. Health ${cs}30m + Arca Health ${cs}48m. CoR 87.7% (9M25). ~11m Health customers. Source: Enterprise 9M25 Results.`,
        color: "#DC2626"
      },
      {
        id: "agency-network",
        name: "Agency Network",
        ceo: "Giacomo Campora",
        profit2023: 1078,
        profit2024: 1249,
        changePercent: 15.9,
        description: `2,400+ exclusive agencies distributing ${cs}1,249m Life premiums (+15.9% YoY). 1,800 Insurance Family Specialists. Source: Enterprise 9M25 Results.`,
        color: "#EA580C"
      },
      {
        id: "bancassurance",
        name: "Distribution",
        ceo: "Isabella Fumagalli",
        profit2023: 2361,
        profit2024: 2564,
        changePercent: 8.5,
        description: `Distribution channel ${cs}2,564m Life premiums (+8.5% YoY) via Partner Bank. Arca Assicurazioni ${cs}257m Non-Life (+11.6%). Source: Enterprise 9M25 Results.`,
        color: "#0891B2"
      }
    ];

    for (const div of divisionData) {
      await db.insert(divisions).values(div);
    }

    // Seed KPIs for Motor Insurance
    const motorKpis: InsertDivisionKpi[] = [
      { divisionId: "motor-insurance", name: "Combined Ratio", value2023: "102.6%", value2024: "94.2%", target2025: "~95% (2027)", unit: "%", trend: "up", status: "on-track" },
      { divisionId: "motor-insurance", name: "Motor Premiums (9M25)", value2023: `${cs}3,165m`, value2024: `${cs}3,301m`, target2025: `${cs}4,900m (2027)`, unit: `${cs}m`, trend: "up", status: "on-track" },
      { divisionId: "motor-insurance", name: "Loss Ratio (Motor)", value2023: "80.4%", value2024: "71.0%", target2025: "<70%", unit: "%", trend: "up", status: "on-track" },
      { divisionId: "motor-insurance", name: "MTPL Retention", value2023: "~83%", value2024: "~84%", target2025: ">85%", unit: "%", trend: "up", status: "on-track" }
    ];

    for (const kpi of motorKpis) {
      await db.insert(divisionKpis).values(kpi);
    }

    // Seed KPIs for Non-Motor Insurance
    const nonMotorKpis: InsertDivisionKpi[] = [
      { divisionId: "non-motor-insurance", name: "Combined Ratio (excl. Health)", value2023: "86.1%", value2024: "94.6%", target2025: "~90% (2027)", unit: "%", trend: "down", status: "at-risk" },
      { divisionId: "non-motor-insurance", name: "Non-Motor Premiums (excl. Health)", value2023: `${cs}2,504m`, value2024: `${cs}2,560m`, target2025: `${cs}4,200m (2027)`, unit: `${cs}m`, trend: "up", status: "on-track" },
      { divisionId: "non-motor-insurance", name: "Fire/Property Premiums", value2023: `${cs}1,001m`, value2024: `${cs}1,018m`, target2025: "+1.7% YoY", unit: `${cs}m`, trend: "up", status: "on-track" },
      { divisionId: "non-motor-insurance", name: "Non-Motor Retention", value2023: "~87%", value2024: "~88%", target2025: ">88%", unit: "%", trend: "up", status: "on-track" }
    ];

    for (const kpi of nonMotorKpis) {
      await db.insert(divisionKpis).values(kpi);
    }

    // Seed OKRs
    const divOkrs: InsertDivisionOkr[] = [
      { 
        divisionId: "motor-insurance", 
        objective: "Accelerate claims processing through digital automation",
        keyResults: JSON.stringify([
          { result: "Reduce average claims cycle time", progress: 10, target: 8, unit: "days" },
          { result: "Increase digital claims filing rate", progress: 72, target: 90, unit: "%" },
          { result: "Automate fraud detection coverage", progress: 75, target: 95, unit: "%" }
        ]),
        owner: "Matteo Laterza",
        dueDate: "Q4 2025"
      },
      { 
        divisionId: "non-motor-insurance", 
        objective: "Expand digital underwriting and product innovation",
        keyResults: JSON.stringify([
          { result: "Launch new digital insurance products", progress: 4, target: 8, unit: "products" },
          { result: "Increase online policy sales", progress: 35, target: 50, unit: "%" },
          { result: "Reduce underwriting cycle time", progress: 5, target: 3, unit: "days" }
        ]),
        owner: "Enrico Zoboli",
        dueDate: "2026"
      }
    ];

    for (const okr of divOkrs) {
      await db.insert(divisionOkrs).values(okr);
    }

    // Seed Risks
    const divRisks: InsertDivisionRisk[] = [
      { divisionId: "motor-insurance", type: "Catastrophe", level: "high", description: "Exposure to natural catastrophe events affecting motor claims volume", mitigation: "Reinsurance programs and geographic risk diversification" },
      { divisionId: "motor-insurance", type: "Regulatory", level: "medium", description: "Regulatory changes and solvency compliance requirements", mitigation: "Proactive regulatory engagement and compliance monitoring" },
      { divisionId: "non-motor-insurance", type: "Underwriting", level: "medium", description: "Pricing adequacy and loss ratio volatility in property lines", mitigation: "Advanced actuarial models and dynamic pricing" },
      { divisionId: "non-motor-insurance", type: "Competition", level: "medium", description: "Increasing competition from digital insurers and InsurTech startups", mitigation: "Digital transformation and customer experience innovation" }
    ];

    for (const risk of divRisks) {
      await db.insert(divisionRisks).values(risk);
    }

    console.log("[Seed] Seeded 5 divisions with KPIs, OKRs, and risks");
  }

  // ============================================================================
  // Company Overview Methods
  // ============================================================================
  
  async getCompanyOverview(configId?: string): Promise<CompanyOverview | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const result = await db.select().from(companyOverview).where(eq(companyOverview.configId, cfgId)).limit(1);
    return result[0];
  }

  async createCompanyOverview(overview: InsertCompanyOverview): Promise<CompanyOverview> {
    const result = await db.insert(companyOverview).values(overview).returning();
    return result[0];
  }

  // ============================================================================
  // Climate Metrics Methods
  // ============================================================================
  
  async getClimateMetrics(category?: string, configId?: string): Promise<ClimateMetric[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (category) {
      const rows = await db.select().from(climateMetrics).where(and(eq(climateMetrics.category, category), eq(climateMetrics.configId, cfgId)));
      return rows.map(discloseRecordedClimate);
    }
    const rows = await db.select().from(climateMetrics).where(eq(climateMetrics.configId, cfgId));
    return rows.map(discloseRecordedClimate);
  }

  async createClimateMetric(metric: InsertClimateMetric): Promise<ClimateMetric> {
    const result = await db.insert(climateMetrics).values(metric).returning();
    return result[0];
  }

  // ============================================================================
  // Enterprise Risk Methods
  // ============================================================================
  
  async getEnterpriseRiskCategories(configId?: string): Promise<EnterpriseRiskCategory[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(enterpriseRiskCategories).where(eq(enterpriseRiskCategories.configId, cfgId));
  }

  async createEnterpriseRiskCategory(category: InsertEnterpriseRiskCategory): Promise<EnterpriseRiskCategory> {
    const result = await db.insert(enterpriseRiskCategories).values(category).returning();
    return result[0];
  }

  async getEnterpriseRisks(categoryId?: string, configId?: string): Promise<EnterpriseRisk[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (categoryId) {
      return await db.select().from(enterpriseRisks).where(and(eq(enterpriseRisks.categoryId, categoryId), eq(enterpriseRisks.configId, cfgId)));
    }
    return await db.select().from(enterpriseRisks).where(eq(enterpriseRisks.configId, cfgId));
  }

  async createEnterpriseRisk(risk: InsertEnterpriseRisk): Promise<EnterpriseRisk> {
    const result = await db.insert(enterpriseRisks).values(risk).returning();
    return result[0];
  }

  async getFullEnterpriseRiskProfile(configId?: string): Promise<{
    categories: (EnterpriseRiskCategory & { risks: EnterpriseRisk[] })[];
  }> {
    const allCategories = await this.getEnterpriseRiskCategories(configId);
    const allRisks = await this.getEnterpriseRisks(undefined, configId);
    
    const categoriesWithRisks = allCategories.map(cat => ({
      ...cat,
      risks: allRisks.filter(r => r.categoryId === cat.id)
    }));
    
    return { categories: categoriesWithRisks };
  }

  // ============================================================================
  // Seed Company Data (Overview, Climate, Risks)
  // ============================================================================
  
  async seedCompanyData(): Promise<void> {
    const appliedCfg = await db.select({ id: whiteLabelConfigs.id }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.status, "applied")).limit(1);
    if (appliedCfg.length > 0) return;
    const existing = await db.select().from(companyOverview).where(eq(companyOverview.configId, "default")).limit(1);
    if (existing.length > 0) {
      console.log("[Seed] Company data already exists, skipping...");
      return;
    }

    // Seed company overview
    await db.insert(companyOverview).values({
      companyName: "Insurance Group",
      yearsOfHistory: 100,
      employees: 16800,
      adjustedOperatingProfitValue: 24753,
      adjustedOperatingProfitUnit: `${cs}m`,
      adjustedOperatingProfitYear: 2024,
      assetsUnderManagementValue: 80,
      assetsUnderManagementUnit: `${cs}bn`,
      proprietaryAssetsValue: 16,
      proprietaryAssetsUnit: `${cs}bn`,
      fortune200: true,
      ceo: "Carlo Cimbri",
      cfo: "Matteo Laterza",
      cro: "Enrico Zoboli",
      climateDirector: "Marisa Parmigiani",
      source: "Enterprise Consolidated Interim Financial Report H1 2025",
      sustainalyticsPercentile: 85,
      sustainalyticsRating: "Low Risk",
      msciRating: "A"
    });

    // Seed climate metrics
    const climateData: InsertClimateMetric[] = [
      // Headline metrics
      { category: "headline", metricName: "Operational Footprint Reduction", value: 42, unit: "%", description: "CO2 emissions reduction since 2019", baseYear: 2019 },
      { category: "headline", metricName: "ESG Investment Portfolio", value: 8.5, unit: `${cs}bn`, description: "Sustainable investment portfolio value" },
      { category: "headline", metricName: "Green Insurance Products", value: 15, unit: "products", description: "Sustainability-linked insurance offerings" },
      { category: "headline", metricName: "Net Zero Target Year", value: 2040, unit: "year", description: "Target year for net zero operations" },
      // Operational metrics
      { category: "operational", metricName: "Total Carbon Footprint", value: 85000, unit: "tCO2e", description: "Total operational carbon footprint 2024" },
      { category: "operational", metricName: "Scope 1&2 Reduction", value: 18, unit: "%", description: "Operational emissions reduction vs 2023" },
      { category: "operational", metricName: "Digital Policies", value: 5900000, unit: "policies", description: "Paperless digital policies issued" },
      { category: "operational", metricName: "Green Claims Processed", value: 320000, unit: "claims", description: "Claims with sustainable repair options" },
      { category: "operational", metricName: "Remote Assessments", value: 78, unit: "%", description: "Claims assessed remotely via digital tools" },
      // Targets
      { category: "targets", metricName: "Carbon Intensity Reduction", value: 42, targetValue: 55, unit: "%", targetYear: 2025, baseYear: 2019, progress: 76 },
      { category: "targets", metricName: "ESG Portfolio Growth", value: 8.5, targetValue: 12, unit: `${cs}bn`, targetYear: 2030, progress: 71 },
      // Sustainable products
      { category: "cleanEnergy", metricName: "Green Motor Policies", value: 850000, unit: "policies", description: "EV and hybrid vehicle insurance policies" },
      { category: "cleanEnergy", metricName: "Sustainable Property Insurance", value: 420000, unit: "policies", description: "Green building and energy-efficient home policies" },
      { category: "cleanEnergy", metricName: "Climate Risk Assessments", value: 25, unit: "assessments", description: "Regional climate risk assessment studies" },
      // Social
      { category: "nature", metricName: "Community Investments", value: 45, unit: `${cs}m`, description: "Community development and social initiatives" },
      { category: "nature", metricName: "Road Safety Programs", value: 18, unit: "programs", description: "Road safety and accident prevention initiatives" }
    ];

    for (const metric of climateData) {
      await db.insert(climateMetrics).values(metric);
    }

    // Seed enterprise risk categories
    const riskCategories: InsertEnterpriseRiskCategory[] = [
      { id: "operational", name: "Operational Risk", subtitle: "Infrastructure and execution", icon: "Shield", color: "#C50B30" },
      { id: "regulatory", name: "Regulatory Risk", subtitle: "Policy and compliance", icon: "TrendingUp", color: "#007FAA" },
      { id: "market", name: "Market Risk", subtitle: "Economic and competitive", icon: "BarChart2", color: "#8B5CF6" },
      { id: "credit", name: "Credit Risk", subtitle: "Counterparty exposure", icon: "CreditCard", color: "#F59E0B" },
      { id: "strategic", name: "Strategic Risk", subtitle: "Business model", icon: "Target", color: "#10B981" }
    ];

    for (const cat of riskCategories) {
      await db.insert(enterpriseRiskCategories).values(cat);
    }

    // Seed enterprise risks
    const riskItems: InsertEnterpriseRisk[] = [
      // Operational risks
      { categoryId: "operational", name: "Natural catastrophe exposure", description: `Italian territory exposed to earthquakes, floods, and extreme weather events. Catastrophe claims can exceed ${cs}1B per major event.`, severity: "high", trend: "worsening" },
      { categoryId: "operational", name: "Claims processing transformation", description: "Digital claims platform migration across 5 business segments faces execution risks including integration delays and data migration challenges.", severity: "high", trend: "stable" },
      { categoryId: "operational", name: "IT infrastructure reliability", description: "Critical dependence on core policy administration, claims, and underwriting systems. System outages directly impact customer service and agent operations.", severity: "high", trend: "improving" },
      { categoryId: "operational", name: "Fraud management", description: "Insurance fraud detection and prevention requires continuous investment in AI/ML capabilities and investigation teams.", severity: "medium", trend: "stable" },
      // Regulatory risks
      { categoryId: "regulatory", name: "Regulatory regulatory compliance", description: "Solvency II capital requirements and Regulatory supervisory expectations. Regular reporting obligations and stress testing requirements impact operations.", severity: "high", trend: "stable" },
      { categoryId: "regulatory", name: "EU insurance regulation changes", description: "EIOPA guidelines, IDD implementation, and evolving EU regulatory framework significantly impact product design and distribution.", severity: "high", trend: "worsening" },
      { categoryId: "regulatory", name: "Data privacy compliance", description: "GDPR requirements for policyholder data, consent management, and cross-border data transfers. Regular audits by Garante della Privacy.", severity: "medium", trend: "stable" },
      // Market risks  
      { categoryId: "market", name: "Investment portfolio volatility", description: "Insurance investment portfolio exposed to interest rate and credit spread fluctuations. Impact on Solvency II capital ratio.", severity: "high", trend: "stable" },
      { categoryId: "market", name: "Pricing competition", description: "Intense price competition in motor insurance market. InsurTech and comparison site disruption affecting customer acquisition costs.", severity: "medium", trend: "worsening" },
      { categoryId: "market", name: "Loss ratio deterioration", description: "Rising repair costs, medical inflation, and changing claims patterns impacting underwriting profitability.", severity: "high", trend: "improving" },
      // Credit risks
      { categoryId: "credit", name: "Reinsurance counterparty risk", description: "Reinsurance counterparty creditworthiness. Concentration risk in reinsurance panel and treaty renewal pricing.", severity: "medium", trend: "stable" },
      // Strategic risks
      { categoryId: "strategic", name: "InsurTech disruption", description: "Emerging InsurTech competitors and embedded insurance models may disrupt traditional distribution and underwriting models.", severity: "medium", trend: "stable" },
      { categoryId: "strategic", name: "Talent and succession", description: "Competition for actuarial, data science, and digital talent in evolving insurance sector. Leadership succession planning.", severity: "medium", trend: "stable" }
    ];

    for (const risk of riskItems) {
      await db.insert(enterpriseRisks).values(risk);
    }

    console.log("[Seed] Seeded company overview, climate metrics, and enterprise risks");
  }

  // Sync Job Methods
  async getSyncJobs(mcpAdapterId?: string): Promise<SyncJob[]> {
    if (mcpAdapterId) {
      return await db.select().from(syncJobs).where(eq(syncJobs.mcpAdapterId, mcpAdapterId)).orderBy(desc(syncJobs.createdAt));
    }
    return await db.select().from(syncJobs).orderBy(desc(syncJobs.createdAt));
  }

  async getSyncJob(id: string): Promise<SyncJob | undefined> {
    const result = await db.select().from(syncJobs).where(eq(syncJobs.id, id)).limit(1);
    return result[0];
  }

  async createSyncJob(job: InsertSyncJob): Promise<SyncJob> {
    const result = await db.insert(syncJobs).values(job).returning();
    return result[0];
  }

  async updateSyncJob(id: string, updates: Partial<SyncJob>): Promise<SyncJob | undefined> {
    const result = await db.update(syncJobs).set({ ...updates, updatedAt: new Date() }).where(eq(syncJobs.id, id)).returning();
    return result[0];
  }

  async deleteSyncJob(id: string): Promise<void> {
    await db.delete(syncJobs).where(eq(syncJobs.id, id));
  }

  async getEnabledSyncJobs(): Promise<SyncJob[]> {
    return await db.select().from(syncJobs).where(eq(syncJobs.isEnabled, "true"));
  }

  async updateSyncJobLastRun(id: string, status: string, error?: string): Promise<void> {
    await db.update(syncJobs).set({
      lastRunAt: new Date(),
      lastRunStatus: status,
      lastRunError: error || null,
      updatedAt: new Date()
    }).where(eq(syncJobs.id, id));
  }

  // Sync Job Run Methods
  async getSyncJobRuns(syncJobId?: string, limit?: number): Promise<SyncJobRun[]> {
    const query = syncJobId 
      ? db.select().from(syncJobRuns).where(eq(syncJobRuns.syncJobId, syncJobId)).orderBy(desc(syncJobRuns.createdAt))
      : db.select().from(syncJobRuns).orderBy(desc(syncJobRuns.createdAt));
    
    if (limit) {
      return await query.limit(limit);
    }
    return await query;
  }

  async getSyncJobRun(id: string): Promise<SyncJobRun | undefined> {
    const result = await db.select().from(syncJobRuns).where(eq(syncJobRuns.id, id)).limit(1);
    return result[0];
  }

  async createSyncJobRun(run: InsertSyncJobRun): Promise<SyncJobRun> {
    const result = await db.insert(syncJobRuns).values(run).returning();
    return result[0];
  }

  async updateSyncJobRun(id: string, updates: Partial<SyncJobRun>): Promise<SyncJobRun | undefined> {
    const result = await db.update(syncJobRuns).set(updates).where(eq(syncJobRuns.id, id)).returning();
    return result[0];
  }

  // Webhook Endpoint Methods
  async getWebhookEndpoints(sourceSystemId?: string): Promise<WebhookEndpoint[]> {
    if (sourceSystemId) {
      return await db.select().from(webhookEndpoints).where(eq(webhookEndpoints.sourceSystemId, sourceSystemId)).orderBy(desc(webhookEndpoints.createdAt));
    }
    return await db.select().from(webhookEndpoints).orderBy(desc(webhookEndpoints.createdAt));
  }

  async getWebhookEndpoint(id: string): Promise<WebhookEndpoint | undefined> {
    const result = await db.select().from(webhookEndpoints).where(eq(webhookEndpoints.id, id)).limit(1);
    return result[0];
  }

  async getWebhookEndpointByPath(path: string): Promise<WebhookEndpoint | undefined> {
    const result = await db.select().from(webhookEndpoints).where(eq(webhookEndpoints.endpointPath, path)).limit(1);
    return result[0];
  }

  async createWebhookEndpoint(endpoint: InsertWebhookEndpoint): Promise<WebhookEndpoint> {
    const result = await db.insert(webhookEndpoints).values(endpoint).returning();
    return result[0];
  }

  async updateWebhookEndpoint(id: string, updates: Partial<WebhookEndpoint>): Promise<WebhookEndpoint | undefined> {
    const result = await db.update(webhookEndpoints).set({ ...updates, updatedAt: new Date() }).where(eq(webhookEndpoints.id, id)).returning();
    return result[0];
  }

  async deleteWebhookEndpoint(id: string): Promise<void> {
    await db.delete(webhookEndpoints).where(eq(webhookEndpoints.id, id));
  }

  async incrementWebhookStats(id: string, processed: boolean): Promise<void> {
    const endpoint = await this.getWebhookEndpoint(id);
    if (endpoint) {
      await db.update(webhookEndpoints).set({
        totalReceived: (endpoint.totalReceived || 0) + 1,
        totalProcessed: processed ? (endpoint.totalProcessed || 0) + 1 : endpoint.totalProcessed,
        totalFailed: !processed ? (endpoint.totalFailed || 0) + 1 : endpoint.totalFailed,
        lastReceivedAt: new Date(),
        updatedAt: new Date()
      }).where(eq(webhookEndpoints.id, id));
    }
  }

  // Webhook Event Methods
  async getWebhookEvents(webhookEndpointId?: string, limit?: number): Promise<WebhookEvent[]> {
    const query = webhookEndpointId
      ? db.select().from(webhookEvents).where(eq(webhookEvents.webhookEndpointId, webhookEndpointId)).orderBy(desc(webhookEvents.receivedAt))
      : db.select().from(webhookEvents).orderBy(desc(webhookEvents.receivedAt));
    
    if (limit) {
      return await query.limit(limit);
    }
    return await query;
  }

  async createWebhookEvent(event: InsertWebhookEvent): Promise<WebhookEvent> {
    const result = await db.insert(webhookEvents).values(event).returning();
    return result[0];
  }

  async updateWebhookEventStatus(id: string, status: string, error?: string, syncJobRunId?: string): Promise<void> {
    await db.update(webhookEvents).set({
      status,
      processingError: error || null,
      syncJobRunId: syncJobRunId || null,
      processedAt: status === 'processed' || status === 'ignored' || status === 'failed' ? new Date() : null
    }).where(eq(webhookEvents.id, id));
  }

  // Ingestion Session Methods
  async getIngestionSessions(status?: string): Promise<IngestionSession[]> {
    if (status) {
      return await db.select().from(ingestionSessions).where(eq(ingestionSessions.status, status)).orderBy(desc(ingestionSessions.createdAt));
    }
    return await db.select().from(ingestionSessions).orderBy(desc(ingestionSessions.createdAt));
  }

  async getIngestionSession(id: string): Promise<IngestionSession | undefined> {
    const result = await db.select().from(ingestionSessions).where(eq(ingestionSessions.id, id)).limit(1);
    return result[0];
  }

  async createIngestionSession(session: InsertIngestionSession): Promise<IngestionSession> {
    const result = await db.insert(ingestionSessions).values(session).returning();
    return result[0];
  }

  async updateIngestionSession(id: string, updates: Partial<IngestionSession>): Promise<IngestionSession | undefined> {
    const result = await db.update(ingestionSessions).set({ ...updates, updatedAt: new Date() }).where(eq(ingestionSessions.id, id)).returning();
    return result[0];
  }

  async deleteIngestionSession(id: string): Promise<void> {
    await db.delete(clarifyingQuestions).where(eq(clarifyingQuestions.ingestionSessionId, id));
    await db.delete(qaReviews).where(eq(qaReviews.ingestionSessionId, id));
    await db.delete(ingestionSessions).where(eq(ingestionSessions.id, id));
  }

  // QA Review Methods
  async getQaReviews(ingestionSessionId?: string): Promise<QaReview[]> {
    if (ingestionSessionId) {
      return await db.select().from(qaReviews).where(eq(qaReviews.ingestionSessionId, ingestionSessionId)).orderBy(desc(qaReviews.createdAt));
    }
    return await db.select().from(qaReviews).orderBy(desc(qaReviews.createdAt));
  }

  async getQaReview(id: string): Promise<QaReview | undefined> {
    const result = await db.select().from(qaReviews).where(eq(qaReviews.id, id)).limit(1);
    return result[0];
  }

  async createQaReview(review: InsertQaReview): Promise<QaReview> {
    const result = await db.insert(qaReviews).values(review).returning();
    return result[0];
  }

  async updateQaReview(id: string, updates: Partial<QaReview>): Promise<QaReview | undefined> {
    const result = await db.update(qaReviews).set({ ...updates, reviewedAt: new Date() }).where(eq(qaReviews.id, id)).returning();
    return result[0];
  }

  // Clarifying Question Methods
  async getClarifyingQuestions(ingestionSessionId?: string, status?: string): Promise<ClarifyingQuestion[]> {
    if (ingestionSessionId && status) {
      return await db.select().from(clarifyingQuestions)
        .where(and(eq(clarifyingQuestions.ingestionSessionId, ingestionSessionId), eq(clarifyingQuestions.status, status)))
        .orderBy(desc(clarifyingQuestions.createdAt));
    }
    if (ingestionSessionId) {
      return await db.select().from(clarifyingQuestions)
        .where(eq(clarifyingQuestions.ingestionSessionId, ingestionSessionId))
        .orderBy(desc(clarifyingQuestions.createdAt));
    }
    if (status) {
      return await db.select().from(clarifyingQuestions)
        .where(eq(clarifyingQuestions.status, status))
        .orderBy(desc(clarifyingQuestions.createdAt));
    }
    return await db.select().from(clarifyingQuestions).orderBy(desc(clarifyingQuestions.createdAt));
  }

  async getClarifyingQuestion(id: string): Promise<ClarifyingQuestion | undefined> {
    const result = await db.select().from(clarifyingQuestions).where(eq(clarifyingQuestions.id, id)).limit(1);
    return result[0];
  }

  async createClarifyingQuestion(question: InsertClarifyingQuestion): Promise<ClarifyingQuestion> {
    const result = await db.insert(clarifyingQuestions).values(question).returning();
    return result[0];
  }

  async answerClarifyingQuestion(id: string, answer: string, answeredBy: string): Promise<ClarifyingQuestion | undefined> {
    const result = await db.update(clarifyingQuestions).set({
      answer,
      answeredBy,
      answeredAt: new Date(),
      status: 'answered'
    }).where(eq(clarifyingQuestions.id, id)).returning();
    return result[0];
  }

  async getVroMetrics(category?: string, configId?: string): Promise<VroMetric[]> {
    const cfgId = configId ?? await getActiveConfigId();
    // Unassigned demo metrics belong only to the default demo, never to a
    // named company. A shared fallback makes unrelated figures look tenant-owned.
    const configFilter = cfgId === "default"
      ? or(eq(vroMetrics.configId, cfgId), sql`${vroMetrics.configId} IS NULL`)
      : eq(vroMetrics.configId, cfgId);
    if (category) {
      return await db.select().from(vroMetrics)
        .where(and(eq(vroMetrics.category, category), eq(vroMetrics.isActive, true), configFilter))
        .orderBy(vroMetrics.sortOrder);
    }
    return await db.select().from(vroMetrics)
      .where(and(eq(vroMetrics.isActive, true), configFilter))
      .orderBy(vroMetrics.sortOrder);
  }

  async getVroMetric(id: string): Promise<VroMetric | undefined> {
    const result = await db.select().from(vroMetrics).where(eq(vroMetrics.id, id)).limit(1);
    return result[0];
  }

  async createVroMetric(metric: InsertVroMetric): Promise<VroMetric> {
    const result = await db.insert(vroMetrics).values(metric).returning();
    return result[0];
  }

  async updateVroMetric(id: string, configId: string, updates: Partial<VroMetric>): Promise<VroMetric | undefined> {
    const result = await db.update(vroMetrics).set({ ...updates, updatedAt: new Date() })
      .where(and(eq(vroMetrics.id, id), eq(vroMetrics.configId, configId))).returning();
    return result[0];
  }

  // Benchmarks Methods
  async getBenchmarks(category?: string, configId?: string): Promise<Benchmark[]> {
    const cfgId = configId ?? await getActiveConfigId();
    if (category) {
      return await db.select().from(benchmarks)
        .where(and(eq(benchmarks.category, category), eq(benchmarks.isActive, true), eq(benchmarks.configId, cfgId)));
    }
    return await db.select().from(benchmarks).where(and(eq(benchmarks.isActive, true), eq(benchmarks.configId, cfgId)));
  }

  async getBenchmark(id: string): Promise<Benchmark | undefined> {
    const result = await db.select().from(benchmarks).where(eq(benchmarks.id, id)).limit(1);
    return result[0];
  }

  async createBenchmark(benchmark: InsertBenchmark): Promise<Benchmark> {
    const result = await db.insert(benchmarks).values(benchmark).returning();
    return result[0];
  }

  // App Config Methods
  async getAppConfig(key: string): Promise<AppConfig | undefined> {
    const result = await db.select().from(appConfig).where(eq(appConfig.configKey, key)).limit(1);
    return result[0];
  }

  async getAllAppConfig(category?: string): Promise<AppConfig[]> {
    if (category) {
      return await db.select().from(appConfig).where(eq(appConfig.category, category));
    }
    return await db.select().from(appConfig);
  }

  async setAppConfig(key: string, value: string, description?: string, category?: string): Promise<AppConfig> {
    const result = await db.insert(appConfig).values({
      configKey: key,
      configValue: value,
      description,
      category: category || 'general'
    }).onConflictDoUpdate({
      target: appConfig.configKey,
      set: { configValue: value, updatedAt: new Date() }
    }).returning();
    return result[0];
  }

  // Seed VRO Metrics
  async seedVroMetrics(): Promise<void> {
    const existingMetrics = await db.select().from(vroMetrics).limit(1);
    if (existingMetrics.length > 0) {
      console.log("[Seed] VRO metrics already exist, skipping...");
      return;
    }

    const defaultMetrics: InsertVroMetric[] = [
      { metricKey: 'current-roi', label: 'Current ROI', value: '64', unit: '%', color: 'text-[#D50032]', source: 'VRO Financial Analysis', category: 'vro', sortOrder: 1 },
      { metricKey: 'net-present-value', label: 'Net Present Value', value: `${cs}36.25`, unit: 'M', color: 'text-[#0072CE]', source: '5-year projection', category: 'vro', sortOrder: 2 },
      { metricKey: 'timeline-progress', label: 'Timeline Progress', value: '69', unit: '%', color: 'text-[#00A651]', source: 'Value Stream Mapping', category: 'vro', sortOrder: 3 },
      { metricKey: 'budget-utilization', label: 'Budget Utilization', value: '94', unit: '%', color: 'text-[#FFD700]', source: 'FinOps Tracking', category: 'vro', sortOrder: 4 },
    ];

    for (const metric of defaultMetrics) {
      await this.createVroMetric(metric);
    }
    console.log("[Seed] VRO metrics seeded successfully");
  }

  // Seed Demo Mode Config
  async seedAppConfig(): Promise<void> {
    const existingConfig = await this.getAppConfig('demo_mode');
    if (!existingConfig) {
      await this.setAppConfig('demo_mode', 'true', 'Enable demo simulation mode', 'system');
      console.log("[Seed] App config seeded with demo_mode=true");
    }
  }

  // Dashboard Widget Methods
  async getDashboardWidgets(category?: string, visibleOnly: boolean = true): Promise<DashboardWidget[]> {
    const cfgId = await getActiveConfigId();
    const cfgFilter = eq(dashboardWidgets.configId, cfgId);
    if (category && visibleOnly) {
      return await db.select().from(dashboardWidgets)
        .where(and(eq(dashboardWidgets.category, category), eq(dashboardWidgets.isVisible, true), cfgFilter))
        .orderBy(dashboardWidgets.sortOrder);
    }
    if (category) {
      return await db.select().from(dashboardWidgets)
        .where(and(eq(dashboardWidgets.category, category), cfgFilter))
        .orderBy(dashboardWidgets.sortOrder);
    }
    if (visibleOnly) {
      return await db.select().from(dashboardWidgets)
        .where(and(eq(dashboardWidgets.isVisible, true), cfgFilter))
        .orderBy(dashboardWidgets.sortOrder);
    }
    return await db.select().from(dashboardWidgets).where(cfgFilter).orderBy(dashboardWidgets.sortOrder);
  }

  async getDashboardWidget(id: string): Promise<DashboardWidget | undefined> {
    const result = await db.select().from(dashboardWidgets).where(eq(dashboardWidgets.id, id)).limit(1);
    return result[0];
  }

  async createDashboardWidget(widget: InsertDashboardWidget): Promise<DashboardWidget> {
    const cfgId = await getActiveConfigId();
    const result = await db.insert(dashboardWidgets).values({ ...widget, configId: cfgId }).returning();
    return result[0];
  }

  async updateDashboardWidget(id: string, updates: Partial<DashboardWidget>): Promise<DashboardWidget | undefined> {
    const result = await db.update(dashboardWidgets).set({ ...updates, updatedAt: new Date() }).where(eq(dashboardWidgets.id, id)).returning();
    return result[0];
  }

  async deleteDashboardWidget(id: string): Promise<void> {
    await db.delete(dashboardWidgets).where(eq(dashboardWidgets.id, id));
  }

  async reorderDashboardWidgets(widgetOrders: { id: string; sortOrder: number }[]): Promise<void> {
    for (const { id, sortOrder } of widgetOrders) {
      await db.update(dashboardWidgets).set({ sortOrder, updatedAt: new Date() }).where(eq(dashboardWidgets.id, id));
    }
  }

  // Seed Dashboard Widgets
  async seedDashboardWidgets(): Promise<void> {
    const existingWidgets = await db.select().from(dashboardWidgets).limit(1);
    if (existingWidgets.length > 0) {
      console.log("[Seed] Dashboard widgets already exist, skipping...");
      return;
    }

    const defaultWidgets: InsertDashboardWidget[] = [
      { widgetKey: 'portfolio-health', widgetType: 'metric', title: 'Portfolio Health', description: 'Overall portfolio health score', dataSource: '/api/portfolio/metrics', category: 'vro', size: 'medium', sortOrder: 1 },
      { widgetKey: 'budget-utilization', widgetType: 'metric', title: 'Budget Utilization', description: 'Budget spent vs allocated', dataSource: '/api/portfolio/metrics', category: 'financial', size: 'medium', sortOrder: 2 },
      { widgetKey: 'project-status', widgetType: 'chart', title: 'Project Status', description: 'Projects by status breakdown', dataSource: '/api/portfolio/metrics', category: 'pmo', size: 'large', sortOrder: 3 },
      { widgetKey: 'total-roi', widgetType: 'metric', title: 'Total ROI Value', description: 'Combined ROI across all projects', dataSource: '/api/portfolio/metrics', category: 'financial', size: 'medium', sortOrder: 4 },
      { widgetKey: 'active-alerts', widgetType: 'list', title: 'Active Alerts', description: 'Current active system alerts', dataSource: '/api/alerts/active', category: 'general', size: 'large', sortOrder: 5 },
      { widgetKey: 'avg-predictability', widgetType: 'metric', title: 'Avg Predictability', description: 'Average SAFe predictability score', dataSource: '/api/portfolio/metrics', category: 'performance', size: 'small', sortOrder: 6 },
    ];

    for (const widget of defaultWidgets) {
      await this.createDashboardWidget(widget);
    }
    console.log("[Seed] Dashboard widgets seeded successfully");
  }

  // ============================================================================
  // NOTIFICATIONS
  // ============================================================================

  async getNotifications(userId?: string, includeRead = false): Promise<Notification[]> {
    const cfgId = await getActiveConfigId();
    const cfgScope = eq(notifications.configId, cfgId);
    if (userId) {
      if (includeRead) {
        return await db.select().from(notifications)
          .where(and(eq(notifications.userId, userId), eq(notifications.isDismissed, false), cfgScope))
          .orderBy(desc(notifications.createdAt));
      }
      return await db.select().from(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false), eq(notifications.isDismissed, false), cfgScope))
        .orderBy(desc(notifications.createdAt));
    }
    if (includeRead) {
      return await db.select().from(notifications)
        .where(and(eq(notifications.isDismissed, false), cfgScope))
        .orderBy(desc(notifications.createdAt));
    }
    return await db.select().from(notifications)
      .where(and(eq(notifications.isRead, false), eq(notifications.isDismissed, false), cfgScope))
      .orderBy(desc(notifications.createdAt));
  }

  async createNotification(notification: InsertNotification): Promise<Notification> {
    const cfgId = await getActiveConfigId();
    const result = await db.insert(notifications).values({ ...notification, configId: cfgId }).returning();
    return result[0];
  }

  async markNotificationRead(id: string): Promise<void> {
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id));
  }

  async markAllNotificationsRead(userId?: string): Promise<void> {
    const cfgId = await getActiveConfigId();
    if (userId) {
      await db.update(notifications).set({ isRead: true }).where(and(eq(notifications.userId, userId), eq(notifications.configId, cfgId)));
    } else {
      await db.update(notifications).set({ isRead: true }).where(eq(notifications.configId, cfgId));
    }
  }

  async dismissNotification(id: string): Promise<void> {
    await db.update(notifications).set({ isDismissed: true }).where(eq(notifications.id, id));
  }

  // ============================================================================
  // USER ROLES
  // ============================================================================

  async getUserRole(userId: string): Promise<UserRole | undefined> {
    const result = await db.select().from(userRoles).where(eq(userRoles.userId, userId)).limit(1);
    return result[0];
  }

  async getAllUserRoles(): Promise<UserRole[]> {
    return await db.select().from(userRoles).orderBy(userRoles.createdAt);
  }

  async upsertUserRole(role: InsertUserRole): Promise<UserRole> {
    const existing = await this.getUserRole(role.userId);
    if (existing) {
      const result = await db.update(userRoles)
        .set({ role: role.role, permissions: role.permissions, updatedAt: new Date() })
        .where(eq(userRoles.userId, role.userId))
        .returning();
      return result[0];
    }
    const result = await db.insert(userRoles).values(role).returning();
    return result[0];
  }

  async deleteUserRole(userId: string): Promise<void> {
    await db.delete(userRoles).where(eq(userRoles.userId, userId));
  }

  // ============================================================================
  // SCHEDULED REPORTS
  // ============================================================================

  async getScheduledReports(): Promise<ScheduledReport[]> {
    return await db.select().from(scheduledReports).orderBy(scheduledReports.name);
  }

  async getScheduledReport(id: string): Promise<ScheduledReport | undefined> {
    const result = await db.select().from(scheduledReports).where(eq(scheduledReports.id, id)).limit(1);
    return result[0];
  }

  async createScheduledReport(report: InsertScheduledReport): Promise<ScheduledReport> {
    const result = await db.insert(scheduledReports).values(report).returning();
    return result[0];
  }

  async updateScheduledReport(id: string, updates: Partial<ScheduledReport>): Promise<ScheduledReport | undefined> {
    const result = await db.update(scheduledReports)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(scheduledReports.id, id))
      .returning();
    return result[0];
  }

  async deleteScheduledReport(id: string): Promise<void> {
    await db.delete(scheduledReports).where(eq(scheduledReports.id, id));
  }

  // ============================================================================
  // EXPORT JOBS
  // ============================================================================

  async getExportJobs(userId?: string): Promise<ExportJob[]> {
    if (userId) {
      return await db.select().from(exportJobs)
        .where(eq(exportJobs.requestedBy, userId))
        .orderBy(desc(exportJobs.createdAt));
    }
    return await db.select().from(exportJobs).orderBy(desc(exportJobs.createdAt));
  }

  async getExportJob(id: string): Promise<ExportJob | undefined> {
    const result = await db.select().from(exportJobs).where(eq(exportJobs.id, id)).limit(1);
    return result[0];
  }

  async createExportJob(job: InsertExportJob): Promise<ExportJob> {
    const result = await db.insert(exportJobs).values(job).returning();
    return result[0];
  }

  async updateExportJob(id: string, updates: Partial<ExportJob>): Promise<ExportJob | undefined> {
    const result = await db.update(exportJobs).set(updates).where(eq(exportJobs.id, id)).returning();
    return result[0];
  }

  // ============================================================================
  // TUTORIAL PROGRESS
  // ============================================================================

  async getTutorialProgress(userId: string): Promise<TutorialProgress[]> {
    return await db.select().from(tutorialProgress)
      .where(eq(tutorialProgress.userId, userId))
      .orderBy(tutorialProgress.startedAt);
  }

  async getTutorialProgressByTutorial(userId: string, tutorialId: string): Promise<TutorialProgress | undefined> {
    const result = await db.select().from(tutorialProgress)
      .where(and(
        eq(tutorialProgress.userId, userId),
        eq(tutorialProgress.tutorialId, tutorialId)
      ))
      .limit(1);
    return result[0];
  }

  async createTutorialProgress(progress: InsertTutorialProgress): Promise<TutorialProgress> {
    const result = await db.insert(tutorialProgress).values(progress).returning();
    return result[0];
  }

  async updateTutorialProgress(id: string, updates: Partial<TutorialProgress>): Promise<TutorialProgress | undefined> {
    const result = await db.update(tutorialProgress)
      .set({ ...updates, lastViewedAt: new Date() })
      .where(eq(tutorialProgress.id, id))
      .returning();
    return result[0];
  }

  async completeTutorial(userId: string, tutorialId: string): Promise<TutorialProgress | undefined> {
    const existing = await this.getTutorialProgressByTutorial(userId, tutorialId);
    if (existing) {
      return await this.updateTutorialProgress(existing.id, {
        isCompleted: true,
        completedAt: new Date(),
      });
    }
    return undefined;
  }

  async skipTutorial(userId: string, tutorialId: string, totalSteps: number): Promise<TutorialProgress> {
    const existing = await this.getTutorialProgressByTutorial(userId, tutorialId);
    if (existing) {
      const result = await this.updateTutorialProgress(existing.id, {
        isSkipped: true,
      });
      return result!;
    }
    return await this.createTutorialProgress({
      userId,
      tutorialId,
      totalSteps,
      isSkipped: true,
    });
  }

  async resetTutorialProgress(userId: string, tutorialId: string): Promise<void> {
    await db.delete(tutorialProgress)
      .where(and(
        eq(tutorialProgress.userId, userId),
        eq(tutorialProgress.tutorialId, tutorialId)
      ));
  }

  // Project Template Methods
  async getProjectTemplates(category?: string): Promise<ProjectTemplate[]> {
    if (category) {
      return await db.select().from(projectTemplates)
        .where(and(eq(projectTemplates.category, category), eq(projectTemplates.isActive, true)))
        .orderBy(projectTemplates.name);
    }
    return await db.select().from(projectTemplates)
      .where(eq(projectTemplates.isActive, true))
      .orderBy(projectTemplates.name);
  }

  async getProjectTemplate(id: string): Promise<ProjectTemplate | undefined> {
    const result = await db.select().from(projectTemplates)
      .where(eq(projectTemplates.id, id)).limit(1);
    return result[0];
  }

  async getProjectTemplateBySlug(slug: string): Promise<ProjectTemplate | undefined> {
    const result = await db.select().from(projectTemplates)
      .where(eq(projectTemplates.slug, slug)).limit(1);
    return result[0];
  }

  async createProjectTemplate(template: InsertProjectTemplate): Promise<ProjectTemplate> {
    const result = await db.insert(projectTemplates).values(template).returning();
    return result[0];
  }

  async updateProjectTemplate(id: string, updates: Partial<ProjectTemplate>): Promise<ProjectTemplate | undefined> {
    const result = await db.update(projectTemplates)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(projectTemplates.id, id))
      .returning();
    return result[0];
  }

  async deleteProjectTemplate(id: string): Promise<void> {
    await db.delete(projectTemplates).where(eq(projectTemplates.id, id));
  }

  // Audit Trail Methods
  async createAuditTrail(entry: InsertAuditTrail, configId?: string): Promise<AuditTrail> {
    const cfgId = configId ?? entry.configId ?? await getActiveConfigId();
    const result = await db.insert(auditTrail).values({ ...entry, configId: cfgId }).returning();
    return result[0];
  }

  async getAuditTrailByCode(confirmationCode: string): Promise<AuditTrail | undefined> {
    const result = await db.select().from(auditTrail)
      .where(eq(auditTrail.confirmationCode, confirmationCode)).limit(1);
    return result[0];
  }

  async getRecentAuditTrail(limit: number = 20): Promise<AuditTrail[]> {
    const cfgId = await getActiveConfigId();
    return await db.select().from(auditTrail)
      .where(eq(auditTrail.configId, cfgId))
      .orderBy(desc(auditTrail.createdAt))
      .limit(limit);
  }

  async getChatMessages(sessionId: string, limit: number = 100, configId?: string): Promise<ChatMessage[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(chatMessages)
      .where(and(
        eq(chatMessages.sessionId, sessionId),
        eq(chatMessages.configId, cfgId),
      ))
      .orderBy(chatMessages.createdAt)
      .limit(limit);
  }

  async createChatMessage(message: InsertChatMessage, configId?: string): Promise<ChatMessage> {
    const cfgId = configId ?? message.configId ?? await getActiveConfigId();
    const [created] = await db.insert(chatMessages).values({ ...message, configId: cfgId }).returning();
    return created;
  }

  async getChatSessions(limit: number = 20, configId?: string): Promise<{ sessionId: string; lastMessage: string; createdAt: Date | null }[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const result = await db.select({
      sessionId: chatMessages.sessionId,
      lastMessage: chatMessages.content,
      createdAt: chatMessages.createdAt,
    }).from(chatMessages)
      .where(eq(chatMessages.configId, cfgId))
      .orderBy(desc(chatMessages.createdAt))
      .limit(limit * 2);
    const seen = new Map<string, { sessionId: string; lastMessage: string; createdAt: Date | null }>();
    for (const row of result) {
      if (!seen.has(row.sessionId)) {
        seen.set(row.sessionId, row);
      }
    }
    return Array.from(seen.values()).slice(0, limit);
  }

  // --- AI Chat (conversations + messages, Vercel AI SDK rebuild) ---
  // Tenant scoping: `conversations.configId` is the source of truth.
  // `messages` rows inherit scoping from their parent conversation (no
  // configId column). Pass an explicit `configId` to enforce per-tenant
  // isolation; omit it to fall back to the global active config.
  async createConversation(input: InsertConversation, configId?: string): Promise<Conversation> {
    const cfgId = configId ?? input.configId ?? await getActiveConfigId();
    const [created] = await db.insert(conversations).values({ ...input, configId: cfgId }).returning();
    return created;
  }

  async getConversation(id: number, userId?: string | null, configId?: string): Promise<Conversation | undefined> {
    const filters = [eq(conversations.id, id)] as any[];
    if (userId) filters.push(eq(conversations.userId, userId));
    if (configId) filters.push(eq(conversations.configId, configId));
    const [row] = await db.select().from(conversations).where(and(...filters)).limit(1);
    return row;
  }

  async listConversations(userId: string, limit: number = 20, configId?: string): Promise<Conversation[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return await db.select().from(conversations)
      .where(and(eq(conversations.userId, userId), eq(conversations.configId, cfgId)))
      .orderBy(desc(conversations.createdAt))
      .limit(limit);
  }

  async deleteConversation(id: number, userId: string, configId?: string): Promise<boolean> {
    // Ownership check first so users can't delete another user's threads — and
    // tenants can't delete each other's threads when configId is provided.
    const filters = [eq(conversations.id, id), eq(conversations.userId, userId)] as any[];
    if (configId) filters.push(eq(conversations.configId, configId));
    const owned = await db.select({ id: conversations.id })
      .from(conversations)
      .where(and(...filters))
      .limit(1);
    if (owned.length === 0) return false;
    // No FK cascade on messages.conversationId — delete children first.
    await db.delete(messages).where(eq(messages.conversationId, id));
    await db.delete(conversations).where(eq(conversations.id, id));
    return true;
  }

  async renameConversation(id: number, userId: string, title: string, configId?: string): Promise<Conversation | undefined> {
    const trimmed = title.trim().slice(0, 200);
    if (!trimmed) return undefined;
    const filters = [eq(conversations.id, id), eq(conversations.userId, userId)] as any[];
    if (configId) filters.push(eq(conversations.configId, configId));
    const [updated] = await db.update(conversations)
      .set({ title: trimmed })
      .where(and(...filters))
      .returning();
    return updated;
  }

  async addMessage(input: InsertMessage, configId?: string): Promise<Message> {
    // Messages inherit tenant scope from `conversations.configId` (no per-row
    // configId column). When `configId` is provided — i.e. via the
    // `storage.scoped(cfgId).addMessage(...)` surface — we verify the parent
    // conversation belongs to that tenant before inserting, so a leaked or
    // forged conversationId can't smuggle a message into another tenant's
    // thread. Background callers (no configId) preserve the historical
    // behaviour and skip the check to keep the cascade hot path cheap.
    if (configId) {
      const [parent] = await db.select({ id: conversations.id })
        .from(conversations)
        .where(and(eq(conversations.id, input.conversationId), eq(conversations.configId, configId)))
        .limit(1);
      if (!parent) {
        throw new Error(
          `addMessage: conversation ${input.conversationId} not found in tenant ${configId}`,
        );
      }
    }
    const [created] = await db.insert(messages).values(input).returning();
    return created;
  }

  async getMessages(conversationId: number, limit: number = 200, configId?: string): Promise<Message[]> {
    if (configId) {
      // Enforce tenant scope by joining through the parent conversation.
      const owned = await db.select({ id: conversations.id })
        .from(conversations)
        .where(and(eq(conversations.id, conversationId), eq(conversations.configId, configId)))
        .limit(1);
      if (owned.length === 0) return [];
    }
    return await db.select().from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt)
      .limit(limit);
  }

  async getLatestExecutiveInsight(configId?: string): Promise<ExecutiveInsightRecord | undefined> {
    const cfgId = configId || await getActiveConfigId();
    const result = await db.select().from(executiveInsights)
      .where(eq(executiveInsights.configId, cfgId))
      .orderBy(desc(executiveInsights.generatedAt))
      .limit(1);
    return result[0];
  }

  async getExecutiveInsightHistory(limit: number = 10, configId?: string): Promise<ExecutiveInsightRecord[]> {
    const cfgId = configId || await getActiveConfigId();
    return await db.select().from(executiveInsights)
      .where(eq(executiveInsights.configId, cfgId))
      .orderBy(desc(executiveInsights.generatedAt))
      .limit(limit);
  }

  async saveExecutiveInsight(insight: InsertExecutiveInsight, configId?: string): Promise<ExecutiveInsightRecord> {
    const cfgId = configId ?? insight.configId ?? await getActiveConfigId();
    const [created] = await db.insert(executiveInsights).values({ ...insight, configId: cfgId }).returning();
    return created;
  }

  async getImpactAnalyses(entityId?: string, limit: number = 20): Promise<ImpactAnalysisRecord[]> {
    if (entityId) {
      return await db.select().from(impactAnalyses)
        .where(eq(impactAnalyses.entityId, entityId))
        .orderBy(desc(impactAnalyses.createdAt))
        .limit(limit);
    }
    return await db.select().from(impactAnalyses)
      .orderBy(desc(impactAnalyses.createdAt))
      .limit(limit);
  }

  async saveImpactAnalysis(analysis: InsertImpactAnalysis): Promise<ImpactAnalysisRecord> {
    const [created] = await db.insert(impactAnalyses).values(analysis).returning();
    return created;
  }

  async getPodcasts(limit: number = 10): Promise<PodcastRecord[]> {
    const cfgId = await getActiveConfigId();
    return await db.select().from(podcasts).where(eq(podcasts.configId, cfgId)).orderBy(desc(podcasts.createdAt)).limit(limit);
  }

  async getPodcast(id: string): Promise<PodcastRecord | undefined> {
    const [result] = await db.select().from(podcasts).where(eq(podcasts.id, id)).limit(1);
    return result;
  }

  async getLatestPodcast(): Promise<PodcastRecord | undefined> {
    const cfgId = await getActiveConfigId();
    const [result] = await db.select().from(podcasts).where(eq(podcasts.configId, cfgId)).orderBy(desc(podcasts.createdAt)).limit(1);
    return result;
  }

  async savePodcast(podcast: InsertPodcast): Promise<PodcastRecord> {
    const cfgId = await getActiveConfigId();
    const [created] = await db.insert(podcasts).values({ ...podcast, configId: cfgId }).returning();
    return created;
  }

  async updatePodcast(id: string, updates: Partial<InsertPodcast>): Promise<PodcastRecord | undefined> {
    const [updated] = await db.update(podcasts).set(updates).where(eq(podcasts.id, id)).returning();
    return updated;
  }

  async deletePodcast(id: string): Promise<boolean> {
    const result = await db.delete(podcasts).where(eq(podcasts.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  async deleteOldPodcasts(keepCount: number): Promise<number> {
    const all = await db.select({ id: podcasts.id }).from(podcasts).orderBy(desc(podcasts.createdAt));
    if (all.length <= keepCount) return 0;
    const toDelete = all.slice(keepCount).map(p => p.id);
    await db.delete(podcasts).where(inArray(podcasts.id, toDelete));
    return toDelete.length;
  }

  async getTodayPodcastCount(): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const result = await db.select({ id: podcasts.id }).from(podcasts).where(
      and(
        gte(podcasts.createdAt, today),
        inArray(podcasts.status, ["ready", "transcript-only"])
      )
    );
    return result.length;
  }

  // ----- Dashboard Layouts -----------------------------------------------
  // Layouts are scoped to (configId, userId) — same pattern as `policies`
  // for tenant scoping plus per-user ownership. Pinned layouts come first,
  // then most-recently updated. Spec is opaque JSON validated client-side
  // against `layoutSpecSchema`; storage doesn't peek inside.

  async listDashboardLayouts(
    userId: string,
    opts: { pinnedOnly?: boolean; limit?: number } = {},
    configId?: string,
  ): Promise<DashboardLayout[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const where = opts.pinnedOnly
      ? and(
          eq(dashboardLayouts.configId, cfgId),
          eq(dashboardLayouts.userId, userId),
          eq(dashboardLayouts.pinned, true),
          notLike(dashboardLayouts.name, '__section_layout__:%'),
        )
      : and(eq(dashboardLayouts.configId, cfgId), eq(dashboardLayouts.userId, userId), notLike(dashboardLayouts.name, '__section_layout__:%'));
    return await db
      .select()
      .from(dashboardLayouts)
      .where(where)
      .orderBy(desc(dashboardLayouts.pinned), desc(dashboardLayouts.updatedAt))
      .limit(Math.min(Math.max(opts.limit ?? 50, 1), 100));
  }

  async getDashboardLayout(id: string, userId: string, configId?: string): Promise<DashboardLayout | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const [row] = await db
      .select()
      .from(dashboardLayouts)
      .where(
        and(
          eq(dashboardLayouts.id, id),
          eq(dashboardLayouts.userId, userId),
          eq(dashboardLayouts.configId, cfgId),
          notLike(dashboardLayouts.name, '__section_layout__:%'),
        ),
      )
      .limit(1);
    return row;
  }

  async getDefaultDashboardLayout(userId: string, configId?: string): Promise<DashboardLayout | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const [row] = await db
      .select()
      .from(dashboardLayouts)
      .where(
        and(
          eq(dashboardLayouts.configId, cfgId),
          eq(dashboardLayouts.userId, userId),
          eq(dashboardLayouts.isDefaultTemplate, true),
          notLike(dashboardLayouts.name, '__section_layout__:%'),
        ),
      )
      .limit(1);
    return row;
  }

  async createDashboardLayout(input: Omit<InsertDashboardLayout, 'configId'>, configId?: string): Promise<DashboardLayout> {
    const cfgId = configId ?? await getActiveConfigId();
    if (input.name.startsWith('__section_layout__:')) {
      throw new Error('Reserved dashboard layout name');
    }
    if (input.isDefaultTemplate) {
      return await db.transaction(async (tx) => {
        await tx
          .update(dashboardLayouts)
          .set({ isDefaultTemplate: false, updatedAt: new Date() })
          .where(
            and(
              eq(dashboardLayouts.configId, cfgId),
              eq(dashboardLayouts.userId, input.userId),
              eq(dashboardLayouts.isDefaultTemplate, true),
            ),
          );
        const [created] = await tx
          .insert(dashboardLayouts)
          .values({ ...input, configId: cfgId })
          .returning();
        return created;
      });
    }
    const [created] = await db
      .insert(dashboardLayouts)
      .values({ ...input, configId: cfgId })
      .returning();
    return created;
  }

  async updateDashboardLayout(
    id: string,
    userId: string,
    updates: Partial<Pick<InsertDashboardLayout, 'name' | 'spec' | 'pinned' | 'isDefaultTemplate'>>,
    configId?: string,
  ): Promise<DashboardLayout | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (updates.name !== undefined) patch.name = updates.name;
    if (updates.spec !== undefined) patch.spec = updates.spec;
    if (updates.pinned !== undefined) patch.pinned = updates.pinned;
    if (updates.isDefaultTemplate !== undefined) patch.isDefaultTemplate = updates.isDefaultTemplate;
    if (updates.isDefaultTemplate === true) {
      return await db.transaction(async (tx) => {
        // Verify ownership before demoting any other default — otherwise a
        // stale-id PATCH would silently demote the user's current default.
        const [target] = await tx
          .select({ id: dashboardLayouts.id })
          .from(dashboardLayouts)
          .where(
            and(
              eq(dashboardLayouts.id, id),
              eq(dashboardLayouts.userId, userId),
              eq(dashboardLayouts.configId, cfgId),
              notLike(dashboardLayouts.name, '__section_layout__:%'),
            ),
          )
          .for('update')
          .limit(1);
        if (!target) return undefined;
        // Demote before promoting — the partial unique index on
        // (config_id, user_id) WHERE is_default_template forbids two true rows.
        await tx
          .update(dashboardLayouts)
          .set({ isDefaultTemplate: false, updatedAt: new Date() })
          .where(
            and(
              eq(dashboardLayouts.configId, cfgId),
              eq(dashboardLayouts.userId, userId),
              eq(dashboardLayouts.isDefaultTemplate, true),
              ne(dashboardLayouts.id, id),
            ),
          );
        const [updated] = await tx
          .update(dashboardLayouts)
          .set(patch)
          .where(
            and(
              eq(dashboardLayouts.id, id),
              eq(dashboardLayouts.userId, userId),
              eq(dashboardLayouts.configId, cfgId),
              notLike(dashboardLayouts.name, '__section_layout__:%'),
            ),
          )
          .returning();
        return updated;
      });
    }
    const [updated] = await db
      .update(dashboardLayouts)
      .set(patch)
      .where(
        and(
          eq(dashboardLayouts.id, id),
          eq(dashboardLayouts.userId, userId),
          eq(dashboardLayouts.configId, cfgId),
          notLike(dashboardLayouts.name, '__section_layout__:%'),
        ),
      )
      .returning();
    return updated;
  }

  async deleteDashboardLayout(id: string, userId: string, configId?: string): Promise<boolean> {
    const cfgId = configId ?? await getActiveConfigId();
    const result = await db
      .delete(dashboardLayouts)
      .where(
        and(
          eq(dashboardLayouts.id, id),
          eq(dashboardLayouts.userId, userId),
          eq(dashboardLayouts.configId, cfgId),
          notLike(dashboardLayouts.name, '__section_layout__:%'),
        ),
      )
      .returning({ id: dashboardLayouts.id });
    return result.length > 0;
  }

  private sectionLayoutId(section: DashboardSection, ownerId: string, configId: string): string {
    return `section_${createHash('sha256').update(`${configId}\0${ownerId}\0${section}`).digest('hex').slice(0, 40)}`;
  }

  async getSectionLayout(section: DashboardSection, ownerId: string, configId: string): Promise<DashboardLayout | undefined> {
    const [row] = await db.select().from(dashboardLayouts).where(and(
      eq(dashboardLayouts.id, this.sectionLayoutId(section, ownerId, configId)),
      eq(dashboardLayouts.configId, configId),
      eq(dashboardLayouts.userId, ownerId),
      eq(dashboardLayouts.name, `__section_layout__:${section}`),
    )).limit(1);
    return row;
  }

  async upsertSectionLayout(
    section: DashboardSection,
    ownerId: string,
    spec: ReservedSectionLayoutSpec,
    configId: string,
  ): Promise<DashboardLayout> {
    const id = this.sectionLayoutId(section, ownerId, configId);
    const [row] = await db.insert(dashboardLayouts).values({
      id,
      configId,
      userId: ownerId,
      name: `__section_layout__:${section}`,
      spec,
      pinned: false,
      isDefaultTemplate: false,
    }).onConflictDoUpdate({
      target: dashboardLayouts.id,
      set: { spec, updatedAt: new Date() },
      setWhere: and(eq(dashboardLayouts.configId, configId), eq(dashboardLayouts.userId, ownerId)),
    }).returning();
    if (!row) throw new Error('Section layout ownership conflict');
    return row;
  }

  async deleteSectionLayout(section: DashboardSection, ownerId: string, configId: string): Promise<boolean> {
    const rows = await db.delete(dashboardLayouts).where(and(
      eq(dashboardLayouts.id, this.sectionLayoutId(section, ownerId, configId)),
      eq(dashboardLayouts.configId, configId),
      eq(dashboardLayouts.userId, ownerId),
      eq(dashboardLayouts.name, `__section_layout__:${section}`),
    )).returning({ id: dashboardLayouts.id });
    return rows.length > 0;
  }

  async enforceSectionPolicy(section: DashboardSection, availableWidgets: string[], configId: string): Promise<void> {
    const rows = await db.select().from(dashboardLayouts).where(and(
      eq(dashboardLayouts.configId, configId),
      eq(dashboardLayouts.name, `__section_layout__:${section}`),
    ));
    const allowed = new Set(availableWidgets);
    await db.transaction(async (tx) => {
      for (const row of rows) {
        const parsed = reservedSectionLayoutSpecSchema.safeParse(row.spec);
        if (!parsed.success || parsed.data.scope !== 'user' || parsed.data.mode !== 'custom') continue;
        const widgets = (parsed.data.widgets ?? []).filter((id) => allowed.has(id));
        if (widgets.length === (parsed.data.widgets ?? []).length) continue;
        await tx.update(dashboardLayouts).set({
          spec: { ...parsed.data, widgets },
          updatedAt: new Date(),
        }).where(and(eq(dashboardLayouts.id, row.id), eq(dashboardLayouts.configId, configId)));
      }
    });
  }

  // ───── Observability / AIOps (Task #20) ──────────────────────────────────
  async getServices(configId?: string): Promise<Service[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return db.select().from(services).where(eq(services.configId, cfgId)).orderBy(services.tier, services.name);
  }
  async getService(id: string, configId?: string): Promise<Service | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const r = await db.select().from(services).where(and(eq(services.id, id), eq(services.configId, cfgId))).limit(1);
    return r[0];
  }
  async createService(input: InsertService, configId?: string): Promise<Service> {
    const cfgId = configId ?? input.configId ?? await getActiveConfigId();
    const r = await db.insert(services).values({ ...input, configId: cfgId }).returning();
    return r[0];
  }
  async updateServiceStatus(id: string, status: string, configId?: string): Promise<Service | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const r = await db.update(services).set({ status })
      .where(and(eq(services.id, id), eq(services.configId, cfgId))).returning();
    return r[0];
  }
  async getServiceDependencies(configId?: string): Promise<ServiceDependency[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return db.select().from(serviceDependencies).where(eq(serviceDependencies.configId, cfgId));
  }
  async createServiceDependency(input: InsertServiceDependency, configId?: string): Promise<ServiceDependency> {
    const cfgId = configId ?? input.configId ?? await getActiveConfigId();
    const r = await db.insert(serviceDependencies).values({ ...input, configId: cfgId }).returning();
    return r[0];
  }
  async getIncidents(status?: string, configId?: string): Promise<Incident[]> {
    const cfgId = configId ?? await getActiveConfigId();
    const filter = status
      ? and(eq(incidents.configId, cfgId), eq(incidents.status, status))
      : eq(incidents.configId, cfgId);
    return db.select().from(incidents).where(filter).orderBy(desc(incidents.startedAt));
  }
  async getIncident(id: string, configId?: string): Promise<Incident | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const r = await db.select().from(incidents).where(and(eq(incidents.id, id), eq(incidents.configId, cfgId))).limit(1);
    return r[0];
  }
  async createIncident(input: InsertIncident, configId?: string): Promise<Incident> {
    const cfgId = configId ?? input.configId ?? await getActiveConfigId();
    const r = await db.insert(incidents).values({ ...input, configId: cfgId }).returning();
    return r[0];
  }
  async updateIncident(id: string, patch: Partial<InsertIncident>, configId?: string): Promise<Incident | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const set: Partial<InsertIncident> & { resolvedAt?: Date } = { ...patch };
    if (patch.status === 'resolved' && !set.resolvedAt) set.resolvedAt = new Date();
    const r = await db.update(incidents).set(set)
      .where(and(eq(incidents.id, id), eq(incidents.configId, cfgId))).returning();
    return r[0];
  }
  async resolveIncidentAtomic(id: string, rootCause: string, configId?: string): Promise<{ incident: Incident; service: Service | undefined } | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    return db.transaction(async (tx) => {
      const [existing] = await tx.select().from(incidents)
        .where(and(eq(incidents.id, id), eq(incidents.configId, cfgId)))
        .for('update').limit(1);
      if (!existing) return undefined;

      const [incident] = await tx.update(incidents)
        .set({ status: 'resolved', rootCause, resolvedAt: new Date() })
        .where(and(eq(incidents.id, id), eq(incidents.configId, cfgId)))
        .returning();

      let service: Service | undefined;
      if (existing.serviceId) {
        // Incident rows are independently lockable, so serialize health
        // recalculation on their shared service to prevent two concurrent
        // resolutions from each observing the other incident as still open.
        await tx.select({ id: services.id }).from(services)
          .where(and(eq(services.id, existing.serviceId), eq(services.configId, cfgId)))
          .for('update').limit(1);
        const remaining = await tx.select({ severity: incidents.severity }).from(incidents)
          .where(and(
            eq(incidents.configId, cfgId),
            eq(incidents.serviceId, existing.serviceId),
            or(isNull(incidents.status), ne(incidents.status, 'resolved')),
            isNull(incidents.resolvedAt),
            ne(incidents.id, id),
          ));
        const status = remaining.some(row => row.severity === 'sev1')
          ? 'down'
          : remaining.length > 0 ? 'degraded' : 'healthy';
        [service] = await tx.update(services).set({ status })
          .where(and(eq(services.id, existing.serviceId), eq(services.configId, cfgId)))
          .returning();
      }

      // Only interventions explicitly stamped with this incident's id are
      // closed. Project delivery status and unrelated interventions are never
      // changed by incident resolution.
      await tx.update(interventions)
        .set({ status: 'dismissed', dismissedBy: 'incident-resolved', dismissedAt: new Date() })
        .where(and(
          eq(interventions.configId, cfgId),
          eq(interventions.agentSource, 'observability'),
          eq(interventions.escalatedFromAgentId, id),
          ne(interventions.status, 'dismissed'),
        ));
      return { incident, service };
    });
  }
  async getDeployGates(configId?: string): Promise<DeployGate[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return db.select().from(deployGates).where(eq(deployGates.configId, cfgId)).orderBy(desc(deployGates.createdAt));
  }
  async getLatestDeployGateForProject(projectId: string, configId?: string): Promise<DeployGate | undefined> {
    const cfgId = configId ?? await getActiveConfigId();
    const r = await db.select().from(deployGates)
      .where(and(eq(deployGates.configId, cfgId), eq(deployGates.projectId, projectId)))
      .orderBy(desc(deployGates.createdAt)).limit(1);
    return r[0];
  }
  async createDeployGate(input: InsertDeployGate, configId?: string): Promise<DeployGate> {
    const cfgId = configId ?? input.configId ?? await getActiveConfigId();
    const r = await db.insert(deployGates).values({ ...input, configId: cfgId }).returning();
    return r[0];
  }
  async getAgentMessages(channel: string, configId?: string): Promise<AgentMessage[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return db.select().from(agentMessages)
      .where(and(eq(agentMessages.configId, cfgId), eq(agentMessages.channel, channel)))
      .orderBy(agentMessages.createdAt);
  }
  async createAgentMessage(input: InsertAgentMessage, configId?: string): Promise<AgentMessage> {
    const cfgId = configId ?? input.configId ?? await getActiveConfigId();
    const r = await db.insert(agentMessages).values({ ...input, configId: cfgId }).returning();
    return r[0];
  }
  async getSops(configId?: string): Promise<Sop[]> {
    const cfgId = configId ?? await getActiveConfigId();
    return db.select().from(sops).where(eq(sops.configId, cfgId)).orderBy(sops.code);
  }
  async createSop(input: InsertSop, configId?: string): Promise<Sop> {
    const cfgId = configId ?? input.configId ?? await getActiveConfigId();
    const r = await db.insert(sops).values({ ...input, configId: cfgId }).returning();
    return r[0];
  }
  // ── Atomic AIOps "war room" write (Task #20) ────────────────────────────
  // The simulate-incident endpoint creates an incident, posts N agent
  // messages, fans out interventions to adjacent projects, and writes one
  // audit entry. To prevent partial writes on mid-flow failure, this method
  // performs the full sequence inside a single Drizzle transaction.
  async simulateIncidentAtomic(payload: {
    configId: string;
    incident: Omit<InsertIncident, 'configId'>;
    messages: Array<Omit<InsertAgentMessage, 'configId'>>;
    interventions: Array<Omit<InsertIntervention, 'configId'>>;
    auditTrail: Omit<InsertAuditTrail, 'configId'>;
  }): Promise<{ incident: Incident; messages: AgentMessage[]; interventions: Intervention[] }> {
    const { configId: cfgId, incident: incidentPayload, messages: messagePayloads, interventions: interventionPayloads, auditTrail: audit } = payload;
    return await db.transaction(async (tx) => {
      const [created] = await tx.insert(incidents).values({ ...incidentPayload, configId: cfgId }).returning();
      const channel = `incident:${created.id}`;
      const serviceChannel = created.serviceId ? `service:${created.serviceId}` : null;
      const msgs: AgentMessage[] = [];
      for (const m of messagePayloads) {
        const [row] = await tx.insert(agentMessages).values({ ...m, channel, configId: cfgId }).returning();
        msgs.push(row);
        // Mirror onto the service-scoped channel so the blast-radius panel
        // streams the same dialogue without needing to know the incident id.
        if (serviceChannel) {
          await tx.insert(agentMessages).values({ ...m, channel: serviceChannel, configId: cfgId });
        }
      }
      const ivs: Intervention[] = [];
      for (const iv of interventionPayloads) {
        const [row] = await tx.insert(interventions).values({
          ...iv,
          // Existing provenance column is used to tie generated cards to the
          // precise incident. Resolution relies on this marker and never title
          // matching or project-wide status changes.
          escalatedFromAgentId: created.id,
          configId: cfgId,
        }).returning();
        ivs.push(row);
      }
      await tx.insert(auditTrail).values({ ...audit, entityId: created.id, configId: cfgId });
      return { incident: created, messages: msgs, interventions: ivs };
    });
  }

  async clearObservabilityData(configId?: string): Promise<void> {
    const cfgId = configId ?? await getActiveConfigId();
    await db.delete(agentMessages).where(eq(agentMessages.configId, cfgId));
    await db.delete(deployGates).where(eq(deployGates.configId, cfgId));
    await db.delete(incidents).where(eq(incidents.configId, cfgId));
    await db.delete(serviceDependencies).where(eq(serviceDependencies.configId, cfgId));
    await db.delete(services).where(eq(services.configId, cfgId));
    await db.delete(sops).where(eq(sops.configId, cfgId));
  }
}

export const storage = new DatabaseStorage();

// Seed project templates from JSON files
async function seedProjectTemplates() {
  const fs = await import('fs');
  const path = await import('path');
  
  const templatesDir = path.join(process.cwd(), 'attached_assets', 'project_templates');
  
  if (!fs.existsSync(templatesDir)) {
    console.log("No project templates directory found, skipping seed");
    return;
  }
  
  const existingTemplates = await storage.getProjectTemplates();
  if (existingTemplates.length > 0) {
    console.log(`${existingTemplates.length} templates already exist in database, skipping seed`);
    return;
  }
  
  const files = fs.readdirSync(templatesDir).filter((f: string) => f.endsWith('.json'));
  console.log(`[TemplateSeed] Migrating ${files.length} project templates to database...`);
  
  for (const file of files) {
    try {
      const filePath = path.join(templatesDir, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      const data = JSON.parse(content);
      
      const slug = file.replace('.json', '');
      let category = 'Other';
      if (slug.startsWith('Motor-') || slug.startsWith('motor-')) category = 'Motor Insurance';
      else if (slug.startsWith('NonMotor-') || slug.startsWith('nonmotor-')) category = 'Non-Motor Insurance';
      else if (slug.startsWith('Corp-') || slug.startsWith('corp-')) category = 'Corporate';
      
      await storage.createProjectTemplate({
        name: data.name || slug.replace(/-/g, ' '),
        slug: slug,
        bu: data.bu || category,
        division: data.division,
        description: data.description,
        category: category,
        templateData: content,
        isActive: true,
      });
      
      console.log(`[TemplateSeed] Migrated: ${slug}`);
    } catch (err) {
      console.error(`[TemplateSeed] Failed to migrate ${file}:`, err);
    }
  }
  
  console.log("[TemplateSeed] Template migration complete");
}

/**
 * Run all storage seed side-effects. Invoked once from server/index.ts boot.
 * Kept out of module load so test imports don't trigger ~12s of seeding.
 */
export async function bootstrapStorage(): Promise<void> {
  await Promise.all([
    storage.seedDemoData().catch(err => {
      console.error("Failed to seed demo data:", err);
    }),
    storage.seedDivisions().catch(err => {
      console.error("Failed to seed divisions:", err);
    }),
    storage.seedCompanyData().catch(err => {
      console.error("Failed to seed company data:", err);
    }),
    storage.seedVroMetrics().catch(err => {
      console.error("Failed to seed VRO metrics:", err);
    }),
    storage.seedAppConfig().catch(err => {
      console.error("Failed to seed app config:", err);
    }),
    storage.seedDashboardWidgets().catch(err => {
      console.error("Failed to seed dashboard widgets:", err);
    }),
    seedProjectTemplates().catch(err => {
      console.error("Failed to seed project templates:", err);
    }),
  ]);
}
