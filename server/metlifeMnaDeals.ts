import type { PoolClient } from "pg";
import { pool } from "./db";
import { mnaChecklistTemplates } from "@shared/mnaImoTemplates";
import { METLIFE_COMPANY_NAME, METLIFE_CONFIG_ID, METLIFE_NEWS } from "../shared/metlifeProfile";

/**
 * MetLife M&A workspace: the publicly reported transactions found during
 * onboarding, with modeled integration workstreams, value cases and risks.
 * Deal facts (parties, dates, sizes) cite public sources; everything about
 * execution status, savings and revenue is illustrative and labeled.
 */
export const METLIFE_MNA_VERSION = "metlife-mna-1";
const DEMO = "ILLUSTRATIVE DEMO DATA — not a MetLife forecast, approved integration plan or reported actual.";
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

type Status = "not_started" | "in_progress" | "blocked" | "complete";
type Workstream = { key: string; name: string; owner: string; status: Status; progress: number; start: string; due: string; description: string;
  milestones: Array<[string, Status, string]> };
type Opportunity = { key: string; ws: string; title: string; type: "cost" | "revenue"; category: string; target: number; forecast: number;
  confidence: number; oneTime: number; firstBenefit: string; status: string; description: string; evidence: string };
type Risk = { ws: string; title: string; category: string; probability: "low" | "medium" | "high"; severity: "low" | "medium" | "high" | "critical";
  status: "open" | "mitigating" | "accepted" | "closed"; valueAtRisk: number; owner: string; indicators: string; mitigation: string; due: string };
export type MetlifeDeal = { slug: string; name: string; target: string; side: "buy_side" | "sell_side"; stage: string; status: "active" | "complete";
  value: number | null; announced: string | null; closed: string | null; news: string[]; summary: string; projectSlug: string;
  workstreams: Workstream[]; opportunities: Opportunity[]; risks: Risk[]; checklistProgress: number };

const links = (keys: string[]) => keys.map(k => METLIFE_NEWS.find(n => n.key === k)!).map(n => `- ${n.title} (${n.date}): ${n.url}`).join("\n");

export const METLIFE_DEALS: MetlifeDeal[] = [
  {
    slug: "pinebridge", name: "PineBridge Investments acquisition", target: "PineBridge Investments", side: "buy_side", stage: "integration", status: "active",
    value: null, announced: null, closed: "2025-12-30", news: ["pinebridge"], projectSlug: "metlife-investment-management-capability-build", checklistProgress: 0.45,
    summary: "MetLife Investment Management (MIM) completed the acquisition of PineBridge Investments on 30 December 2025 to add scale and broaden its global products and distribution. MetLife reported the combined business manages $734.7B; MIM total AUM was $723.4B at 30 September 2026. Purchase price is not recorded here. Integration is tracked by the \"PineBridge Integration into MIM\" project.",
    workstreams: [
      { key: "imo", name: "Integration management office and governance", owner: "MIM Integration Office lead (role)", status: "in_progress", progress: 70, start: "2025-12-30", due: "2026-12-31",
        description: "Steering committee cadence, decision log and combined risk register for the PineBridge integration.",
        milestones: [["Day 1 legal entity and governance changes", "complete", "2025-12-30"], ["Combined leadership structure announced", "complete", "2026-03-31"], ["Year-one integration review to MetLife Executive Group", "not_started", "2026-12-15"]] },
      { key: "platform", name: "Investment platform and data consolidation", owner: "MIM Investment Operations (role)", status: "blocked", progress: 50, start: "2026-02-01", due: "2027-06-30",
        description: "Move PineBridge portfolios onto the MIM order-management, positions and client-reporting platform in migration waves. Wave 3 is held until wave 2 reconciliation breaks close (see AIOps).",
        milestones: [["Migration wave 1 — U.S. fixed income portfolios", "complete", "2026-05-31"], ["Migration wave 2 — Asia credit portfolios", "complete", "2026-09-30"], ["Migration wave 3 go/no-go", "blocked", "2026-12-20"], ["Decommission PineBridge order-management system", "not_started", "2027-06-30"]] },
      { key: "distribution", name: "Combined distribution and client coverage", owner: "MIM Institutional Client Group (role)", status: "in_progress", progress: 55, start: "2026-01-15", due: "2027-03-31",
        description: "One coverage model for institutional clients; cross-sell PineBridge Asia and multi-asset strategies to MIM's U.S. clients.",
        milestones: [["Client consent and notification letters sent", "complete", "2026-02-28"], ["Joint coverage model live in U.S. and Japan", "in_progress", "2026-12-31"], ["Cross-sell pipeline review", "not_started", "2027-03-31"]] },
      { key: "product", name: "Product shelf rationalization", owner: "MIM Product Strategy (role)", status: "not_started", progress: 10, start: "2026-10-01", due: "2027-09-30",
        description: "Identify overlapping funds and mandates and agree which to merge, keep or close.",
        milestones: [["Overlap inventory of funds and mandates", "in_progress", "2026-12-31"], ["Board approvals for fund mergers", "not_started", "2027-06-30"]] },
    ],
    opportunities: [
      { key: "oms", ws: "platform", title: "Retire duplicate order-management and data licences", type: "cost", category: "Technology", target: 28e6, forecast: 21e6, confidence: 60, oneTime: 18e6, firstBenefit: "2027-07-01", status: "in_progress",
        description: "Run-rate saving from decommissioning PineBridge trading, positions and market-data systems once all waves migrate.", evidence: "Modeled from an assumed licence and hosting baseline; validate against vendor contracts." },
      { key: "ops", ws: "imo", title: "Consolidate middle-office operations", type: "cost", category: "Operations", target: 15e6, forecast: 11e6, confidence: 50, oneTime: 7e6, firstBenefit: "2027-01-01", status: "identified",
        description: "Single reconciliation, performance and client-reporting team across both books.", evidence: "Modeled assumption; confirm with an approved headcount and vendor baseline." },
      { key: "xsell", ws: "distribution", title: "Cross-sell PineBridge Asia credit to U.S. institutional clients", type: "revenue", category: "Distribution", target: 40e6, forecast: 26e6, confidence: 45, oneTime: 3e6, firstBenefit: "2027-04-01", status: "identified",
        description: "Fee revenue from placing PineBridge Asia credit and multi-asset strategies with existing MIM U.S. institutional clients.", evidence: "Modeled revenue case; institutional client AUM was reported at $308.0B at 30 Sep 2026." },
    ],
    risks: [
      { ws: "platform", title: "Position reconciliation breaks delay migration wave 3", category: "Technology", probability: "high", severity: "high", status: "mitigating", valueAtRisk: 12e6, owner: "MIM Investment Operations (role)",
        indicators: "Open position breaks between PineBridge and MIM books of record; AIOps incident on the MIM Investment Platform.", mitigation: "Fix security-master identifier mapping for Asia credit holdings and rerun wave 2 reconciliation before the wave 3 gate.", due: "2026-12-20" },
      { ws: "distribution", title: "Institutional client attrition during transition", category: "Commercial", probability: "medium", severity: "high", status: "open", valueAtRisk: 30e6, owner: "MIM Institutional Client Group (role)",
        indicators: "Mandate terminations or RFP activity among top PineBridge clients.", mitigation: "Named relationship owners for top clients; performance continuity reporting.", due: "2027-03-31" },
      { ws: "imo", title: "Loss of key PineBridge investment talent", category: "People", probability: "medium", severity: "medium", status: "mitigating", valueAtRisk: 8e6, owner: "MIM Human Resources (role)",
        indicators: "Resignations among portfolio managers on retained strategies.", mitigation: "Retention awards and clear role mapping for critical investment staff.", due: "2026-12-31" },
    ],
  },
  {
    slug: "mesirow", name: "Mesirow fixed income and equity teams acquisition", target: "Mesirow — traditional fixed income and equity portfolio management teams", side: "buy_side", stage: "optimization", status: "active",
    value: null, announced: "2025-01-08", closed: null, news: ["mesirow"], projectSlug: "pet-insurance-product-launch", checklistProgress: 0.8,
    summary: "MIM agreed on 8 January 2025 to acquire Mesirow's traditional fixed income and equity portfolio management teams, which managed about $6B. Purchase price is not recorded here. Post-transition work is tracked by the \"MIM Capability Additions: Mesirow Teams & NexCore Venture\" project.",
    workstreams: [
      { key: "people", name: "Team and client transition", owner: "MIM Fixed Income leadership (role)", status: "complete", progress: 100, start: "2025-01-08", due: "2025-09-30",
        description: "Move portfolio management teams and client mandates to MIM.",
        milestones: [["Teams joined MIM", "complete", "2025-04-30"], ["Client mandates re-papered", "complete", "2025-09-30"]] },
      { key: "platform", name: "Investment platform onboarding", owner: "MIM Investment Operations (role)", status: "complete", progress: 100, start: "2025-03-01", due: "2025-12-31",
        description: "Run the acquired strategies on MIM trading, compliance and reporting systems.",
        milestones: [["Strategies live on MIM platform", "complete", "2025-12-31"]] },
      { key: "growth", name: "Third-party growth of acquired strategies", owner: "MIM Institutional Client Group (role)", status: "in_progress", progress: 40, start: "2026-01-01", due: "2027-06-30",
        description: "Grow third-party AUM in the acquired strategies through MIM's distribution.",
        milestones: [["Strategies added to consultant buy lists", "in_progress", "2026-12-31"], ["First new third-party mandates funded", "not_started", "2027-06-30"]] },
    ],
    opportunities: [
      { key: "fees", ws: "growth", title: "New third-party mandates in acquired strategies", type: "revenue", category: "Distribution", target: 12e6, forecast: 7e6, confidence: 50, oneTime: 1e6, firstBenefit: "2027-01-01", status: "in_progress",
        description: "Fee revenue from new mandates in the acquired fixed income and equity strategies.", evidence: "Modeled revenue case on about $6B of acquired AUM." },
      { key: "ops", ws: "platform", title: "Shared trading and compliance infrastructure", type: "cost", category: "Technology", target: 3e6, forecast: 3e6, confidence: 80, oneTime: 1.5e6, firstBenefit: "2026-01-01", status: "achieved",
        description: "Avoided standalone systems by running the strategies on the MIM platform.", evidence: "Modeled; onboarding completed December 2025 (modeled timeline)." },
    ],
    risks: [
      { ws: "growth", title: "Strategy performance below consultant thresholds", category: "Commercial", probability: "medium", severity: "medium", status: "open", valueAtRisk: 5e6, owner: "MIM Fixed Income leadership (role)",
        indicators: "Rolling 3-year performance versus benchmark.", mitigation: "Prioritize strategies with complete track records in consultant searches.", due: "2027-06-30" },
    ],
  },
  {
    slug: "talcott", name: "Variable annuity risk transfer to Talcott", target: "Talcott Financial Group (counterparty)", side: "sell_side", stage: "integration", status: "active",
    value: 10e9, announced: "2025-04-30", closed: "2025-12-01", news: ["talcott"], projectSlug: "metlife-insurance-platform-modernization", checklistProgress: 0.6,
    summary: "MetLife announced on 30 April 2025, and completed on 1 December 2025, a $10B variable annuity risk transfer to Talcott on a funds-withheld basis; MIM is to manage about $6B of assets for Talcott. The deal value field records the $10B transaction size reported by MetLife. Post-close transition is tracked by the \"Talcott Asset Mandate & VA Risk Transfer Transition\" project.",
    workstreams: [
      { key: "accounts", name: "Funds-withheld account transition and reconciliation", owner: "MetLife Finance — Reinsurance Accounting (role)", status: "in_progress", progress: 80, start: "2025-12-01", due: "2026-12-31",
        description: "Monthly reconciliation of transferred contracts and funds-withheld balances; 97.5% of accounts reconciled in the latest modeled month.",
        milestones: [["First quarterly settlement", "complete", "2026-03-31"], ["Reconciliation above 99% for three months", "in_progress", "2026-12-31"]] },
      { key: "mandate", name: "Talcott asset mandate onboarding (MIM)", owner: "MIM Institutional Client Group (role)", status: "complete", progress: 100, start: "2025-12-01", due: "2026-06-30",
        description: "Onboard the ~$6B Talcott mandate onto MIM portfolio management and client reporting.",
        milestones: [["Investment guidelines agreed", "complete", "2026-01-31"], ["Mandate fully invested and reported", "complete", "2026-06-30"]] },
      { key: "service", name: "Policy servicing and transition services", owner: "U.S. Retirement Operations (role)", status: "in_progress", progress: 60, start: "2025-12-01", due: "2027-03-31",
        description: "Servicing, data feeds and controls for transferred contracts during the transition period.",
        milestones: [["Monthly data feeds to Talcott automated", "complete", "2026-04-30"], ["Transition services exit plan", "not_started", "2027-03-31"]] },
    ],
    opportunities: [
      { key: "mandate-fees", ws: "mandate", title: "MIM management fees on the Talcott mandate", type: "revenue", category: "Asset management", target: 9e6, forecast: 9e6, confidence: 75, oneTime: 0.5e6, firstBenefit: "2026-01-01", status: "achieved",
        description: "Fee revenue from managing about $6B of assets for Talcott.", evidence: "Mandate size reported by MetLife; fee rate is a modeled assumption." },
      { key: "servicing", ws: "service", title: "Lower servicing cost on the transferred block", type: "cost", category: "Operations", target: 6e6, forecast: 4e6, confidence: 55, oneTime: 2e6, firstBenefit: "2027-04-01", status: "identified",
        description: "Retire transition-service effort once Talcott takes over servicing.", evidence: "Modeled assumption; confirm with an approved servicing cost baseline." },
    ],
    risks: [
      { ws: "accounts", title: "Funds-withheld reconciliation differences", category: "Finance", probability: "medium", severity: "medium", status: "mitigating", valueAtRisk: 4e6, owner: "MetLife Finance — Reinsurance Accounting (role)",
        indicators: "Unreconciled accounts at month end; settlement disputes.", mitigation: "Automated account matching and a joint monthly close checklist with Talcott.", due: "2026-12-31" },
      { ws: "service", title: "Transition services extend beyond plan", category: "Operations", probability: "low", severity: "medium", status: "open", valueAtRisk: 2e6, owner: "U.S. Retirement Operations (role)",
        indicators: "Open servicing items after the planned exit date.", mitigation: "Agree the exit plan and data handover tests with Talcott.", due: "2027-03-31" },
    ],
  },
  {
    slug: "chariot-re", name: "Chariot Re reinsurance transactions", target: "Chariot Reinsurance Ltd (MetLife and General Atlantic co-sponsored)", side: "sell_side", stage: "integration", status: "active",
    value: 10e9, announced: "2025-07-01", closed: "2025-07-01", news: ["chariot-launch", "chariot-second", "chariot-japan"], projectSlug: "group-variable-universal-life-gvul-digital-distribution", checklistProgress: 0.55,
    summary: "Chariot Re launched in July 2025, co-sponsored by MetLife and General Atlantic, with an initial transaction covering about $10B of MetLife liabilities (the deal value field). A second transaction covered a Metropolitan Tower Life whole-life block (January 2026), and the fourth, announced 13 October 2026, reinsures about US$1.6B of U.S. dollar policies written in Japan. Work is tracked by the \"Chariot Re Reinsurance Partnership\" and \"Japan USD Policy Block Reinsurance with Chariot Re\" projects.",
    workstreams: [
      { key: "governance", name: "Related-party governance and reporting", owner: "MetLife Finance — Reinsurance (role)", status: "in_progress", progress: 75, start: "2025-07-01", due: "2026-12-31",
        description: "Quarterly settlements, funds-withheld reporting and related-party disclosure for all Chariot Re transactions.",
        milestones: [["Initial transaction settled", "complete", "2025-09-30"], ["Second transaction (whole-life block) closed", "complete", "2026-01-06"], ["Quarterly settlement packs on time through 2026", "in_progress", "2026-12-31"]] },
      { key: "japan", name: "Japan USD policy block transfer", owner: "MetLife Japan Finance (role)", status: "in_progress", progress: 35, start: "2026-10-15", due: "2027-09-30",
        description: "Policy data transfer, reconciliation and regulatory notifications for the Japan block; 88% of records reconciled so far (modeled).",
        milestones: [["Policy data mapping agreed", "complete", "2026-11-15"], ["Records reconciled to 99.5%", "in_progress", "2027-01-31"], ["First quarterly settlement for Japan block", "not_started", "2027-03-31"]] },
      { key: "pipeline", name: "Next block identification", owner: "MetLife Corporate Development (role)", status: "in_progress", progress: 30, start: "2026-06-01", due: "2027-06-30",
        description: "Screen in-force blocks for future transactions to release capital.",
        milestones: [["Candidate block shortlist", "in_progress", "2026-12-31"], ["Investment committee decision on next block", "not_started", "2027-06-30"]] },
    ],
    opportunities: [
      { key: "capital", ws: "governance", title: "Capital released from ceded blocks", type: "cost", category: "Capital", target: 60e6, forecast: 55e6, confidence: 70, oneTime: 5e6, firstBenefit: "2025-10-01", status: "in_progress",
        description: "Annual capital benefit from ceding in-force blocks, shown as a cost-type benefit for tracking.", evidence: "Modeled; MetLife has not reported a figure on this basis." },
      { key: "japan-capital", ws: "japan", title: "Japan capital freed for new business", type: "cost", category: "Capital", target: 15e6, forecast: 10e6, confidence: 50, oneTime: 3e6, firstBenefit: "2027-04-01", status: "identified",
        description: "Capital benefit from the ~US$1.6B Japan USD policy transfer.", evidence: "Modeled; transaction size reported by Chariot Re." },
    ],
    risks: [
      { ws: "japan", title: "Japan policy records not reconciled before first settlement", category: "Operations", probability: "medium", severity: "high", status: "mitigating", valueAtRisk: 6e6, owner: "MetLife Japan Finance (role)",
        indicators: "Reconciled record share below plan (88% vs 99.5% target).", mitigation: "Dedicated reconciliation squad and weekly variance review with Chariot Re.", due: "2027-01-31" },
      { ws: "governance", title: "Related-party disclosure scrutiny", category: "Regulatory", probability: "low", severity: "medium", status: "open", valueAtRisk: 0, owner: "MetLife Finance — Reinsurance (role)",
        indicators: "Regulator or rating-agency questions on affiliated reinsurance.", mitigation: "Consistent disclosure and arm's-length pricing evidence.", due: "2026-12-31" },
    ],
  },
];

const statusFor = (index: number, total: number, progress: number): string => {
  const r = index / total;
  if (r < progress) return "complete";
  if (r < progress + 0.08) return "in_progress";
  if (r < progress + 0.1) return "blocked";
  return "not_started";
};

export async function seedMetlifeMnaDeals(configId: string, options: { force?: boolean } = {}) {
  if (configId !== METLIFE_CONFIG_ID) throw new Error("MetLife tenant scope is required.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [config] } = await client.query("SELECT company_name, grounded_facts FROM white_label_configs WHERE id=$1 FOR UPDATE", [configId]);
    if (!config || config.company_name !== METLIFE_COMPANY_NAME) throw new Error("MetLife identity mismatch.");
    const facts = JSON.parse(config.grounded_facts || "{}");
    if (!options.force && facts.metlifeMna?.version === METLIFE_MNA_VERSION) { await client.query("COMMIT"); return { applied: false }; }
    const counts = await writeDeals(client, configId);
    facts.metlifeMna = { version: METLIFE_MNA_VERSION, appliedAt: new Date().toISOString() };
    await client.query("UPDATE white_label_configs SET grounded_facts=$2 WHERE id=$1", [configId, JSON.stringify(facts)]);
    await client.query("COMMIT");
    return { applied: true, ...counts };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

async function writeDeals(client: PoolClient, C: string) {
  const q = (sql: string, params: unknown[]) => client.query(sql, params);
  const counts = { deals: 0, workstreams: 0, milestones: 0, opportunities: 0, valueEntries: 0, risks: 0, checklist: 0 };
  for (const d of METLIFE_DEALS) {
    const dealId = `${C}-mna-${d.slug}`;
    // Only this seed's own rows are replaced; owner-created deals keep their own ids.
    for (const t of ["mna_value_entries", "mna_opportunities", "mna_milestones", "mna_workstreams", "mna_risks", "mna_checklist_items", "mna_audit_events"]) {
      await q(`DELETE FROM ${t} WHERE config_id=$1 AND deal_id=$2`, [C, dealId]);
    }
    const description = `${d.summary}\n\nWorkstreams, value cases, risks and checklist status are illustrative demo data, not MetLife-reported.\n\nPUBLIC SOURCE LINKS:\n${links(d.news)}`;
    await q(`INSERT INTO mna_deals (id, config_id, name, acquirer, target, transaction_side, stage, status, currency, deal_value, synergy_target,
        announced_at, close_date, description, data_classification, created_by, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'USD',$9,NULL,$10,$11,$12,'public_source',NULL,NOW(),NOW())
      ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, acquirer=EXCLUDED.acquirer, target=EXCLUDED.target, transaction_side=EXCLUDED.transaction_side,
        stage=EXCLUDED.stage, status=EXCLUDED.status, deal_value=EXCLUDED.deal_value, announced_at=EXCLUDED.announced_at, close_date=EXCLUDED.close_date,
        description=EXCLUDED.description, data_classification=EXCLUDED.data_classification, updated_at=NOW()
      WHERE mna_deals.config_id=EXCLUDED.config_id`,
      [dealId, C, d.name, d.slug === "mesirow" || d.slug === "pinebridge" ? "MetLife Investment Management (MetLife, Inc.)" : "MetLife, Inc.", d.target, d.side, d.stage, d.status,
        d.value, d.announced ? day(d.announced) : null, d.closed ? day(d.closed) : null, description]);
    await q(`INSERT INTO mna_audit_events (config_id, deal_id, entity_type, entity_id, action, details) VALUES ($1,$2,'deal',$2,'created',$3)`,
      [C, dealId, JSON.stringify({ name: d.name, source: "MetLife onboarding research" })]);
    counts.deals++;
    const wsIds = new Map<string, string>();
    for (const w of d.workstreams) {
      const wsId = `${dealId}-ws-${w.key}`;
      wsIds.set(w.key, wsId);
      await q(`INSERT INTO mna_workstreams (id, config_id, deal_id, name, owner, status, progress, start_date, due_date, description)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [wsId, C, dealId, w.name, w.owner, w.status, w.progress, day(w.start), day(w.due), `${DEMO} ${w.description}`]);
      await q(`INSERT INTO mna_audit_events (config_id, deal_id, entity_type, entity_id, action, details) VALUES ($1,$2,'workstream',$3,'created',$4)`,
        [C, dealId, wsId, JSON.stringify({ name: w.name })]);
      counts.workstreams++;
      for (const [i, [name, status, due]] of w.milestones.entries()) {
        await q(`INSERT INTO mna_milestones (id, config_id, deal_id, workstream_id, name, status, due_date, completed_at, description)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [`${wsId}-m${i + 1}`, C, dealId, wsId, name, status, day(due), status === "complete" ? day(due) : null, DEMO]);
        counts.milestones++;
      }
    }
    for (const o of d.opportunities) {
      const oppId = `${dealId}-opp-${o.key}`;
      await q(`INSERT INTO mna_opportunities (id, config_id, deal_id, workstream_id, title, description, synergy_type, category, status, currency,
          target_run_rate, forecast_run_rate, confidence_pct, one_time_cost, first_benefit_date, evidence_summary, data_classification, owner)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'USD',$10,$11,$12,$13,$14,$15,'modeled_demo',$16)`,
        [oppId, C, dealId, wsIds.get(o.ws), o.title, `${DEMO} ${o.description}`, o.type, o.category, o.status, o.target, o.forecast, o.confidence, o.oneTime,
          day(o.firstBenefit), o.evidence, d.workstreams.find(w => w.key === o.ws)?.owner ?? null]);
      const firstYear = Number(o.firstBenefit.slice(0, 4));
      await q(`INSERT INTO mna_value_entries (config_id, deal_id, opportunity_id, entry_type, period_start, period_end, amount, currency, verification_status, evidence_note, ledger_reference)
        VALUES ($1,$2,$3,'forecast',$4,$5,$6,'USD','pending',$7,$8)`,
        [C, dealId, oppId, day(`${firstYear}-01-01`), day(`${firstYear}-12-31`), o.forecast,
          "ILLUSTRATIVE DEMO DATA — pending validation; not company-reported, approved, booked or realized.", `MET-DEMO-${d.slug}-${o.key}-FORECAST`]);
      await q(`INSERT INTO mna_audit_events (config_id, deal_id, entity_type, entity_id, action, details) VALUES ($1,$2,'opportunity',$3,'created',$4)`,
        [C, dealId, oppId, JSON.stringify({ title: o.title })]);
      counts.opportunities++; counts.valueEntries++;
    }
    for (const [i, r] of d.risks.entries()) {
      await q(`INSERT INTO mna_risks (id, config_id, deal_id, workstream_id, title, category, probability, leading_indicators, owner, escalation_tier,
          description, severity, status, value_at_risk, currency, due_date, mitigation, data_classification)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'USD',$15,$16,'modeled_demo')`,
        [`${dealId}-risk-${i + 1}`, C, dealId, wsIds.get(r.ws), r.title, r.category, r.probability, r.indicators, r.owner,
          r.severity === "high" || r.severity === "critical" ? 2 : 1, DEMO, r.severity, r.status, r.valueAtRisk, day(r.due), r.mitigation]);
      counts.risks++;
    }
    const closedDeal = !!d.closed || d.stage === "optimization";
    const pmi = mnaChecklistTemplates.filter(t => t.phase === "post_merger");
    for (const t of mnaChecklistTemplates) {
      const status = t.phase === "due_diligence" ? (closedDeal ? "complete" : "in_progress")
        : statusFor(pmi.indexOf(t), pmi.length, d.checklistProgress);
      await q(`INSERT INTO mna_checklist_items (config_id, deal_id, phase, template_key, section, title, description, owner_role, status, priority,
          target_window, success_measure, proposed_target, target_status, data_classification)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'template_suggestion','template_suggestion') ON CONFLICT DO NOTHING`,
        [C, dealId, t.phase, t.templateKey, t.section, t.title, t.description.replace(/NextEra/g, "MetLife"), t.ownerRole, status, t.priority,
          t.targetWindow, t.successMeasure, t.proposedTarget]);
      counts.checklist++;
    }
  }
  return counts;
}
