import { and, eq } from "drizzle-orm";
import { db, pool } from "../../server/db";
import { whiteLabelConfigs, mnaDeals, mnaChecklistItems, mnaRisks, mnaOpportunities, mnaValuationModels, mnaAuditEvents } from "../../shared/schema";
import { mnaRiskTemplates } from "../../shared/mnaImoTemplates";
import { calculateMnaValuation, type MnaValuationAssumptions } from "../../shared/mnaValuation";
import { ensureMnaImoTemplates, listMnaImoItems } from "../../server/mnaImo";

const configId = process.argv[2];
try {
  const [config] = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!config || !/nextera/i.test(config.companyName)) throw new Error("Explicit NextEra tenant required.");
  const deals = await db.select().from(mnaDeals).where(eq(mnaDeals.configId, configId));
  const knownSides: Record<string, string> = {
    "c9b516d1-645a-4d18-b6d5-79ab2d57e2b9": "buy_side",
    "37542253-d41b-4207-a6dc-875f95bd1a90": "buy_side",
    "e0b8f11d-584f-492d-a9b7-c884f5b097b1": "merger",
    "a23db4bf-1c65-40c1-987d-edc3ded4415b": "buy_side",
  };
  for (const deal of deals) {
    if (deal.transactionSide === "unspecified" && knownSides[deal.id]) await db.update(mnaDeals).set({
      transactionSide: knownSides[deal.id],
    }).where(and(eq(mnaDeals.configId, configId), eq(mnaDeals.id, deal.id)));
    await ensureMnaImoTemplates(configId, deal.id);
    if (deal.dataClassification !== "synthetic_demo" || deal.id !== "37542253-d41b-4207-a6dc-875f95bd1a90") continue;
    const items = await listMnaImoItems(configId, deal.id);
    for (const [index, item] of items.entries()) {
      if (item.status !== "not_started" || item.evidenceNote || item.owner) continue;
      const status = index % 11 === 0 ? "blocked" : index % 3 === 0 ? "in_progress" : index % 4 === 0 ? "not_started" : "complete";
      await db.update(mnaChecklistItems).set({
        status, owner: item.ownerRole, dataClassification: "synthetic_demo",
        evidenceNote: status === "complete" ? "Synthetic demonstration: functional owner reviewed the sample deliverable and accepted the modeled evidence. Not a NextEra actual." : "Synthetic demonstration: working item for owner review; no actual NextEra delivery status implied.",
        updatedAt: new Date(),
      }).where(and(eq(mnaChecklistItems.configId, configId), eq(mnaChecklistItems.id, item.id)));
    }
    for (const risk of mnaRiskTemplates) await db.insert(mnaRisks).values({
      id: `${deal.id}-template-${risk.code}`, configId, dealId: deal.id,
      templateKey: risk.code, title: `${risk.code}: ${risk.title}`, description: risk.description,
      category: risk.category, probability: risk.probability, severity: risk.severity,
      leadingIndicators: risk.leadingIndicators, mitigation: risk.mitigation, owner: risk.owner,
      escalationTier: risk.escalationTier, currency: deal.currency, dataClassification: "modeled_demo",
    }).onConflictDoNothing();
    const schedule = [
      { period: "Q1 / Days 1–90", costPct: 15, revenuePct: 0, ctaPct: 60 },
      { period: "Q2 / Days 91–180", costPct: 45, revenuePct: 15, ctaPct: 30 },
      { period: "Q3 / Days 181–270", costPct: 75, revenuePct: 40, ctaPct: 10 },
      { period: "Q4 / Days 271–360", costPct: 95, revenuePct: 70, ctaPct: 0 },
      { period: "Year 2+ run-rate", costPct: 100, revenuePct: 100, ctaPct: 0 },
    ];
    const examples = [
      ["CS-01", "IT & Systems", "Consolidate duplicate CRM instances", "VP IT", 1200000, 400000, 150000, 100000, 75, 0, 0, "Day 1–100"],
      ["CS-02", "Procurement", "Renegotiate combined cloud-hosting tiers", "Director Operations", 3500000, 600000, 600000, 0, 90, 0, 0, "Day 30–60"],
      ["CS-03", "Real Estate", "Consolidate a duplicate office lease", "Facilities Lead", 800000, 500000, 0, 150000, 70, 0, 0, "Day 61–180"],
      ["CS-04", "People & Organization", "Resolve overlapping corporate administrative roles", "CPO / HR", 2400000, 1100000, 800000, 400000, 75, 0, 0, "Day 1–90"],
      ["RS-01", "Cross-sell", "Cross-sell complementary services to priority enterprise accounts", "Chief Revenue Officer", 0, 2000000, 0, 0, 60, 400000, 75, "Day 31–100"],
      ["RS-02", "Geographic Expansion", "Expand distribution through combined channels", "Commercial Lead", 0, 1500000, 0, 0, 40, 0, 60, "Day 61–180"],
      ["RS-03", "Pricing", "Align renewal pricing and packaging", "Pricing Lead", 0, 800000, 0, 0, 80, 200000, 90, "Day 31–100"],
    ] as const;
    for (const [code, category, title, owner, baseline, target, achieved, cta, confidence, revenue, margin, phase] of examples) {
      await db.insert(mnaOpportunities).values({
        id: `${deal.id}-template-${code}`, configId, dealId: deal.id, title: `${code}: ${title}`,
        synergyType: code.startsWith("CS") ? "cost" : "revenue", status: "identified",
        category, owner, baselineCost: String(baseline), targetRunRate: String(target),
        forecastRunRate: String(target), achievedRunRate: String(achieved), realizedRevenue: String(revenue),
        grossMarginPct: String(margin), oneTimeCost: String(cta), confidencePct: confidence,
        targetPhase: phase, realizationSchedule: schedule, currency: deal.currency, dataClassification: "modeled_demo",
        evidenceSummary: "Illustrative values from the user-supplied synergy model template, adapted to a fictional integration. Owner-entered run-rate/revenue examples are not finance-approved ledger actuals.",
      }).onConflictDoNothing();
    }
    const [model] = await db.select().from(mnaValuationModels).where(and(eq(mnaValuationModels.configId, configId), eq(mnaValuationModels.dealId, deal.id))).limit(1);
    if (!model) {
      const assumptions: MnaValuationAssumptions = {
        taxRatePct: 25, riskFreeRatePct: 4, beta: 1, equityRiskPremiumPct: 6, costOfDebtPct: 6,
        debtWeightPct: 40, revenueSynergyPremiumPct: 2, terminalGrowthPct: 2, exitMultiple: 8,
        cash: 30000000, debt: 180000000, minorityInterest: 0, preferredStock: 0, purchasePrice: 500000000,
        acquirerNetIncome: 200000000, acquirerShares: 100000000, targetNetIncome: 50000000,
        newShares: 10000000, annualFinancingCost: 12000000,
        historicals: [2023, 2024, 2025].map((year, index) => ({ year, revenue: 400000000 + index * 30000000, ebit: 60000000 + index * 6000000, da: 12000000, capex: 18000000, nwc: 40000000 + index * 3000000, normalizationAdjustments: 2000000 })),
        operatingDrivers: { dso: 45, dio: 30, dpo: 35, nwcPct: 10, maintenanceCapexPct: 60, notes: "Synthetic valuation inputs for demonstration; no reported company historicals or market assumptions." },
        assumptionChecklist: [{ key: "Financial assumptions and source scope", status: "draft", notes: "All inputs are illustrative and require finance review before use in an investment decision." }],
        forecasts: [1, 2, 3, 4, 5].map((year) => ({
          year, revenue: 500000000 * 1.06 ** (year - 1), ebit: 80000000 * 1.06 ** (year - 1),
          da: 15000000, capex: 22000000, changeNwc: 3000000,
          costSynergy: 10000000, revenueSynergy: 5000000, grossMarginPct: 60,
          synergyCapex: year === 1 ? 2000000 : 0, cta: year <= 3 ? [6000000, 3000000, 1000000][year - 1] : 0,
          realizationPct: year === 1 ? 30 : year === 2 ? 70 : 100,
        })),
      };
      await db.insert(mnaValuationModels).values({
        configId, dealId: deal.id, version: 1, name: "Illustrative integration valuation — not company reported",
        assumptions, calculation: { ...calculateMnaValuation(assumptions), currency: deal.currency },
        createdBy: "synthetic-demo-template",
      });
    }
    await db.insert(mnaAuditEvents).values({
      id: `${deal.id}-imo-template-initialized`, configId, dealId: deal.id, entityType: "imo",
      entityId: deal.id, action: "template_pack_initialized", actorId: "synthetic-demo-template",
      details: { classification: "synthetic_demo", note: "User-supplied diligence, PMI, risk, synergy and DCF templates. No company execution or actual financial approval inferred." },
    }).onConflictDoNothing();
  }
  console.log(JSON.stringify({ deals: deals.length, templatesPerDeal: 57, syntheticOnlyRiskAndValuationExamples: true }));
} finally {
  await pool.end();
}
