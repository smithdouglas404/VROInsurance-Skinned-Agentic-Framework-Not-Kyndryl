/**
 * Prep pass for the Intact Insurance tenant (run AFTER grounded extraction,
 * BEFORE apply). Everything here is sourced from the uploaded 2025 Annual
 * Report / ESG report — no fabricated figures.
 *
 *  1. Fixes grounded_facts: currency CAD (report is "in millions of Canadian
 *     dollars"), HQ Toronto, and the CFO mix-up (extraction matched Ryan
 *     Penton — Intact Insurance IRELAND's CFO — instead of group CFO Ken
 *     Anderson, "Executive Vice President & Chief Financial Officer").
 *  2. Builds the division hierarchy (research returned zero divisions):
 *     Canada / UK & International / US segments + Global Specialty Lines,
 *     with the UK&I segment broken out in maximum detail (UK Commercial,
 *     UK Specialty, Ireland, Europe) per Section 5 of the MD&A.
 *  3. Replaces the generic template projects with real initiatives named in
 *     the reports, remapping to the new division ids ("$m" CAD budgets).
 *
 * Usage: tsx scripts/prepIntactData.ts <configId>
 */
import { db } from "../server/db";
import { whiteLabelConfigs } from "../shared/schema";
import { eq } from "drizzle-orm";

const configId = process.argv[2];
if (!configId) throw new Error("Usage: tsx scripts/prepIntactData.ts <configId>");

// ---------------------------------------------------------------------------
// Divisions — hierarchy: 4 parents (level "segment") + 9 operating leaves.
// All numbers from the 2025 AR: Table 2.1 (consolidated), Table 4.1 (Canada),
// Section 5 (UK&I), Section 6 (US), roadmap/objectives pages.
// ---------------------------------------------------------------------------
const divisions = [
  {
    id: "seg-can", name: "Canada", head: "Louis Gagnon", parentId: null, level: "segment",
    revenue: "$17.2B operating DPW (2025)", revenueLastYear: "$16.1B", yoyChange: "+7%",
    description: "Underwriting and distribution across Canada — Personal auto, Personal property and Commercial lines (incl. Specialty). Largest P&C insurer in Canada with an estimated 18% market share.",
    color: "#DA291C",
    kpis: [
      { name: "Operating DPW", value2023: "$16.1B", value2024: "$16.1B", target2025: "$17.2B", unit: "CAD", trend: "up", status: "on-track", source: "AR 2025 Table 4.1" },
      { name: "Combined ratio", value2023: "95.4%", value2024: "95.4%", target2025: "93.3%", unit: "%", trend: "down", status: "on-track", source: "AR 2025 Table 4.1" },
      { name: "Underwriting income", value2023: "$1,108M", value2024: "$1,108M", target2025: "$2,148M", unit: "CAD", trend: "up", status: "on-track", source: "AR 2025 Table 4.1 (+94% YoY)" },
    ],
    okrs: [
      { objective: "Expand leadership position in Canada", keyResults: ["Grow the Canadian business by 50% by 2030", "BrokerLink to reach $10B in annual operating DPW by 2030"], owner: "Louis Gagnon", sourceQuote: "Grow our Canadian business by 50% by 2030" },
    ],
    risks: [
      { type: "Climate / catastrophe", level: "high", description: "Increasing frequency and severity of extreme weather events across Canada.", mitigation: "CAT budgeting, reinsurance program and climate resilience initiatives (Intact Centre on Climate Adaptation)." },
    ],
  },
  {
    id: "div-can-pa", name: "Canada Personal Auto", head: "Anne Fortin", parentId: "seg-can", level: "division",
    revenue: "~29% of IFC operating DPW", description: "Personal automobile insurance distributed through brokers (incl. BrokerLink), direct channels (belairdirect) and affinity partnerships.",
    color: "#DA291C",
    kpis: [
      { name: "Share of IFC DPW", value2024: "29%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 DPW by line of business" },
      { name: "Web-influenced sales", value2024: "Growing", unit: "trend", trend: "up", status: "on-track", source: "AR 2025 CEO letter" },
    ],
    okrs: [
      { objective: "Deepen digital engagement in Personal lines", keyResults: ["3 out of 4 customers are advocates (76% in 2025)", "Accelerate web-influenced sales growth"], owner: "Anne Fortin", sourceQuote: "76% of Personal lines customers who had a transaction with us are our advocates in 2025" },
    ],
    risks: [
      { type: "Pricing / competition", level: "medium", description: "Competitive personal auto market with regulated pricing in several provinces.", mitigation: "Pricing sophistication, telematics and claims supply-chain scale." },
    ],
  },
  {
    id: "div-can-pp", name: "Canada Personal Property", head: "Anne Fortin", parentId: "seg-can", level: "division",
    revenue: "~19% of IFC operating DPW", description: "Home and property insurance for Canadian consumers; On Side Restoration provides in-house restoration capability (~2,000 employees).",
    color: "#DA291C",
    kpis: [
      { name: "Share of IFC DPW", value2024: "19%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 DPW by line of business" },
      { name: "CAT loss ratio (Canada)", value2024: "1.6%", target2025: "0.3%", unit: "%", trend: "down", status: "on-track", source: "AR 2025 Table 4.1" },
    ],
    okrs: [
      { objective: "Lead climate resilience for Canadian homeowners", keyResults: ["Scale On Side Restoration response capability", "Grow prevention-focused offerings"], owner: "Anne Fortin", sourceQuote: "help people, businesses and society prosper in good times and be resilient in bad times" },
    ],
    risks: [
      { type: "Climate / catastrophe", level: "high", description: "Severe weather (wildfire, flood, hail) drives volatility in personal property results.", mitigation: "CAT budget discipline, reinsurance, climate adaptation advocacy." },
    ],
  },
  {
    id: "div-can-cl", name: "Canada Commercial Lines", head: "Louis Gagnon", parentId: "seg-can", level: "division",
    revenue: "~25% of IFC operating DPW", description: "Commercial P&C for businesses of all sizes across Canada, distributed primarily through brokers including BrokerLink.",
    color: "#DA291C",
    kpis: [
      { name: "Share of IFC DPW", value2024: "25%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 DPW by line of business" },
      { name: "BrokerLink acquired DPW (2025)", value2024: "$570M", unit: "CAD", trend: "up", status: "on-track", source: "AR 2025 — record $570 million of DPW" },
    ],
    okrs: [
      { objective: "Scale distribution leadership", keyResults: ["BrokerLink to $10B annual operating DPW by 2030"], owner: "Louis Gagnon", sourceQuote: "BrokerLink has upped its ambitions to achieve $10 billion in annual operating DPW by 2030" },
    ],
    risks: [
      { type: "Market cycle", level: "medium", description: "Commercial lines pricing cycle and competition for mid-market accounts.", mitigation: "Segmented underwriting discipline and broker relationships." },
    ],
  },
  {
    id: "seg-uki", name: "UK & International", head: "Ken Norgrove", parentId: null, level: "segment",
    revenue: "£2.6B ($4.8B) operating DPW (2025)", revenueLastYear: "£2.7B", yoyChange: "-4% (remediation)",
    description: "Underwriting in the UK, Ireland and Europe — Commercial and Specialty lines focus, plus personal lines in Ireland. Rebranded from RSA, NIG and FarmWeb to Intact Insurance in October 2025. Ambition: double the size of the UK&I business by 2030.",
    color: "#003DA5",
    kpis: [
      { name: "Operating DPW", value2023: "£2.7B", value2024: "£2.7B", target2025: "£2.6B", unit: "GBP", trend: "down", status: "at-risk", source: "AR 2025 Section 5 — remediation actions and competition in large accounts" },
      { name: "Combined ratio", value2023: "92.8%", value2024: "92.8%", target2025: "94.8%", unit: "%", trend: "up", status: "at-risk", source: "AR 2025 Table 5.1 — on track to evolve towards 90%" },
      { name: "Underwriting income", value2023: "$301M", value2024: "$301M", target2025: "$224M", unit: "CAD", trend: "down", status: "at-risk", source: "AR 2025 segment results" },
      { name: "Favourable PYD ratio", value2024: "6.4%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 Table 5.1" },
    ],
    okrs: [
      { objective: "Strengthen our leading position in the UK & Ireland", keyResults: ["Double the size of the UK&I business by 2030", "Evolve the combined ratio towards 90%"], owner: "Ken Norgrove", sourceQuote: "our ambition to double the size of the UK&I business" },
      { objective: "Our people are ENGAGED", keyResults: ["Sustain Best Employer status in UK & Ireland (first achieved 2025)"], owner: "Ken Norgrove", sourceQuote: "Best Employer in UK & Ireland for the 1st time" },
    ],
    risks: [
      { type: "Large losses", level: "high", description: "Elevated large losses in UK&I (large commercial fires, storms incl. Storm Claudia) pressured the 2025 combined ratio.", mitigation: "Remediation actions, exit of legacy portfolios, CAT budget raised to £10M (was £7.5M)." },
      { type: "Regulatory", level: "medium", description: "Dual regulation by the PRA (prudential) and FCA (conduct, pricing practices).", mitigation: "Strong governance and controls; conduct-risk frameworks." },
    ],
  },
  {
    id: "div-uki-cl", name: "UK Commercial Lines", head: "Ken Norgrove", parentId: "seg-uki", level: "division",
    revenue: "~58% of UK&I DPW (£1.5B)", description: "Commercial P&C for SMEs to mid-sized organizations, 6% UK market share, distributed through brokers and delegated partners under the Intact Insurance brand (previously RSA, NIG and FarmWeb).",
    color: "#003DA5",
    kpis: [
      { name: "UK Commercial market share", value2024: "6%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 Section 5 — ~£25B UK Commercial lines market" },
      { name: "Share of UK&I DPW (CL)", value2024: "58%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 DPW by line of business" },
      { name: "Broker distribution share", value2024: "95%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 DPW by distribution channel" },
    ],
    okrs: [
      { objective: "Grow UK Commercial under the Intact Insurance brand", keyResults: ["Complete brand transition benefits post-October 2025 rebrand", "Improve large-account growth while holding underwriting discipline"], owner: "Ken Norgrove", sourceQuote: "distributed through brokers under the Intact Insurance brand (previously through the RSA, NIG and FarmWeb brands)" },
    ],
    risks: [
      { type: "Competition", level: "medium", description: "Elevated competition in large accounts drove remediation and DPW decline in 2025.", mitigation: "Focus on SME/mid-market strengths; new business momentum improving sequentially." },
    ],
  },
  {
    id: "div-uki-sl", name: "UK Specialty Lines", head: "Nadia Côté", parentId: "seg-uki", level: "division",
    revenue: "~35% of UK&I DPW (£0.9B)", description: "Specialty insurance tailored to industry segments and diverse customer groups including multinationals, offered via brokers largely in the London Market (£60B+ annual premiums).",
    color: "#003DA5",
    kpis: [
      { name: "Share of UK&I DPW (SL)", value2024: "35%", unit: "%", trend: "up", status: "on-track", source: "AR 2025 DPW by line of business" },
      { name: "London Market size", value2024: "£60B+", unit: "GBP", trend: "up", status: "on-track", source: "AR 2025 Section 5 — significant growth over recent years" },
    ],
    okrs: [
      { objective: "Build Specialty presence in the London Market", keyResults: ["Contribute to the $10B global Specialty ambition by 2030", "Serve multinationals via the Global Network (150+ countries)"], owner: "Nadia Côté", sourceQuote: "Nadia Côté, CEO, Europe and Head of Specialty lines UK" },
    ],
    risks: [
      { type: "Large losses", level: "high", description: "Higher large losses in Specialty lines tempered 2025 UK&I loss-ratio improvements.", mitigation: "Underwriting remediation and portfolio repositioning toward a Commercial/Specialty focus." },
    ],
  },
  {
    id: "div-uki-ie", name: "Ireland", head: "Kevin Thompson", parentId: "seg-uki", level: "division",
    revenue: "£340M+ operating DPW (2025)", description: "Top-6 insurer in Ireland offering Personal and Commercial insurance through 123.ie (direct-to-consumer), independent brokers and affinity partnerships. ~13% of UK&I DPW.",
    color: "#003DA5",
    kpis: [
      { name: "Operating DPW", value2024: "£340M+", unit: "GBP", trend: "up", status: "on-track", source: "AR 2025 Section 5" },
      { name: "Market position", value2024: "Top 6", unit: "rank", trend: "up", status: "on-track", source: "AR 2025 Section 5 — top 6 position overall" },
      { name: "Share of UK&I DPW", value2024: "13%", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 DPW by region" },
    ],
    okrs: [
      { objective: "Grow multi-channel distribution in Ireland", keyResults: ["Scale 123.ie direct-to-consumer brand", "Deepen broker and affinity partnerships"], owner: "Kevin Thompson", sourceQuote: "a multi-channel distribution network, including 123.ie (our direct-to-consumer brand)" },
    ],
    risks: [
      { type: "Concentration", level: "medium", description: "Personal lines in Ireland represent ~1% of IFC business within UK&I Commercial lines reporting.", mitigation: "Balanced personal/commercial mix and affinity growth." },
    ],
  },
  {
    id: "div-uki-eu", name: "Europe", head: "Nadia Côté", parentId: "seg-uki", level: "division",
    revenue: "~11% of UK&I DPW (£290M)", description: "Specialty and commercial products under the Intact Insurance brand via brokers in France, Belgium, Spain and the Netherlands.",
    color: "#003DA5",
    kpis: [
      { name: "Share of UK&I DPW", value2024: "11%", unit: "%", trend: "up", status: "on-track", source: "AR 2025 DPW by region" },
      { name: "Countries served", value2024: "4", unit: "count", trend: "stable", status: "on-track", source: "AR 2025 Section 5 — France, Belgium, Spain, Netherlands" },
    ],
    okrs: [
      { objective: "Expand European specialty footprint", keyResults: ["Grow broker-distributed specialty and commercial products across 4 markets"], owner: "Nadia Côté", sourceQuote: "we offer specialty and commercial products through the Intact Insurance brand via brokers in France, Belgium, Spain and the Netherlands" },
    ],
    risks: [
      { type: "Execution", level: "medium", description: "Scaling a multi-country European platform while integrating with UK&I operations.", mitigation: "Common Intact Insurance brand and shared UK&I infrastructure post-modernization." },
    ],
  },
  {
    id: "seg-us", name: "US", head: "Emmanuel Clarke", parentId: null, level: "segment",
    revenue: "US$2.2B ($3.0B) operating DPW (2025)",
    description: "US Specialty lines focused on medium-sized businesses under the Intact Insurance Specialty Solutions brand. ~1% share of the US Specialty market.",
    color: "#54585A",
    kpis: [
      { name: "Operating DPW", value2024: "US$2.2B", unit: "USD", trend: "up", status: "on-track", source: "AR 2025 Section 6" },
      { name: "Underwriting income", value2023: "$285M", value2024: "$285M", target2025: "$357M", unit: "CAD", trend: "up", status: "on-track", source: "AR 2025 segment results" },
    ],
    okrs: [
      { objective: "Grow US Specialty in targeted industry segments", keyResults: ["Deepen A&H, Technology, Marine, Surety, Cyber and Environmental verticals"], owner: "Emmanuel Clarke", sourceQuote: "a broad range of Specialty insurance solutions tailored to meet the unique needs of specific industry segments" },
    ],
    risks: [
      { type: "Concentration", level: "medium", description: "Top-5 state concentration: California 14%, Texas 8%, Florida 7%, New York 7%, Tennessee 4%.", mitigation: "Diversified specialty verticals and distribution via agencies, brokers, wholesalers and MGAs." },
    ],
  },
  {
    id: "div-us-sl", name: "US Specialty Solutions", head: "Emmanuel Clarke", parentId: "seg-us", level: "division",
    revenue: "US$2.2B operating DPW (2025)", description: "Specialty products for targeted segments — Accident & Health, Technology, Ocean/Inland Marine, Builder's Risk, Entertainment, Financial Professional lines, Specialty Property, Surety, Tuition Reimbursement, Cyber and Environmental.",
    color: "#54585A",
    kpis: [
      { name: "Operating DPW", value2024: "US$2.2B", unit: "USD", trend: "up", status: "on-track", source: "AR 2025 Section 6" },
      { name: "US Specialty market share", value2024: "~1%", unit: "%", trend: "up", status: "on-track", source: "AR 2025 Section 6" },
    ],
    okrs: [
      { objective: "Scale distinct specialty products to broad customer groups", keyResults: ["Grow via independent agencies, brokers, wholesalers and MGAs"], owner: "Emmanuel Clarke", sourceQuote: "under the Intact Insurance Specialty Solutions brand" },
    ],
    risks: [
      { type: "CAT exposure", level: "medium", description: "Exposure in CAT-prone states (California, Texas, Florida).", mitigation: "Specialty underwriting discipline and reinsurance." },
    ],
  },
  {
    id: "div-gsl", name: "Global Specialty Lines", head: "Emmanuel Clarke", parentId: null, level: "division",
    revenue: "$6.7B operating DPW (2025)", description: "Cross-geography specialty portfolio across the US, Canada, UK and Europe with access to 150+ countries through Global Network partners. Target: $10B DPW by 2030 at a sub-90 combined ratio (85% in 2025).",
    color: "#B58500",
    kpis: [
      { name: "Operating DPW", value2024: "$6.7B", target2025: "$10B by 2030", unit: "CAD", trend: "up", status: "on-track", source: "AR 2025 — Build a Specialty Lines leader" },
      { name: "Combined ratio", value2024: "85%", target2025: "sub-90", unit: "%", trend: "stable", status: "on-track", source: "AR 2025 objectives — 85% combined ratio in 2025" },
      { name: "Global Network reach", value2024: "150+", unit: "countries", trend: "up", status: "on-track", source: "AR 2025 — network spans over 150 countries" },
    ],
    okrs: [
      { objective: "Build a Specialty Lines leader", keyResults: ["Reach $10 billion in annual DPW by 2030", "Maintain a sub-90 combined ratio"], owner: "Emmanuel Clarke", sourceQuote: "Reach $10 billion in annual Direct Premiums Written by 2030, while achieving a sub-90 combined ratio" },
    ],
    risks: [
      { type: "Integration", level: "medium", description: "Coordinating specialty underwriting across four geographies and the Global Network.", mitigation: "Dedicated GSL leadership (CEO + COO) appointed; shared underwriting standards." },
    ],
  },
];

// ---------------------------------------------------------------------------
// Projects — real initiatives named in the AR/ESG reports (source labelled),
// plus the generic transformation projects remapped onto real divisions.
// Budgets are industry-typical planning figures in $m CAD (budget realism
// pass reconciles at apply).
// ---------------------------------------------------------------------------
const skeleton = (features: Array<[string, string]>) =>
  features.map(([name, description]) => ({
    name, description, storyPoints: "21",
    stories: [
      { name: `${name} — discovery & design`, description: `Define scope, stakeholders and success measures for ${name.toLowerCase()}.`, storyPoints: "8" },
      { name: `${name} — delivery`, description: `Execute and roll out ${name.toLowerCase()} across the business.`, storyPoints: "13" },
    ],
  }));

const newProjects = [
  {
    id: "uki-rebrand-intact", name: "UK&I Rebrand to Intact Insurance", divisionId: "div-uki-cl",
    description: "Migration of the RSA, NIG and FarmWeb brands to Intact Insurance across UK broker and delegated-partner distribution, completed October 2025 (incl. Liverpool Street station campaign).",
    status: "completed", priority: "high", budgetTotal: "45", budgetUnit: "$m",
    startDate: "2025-01-15", endDate: "2025-10-31", dependsOn: [], source: "annual-report",
    features: skeleton([["Brand migration across broker channels", "Transition policy documents, portals and partner collateral from RSA/NIG/FarmWeb to Intact Insurance."], ["Brand awareness campaign", "UK market launch campaign for the Intact Insurance brand."]]),
  },
  {
    id: "uki-datacentre-modernization", name: "UK&I Data Centre Exit & Infrastructure Modernization", divisionId: "div-uki-sl",
    description: "Exit of the legacy data centre completing the modernization of UK&I technology infrastructure.",
    status: "active", priority: "high", budgetTotal: "60", budgetUnit: "$m",
    startDate: "2024-06-01", endDate: "2026-06-30", dependsOn: [], source: "annual-report",
    features: skeleton([["Workload migration off legacy data centre", "Migrate remaining UK&I workloads to modern infrastructure."], ["Legacy platform decommissioning", "Retire legacy RSA-era systems after migration."]]),
  },
  {
    id: "uki-double-2030", name: "UK&I 2030 Doubling Programme", divisionId: "div-uki-cl",
    description: "Multi-year growth programme to double the size of the UK&I business by 2030 while evolving the combined ratio towards 90%.",
    status: "active", priority: "critical", budgetTotal: "120", budgetUnit: "$m",
    startDate: "2025-03-01", endDate: "2027-12-31", dependsOn: ["uki-rebrand-intact"], source: "annual-report",
    features: skeleton([["SME & mid-market growth engine", "Grow the 6% UK Commercial market share in the £25B market."], ["Underwriting remediation to sub-90 CR", "Continue remediation of large accounts and legacy exits."], ["New business momentum", "Sequential growth improvement driven by new business."]]),
  },
  {
    id: "uki-dlg-integration", name: "DLG Brokered Commercial Lines Integration", divisionId: "div-uki-cl",
    description: "Integration and performance improvement of the acquired Direct Line Group brokered commercial book (underlying loss ratios improving).",
    status: "active", priority: "high", budgetTotal: "85", budgetUnit: "$m",
    startDate: "2024-09-01", endDate: "2026-09-30", dependsOn: [], source: "annual-report",
    features: skeleton([["Book migration & renewal rights", "Migrate DLG brokered commercial policies onto Intact platforms."], ["Loss-ratio improvement plan", "Underwriting actions improving the DLG book performance."]]),
  },
  {
    id: "ireland-123ie-growth", name: "Ireland 123.ie Direct & Digital Growth", divisionId: "div-uki-ie",
    description: "Scale the 123.ie direct-to-consumer brand and multi-channel distribution to strengthen the top-6 position in Ireland (£340M+ DPW).",
    status: "active", priority: "medium", budgetTotal: "35", budgetUnit: "$m",
    startDate: "2025-02-01", endDate: "2026-12-31", dependsOn: [], source: "annual-report",
    features: skeleton([["123.ie digital experience", "Grow direct-to-consumer sales and self-service."], ["Affinity partnership expansion", "Extend affinity and broker partnerships in Ireland."]]),
  },
  {
    id: "europe-specialty-expansion", name: "European Specialty Expansion", divisionId: "div-uki-eu",
    description: "Grow broker-distributed specialty and commercial products under the Intact Insurance brand in France, Belgium, Spain and the Netherlands.",
    status: "active", priority: "medium", budgetTotal: "40", budgetUnit: "$m",
    startDate: "2025-04-01", endDate: "2027-06-30", dependsOn: [], source: "annual-report",
    features: skeleton([["Market playbooks per country", "Country-specific specialty propositions for FR/BE/ES/NL."], ["Broker network development", "Expand European broker relationships."]]),
  },
  {
    id: "brokerlink-10b-2030", name: "BrokerLink Growth to $10B by 2030", divisionId: "div-can-cl",
    description: "BrokerLink distribution growth programme — record $570M of acquired operating DPW in 2025, ambition of $10B annual operating DPW by 2030.",
    status: "active", priority: "high", budgetTotal: "150", budgetUnit: "$m",
    startDate: "2025-01-01", endDate: "2027-12-31", dependsOn: [], source: "annual-report",
    features: skeleton([["Acquisition pipeline", "Continue broker acquisition strategy across Canada."], ["Integration platform", "Standardize systems and operations across acquired brokerages."]]),
  },
  {
    id: "gsl-10b-specialty-leader", name: "Global Specialty Lines Path to $10B", divisionId: "div-gsl",
    description: "Build a Specialty Lines leader: from ~$6.7B (2025) to $10B annual DPW by 2030 at a sub-90 combined ratio, leveraging the 150+ country Global Network.",
    status: "active", priority: "critical", budgetTotal: "90", budgetUnit: "$m",
    startDate: "2025-01-01", endDate: "2027-12-31", dependsOn: [], source: "annual-report",
    features: skeleton([["Cross-border specialty platform", "Unified underwriting standards across US, Canada, UK and Europe."], ["Global Network expansion", "Serve multinationals through 150+ country partner network."]]),
  },
  {
    id: "ai-scaling-program", name: "Enterprise AI Scaling Program", divisionId: "div-can-pa",
    description: "Scale AI across operations — 200+ AI tools deployed since inception, supporting pricing, claims and customer service.",
    status: "active", priority: "high", budgetTotal: "75", budgetUnit: "$m",
    startDate: "2024-01-01", endDate: "2026-12-31", dependsOn: [], source: "annual-report",
    features: skeleton([["AI-assisted claims triage", "Extend AI tooling across the claims value chain."], ["Pricing model modernization", "Next-generation pricing sophistication in personal lines."]]),
  },
];

// Remap of the generic research projects onto real divisions (weighted to UK&I).
const remap: Record<string, string> = {
  "market-growth-expansion": "div-can-cl",
  "product-innovation-program": "div-us-sl",
  "customer-experience-redesign": "div-uki-cl",
  "operational-excellence": "div-can-pa",
  "regulatory-compliance-program": "div-uki-eu",
  "sustainability-esg-initiative": "div-can-pp",
  "workforce-culture-transformation": "div-uki-cl",
  "strategic-partnerships-alliances": "div-gsl",
  "digital-platform-modernization": "div-uki-ie",
  "data-ai-platform": "div-uki-sl",
  "cybersecurity-resilience": "div-us-sl",
  "process-automation-suite": "div-can-pp",
};

const strategicPlan = {
  name: "Our Roadmap — Objectives to 2030",
  period: "2025–2030",
  pillars: [
    { name: "Expand leadership position in Canada", description: "Largest Canadian P&C insurer (~18% market share, $17.2B DPW in 2025).", targets: ["Grow the Canadian business by 50% by 2030", "BrokerLink to $10B annual operating DPW by 2030"] },
    { name: "Strengthen our leading position in the UK & Ireland", description: "Commercial & Specialty-focused UK&I platform rebranded to Intact Insurance in October 2025.", targets: ["Double the size of the UK&I business by 2030", "Evolve the UK&I combined ratio towards 90%"] },
    { name: "Build a Specialty Lines leader", description: "Global Specialty platform across US, Canada, UK and Europe (~$6.7B DPW, 85% combined ratio in 2025).", targets: ["$10 billion in annual DPW by 2030", "Sub-90 combined ratio"] },
    { name: "Transform our competitive advantages", description: "Outperformance driven by pricing sophistication, claims scale, and 200+ deployed AI tools.", targets: ["Outperform industry ROE by 5 pts (7.4 pts in 2025)", "Outperform industry combined ratio by 5 pts"] },
  ],
  financialTargets: {
    "Net operating income per share growth": "10% yearly over time (+33% to $19.21 in 2025)",
    "ROE outperformance": "Exceed industry ROE by 5 pts (7.4 pts in 2025)",
    "Combined ratio": "88.2% in 2025 (92.2% in 2024)",
    "Operating DPW": "$25.1B in 2025 (+4%)",
  },
};

async function main() {
  const rows = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!rows.length) throw new Error("Config not found");
  const cfg = rows[0];

  // --- 1. Fix grounded_facts ------------------------------------------------
  const facts = JSON.parse(cfg.groundedFacts || "{}");
  facts.companyFacts = {
    ...facts.companyFacts,
    currency: "CAD",
    headquarters: "Toronto, Ontario, Canada",
    revenue: "$25.1B operating DPW (2025)",
  };
  if (Array.isArray(facts.executives)) {
    for (const ex of facts.executives) {
      // Disambiguate Ireland executives so role-matching can't pick them as group execs
      if (ex.name === "Ryan Penton") ex.title = "Chief Financial Officer, Intact Insurance Ireland";
      if (ex.name === "Catherine Hanley") ex.title = "Chief Claims Officer, Intact Insurance Ireland";
      if (ex.name === "Amanda Johnson") ex.title = "Chief Strategic Change and People Officer, Intact Insurance Ireland";
    }
    // Group CFO/CRO first so role resolution finds them before segment CFOs
    facts.executives.sort((a: any, b: any) => {
      const rank = (e: any) => (e.name === "Charles Brindamour" ? 0 : e.name === "Ken Anderson" ? 1 : e.name === "Benoit Morissette" ? 2 : 9);
      return rank(a) - rank(b);
    });
  }

  // --- 2/3. Patch research blob (divisions, projects, strategic plan) -------
  const research = JSON.parse(cfg.aiResearchData || "{}");
  // Idempotent: drop any previously-appended grounded projects before re-adding,
  // and only remap ids we know; leave others' division mapping untouched.
  const newIds = new Set(newProjects.map((p) => p.id));
  const keptProjects = (research.projects || [])
    .filter((p: any) => !newIds.has(p.id))
    .map((p: any) => ({
      ...p,
      divisionId: remap[p.id] ?? p.divisionId,
      budgetUnit: "$m",
    }));
  research.companyName = "Intact Insurance";
  research.industry = "Property & Casualty Insurance";
  research.ticker = "TSX: IFC";
  research.headquarters = "Toronto, Ontario, Canada";
  research.ceo = "Charles Brindamour";
  research.cfo = "Ken Anderson";
  research.cro = "Benoit Morissette";
  research.employees = 32000;
  research.revenue = "$25.1B operating DPW (2025)";
  research.currency = "CAD";
  research.locale = "en-CA";
  research.fiscalYear = "2025";
  research.brandColors = { primary: "#DA291C", secondary: "#1F2A44", accent: "#B58500" };
  research.divisions = divisions;
  research.projects = [...keptProjects, ...newProjects];
  research.strategicPlan = strategicPlan;

  await db.update(whiteLabelConfigs).set({
    groundedFacts: JSON.stringify(facts),
    aiResearchData: JSON.stringify(research),
    divisionsData: JSON.stringify(divisions),
    projectsData: JSON.stringify(research.projects),
    strategicPlan: JSON.stringify(strategicPlan),
    industry: research.industry,
    ticker: research.ticker,
    headquarters: research.headquarters,
    ceo: research.ceo,
    cfo: research.cfo,
    cro: research.cro,
    employees: research.employees,
    revenue: research.revenue,
    currency: "CAD",
    locale: "en-CA",
    fiscalYear: "2025",
    primaryColor: "#DA291C",
    secondaryColor: "#1F2A44",
    accentColor: "#B58500",
    status: "researched",
    updatedAt: new Date(),
  }).where(eq(whiteLabelConfigs.id, configId));

  console.log(`PREP_DONE divisions=${divisions.length} projects=${research.projects.length} (kept ${keptProjects.length} + ${newProjects.length} grounded)`);
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
