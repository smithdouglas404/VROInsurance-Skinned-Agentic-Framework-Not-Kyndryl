/**
 * Pacific Life source adapter (legacy filename retained for compatibility).
 * This is reviewed company evidence, NOT a tenant-wide policy. Reusable
 * integrity rules belong in tenantMaintenance and tenantDeliveryCompleteness.
 *
 * This module deliberately does not create projects or change project delivery
 * fields.  It turns already-stored source facts and project signals into the
 * strategy, risk, governance, OCM, VRO, alert, and business-case shapes read by
 * the dashboard.  All generated operational values are labelled as modeled
 * planning estimates.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "./db";
import {
  agentMemory,
  alerts,
  businessCases,
  keyResults,
  okrs,
  projectMetrics,
  projects,
  risks,
  vroMetrics,
  whiteLabelConfigs,
} from "@shared/schema";

const REPORT_URL = "https://www.pacificlife.com/content/dam/paclife/crp/public/financials/2025_Annual_Report.pdf";
const SUPPLEMENT_PATH = join(process.cwd(), ".local/onboarding-audits/pacific-source-supplement.json");
const PREFIX = "strategy-complete";
const PLANNING_SOURCE = "Modeled planning estimate from stored project signals (not company-reported)";

type JsonObject = Record<string, any>;

export interface StrategyKeyResult {
  description: string;
  metricName: string;
  baselineValue: string;
  currentValue: string;
  targetValue: string;
  unit: string;
  source: string;
}

export interface StrategyObjective {
  objective: string;
  owner: string;
  priority: string;
  keyResults: StrategyKeyResult[];
}

const sourcedKr = (
  description: string,
  metricName: string,
  baselineValue: string,
  currentValue: string,
  targetValue: string,
  unit: string,
): StrategyKeyResult => ({
  description,
  metricName,
  baselineValue,
  currentValue,
  targetValue,
  unit,
  source: `Pacific Life 2025 Annual Report baseline; ${PLANNING_SOURCE} target`,
});

/** Exported for focused tests and review without touching the database. */
export function pacificPlanningObjectives(): StrategyObjective[] {
  return [
    {
      objective: "Planning objective: sustain profitable enterprise growth while protecting financial strength",
      owner: "Darryl Button — Chief Executive Officer",
      priority: "critical",
      keyResults: [
        sourcedKr("Maintain operating revenue at or above the 2025 reported baseline", "Operating revenue", "15.7", "18.8", "18.8", "USD billions"),
        sourcedKr("Maintain adjusted operating income at or above the 2025 reported baseline", "Adjusted operating income", "1.3", "1.5", "1.5", "USD billions"),
        sourcedKr("Keep active strategic initiatives with an assigned risk owner", "Risk-owner coverage", "0", "0", "100", "%"),
      ],
    },
    {
      objective: "Planning objective: scale customer and distribution outcomes across operating businesses",
      owner: "Darryl Button — Chief Executive Officer",
      priority: "high",
      keyResults: [
        sourcedKr("Maintain Consumer Markets annuity sales at or above the reported baseline", "Annuity sales", "16", "16", "16", "USD billions"),
        sourcedKr("Maintain Workforce Benefits repeat broker sales at or above the reported baseline", "Repeat broker sales", "85", "85", "85", "%"),
        sourcedKr("Maintain Institutional pension risk transfer sales at or above the reported baseline", "Pension risk transfer sales", "3.2", "3.2", "3.2", "USD billions"),
      ],
    },
    {
      objective: "Planning objective: advance responsible digital and AI-enabled operations",
      owner: "Mary Beth Eckert — Chief Information and Digital Officer",
      priority: "high",
      keyResults: [
        sourcedKr("Establish measured adoption reporting for responsible GenAI initiatives", "Initiatives with adoption reporting", "0", "0", "100", "%"),
        sourcedKr("Establish outcome measurement for straight-through-processing initiatives", "Initiatives with outcome measures", "0", "0", "100", "%"),
        sourcedKr("Complete governance checkpoints for active digital and AI initiatives", "Governance checkpoint completion", "0", "0", "100", "%"),
      ],
    },
    {
      objective: "Planning objective: strengthen enterprise talent, learning, and change adoption",
      owner: "Laura Cushing — Chief People Experience Officer",
      priority: "high",
      keyResults: [
        sourcedKr("Define completion measures for reported digital and AI upskilling programs", "Programs with completion measures", "0", "0", "100", "%"),
        sourcedKr("Define outcome measures for reported leadership-development programs", "Programs with outcome measures", "0", "0", "100", "%"),
        sourcedKr("Publish stakeholder and communications plans for active transformations", "Initiatives with change plans", "0", "0", "100", "%"),
      ],
    },
    {
      objective: "Planning objective: deepen responsible investment and community impact",
      owner: "Tod Nasser — Chief Investment Officer",
      priority: "high",
      keyResults: [
        sourcedKr("Maintain responsible-investment-related assets at or above the reported baseline", "Responsible-investment-related assets", "18.1", "18.1", "18.1", "USD billions"),
        sourcedKr("Maintain annual global charitable giving at or above the reported baseline", "Global charitable giving", "9.7", "9.7", "9.7", "USD millions"),
        sourcedKr("Maintain annual employee volunteer hours at or above the reported baseline", "Volunteer hours", "21000", "21000", "21000", "hours"),
      ],
    },
  ];
}

export function modeledOpsEstimate(status: string | null, priority: string | null, riskCount: number) {
  const unhealthy = ["delayed", "at-risk", "blocked", "red"].includes((status || "").toLowerCase());
  const elevated = unhealthy || (priority || "").toLowerCase() === "critical";
  const operationalRiskScore = Math.min(90, 34 + riskCount * 6 + (elevated ? 20 : 0));
  return {
    operationalRiskScore,
    verdict: operationalRiskScore >= 70 ? "redesign" : operationalRiskScore >= 50 ? "re-evaluate" : "proceed",
    sev1Count: 0,
    sev2Count: elevated ? 1 : 0,
    sev3Count: Math.max(1, riskCount - 1),
    blockedDeployRate: elevated ? 0.12 : 0.04,
    sloBreaches: 0,
    sloHeadroom: elevated ? 0.15 : 0.3,
    feasibility: elevated ? "tight" : "feasible",
    drivers: [
      `${riskCount} modeled planning risks linked to project signals`,
      `Project health status is ${status || "active"}`,
      `Project priority is ${priority || "medium"}`,
    ],
    rationale: `${PLANNING_SOURCE}; no live service telemetry or paid estimation call was used.`,
    capacityMultiplier: elevated ? 1.3 : 1.15,
    modelUsed: "deterministic-project-signals-v1",
    estimatedAt: "2026-09-18",
  };
}

async function loadSupplement(fallback: JsonObject): Promise<JsonObject> {
  try {
    return JSON.parse(await readFile(SUPPLEMENT_PATH, "utf8"));
  } catch {
    return fallback;
  }
}

function parseJson(value: string | null): JsonObject {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function governanceAndOcm(supplement: JsonObject, grounded: JsonObject) {
  const board = supplement?.governance?.board;
  const standing = supplement?.governance?.standingCommittees;
  const actions: string[] = supplement?.ocmPeopleAndAdoption?.reportedQualitativeActions
    || grounded?.ocmPeopleAndAdoption?.reportedQualitativeActions
    || grounded?.capabilities?.map((capability: JsonObject) => capability.name).filter(Boolean)
    || [];
  const groundedPolicies = grounded?.policies?.map((policy: JsonObject) => policy.name).filter(Boolean) || [];
  return {
    governanceData: {
      boardSize: board?.reported2025BoardSize || 10,
      committees: standing?.names || [
        "Governance and Nominating Committee",
        "Audit Committee",
        "Talent Development and Compensation Committee",
        "Investment and Finance Committee",
      ],
      complianceFrameworks: groundedPolicies.length ? groundedPolicies : [
        "Pacific Mutual Holding Company Board and Corporate Governance Guidelines",
        "Standing committee charters (current document approved May 21, 2026; not a 2025 membership roster)",
      ],
      riskFramework: "Modeled planning control: project risks reviewed at delivery and investment governance checkpoints",
      complianceItems: [
        { name: "Board independence guideline", status: "active", description: "Current guideline requires at least 75% independent directors; actual 2025 independent-director count is not disclosed.", agentOwner: "governance" },
        { name: "Committee cadence control", status: "active", description: "Current charters set annual minimum meeting frequencies for the four standing committees.", agentOwner: "governance" },
      ],
      source: "2025 Annual Report board roster; current governance guidelines/charters (2026 date kept distinct)",
    },
    ocmData: {
      trainingPrograms: actions.slice(0, 5).map((name) => ({
        name,
        scale: "Reported qualitative action; participation, completion, hours, and budget not disclosed",
        status: "reported",
      })),
      adoptionMetrics: [
        { name: "Modeled planning - initiatives with adoption measures", currentValue: "0", targetValue: "100", unit: "percentage" },
        { name: "Modeled planning - training programs with completion measures", currentValue: "0", targetValue: "100", unit: "percentage" },
      ],
      stakeholderGroups: [
        { name: "Employees affected by digital and AI initiatives", impact: "high", readiness: "not assessed — not disclosed", strategy: "Modeled planning control: measure readiness before rollout and do not infer engagement." },
        { name: "Business and technology initiative owners", impact: "high", readiness: "not assessed — not disclosed", strategy: "Modeled planning control: assign adoption outcomes and governance checkpoints." },
      ],
      communicationPlan: [
        { audience: "Affected employees", channel: "Modeled planning: manager briefings and learning channels", frequency: "At each rollout gate", owner: "Initiative change lead" },
        { audience: "Executive sponsors", channel: "Modeled planning: portfolio governance review", frequency: "Monthly", owner: "Initiative sponsor" },
      ],
      disclosureNote: "The report does not disclose employee engagement, readiness, training completion, or adoption rates.",
    },
  };
}

export async function ensureTenantStrategyCompleteness(configId: string): Promise<Record<string, number>> {
  if (!configId?.trim()) throw new Error("ensureTenantStrategyCompleteness requires a configId");

  const [config] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId)).limit(1);
  if (!config) throw new Error(`White-label config not found: ${configId}`);

  const grounded = parseJson(config.groundedFacts);
  const supplement = await loadSupplement(grounded);
  if (config.companyName.trim().toLowerCase() !== "pacific life") {
    throw new Error(`Pacific strategy completeness cannot be applied to tenant "${config.companyName}"`);
  }
  if (supplement?.auditScope?.configId && supplement.auditScope.configId !== configId) {
    throw new Error(`Source supplement belongs to a different tenant: ${supplement.auditScope.configId}`);
  }
  const payload = governanceAndOcm(supplement, grounded);
  const research = { ...parseJson(config.aiResearchData), ...payload };
  const objectives = pacificPlanningObjectives();

  return db.transaction(async (tx) => {
    const counts: Record<string, number> = {
      okrs: 0, keyResults: 0, risks: 0, vroMetrics: 0, alerts: 0,
      businessCases: 0, governanceSnapshots: 0, ocmSnapshots: 0, agentMemory: 0,
    };

    await tx.update(whiteLabelConfigs)
      .set({ aiResearchData: JSON.stringify(research), updatedAt: new Date() })
      .where(eq(whiteLabelConfigs.id, configId));

    for (let oi = 0; oi < objectives.length; oi++) {
      const objective = objectives[oi];
      const okrId = `${PREFIX}-${configId}-okr-${oi + 1}`;
      await tx.insert(okrs).values({
        id: okrId, objective: objective.objective, strategicPriority: objective.priority,
        owner: objective.owner, overallProgress: "0", status: "active",
        dataSource: "Pacific Life 2025 Annual Report baselines with explicitly modeled planning objective",
        dataSourceUrl: REPORT_URL, dataSourceDate: "2025-12-31", fiscalYear: "FY2026 planning", configId,
      }).onConflictDoUpdate({
        target: okrs.id,
        set: { objective: objective.objective, owner: objective.owner, strategicPriority: objective.priority,
          dataSource: "Pacific Life 2025 Annual Report baselines with explicitly modeled planning objective",
          dataSourceUrl: REPORT_URL, dataSourceDate: "2025-12-31", fiscalYear: "FY2026 planning", configId },
      });
      counts.okrs++;
      for (let ki = 0; ki < objective.keyResults.length; ki++) {
        const kr = objective.keyResults[ki];
        await tx.insert(keyResults).values({
          id: `${okrId}-kr-${ki + 1}`, okrId, description: kr.description,
          metricName: kr.metricName, baselineValue: kr.baselineValue, currentValue: kr.currentValue,
          targetValue: kr.targetValue, unit: kr.unit, progress: kr.currentValue === kr.targetValue ? "100" : "0",
          trend: "stable", dataSource: kr.source, dataSourceUrl: REPORT_URL,
          lastMeasuredDate: "2025-12-31", configId,
        }).onConflictDoUpdate({
          target: keyResults.id,
          set: { description: kr.description, metricName: kr.metricName, baselineValue: kr.baselineValue,
            currentValue: kr.currentValue, targetValue: kr.targetValue, unit: kr.unit,
            dataSource: kr.source, dataSourceUrl: REPORT_URL, lastMeasuredDate: "2025-12-31", configId },
        });
        counts.keyResults++;
      }
    }

    // Preserve pre-existing sourced objectives, while bringing each to a complete
    // measurable planning shape rather than deleting or overwriting its facts.
    const existingOkrs = await tx.select().from(okrs).where(eq(okrs.configId, configId));
    for (const existing of existingOkrs.filter((o) => !o.id.startsWith(`${PREFIX}-`))) {
      const existingKrs = await tx.select().from(keyResults).where(and(eq(keyResults.configId, configId), eq(keyResults.okrId, existing.id)));
      for (const kr of existingKrs) {
        await tx.update(keyResults).set({
          baselineValue: kr.baselineValue || "0",
          currentValue: kr.currentValue || kr.progress || "0",
          targetValue: kr.targetValue || "100",
          unit: kr.unit || "%",
          dataSource: kr.dataSource || PLANNING_SOURCE,
        }).where(and(eq(keyResults.id, kr.id), eq(keyResults.configId, configId)));
      }
      for (let n = existingKrs.length; n < 3; n++) {
        const labels = ["Milestone completion", "Outcome-measure coverage", "Governance-review completion"];
        await tx.insert(keyResults).values({
          id: `${PREFIX}-${configId}-legacy-${existing.id}-kr-${n + 1}`,
          okrId: existing.id,
          description: `Modeled planning measure: ${labels[n] || "Objective delivery"} for "${existing.objective}"`,
          metricName: labels[n] || "Objective delivery", baselineValue: "0", currentValue: "0",
          targetValue: "100", unit: "%", progress: "0", trend: "stable",
          dataSource: PLANNING_SOURCE, lastMeasuredDate: "2026-09-18", configId,
        }).onConflictDoNothing();
        counts.keyResults++;
      }
    }

    const activeProjects = await tx.select().from(projects).where(and(
      eq(projects.configId, configId),
      inArray(projects.status, ["active", "in-progress", "at-risk", "delayed", "planning", "implementing", "red", "amber", "green"]),
    ));
    for (const project of activeProjects) {
      const existingMetrics = await tx.select({ id: projectMetrics.id }).from(projectMetrics)
        .where(and(eq(projectMetrics.configId, configId), eq(projectMetrics.projectId, project.id)));
      if (!existingMetrics.length) {
        const value = Math.max(0, Math.min(100, parseFloat(project.predictability || "0")));
        await tx.insert(projectMetrics).values({
          id: `${project.id}-modeled-predictability`, projectId: project.id,
          projectName: project.name, metricKey: "delivery_predictability",
          metricName: "Delivery predictability (modeled planning)",
          currentValue: String(value), previousValue: String(value),
          threshold: "70", criticalThreshold: "55", direction: "higher_is_better",
          unit: "percentage", agentOwner: "planning", configId,
        }).onConflictDoNothing();
      }
      const unhealthy = ["at-risk", "delayed", "red"].includes((project.status || "").toLowerCase());
      const templates = [
        {
          name: "Delivery schedule and dependency exposure",
          probability: unhealthy ? "high" : "medium", impact: "high",
          mitigation: "Modeled planning control: review critical path and dependencies at each delivery checkpoint; assign recovery actions with due dates.",
          owner: "Project Manager",
        },
        {
          name: "Operational readiness and control validation",
          probability: "medium", impact: unhealthy ? "high" : "medium",
          mitigation: "Modeled planning control: complete operational-readiness, compliance, security, and rollback evidence before release approval.",
          owner: "Risk & Compliance Lead",
        },
        {
          name: "Adoption and benefit-realization measurement",
          probability: "medium", impact: "medium",
          mitigation: "Modeled planning control: define adoption and outcome measures, baseline them before rollout, and review monthly without inferring undisclosed engagement.",
          owner: "Change Lead",
        },
      ];
      for (let ri = 0; ri < templates.length; ri++) {
        await tx.insert(risks).values({
          id: `${PREFIX}-${configId}-${project.id}-risk-${ri + 1}`, projectId: project.id,
          ...templates[ri], status: "open", configId,
        }).onConflictDoUpdate({
          target: risks.id,
          set: { ...templates[ri], status: "open", configId },
        });
        counts.risks++;
      }
    }

    const atRiskCount = activeProjects.filter((p) => ["at-risk", "delayed", "red"].includes((p.status || "").toLowerCase())).length;
    // The wizard supplies twelve portfolio-delivery measures. Label those
    // values honestly, then add six report-sourced business measures to reach
    // the reference density of eighteen rather than creating duplicates.
    await tx.update(vroMetrics).set({ source: PLANNING_SOURCE })
      .where(and(eq(vroMetrics.configId, configId), like(vroMetrics.metricKey, `dash-${configId}-%`)));
    const vroDefs = [
      ["annuity-sales", "Annuity Sales (reported 2025)", "16", "USD billions", "annual-report"],
      ["repeat-broker-sales", "Repeat Broker Sales (reported 2025)", "85", "%", "annual-report"],
      ["prt-sales", "Pension Risk Transfer Sales (reported 2025)", "3.2", "USD billions", "annual-report"],
      ["stable-value-new-business", "Stable Value Wrap New Business (reported 2025)", "4.5", "USD billions", "annual-report"],
      ["reinsurance-treaties", "Reinsurance Treaties (reported 2025)", "1970", "treaties", "annual-report"],
      ["lives-reinsured", "Lives Reinsured (reported 2025)", "14.6", "millions", "annual-report"],
    ] as const;
    for (let i = 0; i < vroDefs.length; i++) {
      const [key, label, value, unit] = vroDefs[i];
      await tx.insert(vroMetrics).values({
        metricKey: `${PREFIX}-${configId}-${key}`, label, value, unit,
        color: "text-blue-600",
        source: "Pacific Life 2025 Annual Report",
        category: "vro", sortOrder: 100 + i, isActive: true, configId,
      }).onConflictDoUpdate({
        target: vroMetrics.metricKey,
        set: { label, value, unit, source: "Pacific Life 2025 Annual Report",
          category: "vro", sortOrder: 100 + i, isActive: true, configId },
      });
      counts.vroMetrics++;
    }

    const alertDefs = [
      ["governance-snapshot", "Governance source profile available", "The reported 2025 board has 10 directors. Four standing committees and cadence requirements come from current official guidelines/charters; no 2025 committee assignments are inferred.", "info", "risk"],
      ["ocm-measures-gap", "OCM measurement baseline required", "Digital/AI upskilling and leadership development are reported qualitatively, but engagement, readiness, completion, and adoption rates are not disclosed. Establish baselines before claims are made.", "medium", "agent"],
      ["project-risk-coverage", "Project risk registers completed", `${activeProjects.length} active projects have modeled planning risk controls with named accountable roles. These are planning controls, not audited incidents.`, "info", "risk"],
      ["adoption-controls", "Adoption controls need operational measures", "Define adoption, training-completion, and benefit measures for active initiatives; current planning baselines are explicitly zero until measured.", "medium", "quality"],
      ["governance-controls", "Governance checkpoint evidence needed", "Capture compliance, security, operational-readiness, and rollback evidence at initiative gates.", "medium", "risk"],
      ["competitive-evidence", "Competitive context evidence gap", "Business cases do not have report-sourced competitor comparisons. Validate external benchmarks before making competitive claims.", "low", "quality"],
      ["health-signals", "Project health signals linked to risk review", `${atRiskCount} active projects currently carry at-risk or delayed status signals and should receive prioritized mitigation review.`, atRiskCount ? "high" : "info", "schedule"],
    ] as const;
    for (const [key, title, message, severity, category] of alertDefs) {
      await tx.insert(alerts).values({
        id: `${PREFIX}-${configId}-alert-${key}`, title, message, severity, category,
        status: "active", source: key.startsWith("ocm") || key === "adoption-controls" ? "ocm-agent" : "governance-agent",
        sourceEntityType: "white_label_config", sourceEntityId: configId,
        metadata: JSON.stringify(key === "governance-snapshot" ? {
          type: "governance-snapshot",
          boardSize: payload.governanceData.boardSize,
          committees: payload.governanceData.committees,
          complianceFrameworks: payload.governanceData.complianceFrameworks,
          riskFramework: payload.governanceData.riskFramework,
          source: "stored-source-supplement",
          configId,
        } : key === "ocm-measures-gap" ? {
          type: "ocm-snapshot",
          trainingPrograms: payload.ocmData.trainingPrograms,
          stakeholderGroups: payload.ocmData.stakeholderGroups,
          communicationPlan: payload.ocmData.communicationPlan,
          disclosureNote: payload.ocmData.disclosureNote,
          source: "stored-source-supplement",
          configId,
        } : { type: key, source: "modeled-planning-control", configId }),
        configId,
      }).onConflictDoUpdate({ target: alerts.id, set: { title, message, severity, category, status: "active", sourceEntityType: "white_label_config", sourceEntityId: configId, configId } });
      counts.alerts++;
    }

    const cases = await tx.select().from(businessCases).where(eq(businessCases.configId, configId));
    for (const bc of cases) {
      const linked = activeProjects.filter((p) => (bc.linkedProjects || []).includes(p.id) || (bc.linkedProjects || []).includes(p.name));
      const signalProjects = linked.length ? linked : activeProjects.filter((p) => p.divisionId && p.divisionId === bc.divisionId).slice(0, 1);
      const signal = signalProjects[0];
      const caseRiskCount = signal ? 3 : 0;
      const estimate = modeledOpsEstimate(signal?.status || null, signal?.priority || null, caseRiskCount);
      const flags = [
        signal ? `Project signal: ${signal.status || "active"} health; ${signal.priority || "medium"} priority` : "No linked project signal; operational evidence review required",
        "Modeled planning estimate — no live service telemetry",
        "Adoption/readiness rate not disclosed",
      ];
      await tx.update(businessCases).set({
        healthFlags: flags,
        competitiveContext: "The stored 2025 report does not provide initiative-level competitor comparisons. Competitive context remains an evidence-gathering item and no market-position claim is inferred.",
        aiopsLlmEstimate: estimate,
      }).where(and(eq(businessCases.id, bc.id), eq(businessCases.configId, configId)));
      counts.businessCases++;
    }

    const firstProject = activeProjects[0];
    if (firstProject) {
      const metrics = [
        ["governance_control_coverage", "Governance Control Coverage (modeled planning)", "0", "governance"],
        ["ocm_measurement_coverage", "OCM Measurement Coverage (modeled planning)", "0", "ocm"],
      ] as const;
      for (const [key, name, value, owner] of metrics) {
        await tx.insert(projectMetrics).values({
          id: `${PREFIX}-${configId}-metric-${key}`, projectId: firstProject.id,
          projectName: "Enterprise planning controls", metricKey: key, metricName: name,
          currentValue: value, previousValue: "0", threshold: "70", criticalThreshold: "40",
          direction: "higher_is_better", unit: "percentage", agentOwner: owner, configId,
        }).onConflictDoUpdate({ target: projectMetrics.id, set: { projectId: firstProject.id, projectName: "Enterprise planning controls", metricName: name, currentValue: value, configId } });
      }
    }

    const memories = [
      ["governance", "Governance source profile", "Reported 2025 board size: 10. Current official guidelines identify four standing committees and require at least 75% independent directors. Actual 2025 independence count, committee assignments, and attendance are not disclosed."],
      ["ocm", "OCM source profile", "Reported qualitative actions include digital/AI upskilling, leadership development, early-career pipelines, responsible GenAI adoption, and straight-through processing. Employee engagement, readiness, training completion, and adoption rates are not disclosed."],
    ] as const;
    for (const [agentId, targetName, content] of memories) {
      await tx.insert(agentMemory).values({
        id: `${PREFIX}-${configId}-memory-${agentId}`, agentId, memoryType: "insight",
        targetType: "company", targetId: configId, targetName, content, confidence: "0.95",
        metadata: JSON.stringify({ source: "pacific-source-supplement", configId }), configId,
      }).onConflictDoUpdate({ target: agentMemory.id, set: { content, confidence: "0.95", metadata: JSON.stringify({ source: "pacific-source-supplement", configId }), configId } });
      counts.agentMemory++;
    }
    counts.governanceSnapshots = 1;
    counts.ocmSnapshots = 1;
    return counts;
  });
}