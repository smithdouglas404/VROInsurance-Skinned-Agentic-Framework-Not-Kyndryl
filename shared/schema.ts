import type { ProjectBmadDraft, ProjectType } from "./businessCaseLifecycle";
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, real, boolean, jsonb, serial, uniqueIndex, index, numeric, primaryKey, customType } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import type { RecordProvenance, UnverifiedRecordProvenance } from "./dataProvenance";

export * from "./models/auth";

export const policies = pgTable("policies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  provider: text("provider"),
  documentId: text("document_id"),
  sourceText: text("source_text"),
  generatedCode: text("generated_code").notNull().default(""),
  codeFormat: text("code_format").default("yaml"),
  // Governance & Risk policy library extensions
  kind: text("kind").default("policy"), // 'policy' | 'sop' | 'policy-as-code'
  description: text("description"),
  url: text("url"), // External link for SOPs / linked policies
  attachedAgents: text("attached_agents").array().default(sql`ARRAY[]::text[]`),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPolicySchema = createInsertSchema(policies).omit({
  id: true,
  createdAt: true,
});

export type InsertPolicy = z.infer<typeof insertPolicySchema>;
export type Policy = typeof policies.$inferSelect;

export const businessUnits = pgTable("business_units", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  department: text("department"),
  owner: text("owner"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertBusinessUnitSchema = createInsertSchema(businessUnits).omit({
  id: true,
  createdAt: true,
});

export type InsertBusinessUnit = z.infer<typeof insertBusinessUnitSchema>;
export type BusinessUnit = typeof businessUnits.$inferSelect;

// ============================================================================
// DIVISIONS - Company Business Segments
// ============================================================================

export const divisions = pgTable("divisions", {
  id: varchar("id").primaryKey(),
  name: text("name").notNull(),
  ceo: text("ceo"),
  profit2023: integer("profit_2023"), // in millions
  profit2024: integer("profit_2024"), // in millions
  profit2025: integer("profit_2025"), // reported actual, in millions
  changePercent: real("change_percent"),
  description: text("description"),
  color: text("color"), // Brand color hex
  level: text("level").default("division"), // "division" or "segment"
  parentId: varchar("parent_id"), // parent division id for segments
  portfolioId: varchar("portfolio_id"), // Link to SAFe portfolio
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertDivisionSchema = createInsertSchema(divisions).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertDivision = z.infer<typeof insertDivisionSchema>;
export type Division = typeof divisions.$inferSelect & { profitProvenance?: RecordProvenance };

// Division KPIs - Key Performance Indicators by division
export const divisionKpis = pgTable("division_kpis", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  divisionId: varchar("division_id").notNull().references(() => divisions.id),
  name: text("name").notNull(),
  value2023: text("value_2023"),
  value2024: text("value_2024"),
  target2025: text("target_2025"),
  unit: text("unit"),
  trend: text("trend").default("stable"),
  status: text("status").default("on-track"),
  source: text("source"),
  sourceUrl: text("source_url"),
  reportingPeriod: text("reporting_period"),
  measuredScope: text("measured_scope"),
  evidenceVerified: boolean("evidence_verified").notNull().default(false),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDivisionKpiSchema = createInsertSchema(divisionKpis).omit({
  id: true,
  createdAt: true,
});

export type InsertDivisionKpi = z.infer<typeof insertDivisionKpiSchema>;
export type DivisionKpi = typeof divisionKpis.$inferSelect;

// Division OKRs - Objectives & Key Results by division
export const divisionOkrs = pgTable("division_okrs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  divisionId: varchar("division_id").notNull().references(() => divisions.id),
  objective: text("objective").notNull(),
  keyResults: text("key_results"), // JSON array of key results
  owner: text("owner"),
  dueDate: text("due_date"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDivisionOkrSchema = createInsertSchema(divisionOkrs).omit({
  id: true,
  createdAt: true,
});

export type InsertDivisionOkr = z.infer<typeof insertDivisionOkrSchema>;
export type DivisionOkr = typeof divisionOkrs.$inferSelect;

// Division Risks - Risk registry by division
export const divisionRisks = pgTable("division_risks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  divisionId: varchar("division_id").notNull().references(() => divisions.id),
  type: text("type").notNull(),
  level: text("level").default("medium"), // low, medium, high
  description: text("description"),
  mitigation: text("mitigation"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDivisionRiskSchema = createInsertSchema(divisionRisks).omit({
  id: true,
  createdAt: true,
});

export type InsertDivisionRisk = z.infer<typeof insertDivisionRiskSchema>;
export type DivisionRisk = typeof divisionRisks.$inferSelect;

// ============================================================================
// COMPANY OVERVIEW - Corporate Info (populated per white-label config)
// ============================================================================

export const companyOverview = pgTable("company_overview", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyName: text("company_name").notNull().default("Company"),
  yearsOfHistory: integer("years_of_history"),
  employees: integer("employees"),
  adjustedOperatingProfitValue: real("adjusted_operating_profit_value"), // in millions
  adjustedOperatingProfitUnit: text("adjusted_operating_profit_unit").default("$m"),
  adjustedOperatingProfitYear: integer("adjusted_operating_profit_year"),
  assetsUnderManagementValue: real("assets_under_management_value"), // in billions
  assetsUnderManagementUnit: text("assets_under_management_unit").default("$bn"),
  proprietaryAssetsValue: real("proprietary_assets_value"), // in GW
  proprietaryAssetsUnit: text("proprietary_assets_unit").default("GW"),
  fortune200: boolean("fortune_200").default(false),
  ceo: text("ceo"),
  cfo: text("cfo"),
  cro: text("cro"),
  climateDirector: text("climate_director"),
  source: text("source"),
  // ESG Ratings
  sustainalyticsPercentile: integer("sustainalytics_percentile"),
  sustainalyticsRating: text("sustainalytics_rating"),
  msciRating: text("msci_rating"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertCompanyOverviewSchema = createInsertSchema(companyOverview).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertCompanyOverview = z.infer<typeof insertCompanyOverviewSchema>;
export type CompanyOverview = typeof companyOverview.$inferSelect;

// ============================================================================
// CLIMATE DATA - Sustainability & Environmental Metrics (from official filings)
// ============================================================================

export const climateMetrics = pgTable("climate_metrics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  category: text("category").notNull(), // headline, operational, targets, cleanEnergy, context, nature
  metricName: text("metric_name").notNull(),
  value: real("value"),
  unit: text("unit"),
  description: text("description"),
  targetValue: real("target_value"),
  targetYear: integer("target_year"),
  baseYear: integer("base_year"),
  progress: real("progress"),
  source: text("source"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertClimateMetricSchema = createInsertSchema(climateMetrics).omit({
  id: true,
  createdAt: true,
});

export type InsertClimateMetric = z.infer<typeof insertClimateMetricSchema>;
export type ClimateMetric = typeof climateMetrics.$inferSelect & { provenance?: UnverifiedRecordProvenance };

// ============================================================================
// ENTERPRISE RISKS - Corporate Risk Registry (from official filings)
// ============================================================================

export const enterpriseRiskCategories = pgTable("enterprise_risk_categories", {
  id: varchar("id").primaryKey(),
  name: text("name").notNull(),
  subtitle: text("subtitle"),
  icon: text("icon"),
  color: text("color"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertEnterpriseRiskCategorySchema = createInsertSchema(enterpriseRiskCategories).omit({
  createdAt: true,
});

export type InsertEnterpriseRiskCategory = z.infer<typeof insertEnterpriseRiskCategorySchema>;
export type EnterpriseRiskCategory = typeof enterpriseRiskCategories.$inferSelect;

export const enterpriseRisks = pgTable("enterprise_risks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  categoryId: varchar("category_id").notNull().references(() => enterpriseRiskCategories.id),
  name: text("name").notNull(),
  description: text("description"),
  severity: text("severity").default("medium"), // low, medium, high
  trend: text("trend").default("stable"), // improving, stable, worsening
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertEnterpriseRiskSchema = createInsertSchema(enterpriseRisks).omit({
  id: true,
  createdAt: true,
});

export type InsertEnterpriseRisk = z.infer<typeof insertEnterpriseRiskSchema>;
export type EnterpriseRisk = typeof enterpriseRisks.$inferSelect;

export const projects = pgTable("projects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").default("active"),
  projectType: text("project_type").$type<ProjectType | null>(),
  projectBmad: jsonb("project_bmad").$type<ProjectBmadDraft | null>(),
  businessUnitId: varchar("business_unit_id"),
  divisionId: varchar("division_id"), // FK to divisions (added for SAFe hierarchy)
  portfolioId: varchar("portfolio_id"), // FK to portfolios (added for SAFe hierarchy)
  valueStreamId: varchar("value_stream_id"), // FK to value_streams (added for SAFe hierarchy)
  artId: varchar("art_id"), // FK to arts (added for SAFe hierarchy)
  teamId: varchar("team_id"), // FK to teams (added for SAFe hierarchy)
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  priority: text("priority").default("medium"),
  expectedRoi: text("expected_roi"),
  roiValue: text("roi_value"),
  artName: text("art_name"), // Keep for backward compatibility
  portfolioTheme: text("portfolio_theme"), // Keep for backward compatibility
  safeStage: text("safe_stage").default("funnel"),
  currentPi: text("current_pi"),
  totalPis: text("total_pis"),
  velocity: text("velocity"),
  predictability: text("predictability"),
  flowEfficiency: text("flow_efficiency"),
  epicId: text("epic_id"),
  epicName: text("epic_name"),
  epicProgress: text("epic_progress"),
  budgetSpent: text("budget_spent"),
  budgetTotal: text("budget_total"),
  budgetUnit: text("budget_unit").default("$m"),
  okrObjective: text("okr_objective"),
  okrKeyResult: text("okr_key_result"),
  okrProgress: integer("okr_progress"),
  aiRecommendation: text("ai_recommendation"),
  timelineElapsed: integer("timeline_elapsed"),
  timelineTotal: integer("timeline_total"),
  aiSignals: text("ai_signals"),
  proactiveActions: text("proactive_actions"),
  trendData: text("trend_data"),
  piTrend: text("pi_trend"),
  deliverablesDone: integer("deliverables_done"),
  deliverablesTotal: integer("deliverables_total"),
  nextMilestone: text("next_milestone"),
  valueStatus: text("value_status"),
  strategicAlignment: integer("strategic_alignment"),
  aiInsight: text("ai_insight"),
  prediction: text("prediction"),
  keyOutcomes: text("key_outcomes"),
  collaborators: text("collaborators"),
  riskMitigation: text("risk_mitigation"),
  scopeDelivered: integer("scope_delivered"),
  scopeTotal: integer("scope_total"),
  scopeUnit: text("scope_unit"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertProjectSchema = createInsertSchema(projects).omit({
  id: true,
  createdAt: true,
  projectType: true,
  projectBmad: true,
});

export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projects.$inferSelect & {
  recordedDeliveryStatus?: string | null;
  healthTrace?: import("./projectHealth").ProjectHealthTrace;
};

// Immutable, tenant-scoped snapshots of reviewer-created Pacific Life ROI
// scenarios. Both inputs and calculated outputs are captured so historical
// versions cannot drift when the baseline model is refined later.
export const projectReturnScenarios = pgTable("project_return_scenarios", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  version: integer("version").notNull(),
  assumptions: jsonb("assumptions").notNull(),
  baselineAssumptions: jsonb("baseline_assumptions").notNull(),
  model: jsonb("model").notNull(),
  baselineModel: jsonb("baseline_model").notNull(),
  createdBy: varchar("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  projectVersion: uniqueIndex("project_return_scenarios_config_project_version_idx")
    .on(table.configId, table.projectId, table.version),
}));

export type ProjectReturnScenario = typeof projectReturnScenarios.$inferSelect;

// Tenant-local planning inputs are kept separate from finance actuals,
// approvals, and source-evidence records.
export const planningAssumptions = pgTable("planning_assumptions", {
  configId: varchar("config_id").primaryKey(),
  assumptions: jsonb("assumptions").notNull(),
  updatedBy: varchar("updated_by"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Imported FOCUS billing facts are append-only source records, separate from
// modeled project operating costs and the source project records themselves.
export const vroFocusBillingRecords = pgTable("vro_focus_billing_records", {
  id: varchar("id").primaryKey(),
  batchId: varchar("batch_id").notNull(),
  configId: text("config_id").notNull(),
  provider: text("provider").notNull(),
  sourceExportName: text("source_export_name").notNull(),
  sourceRowIndex: integer("source_row_index").notNull(),
  sourceRow: jsonb("source_row").notNull(),
  resource: text("resource").notNull(),
  resourceId: text("resource_id"),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  cost: numeric("cost", { precision: 20, scale: 6 }).notNull(),
  projectId: text("project_id").notNull(),
  serviceHub: text("service_hub").notNull(),
  operatingEntity: text("operating_entity").notNull(),
  mappingApprovedBy: text("mapping_approved_by").notNull(),
  mappingApprovalRationale: text("mapping_approval_rationale").notNull(),
  importedBy: text("imported_by").notNull(),
  importedAt: timestamp("imported_at").defaultNow().notNull(),
}, (table) => ({
  batchIndex: index("vro_focus_billing_batch_idx").on(table.configId, table.batchId),
  projectIndex: index("vro_focus_billing_project_idx").on(table.configId, table.projectId),
}));

// Project Templates - Stores reusable project templates for the ingestion wizard
export const projectTemplates = pgTable("project_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(), // URL-friendly identifier (e.g., "Motor-Pricing-Engine")
  bu: text("bu"), // Business unit
  division: text("division"),
  description: text("description"),
  category: text("category"), // Motor, Non-Motor, Corporate
  templateData: text("template_data").notNull(), // Full JSON template
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertProjectTemplateSchema = createInsertSchema(projectTemplates).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertProjectTemplate = z.infer<typeof insertProjectTemplateSchema>;
export type ProjectTemplate = typeof projectTemplates.$inferSelect;

export const features = pgTable("features", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").default("backlog"),
  storyPoints: text("story_points"),
  completedPoints: text("completed_points"),
  priority: text("priority").default("medium"),
  targetPi: text("target_pi"),
  acceptanceCriteria: text("acceptance_criteria"),
  wsjfScore: text("wsjf_score"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertFeatureSchema = createInsertSchema(features).omit({
  id: true,
  createdAt: true,
});

export type InsertFeature = z.infer<typeof insertFeatureSchema>;
export type Feature = typeof features.$inferSelect;

export const stories = pgTable("stories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  featureId: varchar("feature_id").notNull(),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").default("backlog"),
  storyPoints: text("story_points"),
  sprint: text("sprint"),
  assignedTeam: text("assigned_team"),
  acceptanceCriteria: text("acceptance_criteria"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertStorySchema = createInsertSchema(stories).omit({
  id: true,
  createdAt: true,
});

export type InsertStory = z.infer<typeof insertStorySchema>;
export type Story = typeof stories.$inferSelect;

export const tasks = pgTable("tasks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  storyId: varchar("story_id").notNull(),
  featureId: varchar("feature_id").notNull(),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").default("todo"),
  effortHours: text("effort_hours"),
  assignee: text("assignee"),
  skills: text("skills"),
  priority: text("priority").default("medium"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertTaskSchema = createInsertSchema(tasks).omit({
  id: true,
  createdAt: true,
});

export type InsertTask = z.infer<typeof insertTaskSchema>;
export type Task = typeof tasks.$inferSelect;

export const resources = pgTable("resources", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  allocation: text("allocation"),
  team: text("team"),
  skills: text("skills"),
  costRate: text("cost_rate"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertResourceSchema = createInsertSchema(resources).omit({
  id: true,
  createdAt: true,
});

export type InsertResource = z.infer<typeof insertResourceSchema>;
export type Resource = typeof resources.$inferSelect;

export const milestones = pgTable("milestones", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  targetDate: timestamp("target_date"),
  status: text("status").default("pending"),
  deliverables: text("deliverables"),
  piNumber: text("pi_number"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMilestoneSchema = createInsertSchema(milestones).omit({
  id: true,
  createdAt: true,
});

export type InsertMilestone = z.infer<typeof insertMilestoneSchema>;
export type Milestone = typeof milestones.$inferSelect;

export const dependencies = pgTable("dependencies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  dependencyType: text("dependency_type").default("related"),
  status: text("status").default("green"),
  description: text("description"),
  targetProjectId: varchar("target_project_id"),
  impactIfDelayed: text("impact_if_delayed"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDependencySchema = createInsertSchema(dependencies).omit({
  id: true,
  createdAt: true,
});

export type InsertDependency = z.infer<typeof insertDependencySchema>;
export type Dependency = typeof dependencies.$inferSelect;

export const projectFinancials = pgTable("project_financials", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").notNull().unique(),
  capitalex: text("capitalex"),
  opex: text("opex"),
  contingency: text("contingency"),
  npv: text("npv"),
  irr: text("irr"),
  paybackMonths: text("payback_months"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertProjectFinancialsSchema = createInsertSchema(projectFinancials).omit({
  id: true,
  createdAt: true,
});

export type InsertProjectFinancials = z.infer<typeof insertProjectFinancialsSchema>;
export type ProjectFinancials = typeof projectFinancials.$inferSelect;

export const risks = pgTable("risks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: varchar("project_id").notNull(),
  name: text("name").notNull(),
  probability: text("probability").default("medium"),
  impact: text("impact").default("medium"),
  status: text("status").default("open"),
  mitigation: text("mitigation"),
  owner: text("owner"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertRiskSchema = createInsertSchema(risks).omit({
  id: true,
  createdAt: true,
});

export type InsertRisk = z.infer<typeof insertRiskSchema>;
export type Risk = typeof risks.$inferSelect;

export const policyBusinessUnitLinks = pgTable("policy_business_unit_links", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  policyId: varchar("policy_id").notNull(),
  businessUnitId: varchar("business_unit_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPolicyBusinessUnitLinkSchema = createInsertSchema(policyBusinessUnitLinks).omit({
  id: true,
  createdAt: true,
});

export type InsertPolicyBusinessUnitLink = z.infer<typeof insertPolicyBusinessUnitLinkSchema>;
export type PolicyBusinessUnitLink = typeof policyBusinessUnitLinks.$inferSelect;

export const policyProjectLinks = pgTable("policy_project_links", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  policyId: varchar("policy_id").notNull(),
  projectId: varchar("project_id").notNull(),
  impactLevel: text("impact_level").default("medium"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPolicyProjectLinkSchema = createInsertSchema(policyProjectLinks).omit({
  id: true,
  createdAt: true,
});

export type InsertPolicyProjectLink = z.infer<typeof insertPolicyProjectLinkSchema>;
export type PolicyProjectLink = typeof policyProjectLinks.$inferSelect;

// Agent Memory System - Stores agent actions, learnings, and patterns
export const agentMemory = pgTable("agent_memory", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  agentId: text("agent_id").notNull(),
  memoryType: text("memory_type").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  targetName: text("target_name"),
  content: text("content").notNull(),
  confidence: text("confidence").default("0.75"),
  metadata: text("metadata"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAgentMemorySchema = createInsertSchema(agentMemory).omit({
  id: true,
  createdAt: true,
});

export type InsertAgentMemory = z.infer<typeof insertAgentMemorySchema>;
export type AgentMemory = typeof agentMemory.$inferSelect;

// Agent Task Queue - For orchestration layer
export const agentTaskQueue = pgTable("agent_task_queue", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  assignedAgent: text("assigned_agent").notNull(),
  taskType: text("task_type").notNull(),
  priority: text("priority").default("medium"),
  status: text("status").default("pending"),
  targetType: text("target_type"),
  targetId: text("target_id"),
  targetName: text("target_name"),
  description: text("description").notNull(),
  reasoning: text("reasoning"),
  delegatedBy: text("delegated_by"),
  conflictsWith: text("conflicts_with"),
  configId: text("config_id"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAgentTaskQueueSchema = createInsertSchema(agentTaskQueue).omit({
  id: true,
  createdAt: true,
  resolvedAt: true,
});

export type InsertAgentTaskQueue = z.infer<typeof insertAgentTaskQueueSchema>;
export type AgentTaskQueue = typeof agentTaskQueue.$inferSelect;

// Learned Patterns - Historical pattern detection
export const agentPatterns = pgTable("agent_patterns", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  patternType: text("pattern_type").notNull(),
  targetType: text("target_type").notNull(),
  targetIdentifier: text("target_identifier").notNull(),
  description: text("description").notNull(),
  occurrences: text("occurrences").default("1"),
  confidence: text("confidence").default("0.5"),
  lastObserved: timestamp("last_observed").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
  configId: text("config_id"),
});

export const insertAgentPatternSchema = createInsertSchema(agentPatterns).omit({
  id: true,
  createdAt: true,
  lastObserved: true,
});

export type InsertAgentPattern = z.infer<typeof insertAgentPatternSchema>;
export type AgentPattern = typeof agentPatterns.$inferSelect;

// Project Metrics - Database-backed metrics for reactive monitoring
export const projectMetrics = pgTable("project_metrics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  projectId: text("project_id").notNull(),
  projectName: text("project_name").notNull(),
  metricKey: text("metric_key").notNull(), // spi, cpi, okr_progress, change_adoption, sprint_velocity
  metricName: text("metric_name").notNull(),
  currentValue: text("current_value").notNull(), // Stored as text, parsed as decimal
  previousValue: text("previous_value"), // For change detection
  threshold: text("threshold").notNull(), // Warning threshold
  criticalThreshold: text("critical_threshold"), // Critical threshold
  direction: text("direction").default("higher_is_better"), // higher_is_better, lower_is_better
  unit: text("unit").default("decimal"), // decimal, percentage, days, currency
  agentOwner: text("agent_owner").notNull(), // finops, planning, okr, ocm, tmo
  lastUpdated: timestamp("last_updated").defaultNow(),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertProjectMetricSchema = createInsertSchema(projectMetrics).omit({
  id: true,
  createdAt: true,
  lastUpdated: true,
});

export type InsertProjectMetric = z.infer<typeof insertProjectMetricSchema>;
export type ProjectMetric = typeof projectMetrics.$inferSelect;

// Risk Interventions - AI-detected risks requiring human decision
export const interventions = pgTable("interventions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: text("type").notNull(), // dependency, budget, timeline, resource, quality
  severity: text("severity").notNull(), // critical, high, medium
  title: text("title").notNull(),
  description: text("description").notNull(),
  projectId: text("project_id"),
  projectName: text("project_name"),
  confidence: text("confidence").default("0.85"),
  suggestedAction: text("suggested_action").notNull(),
  impact: text("impact"),
  status: text("status").default("pending"), // pending, approved, dismissed, executing, modeled (non-actionable planning prompt)
  agentSource: text("agent_source").notNull(), // Which agent detected this
  isAutonomous: text("is_autonomous").default("false"), // true if created by agent without human input
  selfApproved: text("self_approved").default("false"), // true if agent self-approved (full autonomy)
  triggerSource: text("trigger_source").default("manual"), // metric_breach, agent_detection, agent_escalation, manual, modeled_planning
  escalatedFromAgentId: text("escalated_from_agent_id"), // If escalated from another agent
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at"),
  dismissedBy: text("dismissed_by"),
  dismissedAt: timestamp("dismissed_at"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => ({
  configCreatedAtIdx: index("interventions_config_created_idx")
    .on(table.configId, table.createdAt),
  configStatusCreatedAtIdx: index("interventions_config_status_created_idx")
    .on(table.configId, table.status, table.createdAt),
}));

export const insertInterventionSchema = createInsertSchema(interventions).omit({
  id: true,
  createdAt: true,
  approvedAt: true,
  dismissedAt: true,
});

export type InsertIntervention = z.infer<typeof insertInterventionSchema>;
export type Intervention = typeof interventions.$inferSelect;

export const businessCases = pgTable("business_cases", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().default("default"),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category"),
  divisionId: text("division_id"),
  divisionName: text("division_name"),
  status: text("status").default("draft"),
  riskLevel: text("risk_level").default("medium"),
  investment: text("investment"),
  expectedRoi: text("expected_roi"),
  npv: text("npv"),
  irr: text("irr"),
  paybackPeriod: text("payback_period"),
  aiScore: text("ai_score"),
  goNoGoScore: text("go_no_go_score"),
  healthFlags: text("health_flags").array(),
  competitiveContext: text("competitive_context"),
  regulatoryImpact: text("regulatory_impact"),
  nextMilestone: text("next_milestone"),
  source: text("source"),
  sponsor: text("sponsor"),
  score: integer("score"),
  strategicAlignment: integer("strategic_alignment"),
  governanceStage: text("governance_stage"),
  benefitCategories: jsonb("benefit_categories"),
  investmentBreakdown: jsonb("investment_breakdown"),
  goNoGoCriteria: jsonb("go_no_go_criteria"),
  stakeholderFeedback: jsonb("stakeholder_feedback"),
  pipelineSchedule: jsonb("pipeline_schedule"),
  aiRecommendations: jsonb("ai_recommendations"),
  linkedProjects: text("linked_projects").array(),
  aiopsLlmEstimate: jsonb("aiops_llm_estimate"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertBusinessCaseSchema = createInsertSchema(businessCases).omit({
  id: true,
  createdAt: true,
});

export type InsertBusinessCase = z.infer<typeof insertBusinessCaseSchema>;
export type BusinessCase = typeof businessCases.$inferSelect;

export const businessCaseLifecycles = pgTable("business_case_lifecycles", {
  configId: text("config_id").notNull().references(() => whiteLabelConfigs.id, { onDelete: "cascade" }),
  businessCaseId: varchar("business_case_id").notNull().references(() => businessCases.id, { onDelete: "cascade" }),
  state: jsonb("state").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  pk: primaryKey({ columns: [table.configId, table.businessCaseId] }),
  tenant: index("business_case_lifecycles_tenant_idx").on(table.configId, table.updatedAt),
}));

const byteaBuffer = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const businessCaseDocuments = pgTable("business_case_documents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().references(() => whiteLabelConfigs.id, { onDelete: "cascade" }),
  businessCaseId: varchar("business_case_id").notNull().references(() => businessCases.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSize: integer("file_size").notNull(),
  pageCount: integer("page_count"),
  extractedText: text("extracted_text").notNull(),
  fileData: byteaBuffer("file_data"),
  uploadedBy: text("uploaded_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  caseDocuments: index("business_case_documents_case_idx").on(table.configId, table.businessCaseId, table.createdAt),
}));

export const businessCaseDocumentUploads = pgTable("business_case_document_uploads", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().references(() => whiteLabelConfigs.id, { onDelete: "cascade" }),
  uploadedBy: text("uploaded_by").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSize: integer("file_size").notNull(),
  pageCount: integer("page_count"),
  extractedText: text("extracted_text").notNull(),
  fileData: byteaBuffer("file_data").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  actorUploads: index("business_case_document_uploads_actor_idx").on(table.configId, table.uploadedBy, table.createdAt),
}));

// Agent Discussions - Multi-agent collaboration threads
export const agentDiscussions = pgTable("agent_discussions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  topic: text("topic").notNull(),
  projectId: text("project_id"),
  projectName: text("project_name"),
  priority: text("priority").default("medium"),
  status: text("status").default("active"),
  consensusReached: text("consensus_reached").default("false"),
  resolution: text("resolution"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
});

export const insertAgentDiscussionSchema = createInsertSchema(agentDiscussions).omit({
  id: true,
  createdAt: true,
  resolvedAt: true,
});

export type InsertAgentDiscussion = z.infer<typeof insertAgentDiscussionSchema>;
export type AgentDiscussion = typeof agentDiscussions.$inferSelect;

// Discussion Messages - Individual agent contributions to a discussion
export const discussionMessages = pgTable("discussion_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  discussionId: varchar("discussion_id").notNull(),
  agentId: text("agent_id").notNull(), // planning, finops, governance, tmo, etc.
  agentName: text("agent_name").notNull(),
  messageType: text("message_type").notNull(), // analysis, recommendation, question, agreement, action
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDiscussionMessageSchema = createInsertSchema(discussionMessages).omit({
  id: true,
  createdAt: true,
});

export type InsertDiscussionMessage = z.infer<typeof insertDiscussionMessageSchema>;
export type DiscussionMessage = typeof discussionMessages.$inferSelect;

// Agent Activity Log - Real-time log of autonomous agent actions
export const agentActivityLog = pgTable("agent_activity_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  eventType: text("event_type").notNull(),
  primaryAgentId: text("primary_agent_id").notNull(),
  primaryAgentName: text("primary_agent_name").notNull(),
  secondaryAgentId: text("secondary_agent_id"),
  secondaryAgentName: text("secondary_agent_name"),
  interventionId: text("intervention_id"),
  summary: text("summary").notNull(),
  details: text("details"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAgentActivityLogSchema = createInsertSchema(agentActivityLog).omit({
  id: true,
  createdAt: true,
});

export type InsertAgentActivityLog = z.infer<typeof insertAgentActivityLogSchema>;
export type AgentActivityLog = typeof agentActivityLog.$inferSelect;

// Alerts - System alerts and notifications from agents and integrations
export const alerts = pgTable("alerts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  message: text("message").notNull(),
  severity: text("severity").default("medium"), // critical, high, medium, low, info
  category: text("category").default("system"), // system, sync, agent, risk, budget, schedule, quality
  status: text("status").default("active"), // active, acknowledged, resolved, dismissed
  source: text("source"), // which agent or system generated it
  sourceEntityType: text("source_entity_type"), // project, feature, story, task, etc.
  sourceEntityId: text("source_entity_id"),
  metadata: text("metadata"), // JSON with additional alert context
  acknowledgedBy: text("acknowledged_by"),
  acknowledgedAt: timestamp("acknowledged_at"),
  resolvedBy: text("resolved_by"),
  resolvedAt: timestamp("resolved_at"),
  expiresAt: timestamp("expires_at"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAlertSchema = createInsertSchema(alerts).omit({
  id: true,
  createdAt: true,
});

export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Alert = typeof alerts.$inferSelect;

// OKRs - Objectives and Key Results with source attribution
export const okrs = pgTable("okrs", {
  id: varchar("id").primaryKey(),
  objective: text("objective").notNull(),
  businessUnitId: text("business_unit_id"),
  strategicPriority: text("strategic_priority").default("high"), // critical, high, medium
  owner: text("owner"),
  overallProgress: text("overall_progress").default("0"),
  status: text("status").default("active"), // active, completed, at-risk
  dataSource: text("data_source"),
  dataSourceUrl: text("data_source_url"), // URL to source document
  dataSourceDate: text("data_source_date"), // Date of source data
  fiscalYear: text("fiscal_year"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertOkrSchema = createInsertSchema(okrs).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertOkr = z.infer<typeof insertOkrSchema>;
export type Okr = typeof okrs.$inferSelect;

// Key Results - Individual measurable results for OKRs
export const keyResults = pgTable("key_results", {
  id: varchar("id").primaryKey(),
  okrId: varchar("okr_id").notNull().references(() => okrs.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  metricName: text("metric_name"),
  currentValue: text("current_value"),
  targetValue: text("target_value"),
  baselineValue: text("baseline_value"),
  unit: text("unit").default("%"),
  progress: text("progress").default("0"),
  trend: text("trend").default("stable"), // up, down, stable
  dataSource: text("data_source"),
  dataSourceUrl: text("data_source_url"),
  lastMeasuredDate: text("last_measured_date"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertKeyResultSchema = createInsertSchema(keyResults).omit({
  createdAt: true,
});

export type InsertKeyResult = z.infer<typeof insertKeyResultSchema>;
export type KeyResult = typeof keyResults.$inferSelect;

// Immutable disclosure previews and attributable review decisions.
export const allianzReportOkrUpdates = pgTable("allianz_report_okr_updates", {
  id: text("id").primaryKey(),
  configId: text("config_id").notNull().references(() => whiteLabelConfigs.id, { onDelete: "cascade" }),
  state: jsonb("state").$type<import("./allianzReportUpdates").ReportUpdateRecord>().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// KPIs - Key Performance Indicators with source attribution
export const kpis = pgTable("kpis", {
  id: varchar("id").primaryKey(),
  projectId: text("project_id"),
  businessUnitId: text("business_unit_id"),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category"),
  currentValue: text("current_value"),
  targetValue: text("target_value"),
  baselineValue: text("baseline_value"),
  unit: text("unit").default("%"),
  trend: text("trend").default("stable"),
  weight: text("weight").default("1"),
  dataSource: text("data_source"),
  dataSourceUrl: text("data_source_url"),
  dataSourceDate: text("data_source_date"),
  measurementFrequency: text("measurement_frequency").default("quarterly"),
  lastMeasuredDate: text("last_measured_date"),
  improvementDirection: text("improvement_direction", { enum: ["higher", "lower"] }),
  reportingPeriod: text("reporting_period"),
  entryOrigin: text("entry_origin").notNull().default("source_fed"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertKpiSchema = createInsertSchema(kpis).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertKpi = z.infer<typeof insertKpiSchema>;
export type Kpi = typeof kpis.$inferSelect;

// Full snapshots preserve evidence even when the latest record is corrected.
// No cascading foreign keys: history must survive removal of its live record.
export const kpiChangeHistory = pgTable("kpi_change_history", {
  id: varchar("id").primaryKey(),
  configId: text("config_id").notNull(),
  kpiId: text("kpi_id").notNull(),
  changeKind: text("change_kind").notNull(),
  changeReason: text("change_reason").notNull(),
  actorId: text("actor_id"),
  before: jsonb("before_snapshot").$type<Kpi>(),
  after: jsonb("after_snapshot").$type<Kpi>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("kpi_change_history_tenant_kpi_time").on(
    table.configId, table.kpiId, table.createdAt.desc(), table.id.desc(),
  ),
]);
export type KpiChangeHistory = typeof kpiChangeHistory.$inferSelect;
export interface KpiChangeActor {
  actorId: string | null;
  changeReason: string;
}

// Interactive project entry is deliberately stricter than reported/imported
// facts. Do not apply these constraints retroactively to sourced business KPIs.
const kpiEntryText = z.string().trim().min(1, "Must not be blank");
const kpiEntryDecimal = kpiEntryText.refine(
  (value) => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) && Number.isFinite(Number(value)),
  "Must be a finite decimal string",
);
export const projectKpiFieldsSchema = z.object({
  projectId: kpiEntryText,
  businessUnitId: kpiEntryText.nullable(),
  name: kpiEntryText,
  unit: kpiEntryText,
  currentValue: kpiEntryDecimal.nullable(),
  targetValue: kpiEntryDecimal,
  dataSource: kpiEntryText,
  dataSourceUrl: z.string().trim().url().refine(
    (value) => /^https?:\/\//i.test(value), "Must be an HTTP(S) URL",
  ).nullable().optional(),
  improvementDirection: z.enum(["higher", "lower"]),
  reportingPeriod: kpiEntryText,
  description: kpiEntryText.nullable().optional(),
  category: kpiEntryText.nullable().optional(),
  baselineValue: kpiEntryDecimal.nullable().optional(),
  measurementFrequency: kpiEntryText.nullable().optional(),
}).strict();
export const ownerEnteredKpiBaseSchema = z.object({
  scope: z.enum(["organization", "business-segment", "project"]),
  projectId: kpiEntryText.nullable(),
  businessUnitId: kpiEntryText.nullable(),
  name: kpiEntryText,
  unit: kpiEntryText,
  currentValue: kpiEntryDecimal.nullable(),
  targetValue: kpiEntryDecimal,
  dataSource: kpiEntryText,
  dataSourceUrl: z.string().trim().url().refine(
    (value) => /^https?:\/\//i.test(value), "Must be an HTTP(S) URL",
  ).nullable().optional(),
  improvementDirection: z.enum(["higher", "lower"]),
  reportingPeriod: kpiEntryText,
  description: kpiEntryText.nullable().optional(),
  category: kpiEntryText.nullable().optional(),
  baselineValue: kpiEntryDecimal.nullable().optional(),
  measurementFrequency: kpiEntryText.nullable().optional(),
}).strict();
const refineOwnerKpiScope = (value: z.infer<typeof ownerEnteredKpiBaseSchema>, context: z.RefinementCtx) => {
  const mismatch =
    (value.scope === "project" && !value.projectId) ||
    (value.scope === "business-segment" && (!value.businessUnitId || value.projectId !== null)) ||
    (value.scope === "organization" && (value.projectId !== null || value.businessUnitId !== null));
  if (mismatch) context.addIssue({
    code: z.ZodIssueCode.custom,
    message: "Project, segment, and organization scope must match the selected owner IDs.",
    path: ["scope"],
  });
};
export const ownerEnteredKpiFieldsSchema = ownerEnteredKpiBaseSchema.superRefine(refineOwnerKpiScope);
export const createProjectKpiSchema = projectKpiFieldsSchema.extend({
  id: kpiEntryText.max(200).optional(),
});
export const updateProjectKpiSchema = projectKpiFieldsSchema.partial().extend({
  changeReason: kpiEntryText.max(2000),
}).refine(
  (value) => Object.keys(value).some((key) => key !== "changeReason"), "At least one KPI field is required",
);
export const createOwnerEnteredKpiSchema = ownerEnteredKpiBaseSchema.extend({
  id: kpiEntryText.max(200).optional(),
}).superRefine(refineOwnerKpiScope);
export const updateOwnerEnteredKpiSchema = ownerEnteredKpiBaseSchema.omit({ scope: true }).partial().extend({
  changeReason: kpiEntryText.max(2000),
}).refine(
  (value) => Object.keys(value).some((key) => key !== "changeReason"), "At least one KPI field is required",
);

// ============================================================================
// SAFe ONTOLOGY HIERARCHY - Complete Well-Architected Model
// Portfolio → Value Stream → ART → Team → PI → Epic → Capability → Feature → Story → Task
// ============================================================================

// Strategic Themes - High-level business objectives that guide portfolio investment
export const strategicThemes = pgTable("strategic_themes", {
  id: varchar("id").primaryKey(),
  portfolioId: varchar("portfolio_id"),
  name: text("name").notNull(),
  description: text("description"),
  timeHorizon: text("time_horizon").default("3-year"), // 1-year, 3-year, 5-year
  budgetAllocation: text("budget_allocation"), // % of portfolio budget
  status: text("status").default("active"), // active, retired, planned
  linkedOkrIds: text("linked_okr_ids"), // JSON array of OKR ids
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertStrategicThemeSchema = createInsertSchema(strategicThemes).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertStrategicTheme = z.infer<typeof insertStrategicThemeSchema>;
export type StrategicTheme = typeof strategicThemes.$inferSelect;

// Portfolios - Top level of SAFe hierarchy
export const portfolios = pgTable("portfolios", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  vision: text("vision"),
  strategicThemes: text("strategic_themes"), // JSON array of themes
  owner: text("owner"),
  status: text("status").default("active"), // active, planning, closed
  budgetAllocation: text("budget_allocation"),
  budgetUnit: text("budget_unit").default("$M"),
  fiscalYear: text("fiscal_year"),
  // External sync fields
  externalSystem: text("external_system"), // jira, azure-devops, servicenow, etc.
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"), // none, synced, pending, error
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertPortfolioSchema = createInsertSchema(portfolios).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertPortfolio = z.infer<typeof insertPortfolioSchema>;
export type Portfolio = typeof portfolios.$inferSelect;

// Value Streams - Flow of value through the portfolio
export const valueStreams = pgTable("value_streams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  portfolioId: varchar("portfolio_id").references(() => portfolios.id),
  name: text("name").notNull(),
  description: text("description"),
  type: text("type").default("operational"), // operational, development
  customerSegment: text("customer_segment"),
  valueProposition: text("value_proposition"),
  owner: text("owner"),
  status: text("status").default("active"),
  leadTime: text("lead_time"), // Average lead time in days
  throughput: text("throughput"), // Items delivered per PI
  // External sync fields
  externalSystem: text("external_system"),
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertValueStreamSchema = createInsertSchema(valueStreams).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertValueStream = z.infer<typeof insertValueStreamSchema>;
export type ValueStream = typeof valueStreams.$inferSelect;

// Agile Release Trains (ARTs) - Long-lived team of agile teams
export const arts = pgTable("arts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  valueStreamId: varchar("value_stream_id").references(() => valueStreams.id),
  portfolioId: varchar("portfolio_id").references(() => portfolios.id),
  name: text("name").notNull(),
  description: text("description"),
  releaseTrainEngineer: text("release_train_engineer"), // RTE name
  productManager: text("product_manager"),
  systemArchitect: text("system_architect"),
  status: text("status").default("active"),
  piCadence: text("pi_cadence").default("10 weeks"), // Typical PI duration
  teamCount: text("team_count"),
  velocity: text("velocity"), // Average story points per PI
  predictability: text("predictability"), // % of committed work delivered
  // External sync fields
  externalSystem: text("external_system"),
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertArtSchema = createInsertSchema(arts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertArt = z.infer<typeof insertArtSchema>;
export type Art = typeof arts.$inferSelect;

// Teams - Agile teams within an ART
export const teams = pgTable("teams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  artId: varchar("art_id").references(() => arts.id),
  name: text("name").notNull(),
  description: text("description"),
  type: text("type").default("feature"), // feature, platform, enabler, shared-services
  scrumMaster: text("scrum_master"),
  productOwner: text("product_owner"),
  techLead: text("tech_lead"),
  memberCount: text("member_count"),
  capacity: text("capacity"), // Story points per sprint
  velocity: text("velocity"), // Average story points delivered
  sprintLength: text("sprint_length").default("2 weeks"),
  status: text("status").default("active"),
  skills: text("skills"), // JSON array of team skills
  // External sync fields
  externalSystem: text("external_system"),
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertTeamSchema = createInsertSchema(teams).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type Team = typeof teams.$inferSelect;

// Program Increments (PIs) - Planning and execution timebox
export const programIncrements = pgTable("program_increments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  artId: varchar("art_id").references(() => arts.id),
  name: text("name").notNull(), // e.g., "PI 2025.1"
  description: text("description"),
  piNumber: text("pi_number"), // e.g., "2025.1"
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  ipIterationStart: timestamp("ip_iteration_start"), // Innovation & Planning iteration
  ipIterationEnd: timestamp("ip_iteration_end"),
  status: text("status").default("planning"), // planning, executing, complete
  objectives: text("objectives"), // JSON array of PI objectives
  committedPoints: text("committed_points"),
  deliveredPoints: text("delivered_points"),
  predictability: text("predictability"), // delivered/committed %
  businessValue: text("business_value"), // Total business value delivered
  // External sync fields
  externalSystem: text("external_system"),
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertProgramIncrementSchema = createInsertSchema(programIncrements).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertProgramIncrement = z.infer<typeof insertProgramIncrementSchema>;
export type ProgramIncrement = typeof programIncrements.$inferSelect;

// Epics - Large initiatives spanning multiple PIs
export const epics = pgTable("epics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  portfolioId: varchar("portfolio_id").references(() => portfolios.id),
  valueStreamId: varchar("value_stream_id").references(() => valueStreams.id),
  name: text("name").notNull(),
  description: text("description"),
  type: text("type").default("business"), // business, enabler
  status: text("status").default("funnel"), // funnel, analyzing, backlog, implementing, done
  owner: text("owner"),
  hypothesis: text("hypothesis"), // Lean business case hypothesis
  expectedOutcome: text("expected_outcome"),
  acceptanceCriteria: text("acceptance_criteria"),
  estimatedSize: text("estimated_size"), // T-shirt size or story points
  wsjfScore: text("wsjf_score"), // Weighted Shortest Job First
  mvp: text("mvp"), // Minimum viable product definition
  // Financial lean business case
  estimatedCost: text("estimated_cost"),
  estimatedBenefit: text("estimated_benefit"),
  budgetUnit: text("budget_unit").default("$M"),
  targetPi: text("target_pi"), // Target PI for completion
  actualPi: text("actual_pi"), // Actual PI completed
  progress: text("progress").default("0"),
  // External sync fields
  externalSystem: text("external_system"),
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertEpicSchema = createInsertSchema(epics).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertEpic = z.infer<typeof insertEpicSchema>;
export type Epic = typeof epics.$inferSelect;

// Capabilities - Large solution-level behaviors (Solution Train level)
export const capabilities = pgTable("capabilities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  epicId: varchar("epic_id").references(() => epics.id),
  valueStreamId: varchar("value_stream_id").references(() => valueStreams.id),
  name: text("name").notNull(),
  description: text("description"),
  type: text("type").default("business"), // business, enabler
  status: text("status").default("funnel"),
  owner: text("owner"),
  storyPoints: text("story_points"),
  completedPoints: text("completed_points"),
  wsjfScore: text("wsjf_score"),
  targetPi: text("target_pi"),
  acceptanceCriteria: text("acceptance_criteria"),
  // External sync fields
  externalSystem: text("external_system"),
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertCapabilitySchema = createInsertSchema(capabilities).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertCapability = z.infer<typeof insertCapabilitySchema>;
export type Capability = typeof capabilities.$inferSelect;

// Sprints/Iterations - Time-boxed development cycles
export const sprints = pgTable("sprints", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  programIncrementId: varchar("program_increment_id").references(() => programIncrements.id),
  teamId: varchar("team_id").references(() => teams.id),
  name: text("name").notNull(), // e.g., "Sprint 2025.1.3"
  sprintNumber: text("sprint_number"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  goal: text("goal"),
  status: text("status").default("planning"), // planning, active, complete
  plannedPoints: text("planned_points"),
  completedPoints: text("completed_points"),
  velocity: text("velocity"),
  // External sync fields
  externalSystem: text("external_system"),
  externalId: text("external_id"),
  externalUrl: text("external_url"),
  lastSyncAt: timestamp("last_sync_at"),
  syncStatus: text("sync_status").default("none"),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSprintSchema = createInsertSchema(sprints).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastSyncAt: true,
});

export type InsertSprint = z.infer<typeof insertSprintSchema>;
export type Sprint = typeof sprints.$inferSelect;

// ============================================================================
// MCP ADAPTER & INTEGRATION CONFIGURATION
// ============================================================================

// Source Systems - External PPM tools that can sync with our ontology
export const sourceSystems = pgTable("source_systems", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(), // e.g., "Corporate Jira", "Azure DevOps Prod"
  type: text("type").notNull(), // jira, azure-devops, servicenow, asana, monday, confluence
  baseUrl: text("base_url"), // e.g., "https://company.atlassian.net"
  authType: text("auth_type").default("api_key"), // api_key, oauth2, basic, pat
  status: text("status").default("disconnected"), // connected, disconnected, error
  lastConnectedAt: timestamp("last_connected_at"),
  syncFrequency: text("sync_frequency").default("hourly"), // realtime, hourly, daily, manual
  syncDirection: text("sync_direction").default("bidirectional"), // inbound, outbound, bidirectional
  defaultPortfolioId: varchar("default_portfolio_id"),
  capabilities: text("capabilities"), // JSON array: ["projects", "issues", "sprints", "users"]
  mcpServerEndpoint: text("mcp_server_endpoint"), // MCP server URL for this source
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSourceSystemSchema = createInsertSchema(sourceSystems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastConnectedAt: true,
});

export type InsertSourceSystem = z.infer<typeof insertSourceSystemSchema>;
export type SourceSystem = typeof sourceSystems.$inferSelect;

// MCP Adapters - Configuration for Model Context Protocol servers
export const mcpAdapters = pgTable("mcp_adapters", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sourceSystemId: varchar("source_system_id").references(() => sourceSystems.id),
  name: text("name").notNull(),
  adapterType: text("adapter_type").notNull(), // jira-mcp, azure-devops-mcp, servicenow-mcp
  version: text("version").default("1.0.0"),
  serverUrl: text("server_url"), // MCP server endpoint
  status: text("status").default("inactive"), // active, inactive, error
  supportedTools: text("supported_tools"), // JSON array of MCP tools available
  supportedResources: text("supported_resources"), // JSON array of MCP resources
  configuration: text("configuration"), // JSON config for the adapter
  lastHealthCheck: timestamp("last_health_check"),
  healthStatus: text("health_status").default("unknown"), // healthy, degraded, unhealthy, unknown
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertMcpAdapterSchema = createInsertSchema(mcpAdapters).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  lastHealthCheck: true,
});

export type InsertMcpAdapter = z.infer<typeof insertMcpAdapterSchema>;
export type McpAdapter = typeof mcpAdapters.$inferSelect;

// Field Mappings - Map external fields to SAFe ontology
export const fieldMappings = pgTable("field_mappings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sourceSystemId: varchar("source_system_id").references(() => sourceSystems.id),
  name: text("name").notNull(), // Human-readable mapping name
  sourceEntityType: text("source_entity_type").notNull(), // e.g., "issue", "project", "sprint"
  sourceFieldPath: text("source_field_path").notNull(), // e.g., "fields.customfield_10001"
  targetEntityType: text("target_entity_type").notNull(), // portfolio, valueStream, art, epic, feature, story, task
  targetFieldPath: text("target_field_path").notNull(), // e.g., "wsjfScore", "storyPoints"
  transformType: text("transform_type").default("direct"), // direct, lookup, formula, custom
  transformConfig: text("transform_config"), // JSON config for transformation
  isRequired: text("is_required").default("false"),
  defaultValue: text("default_value"),
  validationRules: text("validation_rules"), // JSON array of validation rules
  status: text("status").default("active"), // active, disabled
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertFieldMappingSchema = createInsertSchema(fieldMappings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertFieldMapping = z.infer<typeof insertFieldMappingSchema>;
export type FieldMapping = typeof fieldMappings.$inferSelect;

// Ingestion Jobs - Track data import/sync operations
export const ingestionJobs = pgTable("ingestion_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sourceSystemId: varchar("source_system_id").references(() => sourceSystems.id),
  jobType: text("job_type").notNull(), // full_sync, incremental, file_import, webhook
  status: text("status").default("pending"), // pending, running, completed, failed, cancelled
  triggerType: text("trigger_type").default("manual"), // manual, scheduled, webhook
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  itemsProcessed: text("items_processed").default("0"),
  itemsCreated: text("items_created").default("0"),
  itemsUpdated: text("items_updated").default("0"),
  itemsSkipped: text("items_skipped").default("0"),
  itemsFailed: text("items_failed").default("0"),
  errorLog: text("error_log"), // JSON array of errors
  sourceData: text("source_data"), // Original file path or API response summary
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertIngestionJobSchema = createInsertSchema(ingestionJobs).omit({
  id: true,
  createdAt: true,
  startedAt: true,
  completedAt: true,
});

export type InsertIngestionJob = z.infer<typeof insertIngestionJobSchema>;
export type IngestionJob = typeof ingestionJobs.$inferSelect;

// Staging Table - Temporary storage for uploaded/imported data before mapping
export const stagingRecords = pgTable("staging_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ingestionJobId: varchar("ingestion_job_id").references(() => ingestionJobs.id),
  sourceEntityType: text("source_entity_type").notNull(),
  sourceEntityId: text("source_entity_id"),
  rawData: text("raw_data").notNull(), // JSON of original record
  mappedData: text("mapped_data"), // JSON after field mapping applied
  targetEntityType: text("target_entity_type"),
  targetEntityId: text("target_entity_id"), // ID in our ontology if matched
  status: text("status").default("pending"), // pending, validated, mapped, imported, error
  validationErrors: text("validation_errors"), // JSON array of validation errors
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertStagingRecordSchema = createInsertSchema(stagingRecords).omit({
  id: true,
  createdAt: true,
});

export type InsertStagingRecord = z.infer<typeof insertStagingRecordSchema>;
export type StagingRecord = typeof stagingRecords.$inferSelect;

// Sync Audit Log - Track all sync operations for traceability
export const syncAuditLog = pgTable("sync_audit_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sourceSystemId: varchar("source_system_id"),
  ingestionJobId: varchar("ingestion_job_id"),
  operation: text("operation").notNull(), // create, update, delete, link
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  externalEntityType: text("external_entity_type"),
  externalEntityId: text("external_entity_id"),
  changeDetails: text("change_details"), // JSON of field changes
  status: text("status").default("success"), // success, failed, conflict
  conflictResolution: text("conflict_resolution"), // How conflict was resolved
  performedBy: text("performed_by"), // User or system that performed the operation
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSyncAuditLogSchema = createInsertSchema(syncAuditLog).omit({
  id: true,
  createdAt: true,
});

export type InsertSyncAuditLog = z.infer<typeof insertSyncAuditLogSchema>;
export type SyncAuditLog = typeof syncAuditLog.$inferSelect;

// ============================================================================
// SAFe ONTOLOGY ENTITY TYPES - For unified queries and MCP tool mapping
// ============================================================================

export const safeEntityTypes = [
  "portfolio",
  "value-stream", 
  "art",
  "team",
  "program-increment",
  "epic",
  "capability",
  "feature",
  "story",
  "task",
  "sprint",
  "milestone",
  "dependency",
  "risk",
  "resource",
  "okr",
  "kpi"
] as const;

export type SafeEntityType = typeof safeEntityTypes[number];

// MCP Tool to SAFe Entity Mapping - Maps MCP server tools to our ontology
export const mcpToolMappings = pgTable("mcp_tool_mappings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mcpAdapterId: varchar("mcp_adapter_id").references(() => mcpAdapters.id),
  mcpToolName: text("mcp_tool_name").notNull(), // e.g., "jira_create_issue", "azure_get_work_items"
  safeEntityType: text("safe_entity_type").notNull(), // Maps to SafeEntityType
  operation: text("operation").notNull(), // create, read, update, delete, list, search
  inputMapping: text("input_mapping"), // JSON: how to map SAFe entity to MCP tool input
  outputMapping: text("output_mapping"), // JSON: how to map MCP tool output to SAFe entity
  isEnabled: text("is_enabled").default("true"),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMcpToolMappingSchema = createInsertSchema(mcpToolMappings).omit({
  id: true,
  createdAt: true,
});

export type InsertMcpToolMapping = z.infer<typeof insertMcpToolMappingSchema>;
export type McpToolMapping = typeof mcpToolMappings.$inferSelect;

// ============================================================================
// MCP SYNC JOBS - Scheduled sync configurations with cron expressions
// ============================================================================

export const syncJobs = pgTable("sync_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  mcpAdapterId: varchar("mcp_adapter_id").references(() => mcpAdapters.id),
  sourceSystemId: varchar("source_system_id").references(() => sourceSystems.id),
  syncType: text("sync_type").notNull(), // full, incremental, delta
  syncDirection: text("sync_direction").notNull(), // inbound, outbound, bidirectional
  cronExpression: text("cron_expression"), // e.g., "0 */6 * * *" (every 6 hours)
  isEnabled: text("is_enabled").default("true"),
  entityTypes: text("entity_types"), // JSON array of SAFe entity types to sync
  filterCriteria: text("filter_criteria"), // JSON query filters
  fieldMappingOverrides: text("field_mapping_overrides"), // JSON field mapping customizations
  conflictResolutionStrategy: text("conflict_resolution_strategy").default("last_write_wins"), // last_write_wins, source_wins, target_wins, manual
  retryPolicy: text("retry_policy"), // JSON: maxRetries, backoffMs, etc.
  lastRunAt: timestamp("last_run_at"),
  lastRunStatus: text("last_run_status"), // success, failed, partial
  lastRunError: text("last_run_error"),
  nextRunAt: timestamp("next_run_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertSyncJobSchema = createInsertSchema(syncJobs).omit({
  id: true,
  lastRunAt: true,
  lastRunStatus: true,
  lastRunError: true,
  nextRunAt: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSyncJob = z.infer<typeof insertSyncJobSchema>;
export type SyncJob = typeof syncJobs.$inferSelect;

// OpenProject sync snapshots - last-seen work package state per adapter+project,
// used to detect inbound changes that should trigger the AI review agent.
export const openprojectSnapshots = pgTable("openproject_snapshots", {
  id: varchar("id").primaryKey(), // `${adapterId}:${projectId}`
  mcpAdapterId: varchar("mcp_adapter_id").references(() => mcpAdapters.id),
  projectId: text("project_id").notNull(),
  snapshot: text("snapshot").notNull(), // JSON map: workPackageId -> tracked fields
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertOpenprojectSnapshotSchema = createInsertSchema(openprojectSnapshots).omit({
  updatedAt: true,
});

export type InsertOpenprojectSnapshot = z.infer<typeof insertOpenprojectSnapshotSchema>;
export type OpenprojectSnapshot = typeof openprojectSnapshots.$inferSelect;

// Sync Job Runs - Execution history for sync jobs
export const syncJobRuns = pgTable("sync_job_runs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  syncJobId: varchar("sync_job_id").references(() => syncJobs.id),
  triggeredBy: text("triggered_by").notNull(), // schedule, manual, webhook
  status: text("status").default("pending"), // pending, running, success, failed, cancelled
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  recordsProcessed: integer("records_processed").default(0),
  recordsCreated: integer("records_created").default(0),
  recordsUpdated: integer("records_updated").default(0),
  recordsDeleted: integer("records_deleted").default(0),
  recordsFailed: integer("records_failed").default(0),
  conflictsDetected: integer("conflicts_detected").default(0),
  conflictsResolved: integer("conflicts_resolved").default(0),
  errorLog: text("error_log"), // JSON array of errors
  summary: text("summary"), // JSON summary of sync results
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSyncJobRunSchema = createInsertSchema(syncJobRuns).omit({
  id: true,
  createdAt: true,
});

export type InsertSyncJobRun = z.infer<typeof insertSyncJobRunSchema>;
export type SyncJobRun = typeof syncJobRuns.$inferSelect;

// ============================================================================
// WEBHOOK ENDPOINTS - Incoming webhook handlers for external PPM tools
// ============================================================================

export const webhookEndpoints = pgTable("webhook_endpoints", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  sourceSystemId: varchar("source_system_id").references(() => sourceSystems.id),
  mcpAdapterId: varchar("mcp_adapter_id").references(() => mcpAdapters.id),
  endpointPath: text("endpoint_path").notNull(), // e.g., "/webhooks/jira/issues"
  secretToken: text("secret_token"), // For webhook signature verification
  isEnabled: text("is_enabled").default("true"),
  eventTypes: text("event_types"), // JSON array of event types to handle
  triggerSyncJobId: varchar("trigger_sync_job_id").references(() => syncJobs.id), // Optional: trigger a sync job on webhook
  transformScript: text("transform_script"), // Optional JS/JSON transform for payload
  retryPolicy: text("retry_policy"), // JSON retry config
  lastReceivedAt: timestamp("last_received_at"),
  totalReceived: integer("total_received").default(0),
  totalProcessed: integer("total_processed").default(0),
  totalFailed: integer("total_failed").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertWebhookEndpointSchema = createInsertSchema(webhookEndpoints).omit({
  id: true,
  lastReceivedAt: true,
  totalReceived: true,
  totalProcessed: true,
  totalFailed: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertWebhookEndpoint = z.infer<typeof insertWebhookEndpointSchema>;
export type WebhookEndpoint = typeof webhookEndpoints.$inferSelect;

// Webhook Events - Log of received webhook events
export const webhookEvents = pgTable("webhook_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  webhookEndpointId: varchar("webhook_endpoint_id").references(() => webhookEndpoints.id),
  eventType: text("event_type"),
  externalEventId: text("external_event_id"), // ID from the source system
  payload: text("payload").notNull(), // JSON webhook payload
  headers: text("headers"), // JSON of relevant headers
  signature: text("signature"), // Webhook signature if provided
  signatureValid: text("signature_valid"), // true, false, not_verified
  status: text("status").default("received"), // received, processing, processed, failed, ignored
  processingError: text("processing_error"),
  syncJobRunId: varchar("sync_job_run_id").references(() => syncJobRuns.id), // If this triggered a sync
  receivedAt: timestamp("received_at").defaultNow(),
  processedAt: timestamp("processed_at"),
});

export const insertWebhookEventSchema = createInsertSchema(webhookEvents).omit({
  id: true,
  receivedAt: true,
});

export type InsertWebhookEvent = z.infer<typeof insertWebhookEventSchema>;
export type WebhookEvent = typeof webhookEvents.$inferSelect;

// Monday-originated VRO facts are kept as an append-only temporal projection.
// The source item is re-read before a fact is recorded; this table never stores
// an approval or a Finance-validated actual as a writable target.
export const mondayVroTemporalFacts = pgTable("monday_vro_temporal_facts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  boardId: text("board_id").notNull(),
  itemId: text("item_id").notNull(),
  itemName: text("item_name").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  targetField: text("target_field").notNull(),
  sourceColumnId: text("source_column_id").notNull(),
  value: jsonb("value").notNull(),
  sourceEventId: varchar("source_event_id").notNull().references(() => webhookEvents.id, { onDelete: "cascade" }),
  mappingVersion: text("mapping_version").notNull(),
  sourceUpdatedAt: timestamp("source_updated_at"),
  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
}, (table) => ({
  sourceEventField: uniqueIndex("monday_vro_temporal_facts_event_field_uidx").on(table.sourceEventId, table.sourceColumnId),
  entityHistory: index("monday_vro_temporal_facts_entity_history_idx").on(table.configId, table.entityType, table.entityId, table.recordedAt),
}));

export type MondayVroTemporalFact = typeof mondayVroTemporalFacts.$inferSelect;

// Shared VRO knowledge graph. Source-native events and workbook rows are projected
// into stable tenant-scoped entities, immutable facts and relationship versions.
export const vroGraphEntities = pgTable("vro_graph_entities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  entityType: text("entity_type").notNull(),
  canonicalKey: text("canonical_key").notNull(),
  displayName: text("display_name").notNull(),
  sourceSystem: text("source_system"),
  sourceRecordKey: text("source_record_key"),
  sourceIdentity: jsonb("source_identity").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  identity: uniqueIndex("vro_graph_entities_identity_uidx").on(table.configId, table.entityType, table.canonicalKey),
  tenantType: index("vro_graph_entities_tenant_type_idx").on(table.configId, table.entityType),
  source: index("vro_graph_entities_source_idx").on(table.configId, table.sourceSystem, table.sourceRecordKey),
}));

export const vroGraphFacts = pgTable("vro_graph_facts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  entityId: varchar("entity_id").notNull().references(() => vroGraphEntities.id, { onDelete: "restrict" }),
  logicalKey: text("logical_key").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  sourceSystem: text("source_system").notNull(),
  sourceRecordKey: text("source_record_key").notNull(),
  sourceRevision: text("source_revision").notNull(),
  factType: text("fact_type").notNull(),
  propertyKey: text("property_key").notNull(),
  value: jsonb("value").$type<unknown>().notNull(),
  unit: text("unit"),
  currency: varchar("currency", { length: 3 }),
  periodStart: text("period_start"),
  periodEnd: text("period_end"),
  validFrom: timestamp("valid_from"),
  validTo: timestamp("valid_to"),
  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
  sourceUpdatedAt: timestamp("source_updated_at"),
  mappingVersion: text("mapping_version").notNull(),
  evidence: jsonb("evidence").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  supersedesFactId: varchar("supersedes_fact_id"),
}, (table) => ({
  idempotency: uniqueIndex("vro_graph_facts_idempotency_uidx").on(table.configId, table.idempotencyKey),
  logicalHistory: index("vro_graph_facts_logical_history_idx").on(table.configId, table.logicalKey, table.recordedAt),
  entityHistory: index("vro_graph_facts_entity_history_idx").on(table.configId, table.entityId, table.recordedAt),
  sourceHistory: index("vro_graph_facts_source_history_idx").on(table.configId, table.sourceSystem, table.sourceRecordKey, table.recordedAt),
}));

export const vroGraphRelationships = pgTable("vro_graph_relationships", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  subjectEntityId: varchar("subject_entity_id").notNull().references(() => vroGraphEntities.id, { onDelete: "restrict" }),
  predicate: text("predicate").notNull(),
  objectEntityId: varchar("object_entity_id").notNull().references(() => vroGraphEntities.id, { onDelete: "restrict" }),
  logicalKey: text("logical_key").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  sourceSystem: text("source_system").notNull(),
  sourceRecordKey: text("source_record_key").notNull(),
  sourceRevision: text("source_revision").notNull(),
  sourceUpdatedAt: timestamp("source_updated_at"),
  validFrom: timestamp("valid_from"),
  validTo: timestamp("valid_to"),
  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
  mappingVersion: text("mapping_version").notNull(),
  evidence: jsonb("evidence").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  supersedesRelationshipId: varchar("supersedes_relationship_id"),
}, (table) => ({
  idempotency: uniqueIndex("vro_graph_relationships_idempotency_uidx").on(table.configId, table.idempotencyKey),
  logicalHistory: index("vro_graph_relationships_logical_history_idx").on(table.configId, table.logicalKey, table.recordedAt),
  subject: index("vro_graph_relationships_subject_idx").on(table.configId, table.subjectEntityId, table.predicate, table.recordedAt),
  object: index("vro_graph_relationships_object_idx").on(table.configId, table.objectEntityId, table.predicate, table.recordedAt),
}));

// ============================================================================
// MCP INGESTION SESSIONS - AI-powered data ingestion workflow
// ============================================================================

export const ingestionSessions = pgTable("ingestion_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sourceSystemId: varchar("source_system_id").references(() => sourceSystems.id),
  mcpAdapterId: varchar("mcp_adapter_id").references(() => mcpAdapters.id),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").default("draft"), // draft, analyzing, pending_approval, approved, ingesting, completed, failed, cancelled
  sampleData: text("sample_data"), // JSON sample data provided
  aiSummary: text("ai_summary"), // AI-generated summary of the data
  aiPov: text("ai_pov"), // AI point of view / recommendations
  safeMapping: text("safe_mapping"), // JSON mapping to SAFe entities
  qualityScore: real("quality_score"), // 0-100 data quality score
  totalRecords: integer("total_records").default(0),
  mappedRecords: integer("mapped_records").default(0),
  errorCount: integer("error_count").default(0),
  createdBy: text("created_by"),
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertIngestionSessionSchema = createInsertSchema(ingestionSessions).omit({
  id: true,
  approvedAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertIngestionSession = z.infer<typeof insertIngestionSessionSchema>;
export type IngestionSession = typeof ingestionSessions.$inferSelect;

// ============================================================================
// QA REVIEWS - Quality assurance reviews for ingestion sessions
// ============================================================================

export const qaReviews = pgTable("qa_reviews", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ingestionSessionId: varchar("ingestion_session_id").references(() => ingestionSessions.id),
  reviewType: text("review_type").notNull(), // data_quality, mapping_accuracy, schema_validation, completeness
  status: text("status").default("pending"), // pending, passed, failed, needs_attention
  score: real("score"), // 0-100
  aiAnalysis: text("ai_analysis"), // AI-generated analysis
  issues: text("issues"), // JSON array of issues found
  recommendations: text("recommendations"), // JSON array of recommendations
  reviewer: text("reviewer"), // user or "ai"
  reviewedAt: timestamp("reviewed_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertQaReviewSchema = createInsertSchema(qaReviews).omit({
  id: true,
  reviewedAt: true,
  createdAt: true,
});

export type InsertQaReview = z.infer<typeof insertQaReviewSchema>;
export type QaReview = typeof qaReviews.$inferSelect;

// ============================================================================
// CLARIFYING QUESTIONS - AI-generated questions during ingestion
// ============================================================================

export const clarifyingQuestions = pgTable("clarifying_questions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  ingestionSessionId: varchar("ingestion_session_id").references(() => ingestionSessions.id),
  question: text("question").notNull(),
  context: text("context"), // Why the AI is asking this question
  questionType: text("question_type").default("text"), // text, choice, confirmation
  options: text("options"), // JSON array of options for choice type
  answer: text("answer"),
  answeredBy: text("answered_by"),
  answeredAt: timestamp("answered_at"),
  impactArea: text("impact_area"), // mapping, quality, schema, etc.
  priority: text("priority").default("normal"), // critical, high, normal, low
  status: text("status").default("pending"), // pending, answered, skipped
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertClarifyingQuestionSchema = createInsertSchema(clarifyingQuestions).omit({
  id: true,
  answeredAt: true,
  createdAt: true,
});

export type InsertClarifyingQuestion = z.infer<typeof insertClarifyingQuestionSchema>;
export type ClarifyingQuestion = typeof clarifyingQuestions.$inferSelect;

// ============================================================================
// VRO METRICS - Value Realization Office performance metrics
// ============================================================================

export const vroMetrics = pgTable("vro_metrics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  metricKey: text("metric_key").notNull().unique(),
  label: text("label").notNull(),
  value: text("value").notNull(),
  unit: text("unit"),
  color: text("color"),
  source: text("source"),
  sourceUrl: text("source_url"),
  reportingPeriod: text("reporting_period"),
  measuredScope: text("measured_scope"),
  evidenceVerified: boolean("evidence_verified").notNull().default(false),
  category: text("category").default("vro"),
  sortOrder: integer("sort_order").default(0),
  isActive: boolean("is_active").default(true),
  configId: text("config_id"),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertVroMetricSchema = createInsertSchema(vroMetrics).omit({
  id: true,
  updatedAt: true,
  createdAt: true,
});

export type InsertVroMetric = z.infer<typeof insertVroMetricSchema>;
export type VroMetric = typeof vroMetrics.$inferSelect;

// ============================================================================
// BENCHMARKS - Industry benchmarks for comparison
// ============================================================================

export const benchmarks = pgTable("benchmarks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  benchmarkKey: text("benchmark_key").notNull().unique(),
  name: text("name").notNull(),
  value: real("value").notNull(),
  unit: text("unit"),
  category: text("category"), // financial, operational, project
  industry: text("industry").default("energy"),
  source: text("source"),
  year: integer("year"),
  isActive: boolean("is_active").default(true),
  configId: text("config_id").default("default"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertBenchmarkSchema = createInsertSchema(benchmarks).omit({
  id: true,
  createdAt: true,
});

export type InsertBenchmark = z.infer<typeof insertBenchmarkSchema>;
export type Benchmark = typeof benchmarks.$inferSelect;

// ============================================================================
// APP CONFIG - Application configuration and settings
// ============================================================================

export const appConfig = pgTable("app_config", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configKey: text("config_key").notNull().unique(),
  configValue: text("config_value").notNull(),
  description: text("description"),
  category: text("category").default("general"),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAppConfigSchema = createInsertSchema(appConfig).omit({
  id: true,
  updatedAt: true,
  createdAt: true,
});

export type InsertAppConfig = z.infer<typeof insertAppConfigSchema>;
export type AppConfig = typeof appConfig.$inferSelect;

// ============================================================================
// DASHBOARD WIDGETS - Configurable dashboard layout and widgets
// ============================================================================

export const dashboardWidgets = pgTable("dashboard_widgets", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  widgetKey: text("widget_key").notNull().unique(),
  widgetType: text("widget_type").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  dataSource: text("data_source"),
  category: text("category").default("general"),
  size: text("size").default("medium"),
  sortOrder: integer("sort_order").default(0),
  isVisible: boolean("is_visible").default(true),
  config: text("config"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertDashboardWidgetSchema = createInsertSchema(dashboardWidgets).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDashboardWidget = z.infer<typeof insertDashboardWidgetSchema>;
export type DashboardWidget = typeof dashboardWidgets.$inferSelect;

// ============================================================================
// NOTIFICATIONS - System notifications for alerts, sync failures, etc.
// ============================================================================

export const notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id"),
  type: text("type").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  severity: text("severity").default("info"),
  source: text("source"),
  sourceId: text("source_id"),
  isRead: boolean("is_read").default(false),
  isDismissed: boolean("is_dismissed").default(false),
  actionUrl: text("action_url"),
  configId: text("config_id"),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
});

export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notifications.$inferSelect;

// ============================================================================
// USER ROLES - Role-based access control
// ============================================================================

export const userRoles = pgTable("user_roles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  role: text("role").notNull().default("viewer"), // admin, editor, viewer
  permissions: text("permissions"), // JSON array of specific permissions
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUserRoleSchema = createInsertSchema(userRoles).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertUserRole = z.infer<typeof insertUserRoleSchema>;
export type UserRole = typeof userRoles.$inferSelect;

// Tenant membership is intentionally separate from the legacy global role.
// Tenant writes use this membership table. Legacy global roles authorize only
// platform administration and never imply membership in an arbitrary tenant.
export const tenantUserRoles = pgTable("tenant_user_roles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  userId: varchar("user_id").notNull(),
  role: text("role").notNull().default("viewer"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  tenantUser: uniqueIndex("tenant_user_roles_config_user_idx")
    .on(table.configId, table.userId),
}));

export type TenantUserRole = typeof tenantUserRoles.$inferSelect;

// Period-specific, user-recorded business outcome evidence. The JSON payload is
// validated at the HTTP/service boundary against shared/businessOutcomeRecords.
export const businessOutcomeRecords = pgTable("business_outcome_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  kind: text("kind").notNull(),
  subjectId: text("subject_id").notNull(),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  payload: jsonb("payload").notNull(),
  createdBy: varchar("created_by").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  scopePeriod: uniqueIndex("business_outcome_records_scope_period_idx")
    .on(table.configId, table.kind, table.subjectId, table.periodStart, table.periodEnd),
}));

export type BusinessOutcomeRecordRow = typeof businessOutcomeRecords.$inferSelect;

// ============================================================================
// SCHEDULED REPORTS - Report scheduling and distribution
// ============================================================================

export const scheduledReports = pgTable("scheduled_reports", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  reportType: text("report_type").notNull(), // portfolio_summary, project_status, financial, custom
  schedule: text("schedule").notNull(), // cron expression
  recipients: text("recipients"), // JSON array of email addresses
  format: text("format").default("pdf"), // pdf, excel, csv
  filters: text("filters"), // JSON object with report filters
  lastRunAt: timestamp("last_run_at"),
  nextRunAt: timestamp("next_run_at"),
  isActive: boolean("is_active").default(true),
  createdBy: varchar("created_by"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertScheduledReportSchema = createInsertSchema(scheduledReports).omit({
  id: true,
  lastRunAt: true,
  nextRunAt: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertScheduledReport = z.infer<typeof insertScheduledReportSchema>;
export type ScheduledReport = typeof scheduledReports.$inferSelect;

// ============================================================================
// EXPORT JOBS - Track data export requests
// ============================================================================

export const exportJobs = pgTable("export_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  exportType: text("export_type").notNull(), // projects, metrics, reports, full_backup
  format: text("format").notNull().default("csv"), // csv, excel, json
  status: text("status").default("pending"), // pending, processing, completed, failed
  filters: text("filters"), // JSON object with export filters
  filePath: text("file_path"), // path to generated file
  fileSize: integer("file_size"), // in bytes
  rowCount: integer("row_count"),
  errorMessage: text("error_message"),
  requestedBy: varchar("requested_by"),
  completedAt: timestamp("completed_at"),
  expiresAt: timestamp("expires_at"), // when the file will be deleted
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertExportJobSchema = createInsertSchema(exportJobs).omit({
  id: true,
  completedAt: true,
  createdAt: true,
});

export type InsertExportJob = z.infer<typeof insertExportJobSchema>;
export type ExportJob = typeof exportJobs.$inferSelect;

// ============================================================================
// TUTORIAL PROGRESS - Track user progress through guided tours
// ============================================================================

export const tutorialProgress = pgTable("tutorial_progress", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  tutorialId: text("tutorial_id").notNull(), // e.g., "dashboard_tour", "mcp_setup", "settings_intro"
  currentStep: integer("current_step").default(0),
  totalSteps: integer("total_steps").notNull(),
  isCompleted: boolean("is_completed").default(false),
  isSkipped: boolean("is_skipped").default(false),
  completedAt: timestamp("completed_at"),
  startedAt: timestamp("started_at").defaultNow(),
  lastViewedAt: timestamp("last_viewed_at").defaultNow(),
});

export const insertTutorialProgressSchema = createInsertSchema(tutorialProgress).omit({
  id: true,
  startedAt: true,
  lastViewedAt: true,
});

export type InsertTutorialProgress = z.infer<typeof insertTutorialProgressSchema>;
export type TutorialProgress = typeof tutorialProgress.$inferSelect;

// ============================================================================
// AUDIT TRAIL - Track all user actions with confirmation codes for traceability
// ============================================================================

export const auditTrail = pgTable("audit_trail", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  confirmationCode: varchar("confirmation_code", { length: 12 }).notNull().unique(),
  actionType: text("action_type").notNull(),
  actionStatus: text("action_status").notNull().default("completed"),
  entityType: text("entity_type").notNull(),
  entityId: varchar("entity_id"),
  entityTitle: text("entity_title"),
  agentSource: text("agent_source"),
  projectId: varchar("project_id"),
  projectName: text("project_name"),
  userId: varchar("user_id"),
  userName: text("user_name"),
  componentSource: text("component_source"),
  metadata: text("metadata"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAuditTrailSchema = createInsertSchema(auditTrail).omit({
  id: true,
  createdAt: true,
});

export type InsertAuditTrail = z.infer<typeof insertAuditTrailSchema>;
export type AuditTrail = typeof auditTrail.$inferSelect;

export const challenges = pgTable("challenges", {
  id: varchar("id").primaryKey(),
  number: integer("number").notNull(),
  title: text("title").notNull(),
  problem: text("problem").notNull(),
  solution: text("solution").notNull(),
  mechanism: text("mechanism").notNull(),
  metrics: text("metrics").notNull(),
  vroMetrics: text("vro_metrics").notNull(),
  coreTrackingFields: text("core_tracking_fields").notNull(),
  iconName: text("icon_name").notNull(),
  themes: text("themes").notNull(),
  relatedIds: text("related_ids").notNull(),
  strategicAlignment: text("strategic_alignment").notNull(),
  configId: text("config_id"),
});

export const insertChallengeSchema = createInsertSchema(challenges);

export type InsertChallenge = z.infer<typeof insertChallengeSchema>;
export type ChallengeRecord = typeof challenges.$inferSelect;

// ============================================================================
// AI CHAT MESSAGES - Persist PM Chat conversation history
// ============================================================================

export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id"),
  sessionId: varchar("session_id").notNull(),
  role: text("role").notNull(), // user, assistant
  content: text("content").notNull(),
  pageContext: text("page_context"), // JSON: pageType, entityId, entityName
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  createdAt: true,
});

export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;

// ============================================================================
// EXECUTIVE INSIGHTS - Persist AI-generated executive reports
// ============================================================================

export const executiveInsights = pgTable("executive_insights", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: varchar("config_id"),
  headline: text("headline").notNull(),
  portfolioHealth: text("portfolio_health").notNull(), // green, amber, red
  healthSummary: text("health_summary").notNull(),
  keyRisks: text("key_risks").notNull(), // JSON array
  opportunities: text("opportunities").notNull(), // JSON array
  recommendations: text("recommendations").notNull(), // JSON array
  kpiHighlights: text("kpi_highlights").notNull(), // JSON array
  generatedAt: timestamp("generated_at").defaultNow(),
});

export const insertExecutiveInsightSchema = createInsertSchema(executiveInsights).omit({
  id: true,
  generatedAt: true,
});

export type InsertExecutiveInsight = z.infer<typeof insertExecutiveInsightSchema>;
export type ExecutiveInsightRecord = typeof executiveInsights.$inferSelect;

// ============================================================================
// IMPACT ANALYSES - Persist what-if analysis results
// ============================================================================

export const impactAnalyses = pgTable("impact_analyses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  changeType: text("change_type").notNull(), // delay, resource, scope, budget
  entityType: text("entity_type").notNull(), // epic, feature, story, task, project
  entityId: varchar("entity_id").notNull(),
  entityName: text("entity_name"),
  requestData: text("request_data").notNull(), // JSON of full request
  resultData: text("result_data").notNull(), // JSON of full result
  totalCostImpact: real("total_cost_impact"),
  delayDays: integer("delay_days"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertImpactAnalysisSchema = createInsertSchema(impactAnalyses).omit({
  id: true,
  createdAt: true,
});

export type InsertImpactAnalysis = z.infer<typeof insertImpactAnalysisSchema>;
export type ImpactAnalysisRecord = typeof impactAnalyses.$inferSelect;

export const podcasts = pgTable("podcasts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  transcript: text("transcript").notNull(),
  audioUrl: text("audio_url"),
  audioBase64: text("audio_base64"),
  durationSeconds: integer("duration_seconds"),
  status: text("status").notNull().default("generating"),
  configId: text("config_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPodcastSchema = createInsertSchema(podcasts).omit({
  id: true,
  createdAt: true,
});

export type InsertPodcast = z.infer<typeof insertPodcastSchema>;
export type PodcastRecord = typeof podcasts.$inferSelect;

export const whiteLabelConfigs = pgTable("white_label_configs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyName: text("company_name").notNull(),
  industry: text("industry"),
  ticker: text("ticker"),
  logoUrl: text("logo_url"),
  primaryColor: text("primary_color").default("#183A56"),
  secondaryColor: text("secondary_color").default("#2E7D32"),
  accentColor: text("accent_color").default("#C8102E"),
  ceo: text("ceo"),
  cfo: text("cfo"),
  cro: text("cro"),
  employees: integer("employees"),
  revenue: text("revenue"),
  currency: text("currency").default("USD"),
  locale: text("locale").default("en-US"),
  headquarters: text("headquarters"),
  fiscalYear: text("fiscal_year"),
  aiResearchData: text("ai_research_data"),
  uploadedDocuments: text("uploaded_documents"),
  groundedFacts: text("grounded_facts"),
  aiQuestions: text("ai_questions"),
  userAnswers: text("user_answers"),
  divisionsData: text("divisions_data"),
  projectsData: text("projects_data"),
  strategicPlan: text("strategic_plan"),
  sustainabilityData: text("sustainability_data"),
  heroImageUrl: text("hero_image_url"),
  faviconUrl: text("favicon_url"),
  tagline: text("tagline"),
  competitors: text("competitors"),
  regulatoryBody: text("regulatory_body"),
  // HITL/HOOTL autonomy mode for the active tenant. Drives how the UI labels
  // agent decisions and (in later phases) what the policy engine routes
  // through human approval. Phase 1 is read-only routing — no decision logic
  // changes, just a visible setting + tooltip.
  // Values: 'off' | 'hitl' | 'hootl' | 'auto'
  autonomyMode: text("autonomy_mode").default("hitl"),
  status: text("status").default("draft"),
  appliedAt: timestamp("applied_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertWhiteLabelConfigSchema = createInsertSchema(whiteLabelConfigs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  appliedAt: true,
});

export const uploadedDocumentFiles = pgTable("uploaded_document_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: varchar("config_id").notNull(),
  filename: text("filename").notNull(),
  text: text("text").notNull(),
  fileSize: integer("file_size").notNull(),
  pageCount: integer("page_count"),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
});

export const insertUploadedDocumentFileSchema = createInsertSchema(uploadedDocumentFiles).omit({
  id: true,
  uploadedAt: true,
});
export type InsertUploadedDocumentFile = z.infer<typeof insertUploadedDocumentFileSchema>;
export type UploadedDocumentFile = typeof uploadedDocumentFiles.$inferSelect;

// Durable queue/checkpoint record for uploaded-document analysis.  The worker
// also bootstraps this table because some deployments do not run migrations.
export const documentAnalysisJobs = pgTable("document_analysis_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: varchar("config_id").notNull(),
  inputFingerprint: text("input_fingerprint").notNull(),
  status: text("status").notNull().default("queued"),
  phase: text("phase").notNull().default("queued"),
  progressPercent: integer("progress_percent").notNull().default(0),
  errorMessage: text("error_message"),
  retryable: boolean("retryable").notNull().default(false),
  payload: jsonb("payload").notNull(),
  checkpoints: jsonb("checkpoints").notNull().default(sql`'{}'::jsonb`),
  result: jsonb("result"),
  // Keep the historical column in the ORM schema until retained responses
  // have been deliberately reconciled; development databases still hold data.
  retainedResponse: jsonb("retained_response"),
  attempt: integer("attempt").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
}, (table) => ({
  configFingerprintUnique: uniqueIndex("document_analysis_jobs_config_fingerprint_uq")
    .on(table.configId, table.inputFingerprint),
}));

export type DocumentAnalysisJob = typeof documentAnalysisJobs.$inferSelect;

export type InsertWhiteLabelConfig = z.infer<typeof insertWhiteLabelConfigSchema>;
export type WhiteLabelConfig = typeof whiteLabelConfigs.$inferSelect;

export const researchJobs = pgTable("research_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyName: text("company_name").notNull(),
  status: text("status").notNull().default("pending"),
  progress: text("progress").default("Queued"),
  progressPercent: integer("progress_percent").default(0),
  configId: varchar("config_id"),
  attempt: integer("attempt").default(0),
  maxAttempts: integer("max_attempts").default(3),
  errorMessage: text("error_message"),
  resultSummary: text("result_summary"),
  findings: text("findings"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  quotaRetryAt: timestamp("quota_retry_at"),
  quotaCheckCount: integer("quota_check_count").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type ResearchJob = typeof researchJobs.$inferSelect;

// SAFe Portfolio Kanban canonical stages and normalization helper.
// Maps team/ART-level execution states (PI Planning, Iteration Execution, System Demo, Inspect & Adapt)
// to the portfolio-level stage that holds them ('implementing'). Keep the canonical set in sync with
// the Filter by Stage chip bar in client/src/pages/SegmentPage.tsx and client/src/hooks/usePortfolioData.ts.
export const SAFE_PORTFOLIO_STAGES = [
  'funnel',
  'reviewing',
  'analyzing',
  'portfolio-backlog',
  'implementing',
  'done',
] as const;

export type SafePortfolioStage = typeof SAFE_PORTFOLIO_STAGES[number];

export function normalizeSafeStage(value: unknown): SafePortfolioStage {
  const raw = (value ?? '').toString().trim().toLowerCase();
  if ((SAFE_PORTFOLIO_STAGES as readonly string[]).includes(raw)) {
    return raw as SafePortfolioStage;
  }
  // ART/team execution cadence states all map to portfolio 'implementing'.
  if (['pi-planning', 'iteration-execution', 'system-demo', 'inspect-adapt'].includes(raw)) {
    return 'implementing';
  }
  // Common synonyms.
  if (raw === 'backlog') return 'portfolio-backlog';
  if (raw === 'review') return 'reviewing';
  if (raw === 'completed' || raw === 'released' || raw === 'closed') return 'done';
  return 'funnel';
}


// `configId` is nullable to keep the column backwards-compatible with rows
// inserted before Task #121 added per-request tenant scoping. Reads and
// writes from the request layer always populate it; legacy unscoped rows are
// invisible to per-tenant queries by design.
export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  configId: text("config_id"),
  userId: varchar("user_id"),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertConversationSchema = createInsertSchema(conversations).omit({ id: true, createdAt: true });
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Conversation = typeof conversations.$inferSelect;

export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

// ============================================================================
// DASHBOARD LAYOUTS - Agent-composed multi-widget surfaces saved by users
// ============================================================================
// A `dashboardLayouts` row stores a complete LayoutSpec (JSON) — the spec the
// agent generated, possibly with subsequent user edits (re-order, remove,
// rename). Scoping is per-tenant (configId) and per-user (userId), so two
// users in the same tenant don't see each other's pinned layouts.
export const dashboardLayouts = pgTable("dashboard_layouts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  userId: varchar("user_id").notNull(),
  name: text("name").notNull(),
  spec: jsonb("spec").notNull(),
  pinned: boolean("pinned").default(false).notNull(),
  isDefaultTemplate: boolean("is_default_template").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  // At most one default-template row per (configId, userId).
  defaultTemplateUnique: uniqueIndex("dashboard_layouts_default_unique")
    .on(table.configId, table.userId)
    .where(sql`${table.isDefaultTemplate} = true`),
}));

export const insertDashboardLayoutSchema = createInsertSchema(dashboardLayouts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDashboardLayout = z.infer<typeof insertDashboardLayoutSchema>;
export type DashboardLayout = typeof dashboardLayouts.$inferSelect;

// ============================================================================
// OBSERVABILITY / AIOps (Task #20)
// ============================================================================
// Demo-only data model: services + their dependencies form a blast-radius
// graph; incidents and deploy_gates are the two demo workflows; agent_messages
// powers the agent-to-agent dialogue panel during war rooms and gate evals.
// All tenant-scoped via configId.
export const services = pgTable("services", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().default("default"),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  tier: text("tier").notNull().default("tier-2"), // tier-0 (revenue) … tier-3 (internal)
  domain: text("domain"), // e.g. quoting, claims, broker-portal
  owner: text("owner"),
  region: text("region"), // tokyo, london, dublin, frankfurt, ...
  projectId: varchar("project_id"),
  status: text("status").default("healthy"), // healthy, degraded, down
  slo: jsonb("slo"), // { latencyMs:200, errorRate:0.01, availability:0.999 }
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertServiceSchema = createInsertSchema(services).omit({ id: true, createdAt: true });
export type InsertService = z.infer<typeof insertServiceSchema>;
export type Service = typeof services.$inferSelect;

export const serviceDependencies = pgTable("service_dependencies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().default("default"),
  upstreamId: varchar("upstream_id").notNull(),    // the service that is called
  downstreamId: varchar("downstream_id").notNull(), // the service that depends on upstream
  callType: text("call_type").default("sync"),     // sync | async | batch
  criticality: text("criticality").default("medium"), // critical | high | medium | low
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertServiceDependencySchema = createInsertSchema(serviceDependencies).omit({ id: true, createdAt: true });
export type InsertServiceDependency = z.infer<typeof insertServiceDependencySchema>;
export type ServiceDependency = typeof serviceDependencies.$inferSelect;

export const incidents = pgTable("incidents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().default("default"),
  serviceId: varchar("service_id"),
  serviceName: text("service_name"),
  title: text("title").notNull(),
  severity: text("severity").notNull(), // sev1 | sev2 | sev3
  status: text("status").default("open"), // open | mitigating | resolved
  symptom: text("symptom"),
  rootCause: text("root_cause"),
  blastRadius: jsonb("blast_radius").$type<Record<string, unknown>>(), // { services:[{id,name,impact}], users:n, revenue:n }
  timeline: jsonb("timeline").$type<Array<Record<string, unknown>>>(), // [{ts, actor, action, detail}]
  assignedAgents: text("assigned_agents").array().default(sql`ARRAY[]::text[]`),
  startedAt: timestamp("started_at").defaultNow(),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertIncidentSchema = createInsertSchema(incidents).omit({ id: true, createdAt: true, resolvedAt: true });
export type InsertIncident = z.infer<typeof insertIncidentSchema>;
export type Incident = typeof incidents.$inferSelect;

export const deployGates = pgTable("deploy_gates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().default("default"),
  projectId: varchar("project_id").notNull(),
  serviceId: varchar("service_id"),
  changeRef: text("change_ref"), // PR number, commit SHA, change number
  decision: text("decision").notNull(), // proceed | hold | block
  riskScore: integer("risk_score").notNull(), // 0-100
  signals: jsonb("signals").$type<Array<Record<string, unknown>>>(), // [{name, status:'pass'|'warn'|'fail', detail, weight}]
  rationale: text("rationale"),
  evaluatedBy: text("evaluated_by").default("observability"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDeployGateSchema = createInsertSchema(deployGates).omit({ id: true, createdAt: true });
export type InsertDeployGate = z.infer<typeof insertDeployGateSchema>;
export type DeployGate = typeof deployGates.$inferSelect;

export const agentMessages = pgTable("agent_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().default("default"),
  channel: text("channel").notNull(), // incident:<id> | gate:<id> | broadcast
  fromAgent: text("from_agent").notNull(), // observability | finops | governance | ...
  toAgent: text("to_agent"), // null = broadcast / channel-wide
  intent: text("intent").notNull(), // observe | propose | ack | decline | escalate | resolve
  stance: text("stance"),           // support | object | neutral | escalate
  confidence: integer("confidence"), // 0-100 confidence score on the assertion
  content: text("content").notNull(),
  refs: jsonb("refs").$type<Array<Record<string, unknown>>>(), // [{type, id, label}]
  createdAt: timestamp("created_at").defaultNow(),
});

// Canonical agent identifiers used as fromAgent / toAgent on agent_messages
// and as agentSource on alerts. Adding a new agent? Add it here.
export const AGENT_SOURCES = [
  'tmo',
  'finops',
  'risk',
  'governance',
  'planning',
  'ocm',
  'observability',
] as const;
export type AgentSource = typeof AGENT_SOURCES[number];
export const agentSourceSchema = z.enum(AGENT_SOURCES);

export const insertAgentMessageSchema = createInsertSchema(agentMessages).omit({ id: true, createdAt: true });
export type InsertAgentMessage = z.infer<typeof insertAgentMessageSchema>;
export type AgentMessage = typeof agentMessages.$inferSelect;

// Standard Operating Procedures referenced by the agents during incidents and
// deploy gates. Hard-coded library for the demo; a future authoring UI is
// out-of-scope for Task #20.
export const sops = pgTable("sops", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull().default("default"),
  code: text("code").notNull(), // e.g. SOP-DORA-019, SOP-SOX-CHG-01
  title: text("title").notNull(),
  category: text("category").notNull(), // incident-response | change-control | failover | regulatory
  regulator: text("regulator"), // DORA | SOX | GDPR | CSRD | internal
  summary: text("summary").notNull(),
  steps: jsonb("steps").$type<SopStep[]>(), // [{order, action, owner}]
  triggers: text("triggers").array().default(sql`ARRAY[]::text[]`),
  createdAt: timestamp("created_at").defaultNow(),
});
export interface SopStep { order: number; action: string; owner: string }
export const insertSopSchema = createInsertSchema(sops).omit({ id: true, createdAt: true });
export type InsertSop = z.infer<typeof insertSopSchema>;
export type Sop = typeof sops.$inferSelect;

// ============================================================================
// AIOps Intelligence on Business Cases (Task #26) — read-only computed view.
// No new tables; this is the response shape returned by
// GET /api/business-cases/:id/aiops and the batched summary endpoint.
// ============================================================================
export const businessCaseAiopsVerdictSchema = z.enum(['proceed', 're-evaluate', 'redesign']);
export type BusinessCaseAiopsVerdict = z.infer<typeof businessCaseAiopsVerdictSchema>;

export const businessCaseAiopsFeasibilitySchema = z.enum(['feasible', 'tight', 'infeasible']);
export type BusinessCaseAiopsFeasibility = z.infer<typeof businessCaseAiopsFeasibilitySchema>;

// A clickable reference back to a concrete observability record. The UI
// renders these as anchor tags that deep-link into the relevant Observability
// view (incident detail, deploy-gate timeline, service detail).
export const businessCaseAiopsCitationSchema = z.object({
  kind: z.enum(['incident', 'deploy-gate', 'service', 'project']),
  id: z.string(),
  label: z.string(),
  href: z.string(),                        // in-app route, e.g. /observability?incident=...
  severity: z.string().nullable().optional(),
});
export type BusinessCaseAiopsCitation = z.infer<typeof businessCaseAiopsCitationSchema>;

export const businessCaseAiopsSchema = z.object({
  businessCaseId: z.string(),
  hasLinkedServices: z.boolean(),
  source: z.enum(['telemetry', 'portfolio-modeled', 'llm-estimated', 'none']),
  // Data-Driven Selection panel
  selection: z.object({
    operationalRiskScore: z.number().min(0).max(100),
    verdict: businessCaseAiopsVerdictSchema,
    sev1Count: z.number(),
    sev2Count: z.number(),
    sev3Count: z.number(),
    blockedDeployRate: z.number().min(0).max(1),
    sloBreaches: z.number(),
    drivers: z.array(z.string()),
    citations: z.array(businessCaseAiopsCitationSchema),
  }),
  // Resource Impact Assessment panel
  resource: z.object({
    sloHeadroom: z.number().min(0).max(1), // 0..1, headroom against tightest SLO
    feasibility: businessCaseAiopsFeasibilitySchema,
    headroomRationale: z.string(),
    // 12-point sparkline of utilization (0..1, oldest -> newest week).
    utilizationSparkline: z.array(z.number().min(0).max(1)),
    // Predicted capacity required to absorb the linked work, expressed as a
    // multiplier of current capacity (1 = no extra; 1.4 = +40%).
    predictedCapacityRequired: z.number().min(0),
    affectedServices: z.array(z.object({
      id: z.string(),
      name: z.string(),
      tier: z.string(),
      status: z.string().nullable(),
      headroom: z.number().min(0).max(1),
      href: z.string(),                   // deep-link to the service in Observability
    })),
    citations: z.array(businessCaseAiopsCitationSchema),
  }),
});
export type BusinessCaseAiops = z.infer<typeof businessCaseAiopsSchema>;

// ============================================================================
// AIOps & Observability PPM Suite (Task #27) — read-only computed views.
// No new tables. All shapes derived deterministically from existing
// services / incidents / deploy_gates / projects within a tenant by
// `server/aiopsSimulator.ts` (which implements `IAiopsSource`).
// ============================================================================

// ── Agent handoffs (Task #29) ───────────────────────────────────────────────
// Every AIOps signal carries 0+ pointers to the specific recommendation/action
// queued for a downstream specialized agent. The UI uses these to render
// per-signal badges that deep-link directly to the action — not the agent
// landing page. `agentId` matches the keys of AGENT_REGISTRY in the
// AIOps page; `href` is pre-computed server-side so the UI can stay dumb.
export const aiopsAgentIdSchema = z.enum([
  'pmo', 'tmo', 'finops', 'okr', 'vro', 'ocm', 'gov', 'planning', 'risk',
]);
export type AiopsAgentId = z.infer<typeof aiopsAgentIdSchema>;

export const aiopsTriggeredAgentActionSchema = z.object({
  agentId: aiopsAgentIdSchema,
  actionId: z.string(),
  // Pre-computed deep link to the action queued in that agent's backlog.
  // Convention: `/dashboard/<agent>?action=<actionId>` (or vro-framework).
  href: z.string(),
  // Short human label rendered in the badge tooltip.
  label: z.string(),
});
export type AiopsTriggeredAgentAction = z.infer<typeof aiopsTriggeredAgentActionSchema>;

// ── Optimized Resource Allocation ───────────────────────────────────────────
export const aiopsUtilizationCellSchema = z.object({
  serviceId: z.string(),
  projectHref: z.string().optional(),
  serviceName: z.string(),
  tier: z.string(),
  environment: z.enum(['prod', 'staging', 'dev']),
  cpuPct: z.number().min(0).max(100),
  memoryPct: z.number().min(0).max(100),
  networkPct: z.number().min(0).max(100),
  status: z.enum(['under-provisioned', 'optimal', 'over-provisioned']),
});
export type AiopsUtilizationCell = z.infer<typeof aiopsUtilizationCellSchema>;

export const aiopsScalingCalloutSchema = z.object({
  serviceId: z.string(),
  projectHref: z.string().optional(),
  serviceName: z.string(),
  recommendation: z.enum(['scale-up', 'scale-down', 'hold']),
  rationale: z.string(),
  estimatedMonthlySavingsUsd: z.number(),
  triggeredAgentActions: z.array(aiopsTriggeredAgentActionSchema).default([]),
});
export type AiopsScalingCallout = z.infer<typeof aiopsScalingCalloutSchema>;

export const aiopsTeamEfficiencySchema = z.object({
  toilPct: z.number().min(0).max(100).nullable(),
  projectWorkPct: z.number().min(0).max(100).nullable(),
  trend: z.array(z.object({
    week: z.string(),    // ISO week label (e.g. 'W-11')
    toilPct: z.number().min(0).max(100),
  })),
  // Free-form qualitative summary the UI can show under the trend chart.
  summary: z.string(),
});
export type AiopsTeamEfficiency = z.infer<typeof aiopsTeamEfficiencySchema>;

export const aiopsResourceAllocationProvenanceSchema = z.object({
  kind: z.literal('simulated'),
  scope: z.literal('production'),
  currency: z.literal('USD'),
  description: z.string(),
});
export type AiopsResourceAllocationProvenance = z.infer<typeof aiopsResourceAllocationProvenanceSchema>;

const aiopsLineageSchema = z.object({
  scope: z.string(), description: z.string(),
  fields: z.array(z.object({
    path: z.string(), value: z.string(), kind: z.enum(["recorded", "modeled", "derived", "unavailable"]),
    basis: z.string(), formula: z.string().optional(),
    records: z.array(z.object({ table: z.string(), id: z.string(), href: z.string().optional() })),
  })),
});

export const aiopsResourceAllocationSchema = z.object({
  lineage: aiopsLineageSchema.optional(),
  provenance: aiopsResourceAllocationProvenanceSchema,
  utilization: z.array(aiopsUtilizationCellSchema),
  callouts: z.array(aiopsScalingCalloutSchema),
  teamEfficiency: aiopsTeamEfficiencySchema,
  totals: z.object({
    underProvisioned: z.number(),
    overProvisioned: z.number(),
    optimal: z.number(),
    estimatedMonthlySavingsUsd: z.number(),
    additionalMonthlyCostUsd: z.number().min(0),
    netMonthlySavingsUsd: z.number(),
  }),
  empty: z.boolean(),
});
export type AiopsResourceAllocation = z.infer<typeof aiopsResourceAllocationSchema>;

// ── Automated Task Management & Real-Time Insights ──────────────────────────
export const aiopsAutomatedTaskSchema = z.object({
  id: z.string(),
  projectId: z.string().optional(),
  projectName: z.string().optional(),
  title: z.string(),
  category: z.enum(['status-update', 'progress-sync', 'data-entry', 'incident-routing', 'gate-eval']),
  status: z.enum(['running', 'paused', 'failed', 'not-connected']),
  runsThisMonth: z.number().nullable(),
  hoursSavedThisMonth: z.number().nullable(),
  lastRunAt: z.string().nullable(),     // ISO timestamp, only for an evidenced run
  agentSource: z.string(),   // observability | finops | governance | …
  href: z.string(),          // deep-link to the surface that OWNS this automation
  triggeredAgentActions: z.array(aiopsTriggeredAgentActionSchema).default([]),
});
export type AiopsAutomatedTask = z.infer<typeof aiopsAutomatedTaskSchema>;

export const aiopsServiceHealthRowSchema = z.object({
  serviceId: z.string(),
  projectId: z.string().optional(),
  projectName: z.string().optional(),
  serviceName: z.string(),
  tier: z.string(),
  status: z.enum(['healthy', 'degraded', 'down']),
  latencyMs: z.number().nullable(),
  latencyTargetMs: z.number().nullable(),
  errorRate: z.number().nullable(),
  errorRateTarget: z.number().nullable(),
  availability: z.number().nullable(),
  availabilityTarget: z.number().nullable(),
  anomaly: z.boolean(),
  href: z.string(),
});
export type AiopsServiceHealthRow = z.infer<typeof aiopsServiceHealthRowSchema>;

export const aiopsAutomationSchema = z.object({
  lineage: aiopsLineageSchema.optional(),
  tasks: z.array(aiopsAutomatedTaskSchema),
  totals: z.object({
    runsThisMonth: z.number().nullable(),
    hoursSavedThisMonth: z.number().nullable(),
    runningCount: z.number(),
    failedCount: z.number(),
  }),
  health: z.array(aiopsServiceHealthRowSchema),
  empty: z.boolean(),
});
export type AiopsAutomation = z.infer<typeof aiopsAutomationSchema>;

// ── Value Management (4 sub-cards) ──────────────────────────────────────────
export const aiopsEfficiencyCardSchema = z.object({
  mttrTrend: z.array(z.object({
    day: z.string(),       // ISO date 'YYYY-MM-DD'
    mttrMinutes: z.number(),
  })),
  currentMttrMinutes: z.number().nullable(),
  mttrDeltaPct: z.number().nullable(),                 // negative = improving
  operationalOverheadSavedUsd: z.number().nullable(),
  optimizedUtilizationSavedUsd: z.number().nullable(),
});
export type AiopsEfficiencyCard = z.infer<typeof aiopsEfficiencyCardSchema>;

export const aiopsAdjustmentSchema = z.object({
  id: z.string(),
  kind: z.enum(['scope-cut', 'resource-reallocation', 'schedule-shift']),
  title: z.string(),
  rationale: z.string(),
  triggeringSignal: z.string(),
  projectId: z.string().nullable(),
  projectName: z.string().nullable(),
  recommendedAt: z.string(),                // ISO timestamp
  triggeredAgentActions: z.array(aiopsTriggeredAgentActionSchema).default([]),
});
export type AiopsAdjustment = z.infer<typeof aiopsAdjustmentSchema>;

export const aiopsIncidentResolutionCardSchema = z.object({
  proactiveCount: z.number().nullable(),
  reactiveCount: z.number(),
  downtimeMinutesAvoided: z.number().nullable(),
  topRiskServices: z.array(z.object({
    serviceId: z.string(),
    serviceName: z.string(),
    tier: z.string(),
    riskScore: z.number().min(0).max(100),
    href: z.string(),
    triggeredAgentActions: z.array(aiopsTriggeredAgentActionSchema).default([]),
  })),
});
export type AiopsIncidentResolutionCard = z.infer<typeof aiopsIncidentResolutionCardSchema>;

export const aiopsValueStreamFlowSchema = z.object({
  valueStreamId: z.string(),
  name: z.string(),
  leadTimeDays: z.number().nullable(),
  throughputPerWeek: z.number().nullable(),
  measurableBusinessValueUsd: z.number().nullable(),
  health: z.enum(['green', 'amber', 'red']),
  href: z.string(),
  triggeredAgentActions: z.array(aiopsTriggeredAgentActionSchema).default([]),
});
export type AiopsValueStreamFlow = z.infer<typeof aiopsValueStreamFlowSchema>;

export const aiopsValueManagementSchema = z.object({
  lineage: aiopsLineageSchema.optional(),
  efficiency: aiopsEfficiencyCardSchema,
  decisions: z.object({
    adjustments: z.array(aiopsAdjustmentSchema),
  }),
  incidentResolution: aiopsIncidentResolutionCardSchema,
  strategicAlignment: z.object({
    valueStreams: z.array(aiopsValueStreamFlowSchema),
  }),
  empty: z.boolean(),
});
export type AiopsValueManagement = z.infer<typeof aiopsValueManagementSchema>;

// ── Challenges & Governance ─────────────────────────────────────────────────
export const aiopsGovernanceTileSchema = z.object({
  key: z.enum(['data-quality', 'skill-gap', 'cultural-shift', 'tool-sprawl']),
  label: z.string(),
  status: z.enum(['green', 'amber', 'red']),
  score: z.number().min(0).max(100).nullable(),
  summary: z.string(),
  evidence: z.array(z.string()),
  triggeredAgentActions: z.array(aiopsTriggeredAgentActionSchema).default([]),
});
export type AiopsGovernanceTile = z.infer<typeof aiopsGovernanceTileSchema>;

export const aiopsGovernanceSchema = z.object({
  lineage: aiopsLineageSchema.optional(),
  tiles: z.array(aiopsGovernanceTileSchema),
});
export type AiopsGovernance = z.infer<typeof aiopsGovernanceSchema>;

// ── Cross-page widget summary (FinOps / Planning / Value Streams chip) ──────
export const aiopsValueStreamHealthChipSchema = z.object({
  valueStreamId: z.string(),
  name: z.string(),
  health: z.enum(['green', 'amber', 'red']),
  signal: z.string(),
});
export type AiopsValueStreamHealthChip = z.infer<typeof aiopsValueStreamHealthChipSchema>;

export const aiopsCrossPageSummarySchema = z.object({
  // FinOps card payload (subset of resource-allocation)
  infrastructureOptimization: z.object({
    callouts: z.array(aiopsScalingCalloutSchema),
    estimatedMonthlySavingsUsd: z.number(),
  }),
  // Planning card payload (subset of value-management.decisions)
  proactiveAdjustments: z.object({
    adjustments: z.array(aiopsAdjustmentSchema),
  }),
  // Value Streams chip payload, keyed by valueStreamId
  valueStreamHealth: z.array(aiopsValueStreamHealthChipSchema),
  empty: z.boolean(),
});
export type AiopsCrossPageSummary = z.infer<typeof aiopsCrossPageSummarySchema>;

// ── AI cost / safety controls (singleton row) ─────────────────────────────
export const aiCostSettings = pgTable("ai_cost_settings", {
  id: text("id").primaryKey().default("singleton"),
  dqAgentAutoRun: boolean("dq_agent_auto_run").notNull().default(false),
  deepResearchCacheTtlHours: integer("deep_research_cache_ttl_hours").notNull().default(168),
  externalForcesCacheTtlHours: integer("external_forces_cache_ttl_hours").notNull().default(168),
  companySearchCacheTtlHours: integer("company_search_cache_ttl_hours").notNull().default(168),
  researchJobMaxAttempts: integer("research_job_max_attempts").notNull().default(1),
  deepResearchMaxOutputTokens: integer("deep_research_max_output_tokens").notNull().default(4096),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export type AiCostSettings = typeof aiCostSettings.$inferSelect;
export const updateAiCostSettingsSchema = z.object({
  dqAgentAutoRun: z.boolean().optional(),
  deepResearchCacheTtlHours: z.number().int().min(0).max(8760).optional(),
  externalForcesCacheTtlHours: z.number().int().min(0).max(8760).optional(),
  companySearchCacheTtlHours: z.number().int().min(0).max(8760).optional(),
  researchJobMaxAttempts: z.number().int().min(1).max(5).optional(),
  deepResearchMaxOutputTokens: z.number().int().min(512).max(16384).optional(),
});
export type UpdateAiCostSettings = z.infer<typeof updateAiCostSettingsSchema>;

// ── Generic TTL'd response cache (Perplexity, etc.) ───────────────────────
export const aiResponseCache = pgTable("ai_response_cache", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
export type AiResponseCache = typeof aiResponseCache.$inferSelect;

// M&A value-realization workspace. All rows are tenant-scoped and the server
// validates each deal/workstream relationship before writes. Modeled demo
// records are explicitly tagged; they must never be counted as verified actuals.
export const mnaDeals = pgTable("mna_deals", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  name: text("name").notNull(),
  acquirer: text("acquirer").notNull(),
  target: text("target").notNull(),
  transactionSide: text("transaction_side").notNull().default("unspecified"),
  stage: text("stage").notNull().default("integration"),
  status: text("status").notNull().default("active"),
  currency: text("currency").notNull().default("USD"),
  dealValue: numeric("deal_value", { precision: 20, scale: 2 }),
  // NULL means the source did not disclose a synergy target; do not collapse
  // that state into a reported $0 target.
  synergyTarget: numeric("synergy_target", { precision: 20, scale: 2 }),
  announcedAt: timestamp("announced_at"),
  closeDate: timestamp("close_date"),
  description: text("description"),
  dataClassification: text("data_classification").notNull().default("owner_entered"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeals: index("mna_deals_config_updated_idx").on(table.configId, table.updatedAt),
}));

export const mnaWorkstreams = pgTable("mna_workstreams", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  name: text("name").notNull(),
  owner: text("owner"),
  status: text("status").notNull().default("not_started"),
  progress: integer("progress").notNull().default(0),
  startDate: timestamp("start_date"),
  dueDate: timestamp("due_date"),
  description: text("description"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_workstreams_tenant_deal_idx").on(table.configId, table.dealId),
}));

export const mnaMilestones = pgTable("mna_milestones", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  workstreamId: varchar("workstream_id").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("not_started"),
  dueDate: timestamp("due_date"),
  completedAt: timestamp("completed_at"),
  description: text("description"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_milestones_tenant_deal_idx").on(table.configId, table.dealId),
  workstream: index("mna_milestones_workstream_idx").on(table.configId, table.workstreamId),
}));

export const mnaOpportunities = pgTable("mna_opportunities", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  workstreamId: varchar("workstream_id"),
  title: text("title").notNull(),
  description: text("description"),
  synergyType: text("synergy_type").notNull().default("cost"),
  owner: text("owner"),
  category: text("category"),
  baselineCost: numeric("baseline_cost", { precision: 20, scale: 2 }),
  validatedRunRate: numeric("validated_run_rate", { precision: 20, scale: 2 }),
  achievedRunRate: numeric("achieved_run_rate", { precision: 20, scale: 2 }),
  realizedRevenue: numeric("realized_revenue", { precision: 20, scale: 2 }),
  grossMarginPct: numeric("gross_margin_pct", { precision: 8, scale: 4 }),
  targetPhase: text("target_phase"),
  realizationSchedule: jsonb("realization_schedule").$type<Array<{ period: string; costPct: number; revenuePct: number; ctaPct: number }>>(),
  status: text("status").notNull().default("identified"),
  currency: text("currency").notNull().default("USD"),
  targetRunRate: numeric("target_run_rate", { precision: 20, scale: 2 }).notNull().default("0"),
  forecastRunRate: numeric("forecast_run_rate", { precision: 20, scale: 2 }).notNull().default("0"),
  confidencePct: integer("confidence_pct").notNull().default(50),
  oneTimeCost: numeric("one_time_cost", { precision: 20, scale: 2 }).notNull().default("0"),
  firstBenefitDate: timestamp("first_benefit_date"),
  evidenceSummary: text("evidence_summary"),
  evidenceSourceId: varchar("evidence_source_id"),
  dataClassification: text("data_classification").notNull().default("owner_entered"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_opportunities_tenant_deal_idx").on(table.configId, table.dealId),
  workstream: index("mna_opportunities_workstream_idx").on(table.configId, table.workstreamId),
}));

export const mnaFinancePolicies = pgTable("mna_finance_policies", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(), dealId: varchar("deal_id").notNull(),
  version: integer("version").notNull().default(1),
  requireSeparation: boolean("require_separation").notNull().default(true),
  leadThreshold: numeric("lead_threshold", { precision: 20, scale: 2 }).notNull().default("1000000"),
  updatedBy: text("updated_by").notNull(), updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, table => ({ scope: uniqueIndex("mna_finance_policy_scope_idx").on(table.configId, table.dealId) }));

export const mnaFinanceReviewers = pgTable("mna_finance_reviewers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(), dealId: varchar("deal_id").notNull(),
  userId: text("user_id").notNull(), role: text("role").notNull(),
  maxApprovalAmount: numeric("max_approval_amount", { precision: 20, scale: 2 }),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, table => ({ scope: uniqueIndex("mna_finance_reviewer_scope_idx").on(table.configId, table.dealId, table.userId) }));

export const mnaValueDecisions = pgTable("mna_value_decisions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(), dealId: varchar("deal_id").notNull(),
  entryId: varchar("entry_id").notNull(), outcome: text("outcome").notNull(),
  reviewerUserId: text("reviewer_user_id").notNull(), reviewerName: text("reviewer_name").notNull(),
  reviewerRole: text("reviewer_role").notNull(), decidedAt: timestamp("decided_at").notNull().defaultNow(),
  note: text("note").notNull(), amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
  currency: text("currency").notNull(),
  evidenceSnapshot: jsonb("evidence_snapshot").$type<Record<string, unknown>>().notNull(),
  policySnapshot: jsonb("policy_snapshot").$type<Record<string, unknown>>().notNull(),
}, table => ({
  entry: uniqueIndex("mna_value_decision_entry_idx").on(table.configId, table.dealId, table.entryId),
  scope: index("mna_value_decision_scope_idx").on(table.configId, table.dealId),
}));

export const mnaValueEntries = pgTable("mna_value_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  opportunityId: varchar("opportunity_id"),
  entryType: text("entry_type").notNull(),
  periodStart: timestamp("period_start"),
  periodEnd: timestamp("period_end"),
  amount: numeric("amount", { precision: 20, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("USD"),
  verificationStatus: text("verification_status").notNull().default("pending"),
  evidenceSourceId: varchar("evidence_source_id"),
  evidenceNote: text("evidence_note"),
  ledgerReference: text("ledger_reference"),
  submittedBy: text("submitted_by"),
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_value_entries_tenant_deal_idx").on(table.configId, table.dealId),
  opportunity: index("mna_value_entries_opportunity_idx").on(table.configId, table.opportunityId),
}));

export const mnaFinanceReconciliationRows = pgTable("mna_finance_reconciliation_rows", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  sourceId: varchar("source_id").notNull(),
  sourceRow: integer("source_row").notNull(),
  entryType: text("entry_type").notNull(),
  amount: text("amount").notNull(),
  currency: text("currency").notNull(),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
  ledgerReference: text("ledger_reference").notNull(),
  opportunityId: varchar("opportunity_id"),
  fxRate: text("fx_rate"),
  fxSource: text("fx_source"),
  fxEffectiveDate: text("fx_effective_date"),
  note: text("note"),
  rawRecord: jsonb("raw_record").$type<Record<string, string>>().notNull(),
  postedEntryId: varchar("posted_entry_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, table => ({
  sourceRecord: uniqueIndex("mna_reconciliation_source_row_idx").on(table.configId, table.dealId, table.sourceId, table.sourceRow),
  tenantDeal: index("mna_reconciliation_tenant_deal_idx").on(table.configId, table.dealId),
}));

export const mnaEvidenceSources = pgTable("mna_evidence_sources", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sourceSide: text("source_side").notNull().default("shared"),
  sourceKind: text("source_kind").notNull().default("document"),
  extractedText: text("extracted_text").notNull().default(""),
  rowCount: integer("row_count").notNull().default(0),
  pageCount: integer("page_count"),
  sourceMetadata: jsonb("source_metadata").notNull().default(sql`'{}'::jsonb`),
  dataClassification: text("data_classification").notNull().default("owner_entered"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_evidence_tenant_deal_idx").on(table.configId, table.dealId),
}));

export type MnaCandidateReference = { sourceId: string; filename: string; page?: number; row?: number; quote: string };
export const mnaSynergyCandidates = pgTable("mna_synergy_candidates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  candidateKey: text("candidate_key").notNull(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  vendorNames: jsonb("vendor_names").$type<string[]>().notNull(),
  references: jsonb("references").$type<MnaCandidateReference[]>().notNull(),
  status: text("status").notNull().default("pending"),
  confirmedVendor: text("confirmed_vendor"),
  proposedAnnualSavings: numeric("proposed_annual_savings", { precision: 20, scale: 2 }),
  currency: text("currency").notNull(),
  reviewNote: text("review_note"),
  reviewedBy: text("reviewed_by"),
  reviewedAt: timestamp("reviewed_at"),
  opportunityId: varchar("opportunity_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  dedup: uniqueIndex("mna_candidate_key_idx").on(table.configId, table.dealId, table.candidateKey),
  tenantDeal: index("mna_candidates_tenant_deal_idx").on(table.configId, table.dealId),
}));

export const mnaVendorRows = pgTable("mna_vendor_rows", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  evidenceSourceId: varchar("evidence_source_id").notNull(),
  sourceSide: text("source_side").notNull(),
  vendorName: text("vendor_name").notNull(),
  normalizedVendor: text("normalized_vendor").notNull(),
  category: text("category"),
  annualSpend: numeric("annual_spend", { precision: 20, scale: 2 }),
  currency: text("currency").notNull().default("USD"),
  sourceRow: integer("source_row").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_vendor_rows_tenant_deal_idx").on(table.configId, table.dealId),
  sourceRow: uniqueIndex("mna_vendor_rows_source_row_idx").on(table.configId, table.evidenceSourceId, table.sourceRow),
}));

export const mnaRisks = pgTable("mna_risks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  workstreamId: varchar("workstream_id"),
  title: text("title").notNull(),
  templateKey: text("template_key"),
  category: text("category"),
  probability: text("probability"),
  leadingIndicators: text("leading_indicators"),
  owner: text("owner"),
  escalationTier: integer("escalation_tier"),
  description: text("description"),
  severity: text("severity").notNull().default("medium"),
  status: text("status").notNull().default("open"),
  valueAtRisk: numeric("value_at_risk", { precision: 20, scale: 2 }).notNull().default("0"),
  currency: text("currency").notNull().default("USD"),
  dueDate: timestamp("due_date"),
  mitigation: text("mitigation"),
  dataClassification: text("data_classification").notNull().default("owner_entered"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_risks_tenant_deal_idx").on(table.configId, table.dealId),
}));

export const mnaChecklistItems = pgTable("mna_checklist_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  phase: text("phase").notNull(),
  templateKey: text("template_key").notNull(),
  section: text("section").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  ownerRole: text("owner_role"),
  owner: text("owner"),
  status: text("status").notNull().default("not_started"),
  priority: text("priority").notNull().default("medium"),
  targetWindow: text("target_window"),
  dueDate: timestamp("due_date"),
  evidenceNote: text("evidence_note"),
  evidenceSourceId: varchar("evidence_source_id"),
  successMeasure: text("success_measure"),
  proposedTarget: text("proposed_target"),
  targetStatus: text("target_status").notNull().default("template_suggestion"),
  dataClassification: text("data_classification").notNull().default("template_suggestion"),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_checklist_tenant_deal_idx").on(table.configId, table.dealId),
  template: uniqueIndex("mna_checklist_template_idx").on(table.configId, table.dealId, table.phase, table.templateKey),
}));

export const mnaValuationModels = pgTable("mna_valuation_models", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  version: integer("version").notNull(),
  name: text("name").notNull(),
  assumptions: jsonb("assumptions").notNull(),
  calculation: jsonb("calculation").notNull(),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  version: uniqueIndex("mna_valuation_version_idx").on(table.configId, table.dealId, table.version),
}));

export const mnaAuditEvents = pgTable("mna_audit_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: varchar("entity_id").notNull(),
  action: text("action").notNull(),
  actorId: text("actor_id"),
  details: jsonb("details").notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  tenantDeal: index("mna_audit_tenant_deal_idx").on(table.configId, table.dealId, table.createdAt),
}));

// Versioned, tenant-scoped M&A agent rules. Rule versions are immutable;
// activating a revision only changes which version is active for its ruleKey.
export const mnaAgentRules = pgTable("mna_agent_rules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  ruleKey: text("rule_key").notNull(),
  version: integer("version").notNull(),
  name: text("name").notNull(),
  instructions: text("instructions").notNull(),
  autonomyMode: text("autonomy_mode").notNull().default("hitl"),
  status: text("status").notNull().default("draft"),
  changeNote: text("change_note"),
  createdBy: text("created_by"),
  activatedAt: timestamp("activated_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  ruleVersion: uniqueIndex("mna_agent_rules_tenant_key_version_idx").on(table.configId, table.ruleKey, table.version),
  activeRules: index("mna_agent_rules_tenant_status_idx").on(table.configId, table.status),
}));

export const mnaAgentRuns = pgTable("mna_agent_runs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  triggerType: text("trigger_type").notNull(),
  triggerEntityType: text("trigger_entity_type"),
  triggerEntityId: varchar("trigger_entity_id"),
  triggeredBy: text("triggered_by"),
  status: text("status").notNull().default("queued"),
  summary: text("summary"),
  error: text("error"),
  ruleSnapshot: jsonb("rule_snapshot").notNull().default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
}, (table) => ({
  tenantDealRuns: index("mna_agent_runs_tenant_deal_idx").on(table.configId, table.dealId, table.createdAt),
}));

export const mnaAgentInsights = pgTable("mna_agent_insights", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  runId: varchar("run_id").notNull(),
  ruleId: varchar("rule_id"),
  kind: text("kind").notNull(),
  severity: text("severity").notNull().default("info"),
  title: text("title").notNull(),
  body: text("body").notNull(),
  evidence: jsonb("evidence").notNull().default(sql`'[]'::jsonb`),
  status: text("status").notNull().default("open"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  tenantDealInsights: index("mna_agent_insights_tenant_deal_idx").on(table.configId, table.dealId, table.createdAt),
}));

export const mnaAgentInbox = pgTable("mna_agent_inbox", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  runId: varchar("run_id").notNull(),
  insightId: varchar("insight_id"),
  ruleId: varchar("rule_id"),
  actionType: text("action_type").notNull(),
  title: text("title").notNull(),
  rationale: text("rationale").notNull(),
  payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
  executionMode: text("execution_mode").notNull().default("hitl"),
  status: text("status").notNull().default("pending"),
  beforeState: jsonb("before_state"),
  afterState: jsonb("after_state"),
  decisionNote: text("decision_note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  resolvedBy: text("resolved_by"),
  resolvedAt: timestamp("resolved_at"),
}, (table) => ({
  tenantInbox: index("mna_agent_inbox_tenant_status_idx").on(table.configId, table.status, table.createdAt),
  tenantDealInbox: index("mna_agent_inbox_tenant_deal_idx").on(table.configId, table.dealId, table.createdAt),
}));

export const mnaAgentQuestions = pgTable("mna_agent_questions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  configId: text("config_id").notNull(),
  dealId: varchar("deal_id").notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  evidence: jsonb("evidence").notNull().default(sql`'[]'::jsonb`),
  askedBy: text("asked_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  tenantDealQuestions: index("mna_agent_questions_tenant_deal_idx").on(table.configId, table.dealId, table.createdAt),
}));

export const vroAgentWorkspaces = pgTable("vro_agent_workspaces", {
  configId: text("config_id").primaryKey().references(() => whiteLabelConfigs.id, { onDelete: "cascade" }),
  state: jsonb("state").$type<import("./vroAgent").VroWorkspace>().notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const vroPortfolioWorkspaces = pgTable("vro_portfolio_workspaces", {
  configId: text("config_id").primaryKey().references(() => whiteLabelConfigs.id, { onDelete: "cascade" }),
  state: jsonb("state").$type<import("./vroPortfolio").VroPortfolioState>().notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const valueOperationsWorkspaces = pgTable("value_operations_workspaces", {
  configId: text("config_id").primaryKey().references(() => whiteLabelConfigs.id, { onDelete: "cascade" }),
  state: jsonb("state").$type<import("./valueOperations").ValueOperationsState>().notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
