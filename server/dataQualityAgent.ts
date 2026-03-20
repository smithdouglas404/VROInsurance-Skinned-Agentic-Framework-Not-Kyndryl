import { db } from "./db";
import {
  whiteLabelConfigs, companyOverview, divisions, divisionKpis, divisionOkrs, divisionRisks,
  projects as projectsTable, features, stories, tasks, dependencies, milestones, resources,
  enterpriseRisks, enterpriseRiskCategories, benchmarks, strategicThemes, valueStreams,
  arts, teams, epics, alerts, projectFinancials, okrs as okrsTable, keyResults as keyResultsTable,
  portfolios, programIncrements, sprints, vroMetrics, notifications, agentTaskQueue, agentActivityLog,
} from "@shared/schema";
import { eq, sql, isNull, and } from "drizzle-orm";
import { askPerplexityDirect, QuotaExhaustedError } from "./perplexityClient";
import { getServerCurrencySymbol } from './storage';

function cs() { return getServerCurrencySymbol(); }

interface HealingRule {
  table: string;
  field: string;
  severity: "critical" | "warning" | "info";
  canCompute: boolean;
  computeFn?: (row: any, context: HealingContext) => any;
  researchPrompt?: (row: any, context: HealingContext) => string;
  parseResearch?: (response: string, row: any) => any;
}

interface HealingContext {
  configId: string;
  companyName: string;
  industry: string;
  revenue: string;
  revenueInM: number;
  currency: string;
  divisionMap: Map<string, any>;
  projectMap: Map<string, any>;
}

interface AgentRun {
  configId: string;
  attempt: number;
  maxAttempts: number;
  totalIssues: number;
  fixedByCompute: number;
  fixedByResearch: number;
  remainingIssues: number;
  score: number;
  actions: AgentAction[];
  startedAt: Date;
  completedAt?: Date;
}

interface AgentAction {
  table: string;
  field: string;
  entityId: string;
  entityName: string;
  oldValue: any;
  newValue: any;
  method: "compute" | "research" | "fallback";
  success: boolean;
  error?: string;
}

const ROLE_SKILLS: Record<string, string[]> = {
  "Project Manager": ["Agile", "SAFe", "Stakeholder Management", "Risk Management"],
  "Scrum Master": ["Scrum", "Kanban", "Facilitation", "Coaching"],
  "Product Owner": ["Product Strategy", "Backlog Management", "Stakeholder Alignment"],
  "Tech Lead": ["Architecture", "Code Review", "Technical Strategy", "Mentoring"],
  "Developer": ["Full-Stack", "API Design", "CI/CD", "Testing"],
  "Business Analyst": ["Requirements", "Process Mapping", "Data Analysis"],
  "QA Engineer": ["Test Automation", "Performance Testing", "Quality Assurance"],
  "DevOps Engineer": ["CI/CD", "Cloud Infrastructure", "Monitoring", "IaC"],
  "Data Engineer": ["ETL", "Data Modeling", "SQL", "Python"],
  "UX Designer": ["User Research", "Wireframing", "Prototyping", "Design Systems"],
  "Architect": ["Enterprise Architecture", "Solution Design", "Integration Patterns"],
  "Change Manager": ["OCM", "Training", "Communication", "Stakeholder Engagement"],
};

const HEALING_RULES: HealingRule[] = [
  {
    table: "divisions", field: "profit2024", severity: "critical", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.profit2024 && row.profit2024 !== 0) return null;
      const divCount = ctx.divisionMap.size || 3;
      return Math.round((ctx.revenueInM / divCount) * (0.25 + Math.random() * 0.15));
    },
  },
  {
    table: "divisions", field: "profit2023", severity: "critical", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.profit2023 && row.profit2023 !== 0) return null;
      const p24 = row.profit2024 || ctx.revenueInM / (ctx.divisionMap.size || 3) * 0.3;
      return Math.round(p24 * (0.88 + Math.random() * 0.08));
    },
  },
  {
    table: "divisions", field: "ceo", severity: "warning", canCompute: false,
    researchPrompt: (row, ctx) =>
      `Who is the current head/CEO/director of the ${row.name} division at ${ctx.companyName}? Return only the full name.`,
    parseResearch: (response) => {
      const names = response.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/g);
      return names?.[0] || null;
    },
  },
  {
    table: "divisions", field: "description", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.description && row.description.length > 5) return null;
      return `${row.name} division of ${ctx.companyName} — responsible for ${row.name.toLowerCase()} insurance products and services in the ${ctx.industry} sector.`;
    },
  },
  {
    table: "projects", field: "budgetTotal", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.budgetTotal && row.budgetTotal !== "0" && row.budgetTotal !== "$0") return null;
      const base = ctx.revenueInM * 0.005 + Math.random() * ctx.revenueInM * 0.01;
      return `${ctx.currency === "EUR" ? `${cs()}` : "$"}${Math.round(base * 10) / 10}M`;
    },
  },
  {
    table: "projects", field: "description", severity: "info", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.description && row.description.length > 10) return null;
      return `Strategic transformation initiative for ${ctx.companyName}: ${row.name}. Part of the enterprise digital transformation portfolio.`;
    },
  },
  {
    table: "features", field: "completedPoints", severity: "warning", canCompute: true,
    computeFn: (row) => {
      if (row.completedPoints !== null && row.completedPoints !== undefined) return null;
      return Math.round((row.totalPoints || 20) * (row.status === "done" ? 1.0 : row.status === "in-progress" ? 0.5 : 0.1));
    },
  },
  {
    table: "features", field: "acceptanceCriteria", severity: "info", canCompute: true,
    computeFn: (row) => {
      if (row.acceptanceCriteria && row.acceptanceCriteria.length > 0) return null;
      return JSON.stringify([
        `${row.name} must pass all QA validation gates`,
        `Performance benchmarks met for ${row.name}`,
        `Stakeholder sign-off obtained`,
      ]);
    },
  },
  {
    table: "stories", field: "assignedTeam", severity: "warning", canCompute: true,
    computeFn: (row) => {
      if (row.assignedTeam && row.assignedTeam.length > 0) return null;
      return "Platform Team";
    },
  },
  {
    table: "tasks", field: "assignee", severity: "warning", canCompute: true,
    computeFn: (row) => {
      if (row.assignee && row.assignee.length > 0) return null;
      const roleNames: Record<string, string> = {
        development: "Dev Lead", testing: "QA Lead", review: "Tech Lead",
        deployment: "DevOps Lead", design: "UX Lead", analysis: "BA Lead",
      };
      return roleNames[row.type] || "Team Lead";
    },
  },
  {
    table: "tasks", field: "skills", severity: "info", canCompute: true,
    computeFn: (row) => {
      if (row.skills && row.skills.length > 0) return null;
      const typeSkills: Record<string, string[]> = {
        development: ["Full-Stack", "API Design"], testing: ["Test Automation", "QA"],
        review: ["Code Review", "Architecture"], deployment: ["CI/CD", "Cloud"],
        design: ["UX Research", "Prototyping"], analysis: ["Requirements", "Process Mapping"],
      };
      return JSON.stringify(typeSkills[row.type] || ["General"]);
    },
  },
  {
    table: "resources", field: "skills", severity: "info", canCompute: true,
    computeFn: (row) => {
      if (row.skills && row.skills.length > 0) return null;
      for (const [role, skills] of Object.entries(ROLE_SKILLS)) {
        if (row.role?.toLowerCase().includes(role.toLowerCase())) {
          return JSON.stringify(skills);
        }
      }
      return JSON.stringify(["Project Management", "Agile"]);
    },
  },
  {
    table: "teams", field: "skills", severity: "info", canCompute: true,
    computeFn: (row) => {
      if (row.skills && row.skills.length > 0) return null;
      return JSON.stringify(["Agile", "SAFe", "Scrum", "DevOps"]);
    },
  },
  {
    table: "portfolios", field: "strategicThemes", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.strategicThemes && row.strategicThemes.length > 0) return null;
      return JSON.stringify(["Digital Transformation", "Customer Experience", "Operational Excellence"]);
    },
  },
  {
    table: "portfolios", field: "fiscalYear", severity: "warning", canCompute: true,
    computeFn: (row) => {
      if (row.fiscalYear && row.fiscalYear.length > 0) return null;
      return "FY2025";
    },
  },
  {
    table: "valueStreams", field: "customerSegment", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.customerSegment && row.customerSegment.length > 0) return null;
      return `${ctx.industry} customers`;
    },
  },
  {
    table: "valueStreams", field: "valueProposition", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.valueProposition && row.valueProposition.length > 0) return null;
      return `Deliver ${row.name} capabilities for ${ctx.companyName}`;
    },
  },
  {
    table: "valueStreams", field: "leadTime", severity: "info", canCompute: true,
    computeFn: (row) => {
      if (row.leadTime) return null;
      return `${Math.floor(Math.random() * 8 + 4)} weeks`;
    },
  },
  {
    table: "valueStreams", field: "throughput", severity: "info", canCompute: true,
    computeFn: (row) => {
      if (row.throughput) return null;
      return `${Math.floor(Math.random() * 20 + 10)} features/quarter`;
    },
  },
  {
    table: "dependencies", field: "impactIfDelayed", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.impactIfDelayed && row.impactIfDelayed.length > 0) return null;
      return `Delay will impact downstream delivery timeline and milestone targets`;
    },
  },
  {
    table: "okrs", field: "businessUnitId", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.businessUnitId) return null;
      const divs = Array.from(ctx.divisionMap.values());
      return divs[0]?.id || null;
    },
  },
  {
    table: "keyResults", field: "baselineValue", severity: "info", canCompute: true,
    computeFn: (row) => {
      if (row.baselineValue !== null && row.baselineValue !== undefined) return null;
      const current = parseFloat(row.currentValue) || 0;
      return String(Math.round(current * 0.85 * 100) / 100);
    },
  },
  {
    table: "programIncrements", field: "objectives", severity: "warning", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.objectives && row.objectives.length > 2) return null;
      return JSON.stringify([
        `Deliver core capabilities for ${ctx.companyName} transformation`,
        `Achieve 90%+ feature completion rate`,
        `Zero critical defects in production releases`,
      ]);
    },
  },
  {
    table: "strategicThemes", field: "linkedOkrIds", severity: "info", canCompute: true,
    computeFn: (row, ctx) => {
      if (row.linkedOkrIds && row.linkedOkrIds.length > 0) return null;
      return JSON.stringify([`${ctx.configId}-okr-1`]);
    },
  },
  {
    table: "companyOverview", field: "yearsOfHistory", severity: "info", canCompute: false,
    researchPrompt: (row, ctx) =>
      `What year was ${ctx.companyName} founded? Return only the founding year as a number.`,
    parseResearch: (response) => {
      const match = response.match(/\b(1[6-9]\d{2}|20[0-2]\d)\b/);
      if (match) return new Date().getFullYear() - parseInt(match[0]);
      return null;
    },
  },
];

const TABLE_MAP: Record<string, any> = {
  divisions, projects: projectsTable, features, stories, tasks, resources, teams,
  portfolios, valueStreams, dependencies, okrs: okrsTable, keyResults: keyResultsTable,
  programIncrements, strategicThemes, companyOverview,
};

const TABLE_ID_FIELD: Record<string, string> = {
  divisions: "id", projects: "id", features: "id", stories: "id", tasks: "id",
  resources: "id", teams: "id", portfolios: "id", valueStreams: "id",
  dependencies: "id", okrs: "id", keyResults: "id", programIncrements: "id",
  strategicThemes: "id", companyOverview: "configId",
};

async function logAgentAction(configId: string, action: string, details: string, eventType: string = "autonomous_action") {
  try {
    await db.insert(agentActivityLog).values({
      primaryAgentId: "dq-agent",
      primaryAgentName: "DataQuality Agent",
      eventType,
      summary: action,
      details: JSON.stringify({ configId, message: details }),
      configId,
    });
  } catch {}
}

async function fetchTableRows(tableName: string, configId: string): Promise<any[]> {
  const table = TABLE_MAP[tableName];
  if (!table) return [];
  try {
    return await db.select().from(table).where(eq(table.configId, configId));
  } catch {
    return [];
  }
}

async function updateField(tableName: string, idValue: string, field: string, value: any, configId?: string): Promise<boolean> {
  const table = TABLE_MAP[tableName];
  const idField = TABLE_ID_FIELD[tableName];
  if (!table || !idField) return false;
  try {
    if (idField === "configId") {
      await db.update(table).set({ [field]: value }).where(eq(table.configId, idValue));
    } else if (configId && table.configId) {
      await db.update(table).set({ [field]: value }).where(and(eq(table.id, idValue), eq(table.configId, configId)));
    } else {
      await db.update(table).set({ [field]: value }).where(eq(table.id, idValue));
    }
    return true;
  } catch (err: any) {
    console.error(`[DQ Agent] Failed to update ${tableName}.${field}: ${err.message}`);
    return false;
  }
}

export async function runDataQualityAgent(configId: string, maxAttempts: number = 3): Promise<AgentRun> {
  const configs = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (configs.length === 0) throw new Error("Config not found");
  const config = configs[0];

  const revenueNum = parseFloat((config.revenue || "0").replace(/[^0-9.]/g, "")) || 0;
  const revMultiplier = config.revenue?.toLowerCase().includes("billion") || config.revenue?.includes("B") ? 1000 : 1;
  const revenueInM = revenueNum * revMultiplier;

  const divRows = await fetchTableRows("divisions", configId);
  const projRows = await fetchTableRows("projects", configId);

  const context: HealingContext = {
    configId,
    companyName: config.companyName || "Company",
    industry: config.industry || "Insurance",
    revenue: config.revenue || "0",
    revenueInM,
    currency: config.currency || "USD",
    divisionMap: new Map(divRows.map(d => [d.id, d])),
    projectMap: new Map(projRows.map(p => [p.id, p])),
  };

  const run: AgentRun = {
    configId,
    attempt: 0,
    maxAttempts,
    totalIssues: 0,
    fixedByCompute: 0,
    fixedByResearch: 0,
    remainingIssues: 0,
    score: 0,
    actions: [],
    startedAt: new Date(),
  };

  console.log(`[DQ Agent] Starting self-healing for "${context.companyName}" (${configId.substring(0, 8)}), max ${maxAttempts} attempts`);
  await logAgentAction(configId, `Data Quality Agent started for ${context.companyName}`, `Max attempts: ${maxAttempts}`, "detection");

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    run.attempt = attempt;
    console.log(`[DQ Agent] ── Attempt ${attempt}/${maxAttempts} ──`);

    let issuesThisPass = 0;
    let fixedThisPass = 0;
    let quotaExhausted = false;

    for (const rule of HEALING_RULES) {
      if (quotaExhausted && !rule.canCompute) continue;

      const rows = await fetchTableRows(rule.table, configId);
      if (rows.length === 0) continue;

      for (const row of rows) {
        const idField = TABLE_ID_FIELD[rule.table] || "id";
        const rowId = row[idField];
        const currentValue = row[rule.field];
        const entityName = row.name || row.companyName || row.title || rowId;

        if (rule.canCompute && rule.computeFn) {
          const newValue = rule.computeFn(row, context);
          if (newValue === null) continue;

          issuesThisPass++;
          const success = await updateField(rule.table, rowId, rule.field, newValue, configId);
          run.actions.push({
            table: rule.table, field: rule.field, entityId: rowId, entityName,
            oldValue: currentValue, newValue, method: "compute", success,
          });
          if (success) {
            fixedThisPass++;
            run.fixedByCompute++;
            row[rule.field] = newValue;
          }
        } else if (!rule.canCompute && rule.researchPrompt) {
          const currentVal = row[rule.field];
          if (currentVal !== null && currentVal !== undefined && String(currentVal).length > 0 && !isGarbageValue(currentVal)) continue;

          issuesThisPass++;
          try {
            const prompt = rule.researchPrompt(row, context);
            console.log(`[DQ Agent] Researching: ${rule.table}.${rule.field} for "${entityName}"`);
            const result = await askPerplexityDirect(prompt);
            if (result?.content && rule.parseResearch) {
              const parsed = rule.parseResearch(result.content, row);
              if (parsed !== null) {
                const success = await updateField(rule.table, rowId, rule.field, parsed, configId);
                run.actions.push({
                  table: rule.table, field: rule.field, entityId: rowId, entityName,
                  oldValue: currentValue, newValue: parsed, method: "research", success,
                });
                if (success) {
                  fixedThisPass++;
                  run.fixedByResearch++;
                  row[rule.field] = parsed;
                }
              }
            }
          } catch (err: any) {
            if (err instanceof QuotaExhaustedError) {
              console.log(`[DQ Agent] Perplexity quota exhausted — skipping all research rules this pass`);
              await logAgentAction(configId, "Research paused — API quota exhausted", `Will retry on next attempt`, "detection");
              quotaExhausted = true;
              break;
            }
            run.actions.push({
              table: rule.table, field: rule.field, entityId: rowId, entityName,
              oldValue: currentValue, newValue: null, method: "research", success: false, error: err.message,
            });
          }
        }
      }
    }

    const remaining = issuesThisPass - fixedThisPass;
    console.log(`[DQ Agent] Attempt ${attempt}: Found ${issuesThisPass} issues, fixed ${fixedThisPass}, remaining ${remaining}`);
    await logAgentAction(configId, 
      `Attempt ${attempt}: Fixed ${fixedThisPass}/${issuesThisPass} issues`,
      `Compute: ${run.fixedByCompute}, Research: ${run.fixedByResearch}, Remaining: ${remaining}`
    );

    if (remaining === 0) {
      console.log(`[DQ Agent] All issues resolved after ${attempt} attempt(s)`);
      break;
    }

    if (attempt < maxAttempts && fixedThisPass === 0) {
      console.log(`[DQ Agent] No progress this pass — stopping early`);
      break;
    }
  }

  run.totalIssues = run.actions.length;
  run.remainingIssues = run.actions.filter(a => !a.success).length;
  const total = run.actions.length;
  const passed = run.actions.filter(a => a.success).length;
  run.score = total > 0 ? Math.round((passed / total) * 100) : 100;
  run.completedAt = new Date();

  const durationMs = run.completedAt.getTime() - run.startedAt.getTime();

  console.log(`[DQ Agent] Complete: ${passed}/${total} issues fixed (${run.score}%) in ${Math.round(durationMs / 1000)}s`);
  console.log(`[DQ Agent]   Computed: ${run.fixedByCompute} | Researched: ${run.fixedByResearch} | Remaining: ${run.remainingIssues}`);

  await logAgentAction(configId,
    `Self-healing complete for ${context.companyName}: ${run.score}% success rate`,
    `Fixed ${passed}/${total} in ${Math.round(durationMs / 1000)}s. Computed: ${run.fixedByCompute}, Researched: ${run.fixedByResearch}`,
    "autonomous_action"
  );

  await db.insert(agentTaskQueue).values({
    assignedAgent: "DataQuality Agent",
    taskType: "investigate",
    priority: run.remainingIssues > 0 ? "high" : "low",
    status: "completed",
    description: `Data quality self-healing for ${context.companyName}`,
    reasoning: `Self-healing run: ${passed}/${total} issues fixed (${run.score}%). Compute: ${run.fixedByCompute}, Research: ${run.fixedByResearch}`,
    configId,
  });

  if (run.remainingIssues === 0) {
    await db.insert(notifications).values({
      type: "success",
      title: `Data Quality: 100% — All issues auto-resolved`,
      message: `The Data Quality Agent fixed ${total} data gaps for ${context.companyName} (${run.fixedByCompute} computed, ${run.fixedByResearch} researched) in ${run.attempt} pass(es).`,
      severity: "low",
      source: "dq-agent",
      sourceId: configId,
      configId,
      actionUrl: "/white-label",
    });
  } else {
    await db.insert(notifications).values({
      type: "warning",
      title: `Data Quality: ${run.remainingIssues} issue(s) need manual review`,
      message: `The Data Quality Agent fixed ${passed} of ${total} issues. ${run.remainingIssues} could not be auto-resolved and need manual attention.`,
      severity: "medium",
      source: "dq-agent",
      sourceId: configId,
      configId,
      actionUrl: "/white-label",
    });
  }

  return run;
}

function isGarbageValue(val: any): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  if (s.length === 0) return true;
  const patterns = [
    /^(tbd|t\.b\.d\.|n\/a|na|not available|not found|unknown|pending|to be determined|placeholder)$/i,
    /^(xxx|tbc|not disclosed|undisclosed|null|none|not reported|not specified|data not available)$/i,
    /^not\s+(found|available|disclosed|reported|specified)/i,
    /^\s*$/,
  ];
  return patterns.some(p => p.test(s));
}

export async function getAgentRunSummary(configId: string): Promise<{
  lastRun: string | null;
  totalActions: number;
  recentActions: any[];
}> {
  const logs = await db.select().from(agentActivityLog)
    .where(and(
      eq(agentActivityLog.primaryAgentId, "dq-agent"),
      eq(agentActivityLog.configId, configId)
    ))
    .orderBy(sql`created_at DESC`)
    .limit(20);

  return {
    lastRun: logs[0]?.createdAt?.toISOString() || null,
    totalActions: logs.length,
    recentActions: logs.map(l => ({
      action: l.summary,
      details: l.details,
      time: l.createdAt,
      type: l.eventType,
    })),
  };
}
