/**
 * Burns & McDonnell — Fill remaining gaps
 * Adds: dependencies, benchmarks, alerts, division risks, key results,
 * policies, KPIs, challenges, climate metrics, 1 epic.
 * Idempotent.
 */
import { db } from "../server/db";
import {
  dependencies, benchmarks, alerts, divisionRisks, keyResults,
  policies, kpis, challenges, climateMetrics, epics,
} from "../shared/schema";
import { eq, and, like, sql } from "drizzle-orm";

const C = "07b2d006-615e-48d8-a1e0-1a00951b2159";
const P = (slug: string) => `${C}-${slug}`;
const D = {
  power: `${C}-power-division`,
  water: `${C}-water-division`,
  oilgas: `${C}-oil-gas-chemicals-division`,
  govmil: `${C}-government-military-division`,
  mfg: `${C}-manufacturing-industrial-division`,
  transp: `${C}-transportation-division`,
};

// ── Additional dependencies (+25) ──
const DEPS = [
  // KCI Phase 2 ↔ everything (it's a flagship)
  { src: "kansas-city-international-airport-kci-terminal-modernization-program", tgt: "atl-hartsfield-concourse-f-design-build", name: "Aviation BHS commissioning crew rotation", type: "resource", status: "yellow", desc: "KCI Phase 2 BHS team transitions to ATL Concourse F upon completion", impact: "$ 8M LD exposure if not sequenced" },
  { src: "kansas-city-international-airport-kci-terminal-modernization-program", tgt: "denver-union-station-transit-hub", name: "Aviation gate design library reuse", type: "knowledge", status: "green", desc: "KCI gate furniture design reused for Union Station BRT terminal", impact: "Engineering reuse $ 1.8M" },
  // SunZia HVDC ↔ Power network
  { src: "sunzia-southwest-transmission-line-hvdc-project", tgt: "ercot-grid-resilience-bess", name: "HVDC converter station design library", type: "knowledge", status: "green", desc: "SunZia converter station designs inform ERCOT BESS interconnection facilities", impact: "Engineering reuse $ 3.2M" },
  { src: "sunzia-southwest-transmission-line-hvdc-project", tgt: "tinker-afb-energy-resilience", name: "Long-lead transformer pool sharing", type: "supply-chain", status: "yellow", desc: "Both projects compete for the same domestic GSU transformer slot", impact: "Schedule slip 8 weeks if not coordinated" },
  // Hyperscale DC ↔ Power
  { src: "data-center-expansion-and-electrification-initiative", tgt: "ercot-grid-resilience-bess", name: "ERCOT load forecast input", type: "data", status: "green", desc: "Hyperscale DC load forecast feeds ERCOT BESS resource adequacy modeling", impact: "Optimizes BESS dispatch strategy" },
  { src: "data-center-expansion-and-electrification-initiative", tgt: "indianapolis-pharma-cleanroom", name: "Liquid cooling MEP commissioning crew", type: "resource", status: "yellow", desc: "Both critical-environment projects share specialized commissioning team", impact: "$ 12M LD exposure if Q3 2027 conflict not resolved" },
  // 1898 & Co. AI/IoT cross-cuts
  { src: "ai-and-iot-platform-for-project-delivery", tgt: "permian-basin-gas-processing-expansion", name: "1898 & Co. AI delivery platform deployment", type: "platform", status: "green", desc: "Permian project is launch reference for AI Project Delivery Platform", impact: "Platform validation milestone" },
  { src: "ai-and-iot-platform-for-project-delivery", tgt: "indianapolis-pharma-cleanroom", name: "1898 & Co. AI delivery platform deployment", type: "platform", status: "green", desc: "Pharma cleanroom uses AI delivery platform for GMP-grade scheduling", impact: "Platform validation milestone" },
  { src: "ai-and-iot-platform-for-project-delivery", tgt: "atl-hartsfield-concourse-f-design-build", name: "1898 & Co. AI delivery platform deployment", type: "platform", status: "yellow", desc: "ATL is largest deployment — performance validation required", impact: "Demonstrates platform at mega-project scale" },
  // Cybersecurity cross-cuts to all federal
  { src: "cybersecurity-and-cyberessentials-compliance-enhancement", tgt: "tinker-afb-energy-resilience", name: "RMF cybersecurity ATO architecture", type: "compliance", status: "green", desc: "RMF reference architecture from Cyber program reused for Tinker microgrid", impact: "RMF cycle time reduction 4 months" },
  { src: "cybersecurity-and-cyberessentials-compliance-enhancement", tgt: "lax-terminal-modernization-program", name: "TSA SSI cyber controls library", type: "compliance", status: "green", desc: "TSA Sensitive Security Information cyber controls applied to LAX modernization", impact: "FAA cyber compliance acceleration" },
  // Phillips 66 ↔ Oil/Gas pool
  { src: "phillips-66-lpg-production-and-export-terminal", tgt: "permian-basin-gas-processing-expansion", name: "NGL pipeline interconnect coordination", type: "operational", status: "green", desc: "Permian NGL output feeds Phillips 66 export terminal — schedule alignment", impact: "Operational synergy unlock" },
  { src: "phillips-66-lpg-production-and-export-terminal", tgt: "cushing-pipeline-storage-reconfig", name: "Cushing-to-Gulf routing logic", type: "operational", status: "green", desc: "Cushing dual-service routing affects Phillips 66 feedstock flexibility", impact: "Crude/condensate optionality preserved" },
  { src: "phillips-66-lpg-production-and-export-terminal", tgt: "gulf-coast-hydrogen-production", name: "Gulf Coast logistics shared infrastructure", type: "infrastructure", status: "green", desc: "Hydrogen facility shares dock and rail infrastructure with LPG terminal", impact: "Capital cost share opportunity $ 28M" },
  // Solar Arrays ↔ ERCOT BESS
  { src: "alliant-energy-solar-arrays-grid-integration-platform", tgt: "ercot-grid-resilience-bess", name: "PCS vendor common platform", type: "supply-chain", status: "green", desc: "Both projects use Power Electronics PCS — volume discount", impact: "Procurement savings $ 2.4M" },
  // Energy Storage Arizona ↔ ERCOT
  { src: "energy-storage-systems-arizona-facility-optimization", tgt: "ercot-grid-resilience-bess", name: "BESS dispatch optimization software", type: "platform", status: "green", desc: "Arizona dispatch optimization model reused for ERCOT ancillary services bidding", impact: "Software reuse + revenue uplift modeled at $ 1.8M/yr" },
  // 1898 & Co. Digital Transformation cross-cut
  { src: "1898-co-digital-transformation-and-cybersecurity-consulting-growth", tgt: "data-center-expansion-and-electrification-initiative", name: "Hyperscale client cybersecurity consulting", type: "service", status: "green", desc: "Hyperscale client engages 1898 & Co. for OT cybersecurity consulting", impact: "Pull-through revenue $ 4.8M" },
  { src: "1898-co-digital-transformation-and-cybersecurity-consulting-growth", tgt: "tinker-afb-energy-resilience", name: "Federal cybersecurity consulting service", type: "service", status: "green", desc: "1898 & Co. provides federal cybersecurity consulting for Tinker RMF documentation", impact: "Pull-through revenue $ 1.6M" },
  // LA Regional Office Expansion ↔ general
  { src: "los-angeles-regional-office-expansion", tgt: "lax-terminal-modernization-program", name: "LA market presence supports LAX engagement", type: "strategic", status: "green", desc: "LA office expansion gives staff capacity for LAX modernization program", impact: "Regional staff availability +28%" },
  // Cherry Point's REJECT impacts other projects
  { src: "tinker-afb-energy-resilience", tgt: "ercot-grid-resilience-bess", name: "Cherry Point lessons learned playbook", type: "knowledge", status: "green", desc: "Cherry Point rejection lessons (DPA Title III) applied to both projects", impact: "Prevents repeat $ 92M waste" },
  // Phoenix ↔ ABCWA Southwest reuse
  { src: "phoenix-water-reuse-master-plan", tgt: "abcwa-resilience-program", name: "Southwest reuse rulemaking shared lessons", type: "regulatory", status: "green", desc: "Phoenix ADEQ rulemaking learnings inform ABCWA NMED engagement", impact: "Cycle time reduction 8 weeks" },
  // Cold Chain ↔ Indianapolis Pharma (food/pharma adjacent)
  { src: "cold-chain-and-food-beverage-facility-optimization", tgt: "indianapolis-pharma-cleanroom", name: "Validation engineer pool", type: "resource", status: "yellow", desc: "Cold chain GFSI validation engineers transition to pharma cGMP validation", impact: "Validation timeline acceleration 6 weeks" },
  // I-70 ↔ ATL (transportation reuse)
  { src: "i70-smart-corridor-modernization", tgt: "atl-hartsfield-concourse-f-design-build", name: "Connected infrastructure design library", type: "knowledge", status: "green", desc: "I-70 V2X RSU library extended to ATL ground transportation network", impact: "Engineering reuse $ 2.1M" },
  // Houston Drainage ↔ Phillips 66
  { src: "houston-ship-channel-drainage", tgt: "phillips-66-lpg-production-and-export-terminal", name: "Ship channel surge protection", type: "infrastructure", status: "yellow", desc: "Phillips 66 terminal benefits from upstream drainage program", impact: "Insurability and operational resilience" },
  // Substation Twin GIS ROW
  { src: "ai-and-iot-platform-for-project-delivery", tgt: "i70-smart-corridor-modernization", name: "GIS + Drone ROW platform deployment", type: "platform", status: "green", desc: "I-70 corridor uses GIS ROW platform for parcel acquisition", impact: "Acquisition cycle reduction 35%" },
];

// ── Benchmarks (+14) AEC industry ──
const BENCH = [
  { key: "aec-trir", name: "AEC Industry TRIR (Total Recordable Incident Rate)", value: 0.91, unit: "per 200k hrs", category: "safety", source: "ENR Top 400 Contractors 2025" },
  { key: "aec-mega-project-cpi", name: "AEC Mega-Project Cost Performance Index", value: 0.92, unit: "CPI", category: "delivery", source: "Construction Industry Institute 2025" },
  { key: "aec-mega-project-spi", name: "AEC Mega-Project Schedule Performance Index", value: 0.88, unit: "SPI", category: "delivery", source: "Construction Industry Institute 2025" },
  { key: "aec-design-build-share", name: "AEC Design-Build Project Delivery Share", value: 47, unit: "%", category: "delivery", source: "DBIA 2025 Industry Benchmarks" },
  { key: "aec-self-perform-revenue-share", name: "AEC Self-Perform Revenue Share (Top 50 Builders)", value: 36, unit: "%", category: "financial", source: "ENR Top 400 Contractors 2025" },
  { key: "aec-employee-ownership-engagement", name: "Employee-Owned Firms Engagement Index Avg", value: 78, unit: "Index", category: "people", source: "ESOP Association 2025 Annual" },
  { key: "aec-craft-apprentice-fill-rate", name: "Craft Apprenticeship Fill Rate (NABTU Average)", value: 71, unit: "%", category: "people", source: "NABTU 2025 Workforce Report" },
  { key: "aec-sustainability-leed-attach", name: "AEC LEED Certification Attach Rate (New Builds)", value: 32, unit: "%", category: "climate", source: "USGBC 2025 LEED Trends" },
  { key: "aec-software-saas-arr-growth", name: "Engineering Tech SaaS ARR Growth (Median)", value: 28, unit: "%/yr", category: "growth", source: "Pitchbook AEC Tech 2025" },
  { key: "aec-msa-pull-through", name: "Top-50 Builders Avg MSA Pull-Through Multiplier", value: 2.8, unit: "x", category: "growth", source: "ENR Top 400 Account Analysis 2025" },
  { key: "aec-federal-permit-cycle", name: "USACE Section 408 Permitting Cycle Average", value: 21, unit: "months", category: "delivery", source: "USACE 2024 Annual Report" },
  { key: "aec-renewable-mwh-share-build", name: "AEC Industry Renewable Generation Build Share", value: 48, unit: "%", category: "climate", source: "EIA Form 860 2025" },
  { key: "aec-domestic-content-bess", name: "Utility-Scale BESS Domestic Content (US Avg)", value: 38, unit: "%", category: "compliance", source: "DOE Critical Materials 2025" },
  { key: "aec-data-center-mw-built", name: "US Hyperscale Data Center MW Built Annually", value: 14_500, unit: "MW/yr", category: "growth", source: "Synergy Research 2025 Q1" },
];

// ── Alerts (+12) operational ──
const ALERTS = [
  { title: "Cryogenic equipment lead time slipping at Permian", message: "Fractionation tower delivery tracking 6 weeks behind plan; expediting RFI issued to Solaris Energy Infrastructure", severity: "high", category: "supply-chain", source: "permian-basin-gas-processing-expansion" },
  { title: "Class VI sequestration partner negotiations stalled", message: "Gulf Coast hydrogen project Class VI partner LOI deadline at risk; second partner channel opened with Carbon America", severity: "critical", category: "regulatory", source: "gulf-coast-hydrogen-production" },
  { title: "USACE Section 408 timeline risk on Houston Drainage", message: "Historical USACE 408 cycle 18-24 months; recommend dedicated specialist + parallel TCEQ paths", severity: "high", category: "permitting", source: "houston-ship-channel-drainage" },
  { title: "BHS commissioning crew conflict Q3 2027", message: "ATL Concourse F and KCI Phase 2 require same BHS team in same window; pre-stage second crew immediately", severity: "high", category: "resource", source: "atl-hartsfield-concourse-f-design-build" },
  { title: "Domestic battery cell capacity constrained", message: "Tinker AFB and ERCOT BESS both rely on KORE Power / ABF; reservations placed Q1 2026", severity: "medium", category: "supply-chain", source: "tinker-afb-energy-resilience" },
  { title: "ERCOT interconnection queue reform timing", message: "Site 3 BESS at risk of queue position slip; advance via cluster study participation", severity: "medium", category: "regulatory", source: "ercot-grid-resilience-bess" },
  { title: "FCC 5.9 GHz spectrum reallocation impacts I-70 RSU spec", message: "Updated dual-band procurement specification required to mitigate FCC reallocation risk", severity: "medium", category: "regulatory", source: "i70-smart-corridor-modernization" },
  { title: "ADEQ potable reuse rulemaking active", message: "Phoenix Reuse pilot acceptance pathway depends on rulemaking; engagement plan filed by June", severity: "medium", category: "regulatory", source: "phoenix-water-reuse-master-plan" },
  { title: "Hyperscale Phase 1 substation construction ahead of schedule", message: "Substation construction tracking 4 weeks ahead — opportunity to pull MEP forward", severity: "low", category: "delivery", source: "data-center-expansion-and-electrification-initiative" },
  { title: "SunZia HVDC FERC routing approval received", message: "FERC approved final routing for SunZia HVDC; long-lead converter station equipment can be released", severity: "low", category: "regulatory", source: "sunzia-southwest-transmission-line-hvdc-project" },
  { title: "Wildfire watershed risk to ABCWA Santa Fe interconnect", message: "USFS HHRA Tier 2 zone identified along interconnect alignment; watershed monitoring scope added", severity: "medium", category: "climate", source: "abcwa-resilience-program" },
  { title: "Cyber/OT security ATO architecture defined for Tinker", message: "RMF authorization architecture validated against Fort Bliss reference; documentation underway", severity: "low", category: "compliance", source: "tinker-afb-energy-resilience" },
];

// ── Division risks (+8) ──
const DIVRISKS = [
  { div: "power", type: "Supply Chain", level: "high", desc: "GSU transformer and HVDC converter equipment lead times exceed 24 months; multiple mega-projects competing for same domestic vendor capacity", mitigation: "Long-lead procurement strategy with reservation deposits; dual-source qualification of domestic transformer vendors (GE Prolec, Hitachi)" },
  { div: "power", type: "Workforce", level: "high", desc: "Specialized HVDC engineers and substation craft labor in chronic shortage; SunZia + ERCOT BESS + Hyperscale + Tinker compete for same talent pool", mitigation: "Strategic workforce planning; expanded apprenticeship programs in NM, AZ, MO, TX; retention bonuses for HVDC SMEs" },
  { div: "transp", type: "Permitting", level: "high", desc: "FAA Part 139 phasing approval cycles and TSA SSI cyber documentation can extend project schedules 6-12 months", mitigation: "Federal permitting practice with FAA/TSA liaisons; pre-submittal workshops; parallel state DOT filings" },
  { div: "transp", type: "Operational Continuity", level: "high", desc: "Active airport operations during Concourse F construction create FOD and safety risk; nighttime work windows compress schedule", mitigation: "FAA Part 139 phasing plan; dedicated airfield safety officer; mock airline cutover rehearsals" },
  { div: "water", type: "Climate", level: "high", desc: "Compounding climate risks (drought, wildfire, surge) increasingly require integrated multi-hazard resilience design across water programs", mitigation: "Climate Resilience Center of Excellence; cross-practice scenario modeling; USFS watershed coordination" },
  { div: "oilgas", type: "Supply Chain", level: "high", desc: "Cryogenic equipment (cold boxes, fractionation towers, ATR reformers) have 18-30 month lead times with limited US fabrication capacity", mitigation: "Reservation deposits with Topsoe / Solaris / Linde; alternative reformer vendors qualified; expediting fee budget" },
  { div: "govmil", type: "Cybersecurity", level: "high", desc: "RMF cybersecurity authorization-to-operate cycles average 14 months and are unpredictable; can block project completion", mitigation: "Begin RMF documentation at project initiation; reuse Fort Bliss reference architecture; dedicated cyber liaisons to authorizing officials" },
  { div: "mfg", type: "Quality / Validation", level: "high", desc: "Pharmaceutical cGMP and hyperscale liquid cooling commissioning require highly specialized validation engineers in critical-environment work", mitigation: "Validation engineer pool with cross-training; sequenced commissioning windows; mock pre-approval inspections; client QA early engagement" },
];

// ── Key results (+5) — second KR per existing OKR ──
const KRS = [
  { id: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-1-kr-2", okr: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-1", desc: "Achieve commercial operation date on 600 MW / 2.4 GWh of utility-scale BESS across ERCOT footprint", metric: "BESS MW Online (ERCOT)", current: "0", target: "600", baseline: "0", unit: "MW", source: "ERCOT Grid Resilience BESS Program" },
  { id: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-2-kr-2", okr: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-2", desc: "Convert Hyperscale Phase 1 success into 6-campus MSA executed with anchor client", metric: "Hyperscale MSA Campuses", current: "1", target: "6", baseline: "0", unit: "campuses", source: "1898 & Co. Account Plan" },
  { id: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-3-kr-2", okr: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-3", desc: "Deliver Tinker AFB microgrid with 60-second islanding and 14-day fuel-independent mission assurance", metric: "Mission Assurance Days (Fuel Independence)", current: "0", target: "14", baseline: "0", unit: "days", source: "Tinker AFB Energy Resilience Program" },
  { id: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-4-kr-2", okr: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-4", desc: "Deliver Indianapolis pharmaceutical cleanroom with first-pass FDA validation success", metric: "FDA Validation First-Pass", current: "0", target: "100", baseline: "0", unit: "%", source: "Indianapolis Pharmaceutical Cleanroom Program" },
  { id: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-5-kr-2", okr: "07b2d006-615e-48d8-a1e0-1a00951b2159-okr-5", desc: "Achieve resilience-rated assessment for all 11 ABCWA water reclamation facilities", metric: "WRFs Resilience-Rated", current: "3", target: "11", baseline: "0", unit: "facilities", source: "ABCWA Resilience Program" },
];

// ── Policies (+4) ──
const POLS = [
  { id: "bm-pol-11", name: "IRA 45V — Clean Hydrogen Production Tax Credit", provider: "IRS / US Treasury", documentId: "IRC-45V", source: "Inflation Reduction Act tax credit for clean hydrogen production with tier-based credit values based on lifecycle GHG intensity. Critical to Gulf Coast hydrogen project economics.", code: "tax_credit:\n  section_45v: applicable\n  ghg_intensity_tier: <0.45_kg_co2e_per_kg_h2\n  three_pillars: [time_matching, additionality, deliverability]\n  verification: third_party_required", format: "yaml" },
  { id: "bm-pol-12", name: "BLM Right-of-Way Authorization (FLPMA Title V)", provider: "BLM - Bureau of Land Management", documentId: "43-CFR-2800", source: "Federal Land Policy and Management Act Title V right-of-way regulations governing pipeline, transmission, and infrastructure crossings of public lands.", code: "blm_row:\n  flpma_title_v: applicable\n  nepa_class: ea_or_eis\n  cultural_resources: section_106\n  endangered_species: section_7", format: "yaml" },
  { id: "bm-pol-13", name: "NEPA / Council on Environmental Quality Regulations", provider: "CEQ - Council on Environmental Quality", documentId: "40-CFR-1500-1508", source: "National Environmental Policy Act regulations governing federal environmental review including categorical exclusions, environmental assessments, and environmental impact statements.", code: "nepa:\n  ce_or_ea_or_eis: scoping_dependent\n  agency_lead: identified\n  public_comment: required\n  cooperating_agencies: identified", format: "yaml" },
  { id: "bm-pol-14", name: "ISO 14001:2015 — Environmental Management Systems", provider: "ISO - International Organization for Standardization", documentId: "ISO-14001-2015", source: "International standard for environmental management systems, certified at all Burns & McDonnell offices and embedded in self-perform construction operations.", code: "ems:\n  iso_14001_2015_certified: true\n  surveillance_audits: annual\n  recertification_cycle_years: 3\n  aspects_impacts_register: maintained", format: "yaml" },
];

// ── KPIs (+3) ──
const NEW_KPIS = [
  { id: "bm-kpi-15", name: "Mass-Timber Adoption Rate", desc: "% of suitable building projects deploying mass-timber structural systems vs steel/concrete baseline", category: "climate", current: "32", target: "55", baseline: "18", unit: "%", trend: "up", weight: "3", source: "Project tagging", freq: "quarterly" },
  { id: "bm-kpi-16", name: "100% Employee-Owner Stock Value (Internal Per-Share)", desc: "Internal per-share value of Burns & McDonnell employee-owned stock — ESOP appreciation", category: "people", current: "1850", target: "2400", baseline: "1480", unit: "$/share", trend: "up", weight: "4", source: "Annual ESOP valuation", freq: "annual" },
  { id: "bm-kpi-17", name: "1898 & Co. Consulting Revenue", desc: "Revenue from 1898 & Co. management consulting and digital transformation arm", category: "growth", current: "182", target: "320", baseline: "112", unit: "$M", trend: "up", weight: "3", source: "1898 & Co. financials", freq: "quarterly" },
];

// ── Challenges (+2) ──
const NEW_CH = [
  { id: "bm-ch-7", number: 7, title: "Defending Top-Quartile Safety Performance Through Mega-Project Surge", problem: "Burns & McDonnell maintains a TRIR of 0.62 vs industry average 0.91; the simultaneous mega-project surge (KCI, ATL, SunZia, Hyperscale, Permian, Tinker) creates unprecedented exposure for serious-injury events that could erode this differentiator", solution: "Reinforced Safety Stand-Down rituals, behavior-based safety observations, mega-project-specific HSSE leadership, real-time leading-indicator dashboards, and PLA safety pre-quals", mechanism: "Safety leadership + leading indicators + PLA pre-quals", metrics: "Maintain TRIR < 0.65; zero fatalities; SIF prevention rate >90%", vroMetrics: '{"velocity":"+8%","predictability":"+18pp"}', coreFields: '["TRIR","SIF events","Safety observations per worker"]', icon: "Shield", themes: '["Safety","Mega-Projects","Differentiator"]', related: '["bm-prj-kci-phase-2","bm-prj-atl-concourse-f","bm-prj-sunzia"]', alignment: "OKR: Safety as a non-negotiable competitive advantage" },
  { id: "bm-ch-8", number: 8, title: "Maintaining 100% Employee-Owned Culture at Scale", problem: "Burns & McDonnell crossed 11,000 employee-owners in 2025; preserving the ownership culture, decision-making style, and engagement that has driven 35+ years of growth becomes harder at scale", solution: "Reinforced new-hire ESOP onboarding, owner-led project review forums, distributed-decision authorities, and cultural ambassador programs in regional offices", mechanism: "Onboarding + decision authorities + ambassadors", metrics: "Engagement Index > 82; ESOP satisfaction > 88; voluntary attrition < 7%", vroMetrics: '{"velocity":"+10%","predictability":"+12pp"}', coreFields: '["Engagement Index","ESOP Satisfaction","Voluntary Attrition"]', icon: "Heart", themes: '["Culture","Ownership","Engagement"]', related: '[]', alignment: "OKR: Preserve 100% employee-owned culture as competitive differentiator" },
];

// ── Climate metrics (+9) ──
const NEW_CM = [
  { category: "Operational Emissions", name: "Carbon Intensity per Revenue", value: 0.094, unit: "tCO2e/$K", desc: "Scope 1+2 carbon intensity normalized to revenue", target: 0.052, targetYear: 2030, baseYear: 2022, progress: 38, source: "GHG Inventory" },
  { category: "Energy", name: "Office Energy Use Intensity (EUI)", value: 58, unit: "kBTU/sqft/yr", desc: "Site EUI across all Burns & McDonnell offices", target: 38, targetYear: 2030, baseYear: 2022, progress: 42, source: "Office utility records" },
  { category: "Energy", name: "Self-Perform Equipment Electrification", value: 18, unit: "%", desc: "Share of self-perform fleet (skid steers, lifts, lights) electrified", target: 60, targetYear: 2030, baseYear: 2024, progress: 22, source: "Fleet records" },
  { category: "Project Impact", name: "MW of Renewable Generation Delivered Annually", value: 4_800, unit: "MW/yr", desc: "Annual MW of solar, wind, BESS delivered through completed projects", target: 8_500, targetYear: 2028, baseYear: 2022, progress: 56, source: "Project portfolio" },
  { category: "Project Impact", name: "Transmission Line Miles Delivered (kV ≥ 230)", value: 1_280, unit: "miles", desc: "Cumulative high-voltage transmission line miles delivered (SunZia, Southern Cross)", target: 2_400, targetYear: 2030, baseYear: 2022, progress: 53, source: "Project portfolio" },
  { category: "Water", name: "Drinking Water Treatment Capacity Delivered", value: 412, unit: "MGD", desc: "Cumulative drinking water treatment capacity delivered (LCRR + reuse)", target: 720, targetYear: 2030, baseYear: 2022, progress: 57, source: "Project portfolio" },
  { category: "Materials", name: "Recycled Steel Content Average", value: 76, unit: "%", desc: "Average recycled steel content across structural specifications", target: 90, targetYear: 2030, baseYear: 2022, progress: 84, source: "Material specifications" },
  { category: "Climate Risk", name: "Surge-Exposed Active Projects", value: 8, unit: "count", desc: "Active projects in 100-year FEMA surge zones", target: null as any, targetYear: 2030, baseYear: 2024, progress: 0, source: "FEMA flood maps" },
  { category: "Workforce", name: "Veteran Workforce Representation", value: 14, unit: "%", desc: "Share of total workforce identifying as US military veterans", target: 18, targetYear: 2030, baseYear: 2022, progress: 60, source: "HR data" },
];

// ── Epic (+1) ──
const NEW_EPIC = {
  id: `${C}-epic-climate-resilience-coe`,
  portfolioId: `${C}-risk-compliance`,
  valueStreamId: `${C}-vs-water-division`,
  name: "Climate Resilience Center of Excellence — Cross-Practice Integration",
  description: "Establish a cross-practice Climate Resilience Center of Excellence integrating climate scenario modeling, seismic, wildfire, drought, and surge resilience across Water, Power, Transportation, and Federal practices",
  type: "business",
  status: "implementing",
  owner: "Resilience Practice Lead",
  hypothesis: "Cross-practice resilience integration captures growing client demand and differentiates Burns & McDonnell as the trusted climate resilience integrator",
  expectedOutcome: "Resilience scope attached to 70% of new water/transmission proposals; $ 280M climate-tagged annual revenue by 2027",
  acceptanceCriteria: "COE established; 2 senior climate scientists hired; resilience attach rate >60%; 4 anchor utility programs delivered",
  estimatedSize: "L",
  wsjfScore: "32",
  estimatedCost: "12",
  estimatedBenefit: "84",
  budgetUnit: "$M",
  targetPi: "PI 27.2",
  progress: "32",
};

async function seed() {
  console.log("[B&M Fill] Starting…");

  // Idempotent clears (where safe)
  // Dependencies: clear by source project (only those new srcs)
  for (const d of DEPS) {
    await db.delete(dependencies).where(and(
      eq(dependencies.configId, C),
      eq(dependencies.projectId, P(d.src)),
      eq(dependencies.targetProjectId, P(d.tgt)),
      eq(dependencies.name, d.name),
    ));
  }
  // Benchmarks: by benchmark_key
  for (const b of BENCH) {
    await db.delete(benchmarks).where(and(eq(benchmarks.configId, C), eq(benchmarks.benchmarkKey, `${C}-${b.key}`)));
  }
  // Alerts: by title in tenant
  for (const a of ALERTS) {
    await db.delete(alerts).where(and(eq(alerts.configId, C), eq(alerts.title, a.title)));
  }
  // Division risks: by description match (idempotent)
  for (const dr of DIVRISKS) {
    await db.delete(divisionRisks).where(and(eq(divisionRisks.configId, C), eq(divisionRisks.divisionId, D[dr.div as keyof typeof D]), eq(divisionRisks.description, dr.desc)));
  }
  // Key results: by id
  for (const kr of KRS) {
    await db.delete(keyResults).where(eq(keyResults.id, kr.id));
  }
  await db.delete(policies).where(and(eq(policies.configId, C), like(policies.id, "bm-pol-1_")));
  await db.delete(policies).where(and(eq(policies.configId, C), like(policies.id, "bm-pol-1__")));
  await db.delete(kpis).where(and(eq(kpis.configId, C), sql`${kpis.id} IN ('bm-kpi-15','bm-kpi-16','bm-kpi-17')`));
  await db.delete(challenges).where(and(eq(challenges.configId, C), sql`${challenges.id} IN ('bm-ch-7','bm-ch-8')`));
  for (const cm of NEW_CM) {
    await db.delete(climateMetrics).where(and(eq(climateMetrics.configId, C), eq(climateMetrics.metricName, cm.name)));
  }
  await db.delete(epics).where(and(eq(epics.configId, C), eq(epics.id, NEW_EPIC.id)));

  console.log("[B&M Fill] Cleared prior fill rows");

  // Insert dependencies
  for (const d of DEPS) {
    await db.insert(dependencies).values({
      projectId: P(d.src),
      name: d.name,
      dependencyType: d.type,
      status: d.status,
      description: d.desc,
      targetProjectId: P(d.tgt),
      impactIfDelayed: d.impact,
      configId: C,
    });
  }
  console.log(`[B&M Fill] Dependencies: +${DEPS.length}`);

  // Benchmarks
  for (const b of BENCH) {
    await db.insert(benchmarks).values({
      benchmarkKey: `${C}-${b.key}`,
      name: b.name,
      value: b.value,
      unit: b.unit,
      category: b.category,
      industry: "AEC / Engineering & Construction",
      source: b.source,
      year: 2025,
      isActive: true,
      configId: C,
    });
  }
  console.log(`[B&M Fill] Benchmarks: +${BENCH.length}`);

  // Alerts
  for (const a of ALERTS) {
    await db.insert(alerts).values({
      title: a.title,
      message: a.message,
      severity: a.severity,
      category: a.category,
      status: "active",
      source: "B&M Operations",
      sourceEntityType: "project",
      sourceEntityId: P(a.source),
      configId: C,
    });
  }
  console.log(`[B&M Fill] Alerts: +${ALERTS.length}`);

  // Division risks
  for (const dr of DIVRISKS) {
    await db.insert(divisionRisks).values({
      divisionId: D[dr.div as keyof typeof D],
      type: dr.type,
      level: dr.level,
      description: dr.desc,
      mitigation: dr.mitigation,
      configId: C,
    });
  }
  console.log(`[B&M Fill] Division risks: +${DIVRISKS.length}`);

  // Key results
  for (const kr of KRS) {
    await db.insert(keyResults).values({
      id: kr.id,
      okrId: kr.okr,
      description: kr.desc,
      metricName: kr.metric,
      currentValue: kr.current,
      targetValue: kr.target,
      baselineValue: kr.baseline,
      unit: kr.unit,
      progress: "0",
      trend: "up",
      dataSource: kr.source,
      configId: C,
    });
  }
  console.log(`[B&M Fill] Key results: +${KRS.length}`);

  // Policies
  for (const p of POLS) {
    await db.insert(policies).values({
      id: p.id,
      name: p.name,
      provider: p.provider,
      documentId: p.documentId,
      sourceText: p.source,
      generatedCode: p.code,
      codeFormat: p.format,
      configId: C,
    });
  }
  console.log(`[B&M Fill] Policies: +${POLS.length}`);

  // KPIs
  for (const k of NEW_KPIS) {
    await db.insert(kpis).values({
      id: k.id,
      name: k.name,
      description: k.desc,
      category: k.category,
      currentValue: k.current,
      targetValue: k.target,
      baselineValue: k.baseline,
      unit: k.unit,
      trend: k.trend,
      weight: k.weight,
      dataSource: k.source,
      measurementFrequency: k.freq,
      configId: C,
    });
  }
  console.log(`[B&M Fill] KPIs: +${NEW_KPIS.length}`);

  // Challenges
  for (const ch of NEW_CH) {
    await db.insert(challenges).values({
      id: ch.id,
      number: ch.number,
      title: ch.title,
      problem: ch.problem,
      solution: ch.solution,
      mechanism: ch.mechanism,
      metrics: ch.metrics,
      vroMetrics: ch.vroMetrics,
      coreTrackingFields: ch.coreFields,
      iconName: ch.icon,
      themes: ch.themes,
      relatedIds: ch.related,
      strategicAlignment: ch.alignment,
      configId: C,
    });
  }
  console.log(`[B&M Fill] Challenges: +${NEW_CH.length}`);

  // Climate metrics
  for (const cm of NEW_CM) {
    await db.insert(climateMetrics).values({
      category: cm.category,
      metricName: cm.name,
      value: cm.value,
      unit: cm.unit,
      description: cm.desc,
      targetValue: cm.target as any,
      targetYear: cm.targetYear,
      baseYear: cm.baseYear,
      progress: cm.progress,
      source: cm.source,
      configId: C,
    });
  }
  console.log(`[B&M Fill] Climate metrics: +${NEW_CM.length}`);

  // Epic
  await db.insert(epics).values({ ...NEW_EPIC, configId: C });
  console.log(`[B&M Fill] Epic: +1`);

  console.log("[B&M Fill] DONE");
  process.exit(0);
}
seed().catch(err => { console.error(err); process.exit(1); });
