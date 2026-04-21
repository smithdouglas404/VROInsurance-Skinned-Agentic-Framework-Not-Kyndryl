/**
 * Burns & McDonnell — Full Tenant Data Seed
 * Adds engineering projects (4-5 per division), milestones, dependencies, risks,
 * capabilities, challenges, policies, KPIs, executive insights, climate metrics.
 * Idempotent: deletes prior seed-tagged rows then re-inserts.
 */
import { db } from "../server/db";
import {
  projects, milestones, dependencies, risks, capabilities, challenges,
  policies, kpis, executiveInsights, climateMetrics, teams, divisions,
} from "../shared/schema";
import { eq, and, like } from "drizzle-orm";

const C = "07b2d006-615e-48d8-a1e0-1a00951b2159";
const PREFIX = `${C}`;

// ── References ──
const DIV = {
  power: `${PREFIX}-power-division`,
  water: `${PREFIX}-water-division`,
  oilgas: `${PREFIX}-oil-gas-chemicals-division`,
  govmil: `${PREFIX}-government-military-division`,
  mfg: `${PREFIX}-manufacturing-industrial-division`,
  transp: `${PREFIX}-transportation-division`,
};
const VS = {
  power: `${PREFIX}-vs-power-division`,
  water: `${PREFIX}-vs-water-division`,
  oilgas: `${PREFIX}-vs-oil-gas-chemicals-division`,
  govmil: `${PREFIX}-vs-government-military-division`,
  mfg: `${PREFIX}-vs-manufacturing-industrial-division`,
  transp: `${PREFIX}-vs-transportation-division`,
};
const ART = {
  power_biz: `${PREFIX}-art-power-division-biz`,
  power_tech: `${PREFIX}-art-power-division-tech`,
  mfg_biz: `${PREFIX}-art-manufacturing-industrial-division-biz`,
  mfg_tech: `${PREFIX}-art-manufacturing-industrial-division-tech`,
  water: `${PREFIX}-art-water-division`,
  transp: `${PREFIX}-art-transportation-division`,
  oilgas: `${PREFIX}-art-oil-gas-chemicals-division`,
  govmil: `${PREFIX}-art-government-military-division`,
};
const PORT = {
  digTrans: `${PREFIX}-digital-transformation`,
  custExp: `${PREFIX}-customer-experience`,
  riskComp: `${PREFIX}-risk-compliance`,
  opsExc: `${PREFIX}-operational-excellence`,
};
const EPIC = {
  hvdc: `${PREFIX}-epic-southern-cross-hvdc`,
  solar: `${PREFIX}-epic-solar-arrays-integration`,
  storage: `${PREFIX}-epic-energy-storage-arizona`,
  dataCenter: `${PREFIX}-epic-data-center-electrification`,
  aiIot: `${PREFIX}-epic-ai-iot-platform`,
  lax: `${PREFIX}-epic-lax-modernization`,
  water: `${PREFIX}-epic-water-resilience`,
  phillips: `${PREFIX}-epic-phillips-66-terminal`,
  cyber: `${PREFIX}-epic-cybersecurity-compliance`,
  cloud: `${PREFIX}-epic-enterprise-cloud-migration`,
  portal: `${PREFIX}-epic-digital-delivery-portal`,
};

// ── Helper: build project with sane defaults ──
type ProjShort = {
  slug: string; name: string; description: string;
  divKey: keyof typeof DIV; vsKey: keyof typeof VS; artKey: keyof typeof ART; portKey: keyof typeof PORT;
  epicId: string; epicName: string; epicProgress: number;
  status: "active" | "at-risk" | "completed" | "on-hold";
  priority: "critical" | "high" | "medium" | "low";
  start: string; end: string;
  budgetSpent: number; budgetTotal: number;
  currentPi: string; totalPis: number;
  velocity: number; predictability: number; flowEff: number;
  scopeDone: number; scopeTotal: number;
  delivDone: number; delivTotal: number;
  expectedRoi: string; roiValue: string; strategicAlign: number;
  nextMilestone: string; valueStatus: "on-track" | "behind" | "ahead" | "at-risk";
  okrObj: string; okrKr: string; okrProgress: number;
  aiInsight: string; prediction: string;
  keyOutcomes: string[]; collaborators: string[];
  aiSignals: string[]; proactiveActions: string[];
};

const NEW_PROJECTS: ProjShort[] = [
  // ── Oil, Gas & Chemicals (+3) ──
  {
    slug: "permian-basin-gas-processing-expansion",
    name: "Permian Basin Gas Processing Plant Expansion",
    description: "EPC delivery of a 250 MMscfd cryogenic gas processing plant in the Delaware Basin including amine treatment, fractionation, NGL pipeline tie-ins, and flare gas recovery.",
    divKey: "oilgas", vsKey: "oilgas", artKey: "oilgas", portKey: "opsExc",
    epicId: EPIC.phillips, epicName: "Phillips 66 LPG Terminal — Operational Automation", epicProgress: 38,
    status: "active", priority: "critical",
    start: "2025-08-01", end: "2027-09-30",
    budgetSpent: 142, budgetTotal: 685,
    currentPi: "PI 26.2", totalPis: 6,
    velocity: 16, predictability: 84, flowEff: 58,
    scopeDone: 7, scopeTotal: 22,
    delivDone: 4, delivTotal: 14,
    expectedRoi: "21.8%", roiValue: "8.4%", strategicAlign: 88,
    nextMilestone: "Amine Tower FAT (Factory Acceptance Test)", valueStatus: "on-track",
    okrObj: "Deliver Permian gas processing capacity expansion on schedule",
    okrKr: "250 MMscfd online by Q3 2027 with TRIR < 0.8",
    okrProgress: 32,
    aiInsight: "Long-lead cryogenic equipment lead times tracking 6 weeks behind plan; recommend expediting fractionation tower delivery.",
    prediction: "On-track if expediting executed in May 2026",
    keyOutcomes: ["Cryogenic train detailed engineering 70% complete", "Amine package PO released", "EPA Title V permit on critical path"],
    collaborators: ["Greg Graves", "Permian Operations Director", "Process Engineering Lead"],
    aiSignals: ["Equipment lead times slipping", "Permitting tracking on plan"],
    proactiveActions: ["Expedite fractionation tower", "Weekly EPA Title V status review"],
  },
  {
    slug: "cushing-pipeline-storage-reconfig",
    name: "Cushing Pipeline & Storage Hub Reconfiguration",
    description: "Brownfield reconfiguration of 8 crude oil tanks (1.6 MMbbl) and connecting manifold piping at the Cushing, OK hub for new dual-service crude/condensate routing. Includes API 653 inspections and vapor recovery upgrade.",
    divKey: "oilgas", vsKey: "oilgas", artKey: "oilgas", portKey: "opsExc",
    epicId: EPIC.phillips, epicName: "Phillips 66 LPG Terminal — Operational Automation", epicProgress: 28,
    status: "active", priority: "high",
    start: "2026-01-15", end: "2027-06-30",
    budgetSpent: 28, budgetTotal: 168,
    currentPi: "PI 26.2", totalPis: 4,
    velocity: 14, predictability: 80, flowEff: 52,
    scopeDone: 4, scopeTotal: 16,
    delivDone: 2, delivTotal: 11,
    expectedRoi: "18.4%", roiValue: "6.2%", strategicAlign: 78,
    nextMilestone: "Tank 4 API 653 inspection complete", valueStatus: "on-track",
    okrObj: "Reconfigure Cushing hub for dual-service crude/condensate flexibility",
    okrKr: "8 tanks recommissioned by Q2 2027 with zero LOPC events",
    okrProgress: 22,
    aiInsight: "Vapor recovery upgrade scope creep risk — control with frozen functional spec.",
    prediction: "On-track with disciplined change control",
    keyOutcomes: ["3 of 8 tanks isolated and drained", "API 653 inspection program underway", "Vapor recovery FEED 60% complete"],
    collaborators: ["Greg Graves", "Cushing Site Manager", "Mechanical Integrity Lead"],
    aiSignals: ["Scope creep on vapor recovery", "Tank inspection on plan"],
    proactiveActions: ["Freeze functional spec May 15", "Add change control board reviews"],
  },
  {
    slug: "gulf-coast-hydrogen-production",
    name: "Gulf Coast Blue Hydrogen Production Facility",
    description: "FEED-to-EPC delivery of a 250 TPD blue hydrogen facility integrated with autothermal reforming, carbon capture (90% CO2), and pipeline tie-in to a Class VI sequestration well partner.",
    divKey: "oilgas", vsKey: "oilgas", artKey: "oilgas", portKey: "digTrans",
    epicId: EPIC.aiIot, epicName: "AI and IoT Platform — Manufacturing Intelligence", epicProgress: 18,
    status: "at-risk", priority: "critical",
    start: "2025-11-01", end: "2028-06-30",
    budgetSpent: 64, budgetTotal: 1450,
    currentPi: "PI 26.1", totalPis: 8,
    velocity: 12, predictability: 68, flowEff: 44,
    scopeDone: 5, scopeTotal: 28,
    delivDone: 3, delivTotal: 18,
    expectedRoi: "26.8%", roiValue: "4.8%", strategicAlign: 92,
    nextMilestone: "Class VI well partner LOI executed", valueStatus: "at-risk",
    okrObj: "Deliver 250 TPD blue hydrogen capacity with 90% CO2 capture",
    okrKr: "FID by Q4 2026; mechanical completion Q2 2028",
    okrProgress: 18,
    aiInsight: "Class VI sequestration partner negotiations are critical path; 45a tax credit eligibility hinges on capture rate verification — consider parallel partner option.",
    prediction: "At-risk pending Class VI partner lock — recommend dual-partner approach",
    keyOutcomes: ["FEED 60% complete", "ATR vendor down-selected to Topsoe", "EPA Class VI well partner negotiations underway"],
    collaborators: ["Greg Graves", "Hydrogen Practice Lead", "Carbon Capture SME"],
    aiSignals: ["Class VI partner risk", "FEED on plan"],
    proactiveActions: ["Open second Class VI partner channel", "Brief board on dual-partner strategy"],
  },

  // ── Transportation (+3) ──
  {
    slug: "i70-smart-corridor-modernization",
    name: "I-70 Smart Corridor Modernization (KS/MO)",
    description: "Design-build modernization of 162 miles of I-70 across Kansas and western Missouri including connected/autonomous vehicle (CAV) infrastructure, V2X roadside units, fiber backbone, and adaptive traffic management.",
    divKey: "transp", vsKey: "transp", artKey: "transp", portKey: "digTrans",
    epicId: EPIC.lax, epicName: "LAX Terminal Modernization — Smart Infrastructure", epicProgress: 22,
    status: "active", priority: "high",
    start: "2025-10-01", end: "2028-03-31",
    budgetSpent: 48, budgetTotal: 542,
    currentPi: "PI 26.2", totalPis: 7,
    velocity: 15, predictability: 78, flowEff: 56,
    scopeDone: 6, scopeTotal: 24,
    delivDone: 4, delivTotal: 16,
    expectedRoi: "16.4%", roiValue: "5.2%", strategicAlign: 82,
    nextMilestone: "30% design submittal — KDOT review", valueStatus: "on-track",
    okrObj: "Deliver Smart Corridor with CAV-ready infrastructure on time",
    okrKr: "Substantial completion by Q1 2028; 100% V2X coverage",
    okrProgress: 24,
    aiInsight: "FCC 5.9 GHz spectrum reallocation creates RSU equipment risk — recommend dual-band procurement spec.",
    prediction: "On-track with dual-band hardware specification",
    keyOutcomes: ["KDOT/MoDOT IGA executed", "Fiber alignment surveyed (118 of 162 miles)", "RSU pilot site selected near Lawrence"],
    collaborators: ["Pat Berryhill", "KDOT Transportation Director", "ITS Practice Lead"],
    aiSignals: ["FCC spectrum risk", "Survey ahead of plan"],
    proactiveActions: ["Update RSU spec for dual-band", "Engage FCC consultant"],
  },
  {
    slug: "denver-union-station-transit-hub",
    name: "Denver Union Station Transit Hub Expansion",
    description: "Multimodal transit hub expansion adding 6 commuter rail platforms, BRT terminal, micromobility hub, and 480-stall structured parking. Integrates with RTD A-Line and downtown 16th Street Mall reconstruction.",
    divKey: "transp", vsKey: "transp", artKey: "transp", portKey: "custExp",
    epicId: EPIC.lax, epicName: "LAX Terminal Modernization — Smart Infrastructure", epicProgress: 32,
    status: "active", priority: "high",
    start: "2026-02-01", end: "2028-09-30",
    budgetSpent: 22, budgetTotal: 318,
    currentPi: "PI 26.3", totalPis: 6,
    velocity: 14, predictability: 82, flowEff: 60,
    scopeDone: 3, scopeTotal: 18,
    delivDone: 2, delivTotal: 12,
    expectedRoi: "14.8%", roiValue: "4.2%", strategicAlign: 78,
    nextMilestone: "RTD design coordination workshop complete", valueStatus: "on-track",
    okrObj: "Deliver Denver Union Station expansion with seamless RTD integration",
    okrKr: "All 6 platforms operational by Q3 2028; <5 service interruptions",
    okrProgress: 18,
    aiInsight: "16th Street Mall reconstruction overlap creates joint utility coordination need — recommend integrated traffic plan submitted to City of Denver by July.",
    prediction: "On-track with disciplined utility coordination",
    keyOutcomes: ["RTD IGA renegotiated", "Existing platform survey complete", "Geotechnical investigation underway"],
    collaborators: ["Pat Berryhill", "RTD Capital Programs Director", "Transit Practice Lead"],
    aiSignals: ["Utility coordination complexity", "RTD alignment strong"],
    proactiveActions: ["Submit joint utility plan by July", "Weekly Mall reconstruction sync"],
  },
  {
    slug: "atl-hartsfield-concourse-f-design-build",
    name: "Hartsfield-Jackson ATL — Concourse F Design-Build",
    description: "Design-build delivery of new 12-gate Concourse F at the world's busiest airport. Includes apron, taxiway tie-ins, BHS expansion, sustainability (LEED Silver target), and 24/7 operational continuity through construction.",
    divKey: "transp", vsKey: "transp", artKey: "transp", portKey: "opsExc",
    epicId: EPIC.lax, epicName: "LAX Terminal Modernization — Smart Infrastructure", epicProgress: 12,
    status: "active", priority: "critical",
    start: "2026-04-01", end: "2029-06-30",
    budgetSpent: 18, budgetTotal: 1180,
    currentPi: "PI 26.3", totalPis: 8,
    velocity: 13, predictability: 76, flowEff: 52,
    scopeDone: 2, scopeTotal: 26,
    delivDone: 1, delivTotal: 18,
    expectedRoi: "19.2%", roiValue: "1.5%", strategicAlign: 90,
    nextMilestone: "GMP development kickoff", valueStatus: "on-track",
    okrObj: "Deliver Concourse F under GMP with LEED Silver and 100% operational continuity",
    okrKr: "Substantial completion by Q2 2029; zero unplanned airline disruptions",
    okrProgress: 8,
    aiInsight: "Concourse F BHS commissioning window overlaps with KCI Phase 2 — pre-stage second commissioning crew.",
    prediction: "On-track with proactive crew planning",
    keyOutcomes: ["Owner-CM agreement executed", "FAA Part 139 phasing approach accepted", "Bridging documents 40% complete"],
    collaborators: ["Pat Berryhill", "ATL Aviation Director", "Aviation Practice President"],
    aiSignals: ["BHS crew constraint", "GMP cycle on plan"],
    proactiveActions: ["Add second BHS commissioning crew", "Quarterly LEED scorecard reviews"],
  },

  // ── Water (+3) ──
  {
    slug: "phoenix-water-reuse-master-plan",
    name: "Phoenix Water Reuse Master Plan & Pilot",
    description: "30-year potable reuse master plan and 5 MGD pilot facility for City of Phoenix. Integrates with SROG (Subregional Operating Group) partners and Salt River Project water supply portfolio.",
    divKey: "water", vsKey: "water", artKey: "water", portKey: "digTrans",
    epicId: EPIC.water, epicName: "Water Infrastructure Resilience — Smart Grid Integration", epicProgress: 24,
    status: "active", priority: "high",
    start: "2025-09-01", end: "2027-12-31",
    budgetSpent: 12, budgetTotal: 92,
    currentPi: "PI 26.1", totalPis: 5,
    velocity: 13, predictability: 84, flowEff: 60,
    scopeDone: 5, scopeTotal: 18,
    delivDone: 3, delivTotal: 12,
    expectedRoi: "22.4%", roiValue: "8.8%", strategicAlign: 88,
    nextMilestone: "ADEQ pilot study protocol approved", valueStatus: "on-track",
    okrObj: "Establish Phoenix as Southwest leader in potable water reuse",
    okrKr: "5 MGD pilot online by Q3 2027; SROG MOU executed",
    okrProgress: 28,
    aiInsight: "ADEQ rules for potable reuse finalizing in 2026 — engage rulemaking process to shape pilot acceptance pathway.",
    prediction: "On-track with active ADEQ engagement",
    keyOutcomes: ["Master plan baseline analysis complete", "SROG partner workshops conducted", "Pilot site identified at 91st Avenue WWTP"],
    collaborators: ["John Olander", "Phoenix Water Services Director", "SROG Coordinator"],
    aiSignals: ["ADEQ rulemaking active", "Public outreach favorable"],
    proactiveActions: ["File rulemaking comments by June", "Continue SROG monthly cadence"],
  },
  {
    slug: "abcwa-resilience-program",
    name: "Albuquerque Bernalillo County Water Authority Resilience Program",
    description: "Multi-year program to harden 11 water reclamation facilities and 2 surface water treatment plants against drought, wildfire, and seismic risk. Includes raw water resilience interconnect with Santa Fe County.",
    divKey: "water", vsKey: "water", artKey: "water", portKey: "riskComp",
    epicId: EPIC.water, epicName: "Water Infrastructure Resilience — Smart Grid Integration", epicProgress: 18,
    status: "active", priority: "high",
    start: "2025-07-15", end: "2028-12-31",
    budgetSpent: 38, budgetTotal: 286,
    currentPi: "PI 26.1", totalPis: 8,
    velocity: 12, predictability: 78, flowEff: 54,
    scopeDone: 6, scopeTotal: 26,
    delivDone: 4, delivTotal: 18,
    expectedRoi: "16.2%", roiValue: "5.4%", strategicAlign: 84,
    nextMilestone: "Alameda WRF resilience assessment complete", valueStatus: "on-track",
    okrObj: "Harden ABCWA infrastructure against compounding climate risks",
    okrKr: "11 WRFs resilience-rated by Q4 2028; 60-day raw water buffer achieved",
    okrProgress: 22,
    aiInsight: "Wildfire watershed risk to Santa Fe interconnect — recommend raw water raw water turbidity monitoring integration.",
    prediction: "On-track with watershed monitoring add-on",
    keyOutcomes: ["3 of 11 WRFs assessed", "Santa Fe interconnect FEED underway", "Seismic standards updated to ASCE 7-22"],
    collaborators: ["John Olander", "ABCWA Executive Director", "Resilience Practice Lead"],
    aiSignals: ["Wildfire risk elevated", "Seismic standards in flight"],
    proactiveActions: ["Add watershed monitoring scope", "Coordinate with USFS on fuel mitigation"],
  },
  {
    slug: "houston-ship-channel-drainage",
    name: "Houston Ship Channel Resilience Drainage System",
    description: "Design-build of an integrated stormwater and surge resilience drainage system protecting 28 sq mi of Harris County industrial corridor. Includes 4 pump stations, 14 miles of box culvert, and tide gates at the ship channel.",
    divKey: "water", vsKey: "water", artKey: "water", portKey: "riskComp",
    epicId: EPIC.water, epicName: "Water Infrastructure Resilience — Smart Grid Integration", epicProgress: 14,
    status: "at-risk", priority: "critical",
    start: "2025-12-01", end: "2029-03-31",
    budgetSpent: 22, budgetTotal: 642,
    currentPi: "PI 26.1", totalPis: 9,
    velocity: 11, predictability: 70, flowEff: 48,
    scopeDone: 4, scopeTotal: 28,
    delivDone: 2, delivTotal: 18,
    expectedRoi: "12.4%", roiValue: "3.4%", strategicAlign: 86,
    nextMilestone: "USACE Section 408 permit submitted", valueStatus: "at-risk",
    okrObj: "Protect Houston Ship Channel industrial corridor from compound flooding",
    okrKr: "Substantial completion by Q1 2029; 100-year + 3 ft surge protection",
    okrProgress: 14,
    aiInsight: "USACE Section 408 timeline historically 18-24 months; engage USACE early-coord process and parallel state permitting paths.",
    prediction: "At-risk pending USACE 408 — early-coord essential",
    keyOutcomes: ["Hydrologic modeling 70% complete", "Tide gate vendor down-select underway", "USACE early-coord meetings initiated"],
    collaborators: ["John Olander", "Harris County Flood Control District Director", "USACE Galveston District Liaison"],
    aiSignals: ["USACE permit risk", "Modeling on plan"],
    proactiveActions: ["Add USACE 408 specialist to team", "Run parallel TCEQ filings"],
  },

  // ── Government & Military (+1) ──
  {
    slug: "tinker-afb-energy-resilience",
    name: "Tinker AFB Energy Resilience & Microgrid Program",
    description: "EPC delivery of a base-wide microgrid for Tinker AFB integrating 22 MW solar, 40 MWh battery storage, existing diesel backup, and centralized EMS. Mission assurance for the Air Logistics Complex and KC-46 sustainment work.",
    divKey: "govmil", vsKey: "govmil", artKey: "govmil", portKey: "riskComp",
    epicId: EPIC.cyber, epicName: "Cybersecurity & CyberEssentials — Compliance Enhancement", epicProgress: 28,
    status: "active", priority: "high",
    start: "2026-03-01", end: "2028-06-30",
    budgetSpent: 18, budgetTotal: 142,
    currentPi: "PI 26.3", totalPis: 6,
    velocity: 14, predictability: 80, flowEff: 56,
    scopeDone: 4, scopeTotal: 18,
    delivDone: 2, delivTotal: 12,
    expectedRoi: "14.8%", roiValue: "4.8%", strategicAlign: 84,
    nextMilestone: "AFCEC project authorization letter", valueStatus: "on-track",
    okrObj: "Deliver Tinker AFB resilience under ESPC structure with mission-assurance SLA",
    okrKr: "Mission-critical loads islanded within 60 sec; 14-day fuel-independent operation",
    okrProgress: 22,
    aiInsight: "Apply Cherry Point lessons learned — avoid DPA Title III cell sourcing risk by specifying domestic-only battery cells.",
    prediction: "On-track with domestic-cell specification",
    keyOutcomes: ["AFCEC verbal commitment", "EPC pre-construction services agreement", "RMF (cyber) ATO architecture defined"],
    collaborators: ["Suzanne McCarron", "AFCEC Project Manager", "Federal Microgrid SME"],
    aiSignals: ["Cell sourcing controllable", "RMF complexity"],
    proactiveActions: ["Issue domestic-cell RFI", "Begin RMF documentation now"],
  },

  // ── Manufacturing & Industrial (+1) ──
  {
    slug: "indianapolis-pharma-cleanroom",
    name: "Indianapolis Pharmaceutical Cleanroom Facility",
    description: "Design-build of a 220,000 sq ft sterile-fill biologics manufacturing facility for a top-10 pharmaceutical client. ISO 5/7 cleanroom suites, GMP utilities, and FDA validation support included.",
    divKey: "mfg", vsKey: "mfg", artKey: "mfg_biz", portKey: "opsExc",
    epicId: EPIC.aiIot, epicName: "AI and IoT Platform — Manufacturing Intelligence", epicProgress: 22,
    status: "active", priority: "critical",
    start: "2025-10-15", end: "2027-12-31",
    budgetSpent: 84, budgetTotal: 412,
    currentPi: "PI 26.2", totalPis: 6,
    velocity: 16, predictability: 86, flowEff: 62,
    scopeDone: 6, scopeTotal: 22,
    delivDone: 4, delivTotal: 14,
    expectedRoi: "23.4%", roiValue: "8.6%", strategicAlign: 88,
    nextMilestone: "Cleanroom mock-up FAT", valueStatus: "on-track",
    okrObj: "Deliver Indianapolis cleanroom on schedule with first-pass FDA validation",
    okrKr: "Substantial completion by Q4 2027; first commercial batch by Q1 2028",
    okrProgress: 28,
    aiInsight: "Mechanical commissioning crew shared with Hyperscale DC — pre-stage validation engineers to avoid Q3 2027 conflict.",
    prediction: "On-track with crew pre-staging",
    keyOutcomes: ["GMP design 60% complete", "ISO 5 mock-up underway", "Validation master plan accepted by client QA"],
    collaborators: ["Brian Walsh", "Pharma Practice Lead", "GMP Validation SME"],
    aiSignals: ["Crew constraint Q3 2027", "GMP design ahead of plan"],
    proactiveActions: ["Pre-stage validation engineers", "Lock long-lead HVAC equipment"],
  },

  // ── Power (+1) ──
  {
    slug: "ercot-grid-resilience-bess",
    name: "ERCOT Grid Resilience Battery Storage Program",
    description: "EPC delivery of three 200 MW / 800 MWh utility-scale battery energy storage systems across the ERCOT footprint to provide ancillary services and resource adequacy. Includes interconnection facility design.",
    divKey: "power", vsKey: "power", artKey: "power_biz", portKey: "digTrans",
    epicId: EPIC.storage, epicName: "Energy Storage Systems — Arizona Facility Optimization", epicProgress: 38,
    status: "active", priority: "high",
    start: "2026-01-15", end: "2027-12-31",
    budgetSpent: 38, budgetTotal: 482,
    currentPi: "PI 26.2", totalPis: 5,
    velocity: 17, predictability: 88, flowEff: 64,
    scopeDone: 6, scopeTotal: 18,
    delivDone: 4, delivTotal: 12,
    expectedRoi: "27.4%", roiValue: "9.8%", strategicAlign: 90,
    nextMilestone: "ERCOT IA executed for Site 1", valueStatus: "on-track",
    okrObj: "Bring 600 MW / 2.4 GWh of BESS online to capture ERCOT ancillary services revenue",
    okrKr: "All 3 sites COD by Q4 2027; 99.5% availability",
    okrProgress: 32,
    aiInsight: "ERCOT interconnection queue reform creates timing risk — site 3 should be advanced in queue via cluster study participation.",
    prediction: "On-track with cluster study acceleration",
    keyOutcomes: ["3 sites secured in Comanche, Webb, and Hidalgo counties", "Long-lead PCS units reserved with Power Electronics", "ERCOT IA Site 1 in final negotiation"],
    collaborators: ["Mark Konchar", "ERCOT Off-Taker Counterparty", "BESS Practice Lead"],
    aiSignals: ["Queue reform risk", "PCS supply locked"],
    proactiveActions: ["Advance Site 3 in cluster study", "Lock O&M provider"],
  },
];

// ── Milestones for new projects (4-5 each) ──
function projId(slug: string) { return `${PREFIX}-${slug}`; }
function teamId(divKey: keyof typeof DIV, biz = true, idx = 1) {
  return `${PREFIX}-team-${divKey === "oilgas" ? "oil-gas-chemicals" : divKey === "mfg" ? "manufacturing-industrial" : divKey === "transp" ? "transportation" : divKey === "govmil" ? "government-military" : divKey}-division-${biz ? 0 : 1}-${idx}`;
}

const MILESTONES: Array<{ projSlug: string; name: string; date: string; status: string; deliverables: string; pi: string }> = [
  // Permian
  { projSlug: "permian-basin-gas-processing-expansion", name: "FEED Complete & FID Approved", date: "2026-02-28", status: "completed", deliverables: "FEED package, AACE Class 3 estimate, board FID memo", pi: "PI 26.1" },
  { projSlug: "permian-basin-gas-processing-expansion", name: "Long-Lead Equipment POs Released", date: "2026-06-30", status: "completed", deliverables: "Cryogenic train, amine absorber, fractionation tower POs", pi: "PI 26.2" },
  { projSlug: "permian-basin-gas-processing-expansion", name: "Site Civils Substantial Completion", date: "2026-12-15", status: "in-progress", deliverables: "Foundations, fire water loop, MCC building shell", pi: "PI 26.4" },
  { projSlug: "permian-basin-gas-processing-expansion", name: "Mechanical Completion", date: "2027-06-30", status: "pending", deliverables: "All process trains erected, hydrotested, P&ID-walk down", pi: "PI 27.2" },
  { projSlug: "permian-basin-gas-processing-expansion", name: "First Gas / Beneficial Operation", date: "2027-09-30", status: "pending", deliverables: "Plant performance test, RATA, EPA Title V compliance demonstrated", pi: "PI 27.3" },

  // Cushing
  { projSlug: "cushing-pipeline-storage-reconfig", name: "API 653 Inspection Program Launch", date: "2026-04-30", status: "completed", deliverables: "Inspection plan, scaffolding mobilization, first 2 tanks isolated", pi: "PI 26.2" },
  { projSlug: "cushing-pipeline-storage-reconfig", name: "Vapor Recovery FEED Complete", date: "2026-08-31", status: "in-progress", deliverables: "VRU sizing, hazop, AFE for execution", pi: "PI 26.3" },
  { projSlug: "cushing-pipeline-storage-reconfig", name: "Tank Reconfiguration — 4 of 8 Complete", date: "2027-01-31", status: "pending", deliverables: "Half of fleet recommissioned, manifold tie-ins live", pi: "PI 26.4" },
  { projSlug: "cushing-pipeline-storage-reconfig", name: "Project Substantial Completion", date: "2027-06-30", status: "pending", deliverables: "All 8 tanks live, dual-service routing operational", pi: "PI 27.2" },

  // Hydrogen
  { projSlug: "gulf-coast-hydrogen-production", name: "Class VI Sequestration Partner LOI", date: "2026-06-30", status: "in-progress", deliverables: "Executed LOI with Class VI well partner; tax credit memo", pi: "PI 26.2" },
  { projSlug: "gulf-coast-hydrogen-production", name: "FEED Complete & FID", date: "2026-12-31", status: "pending", deliverables: "AACE Class 3 estimate, board FID memo, EPC contract", pi: "PI 26.4" },
  { projSlug: "gulf-coast-hydrogen-production", name: "Long-Lead ATR Reformer Order", date: "2027-03-31", status: "pending", deliverables: "Topsoe ATR PO, CO2 compressor PO, capture absorber PO", pi: "PI 27.1" },
  { projSlug: "gulf-coast-hydrogen-production", name: "Mechanical Completion", date: "2028-06-30", status: "pending", deliverables: "All process units erected, performance test underway", pi: "PI 27.4" },

  // I-70 Smart Corridor
  { projSlug: "i70-smart-corridor-modernization", name: "30% Design Submittal", date: "2026-06-30", status: "in-progress", deliverables: "Geometric design, fiber alignment, RSU site selection", pi: "PI 26.2" },
  { projSlug: "i70-smart-corridor-modernization", name: "60% Design + KDOT/MoDOT Approval", date: "2026-12-31", status: "pending", deliverables: "Bridging documents, IGA approvals, environmental clearances", pi: "PI 26.4" },
  { projSlug: "i70-smart-corridor-modernization", name: "Phase 1 (Topeka–Lawrence) Substantial Completion", date: "2027-09-30", status: "pending", deliverables: "60-mile segment with V2X coverage live", pi: "PI 27.3" },
  { projSlug: "i70-smart-corridor-modernization", name: "Project Substantial Completion", date: "2028-03-31", status: "pending", deliverables: "All 162 miles operational; CAV pilot live", pi: "PI 28.1" },

  // Denver Union Station
  { projSlug: "denver-union-station-transit-hub", name: "RTD Design Coordination Workshop", date: "2026-06-15", status: "in-progress", deliverables: "RTD-approved design intent; A-Line interface diagrams", pi: "PI 26.2" },
  { projSlug: "denver-union-station-transit-hub", name: "60% Design + Bond Authorization", date: "2026-12-31", status: "pending", deliverables: "Bridging docs, City of Denver approvals, financing", pi: "PI 26.4" },
  { projSlug: "denver-union-station-transit-hub", name: "Construction Phase 1 — 3 of 6 Platforms Live", date: "2027-12-31", status: "pending", deliverables: "Platforms 1-3 operational; BRT terminal commissioned", pi: "PI 27.4" },
  { projSlug: "denver-union-station-transit-hub", name: "Substantial Completion", date: "2028-09-30", status: "pending", deliverables: "All 6 platforms live; structured parking open", pi: "PI 28.3" },

  // ATL Concourse F
  { projSlug: "atl-hartsfield-concourse-f-design-build", name: "GMP Development & Lock", date: "2026-12-31", status: "in-progress", deliverables: "Bridging documents, GMP estimate, contract execution", pi: "PI 26.4" },
  { projSlug: "atl-hartsfield-concourse-f-design-build", name: "Foundations & Structure Complete", date: "2027-12-31", status: "pending", deliverables: "All foundations poured, structural steel topped out", pi: "PI 27.4" },
  { projSlug: "atl-hartsfield-concourse-f-design-build", name: "BHS Integration & MEP Complete", date: "2028-12-31", status: "pending", deliverables: "BHS commissioned, MEP fully operational", pi: "PI 28.4" },
  { projSlug: "atl-hartsfield-concourse-f-design-build", name: "Concourse F Open & Operational", date: "2029-06-30", status: "pending", deliverables: "FAA Part 139 cert, airline cutover complete", pi: "PI 29.2" },

  // Phoenix Reuse
  { projSlug: "phoenix-water-reuse-master-plan", name: "Master Plan Baseline Analysis Complete", date: "2026-03-31", status: "completed", deliverables: "30-year demand forecast, supply portfolio analysis", pi: "PI 26.1" },
  { projSlug: "phoenix-water-reuse-master-plan", name: "ADEQ Pilot Protocol Approved", date: "2026-08-31", status: "in-progress", deliverables: "Pilot study protocol filed and accepted", pi: "PI 26.3" },
  { projSlug: "phoenix-water-reuse-master-plan", name: "5 MGD Pilot Construction Complete", date: "2027-06-30", status: "pending", deliverables: "Pilot facility built and commissioned at 91st Avenue WWTP", pi: "PI 27.2" },
  { projSlug: "phoenix-water-reuse-master-plan", name: "Pilot Operations & Master Plan Adoption", date: "2027-12-31", status: "pending", deliverables: "12-month pilot data, City Council master plan adoption", pi: "PI 27.4" },

  // ABCWA
  { projSlug: "abcwa-resilience-program", name: "Resilience Assessment — 6 of 11 WRFs", date: "2026-09-30", status: "in-progress", deliverables: "Climate, seismic, cyber assessments for 6 facilities", pi: "PI 26.3" },
  { projSlug: "abcwa-resilience-program", name: "Santa Fe Interconnect FEED Complete", date: "2027-03-31", status: "pending", deliverables: "Routing, hydraulics, easements identified", pi: "PI 27.1" },
  { projSlug: "abcwa-resilience-program", name: "Phase 1 Capital Improvements Complete", date: "2027-12-31", status: "pending", deliverables: "Top-priority hardening at 4 WRFs", pi: "PI 27.4" },
  { projSlug: "abcwa-resilience-program", name: "Program Substantial Completion", date: "2028-12-31", status: "pending", deliverables: "All 11 WRFs hardened; interconnect operational", pi: "PI 28.4" },

  // Houston Ship Channel
  { projSlug: "houston-ship-channel-drainage", name: "Hydrologic Modeling Complete", date: "2026-06-30", status: "in-progress", deliverables: "100-year + surge model, sensitivity analyses", pi: "PI 26.2" },
  { projSlug: "houston-ship-channel-drainage", name: "USACE Section 408 Permit Issued", date: "2027-06-30", status: "pending", deliverables: "Section 408 permit, TCEQ approvals", pi: "PI 27.2" },
  { projSlug: "houston-ship-channel-drainage", name: "Pump Station 1 Operational", date: "2028-06-30", status: "pending", deliverables: "First pump station commissioned, tide gates installed", pi: "PI 28.2" },
  { projSlug: "houston-ship-channel-drainage", name: "Project Substantial Completion", date: "2029-03-31", status: "pending", deliverables: "All 4 pump stations + culvert system operational", pi: "PI 29.1" },

  // Tinker AFB
  { projSlug: "tinker-afb-energy-resilience", name: "AFCEC Project Authorization Letter", date: "2026-06-30", status: "in-progress", deliverables: "Written PA letter, ESPC vehicle assigned", pi: "PI 26.2" },
  { projSlug: "tinker-afb-energy-resilience", name: "RMF Authorization to Operate (ATO)", date: "2027-03-31", status: "pending", deliverables: "Cybersecurity ATO from Air Force authorizing official", pi: "PI 27.1" },
  { projSlug: "tinker-afb-energy-resilience", name: "Solar + BESS Mechanical Completion", date: "2028-01-31", status: "pending", deliverables: "22 MW solar + 40 MWh BESS commissioned", pi: "PI 28.1" },
  { projSlug: "tinker-afb-energy-resilience", name: "Microgrid Islanding Test & Acceptance", date: "2028-06-30", status: "pending", deliverables: "Successful 60-sec islanding demonstration; mission acceptance", pi: "PI 28.2" },

  // Indianapolis Pharma
  { projSlug: "indianapolis-pharma-cleanroom", name: "GMP Design Complete & Client Approval", date: "2026-06-30", status: "in-progress", deliverables: "100% GMP design package, client QA approval", pi: "PI 26.2" },
  { projSlug: "indianapolis-pharma-cleanroom", name: "ISO 5 Mock-Up FAT", date: "2026-12-31", status: "pending", deliverables: "Mock-up cleanroom FAT, particulate testing baseline", pi: "PI 26.4" },
  { projSlug: "indianapolis-pharma-cleanroom", name: "Substantial Completion", date: "2027-12-31", status: "pending", deliverables: "All cleanroom suites turned over; GMP utilities live", pi: "PI 27.4" },
  { projSlug: "indianapolis-pharma-cleanroom", name: "Validation Complete & First Commercial Batch", date: "2028-03-31", status: "pending", deliverables: "Validation Master Plan executed; first batch", pi: "PI 28.1" },

  // ERCOT BESS
  { projSlug: "ercot-grid-resilience-bess", name: "Site 1 ERCOT IA Executed", date: "2026-06-30", status: "in-progress", deliverables: "Interconnection agreement Comanche site", pi: "PI 26.2" },
  { projSlug: "ercot-grid-resilience-bess", name: "Long-Lead PCS & Battery Cells Delivered", date: "2026-12-31", status: "pending", deliverables: "PCS units staged at all 3 sites; cell delivery underway", pi: "PI 26.4" },
  { projSlug: "ercot-grid-resilience-bess", name: "Site 1 COD (Commercial Operation Date)", date: "2027-06-30", status: "pending", deliverables: "First 200 MW / 800 MWh online; ancillary services revenue", pi: "PI 27.2" },
  { projSlug: "ercot-grid-resilience-bess", name: "All 3 Sites COD", date: "2027-12-31", status: "pending", deliverables: "600 MW / 2.4 GWh online; full O&M handover", pi: "PI 27.4" },
];

// ── Cross-project dependencies ──
const DEPS: Array<{ srcSlug: string; targetSlug: string; name: string; type: string; status: string; description: string; impact: string }> = [
  { srcSlug: "atl-hartsfield-concourse-f-design-build", targetSlug: "indianapolis-pharma-cleanroom", name: "Mechanical commissioning crew shared", type: "resource", status: "yellow", description: "Both projects compete for the same MEP commissioning team in Q3 2027", impact: "$ 18M LD exposure if not pre-staged" },
  { srcSlug: "ercot-grid-resilience-bess", targetSlug: "permian-basin-gas-processing-expansion", name: "ERCOT capacity & transmission planning input", type: "data", status: "green", description: "Permian gas processing electric load forecast feeds ERCOT siting analysis for BESS", impact: "Optimizes BESS site selection" },
  { srcSlug: "houston-ship-channel-drainage", targetSlug: "gulf-coast-hydrogen-production", name: "Gulf Coast surge protection for hydrogen facility site", type: "infrastructure", status: "yellow", description: "Hydrogen facility site benefits from upstream drainage program", impact: "Hydrogen site insurability tied to drainage delivery" },
  { srcSlug: "i70-smart-corridor-modernization", targetSlug: "denver-union-station-transit-hub", name: "Mountain West fiber backbone integration", type: "infrastructure", status: "green", description: "Both projects extend the same fiber backbone for traffic management and transit signaling", impact: "Cost share opportunity $ 4M" },
  { srcSlug: "tinker-afb-energy-resilience", targetSlug: "ercot-grid-resilience-bess", name: "Domestic battery cell sourcing pool", type: "supply-chain", status: "yellow", description: "Both projects compete for limited domestic battery cell production capacity", impact: "Schedule slip 4-6 weeks if not coordinated" },
  { srcSlug: "phoenix-water-reuse-master-plan", targetSlug: "abcwa-resilience-program", name: "Southwest reuse rulemaking shared learnings", type: "regulatory", status: "green", description: "Phoenix ADEQ rulemaking lessons inform ABCWA NMED engagement", impact: "Cycle time reduction 8 weeks" },
  { srcSlug: "atl-hartsfield-concourse-f-design-build", targetSlug: "tinker-afb-energy-resilience", name: "BHS commissioning crew handoff", type: "resource", status: "green", description: "ATL BHS team can transition to Tinker microgrid commissioning sequentially", impact: "Resource leveling savings $ 2.4M" },
  { srcSlug: "cushing-pipeline-storage-reconfig", targetSlug: "permian-basin-gas-processing-expansion", name: "Hydrocarbon routing logic alignment", type: "operational", status: "green", description: "Cushing dual-service routing must align with Permian NGL pipeline tie-in", impact: "Operational flexibility unlock" },
  { srcSlug: "denver-union-station-transit-hub", targetSlug: "atl-hartsfield-concourse-f-design-build", name: "Multimodal hub design library reuse", type: "knowledge", status: "green", description: "Denver multimodal design assets reused for ATL ground transportation interface", impact: "Engineering reuse $ 1.2M" },
  { srcSlug: "gulf-coast-hydrogen-production", targetSlug: "permian-basin-gas-processing-expansion", name: "Carbon capture knowledge transfer", type: "knowledge", status: "green", description: "Hydrogen carbon capture lessons inform potential CCS retrofit at Permian gas plant", impact: "Future CCS retrofit option preserved" },
];

// ── Risks per new project (2-3 each) ──
const RISKS: Array<{ projSlug: string; name: string; probability: string; impact: string; status: string; mitigation: string; owner: string }> = [
  { projSlug: "permian-basin-gas-processing-expansion", name: "Cryogenic equipment lead time slippage (6-week current)", probability: "high", impact: "high", status: "open", mitigation: "Expedite fees with vendor; weekly delivery tracking; 2-week schedule buffer added", owner: "Permian Operations Director" },
  { projSlug: "permian-basin-gas-processing-expansion", name: "EPA Title V air permit timeline risk", probability: "medium", impact: "high", status: "open", mitigation: "Pre-application meetings completed; air dispersion modeling submitted ahead of schedule", owner: "Environmental Lead" },
  { projSlug: "permian-basin-gas-processing-expansion", name: "Craft labor availability in Delaware Basin", probability: "medium", impact: "medium", status: "open", mitigation: "PLA negotiated with NABTU; man-camp lease secured; recruitment campaign active", owner: "Construction Manager" },

  { projSlug: "cushing-pipeline-storage-reconfig", name: "Vapor recovery scope creep", probability: "high", impact: "medium", status: "open", mitigation: "Functional spec freeze May 15; CCB reviews; AFE discipline", owner: "Cushing Site Manager" },
  { projSlug: "cushing-pipeline-storage-reconfig", name: "Tank inspection finds requiring extended scope", probability: "medium", impact: "high", status: "open", mitigation: "API 653 contingency budget; pre-negotiated scope addition pricing", owner: "Mechanical Integrity Lead" },

  { projSlug: "gulf-coast-hydrogen-production", name: "Class VI sequestration partner negotiations stall", probability: "high", impact: "critical", status: "open", mitigation: "Dual-partner channel opened; board briefing scheduled", owner: "Hydrogen Practice Lead" },
  { projSlug: "gulf-coast-hydrogen-production", name: "45Q tax credit eligibility verification risk", probability: "medium", impact: "high", status: "open", mitigation: "Engage tax counsel; commission third-party verification protocol", owner: "Project Controls Lead" },
  { projSlug: "gulf-coast-hydrogen-production", name: "Topsoe ATR reformer delivery slot at risk", probability: "medium", impact: "high", status: "open", mitigation: "Reservation deposit paid; alternative reformer vendors qualified", owner: "Procurement Lead" },

  { projSlug: "i70-smart-corridor-modernization", name: "FCC 5.9 GHz spectrum reallocation impacts RSU specs", probability: "high", impact: "medium", status: "open", mitigation: "Dual-band procurement specification; FCC consultant engaged", owner: "ITS Practice Lead" },
  { projSlug: "i70-smart-corridor-modernization", name: "KDOT/MoDOT approval cycle exceeds plan", probability: "medium", impact: "medium", status: "open", mitigation: "Bi-weekly stakeholder meetings; pre-submittal workshops", owner: "KDOT Transportation Director" },

  { projSlug: "denver-union-station-transit-hub", name: "Joint utility coordination with 16th Street Mall reconstruction", probability: "high", impact: "medium", status: "open", mitigation: "Integrated traffic plan; weekly Mall reconstruction sync", owner: "RTD Capital Programs Director" },
  { projSlug: "denver-union-station-transit-hub", name: "RTD A-Line service interruption tolerance", probability: "medium", impact: "high", status: "open", mitigation: "Phased construction; nighttime work windows; service plan coordinated", owner: "Transit Practice Lead" },

  { projSlug: "atl-hartsfield-concourse-f-design-build", name: "BHS commissioning crew shared with KCI Phase 2", probability: "high", impact: "high", status: "open", mitigation: "Pre-stage second commissioning crew; sequenced commissioning windows", owner: "Aviation Practice President" },
  { projSlug: "atl-hartsfield-concourse-f-design-build", name: "Operational continuity through 24/7 airport ops", probability: "medium", impact: "critical", status: "open", mitigation: "FAA Part 139 phasing accepted; nighttime work plan; mock airline cutover", owner: "ATL Aviation Director" },

  { projSlug: "phoenix-water-reuse-master-plan", name: "ADEQ rulemaking timing creates pilot acceptance risk", probability: "medium", impact: "high", status: "open", mitigation: "File rulemaking comments by June; engage ADEQ technical advisory committee", owner: "Phoenix Water Services Director" },
  { projSlug: "phoenix-water-reuse-master-plan", name: "Public outreach sentiment shift on potable reuse", probability: "low", impact: "medium", status: "open", mitigation: "Integrated communications plan; town halls; partnerships with public health institutions", owner: "Communications Lead" },

  { projSlug: "abcwa-resilience-program", name: "Wildfire watershed risk to Santa Fe interconnect", probability: "high", impact: "high", status: "open", mitigation: "Watershed turbidity monitoring scope added; coordination with USFS on fuel mitigation", owner: "ABCWA Executive Director" },
  { projSlug: "abcwa-resilience-program", name: "Drought-related raw water availability", probability: "high", impact: "medium", status: "open", mitigation: "60-day raw water buffer requirement added; conjunctive groundwater use planned", owner: "Resilience Practice Lead" },

  { projSlug: "houston-ship-channel-drainage", name: "USACE Section 408 permit timeline (18-24 months historical)", probability: "high", impact: "critical", status: "open", mitigation: "USACE early-coord process; specialist added to team; parallel TCEQ filings", owner: "USACE Galveston District Liaison" },
  { projSlug: "houston-ship-channel-drainage", name: "Tide gate vendor lead time", probability: "medium", impact: "high", status: "open", mitigation: "Down-select underway; reservation deposits planned for Q3 2026", owner: "Procurement Lead" },

  { projSlug: "tinker-afb-energy-resilience", name: "DPA Title III battery cell sourcing compliance", probability: "medium", impact: "high", status: "open", mitigation: "Domestic-cell-only specification; KORE Power and ABF dual qualified", owner: "Federal Microgrid SME" },
  { projSlug: "tinker-afb-energy-resilience", name: "RMF cybersecurity authorization timeline (14-month avg)", probability: "high", impact: "high", status: "open", mitigation: "Begin RMF documentation immediately; reuse Fort Bliss reference architecture", owner: "Cybersecurity Lead" },

  { projSlug: "indianapolis-pharma-cleanroom", name: "Mechanical commissioning crew conflict with Hyperscale DC", probability: "high", impact: "high", status: "open", mitigation: "Pre-stage validation engineers; sequence commissioning by 4 weeks", owner: "Pharma Practice Lead" },
  { projSlug: "indianapolis-pharma-cleanroom", name: "FDA validation first-pass success risk", probability: "medium", impact: "critical", status: "open", mitigation: "Validation Master Plan accepted by client QA; mock pre-approval inspection scheduled", owner: "GMP Validation SME" },

  { projSlug: "ercot-grid-resilience-bess", name: "ERCOT interconnection queue reform timing", probability: "medium", impact: "high", status: "open", mitigation: "Site 3 advanced via cluster study participation; queue position monitoring weekly", owner: "BESS Practice Lead" },
  { projSlug: "ercot-grid-resilience-bess", name: "Battery cell delivery (16-month lead time)", probability: "medium", impact: "high", status: "open", mitigation: "Dual-cell vendor strategy; partial reservations placed Q1 2026", owner: "Procurement Lead" },
];

// ── Capabilities (SAFe portfolio level) ──
const CAPABILITIES = [
  { id: "bm-cap-1", vsKey: "power", name: "HVDC Self-Perform Capability", description: "Internal capability to self-perform converter station civils, structural, AC switchyard, and protective relaying for HVDC programs", type: "business", status: "active", owner: "President, T&D", points: 220, done: 88, wsjf: 32, pi: "PI 26.4", criteria: "Successful HVDC EPC delivery on SunZia; module library captured; 12 lead engineers retained" },
  { id: "bm-cap-2", vsKey: "power", name: "Substation Digital Twin Platform", description: "SaaS platform for substation as-built BIM, SCADA telemetry ingestion, and predictive asset health scoring", type: "enabler", status: "active", owner: "President, T&D", points: 180, done: 65, wsjf: 28, pi: "PI 27.1", criteria: "3 anchor utility clients live; SOC 2 Type I; CIP-005 compliant" },
  { id: "bm-cap-3", vsKey: "power", name: "Grid-Scale BESS EPC Repeatable Module", description: "Standardized 100 MW / 400 MWh BESS module reusable across ERCOT, MISO, CAISO programs", type: "enabler", status: "active", owner: "BESS Practice Lead", points: 140, done: 90, wsjf: 24, pi: "PI 26.4", criteria: "First module deployed in ERCOT; 22% engineering reuse achieved" },
  { id: "bm-cap-4", vsKey: "transp", name: "Aviation Design-Build Delivery Model", description: "Repeatable design-build delivery playbook for major airport modernization (KCI, ATL, Sky Harbor)", type: "business", status: "active", owner: "Aviation Practice President", points: 200, done: 75, wsjf: 30, pi: "PI 27.2", criteria: "KCI Phase 1 delivered; Phase 2 GMP locked; 4 follow-on pursuits active" },
  { id: "bm-cap-5", vsKey: "transp", name: "GIS + Drone Right-of-Way Optimization", description: "LiDAR-equipped drone fleet, parcel data, AI-driven route optimization for ROW acquisition", type: "enabler", status: "active", owner: "President, Transportation Group", points: 90, done: 78, wsjf: 22, pi: "PI 26.4", criteria: "Adoption across T&D, Pipeline, Rail; 35% acquisition cycle reduction" },
  { id: "bm-cap-6", vsKey: "water", name: "Potable Reuse Treatment Module Library", description: "Modular MBR-RO-UV treatment train designs reusable across municipal reuse programs", type: "enabler", status: "active", owner: "President, Water Group", points: 140, done: 55, wsjf: 26, pi: "PI 27.1", criteria: "Tulsa reference asset; 4 follow-on pursuits leveraging the library" },
  { id: "bm-cap-7", vsKey: "water", name: "Climate Resilience Master Planning Practice", description: "Integrated climate, seismic, wildfire, drought resilience planning for water utilities", type: "business", status: "active", owner: "Resilience Practice Lead", points: 110, done: 45, wsjf: 24, pi: "PI 27.2", criteria: "ABCWA program executed; 3 utility resilience plans delivered" },
  { id: "bm-cap-8", vsKey: "oilgas", name: "Cryogenic Gas Processing FEED-to-EPC", description: "End-to-end FEED-to-EPC capability for 100-300 MMscfd cryogenic gas processing plants", type: "business", status: "active", owner: "President, Oil, Gas & Chemicals", points: 160, done: 60, wsjf: 28, pi: "PI 27.1", criteria: "Permian plant delivered on schedule; 2 follow-on pursuits in pipeline" },
  { id: "bm-cap-9", vsKey: "oilgas", name: "Carbon Capture Integration", description: "Carbon capture integration into hydrogen production, gas processing, and industrial facilities", type: "enabler", status: "active", owner: "Carbon Capture SME", points: 120, done: 35, wsjf: 30, pi: "PI 27.3", criteria: "Gulf Coast hydrogen FID; 45Q tax credit verification protocol established" },
  { id: "bm-cap-10", vsKey: "govmil", name: "Federal Microgrid Repeatable Solution", description: "Standardized microgrid + BESS + solar EPC for DoD installations under ESPC vehicles", type: "business", status: "active", owner: "President, Federal Solutions", points: 130, done: 40, wsjf: 22, pi: "PI 27.2", criteria: "Tinker AFB delivered; cell-sourcing playbook proven; 3 base pursuits active" },
  { id: "bm-cap-11", vsKey: "govmil", name: "RMF Cybersecurity Practice", description: "Risk Management Framework (RMF) cybersecurity authorization-to-operate practice for federal clients", type: "enabler", status: "active", owner: "Cybersecurity Lead", points: 100, done: 70, wsjf: 26, pi: "PI 26.4", criteria: "Fort Bliss reference architecture proven; 2 active ATO programs" },
  { id: "bm-cap-12", vsKey: "mfg", name: "Hyperscale Data Center MEP Self-Perform", description: "Self-perform capability for substation, critical power, and liquid cooling at 480 MW+ campuses", type: "business", status: "active", owner: "President, Global Facilities Group", points: 240, done: 80, wsjf: 34, pi: "PI 27.3", criteria: "Hyperscale Phase 1 delivery on track; MSA executed for 6 follow-on campuses" },
  { id: "bm-cap-13", vsKey: "mfg", name: "Pharmaceutical GMP Cleanroom Practice", description: "ISO 5/7 cleanroom design-build with FDA validation support for biologics manufacturing", type: "business", status: "active", owner: "Pharma Practice Lead", points: 110, done: 50, wsjf: 24, pi: "PI 27.2", criteria: "Indianapolis facility delivered; first commercial batch achieved" },
  { id: "bm-cap-14", vsKey: "power", name: "AI-Driven Project Delivery Platform (1898 & Co.)", description: "AI/IoT platform integrating BIM, scheduling, cost, and field data across mega-projects", type: "enabler", status: "active", owner: "1898 & Co. Lead", points: 160, done: 60, wsjf: 30, pi: "PI 27.1", criteria: "Deployed across 5 mega-programs; 8% productivity uplift demonstrated" },
];

// ── Challenges (OCM/transformation) ──
const CHALLENGES = [
  { id: "bm-ch-1", number: 1, title: "Sustaining Self-Perform Craft Capacity Through Mega-Project Pipeline", problem: "Burns & McDonnell has $ 14B+ of mega-projects in execution simultaneously (SunZia HVDC, Hyperscale DC campus, KCI Phase 2, ATL Concourse F) creating unprecedented self-perform craft demand peaks in 2027", solution: "Strategic workforce planning, accelerated apprenticeship partnerships with NM/AZ/MO/GA community colleges, sequenced commissioning crew handoffs, and PLA-driven labor stabilization", mechanism: "Workforce planning + apprenticeship pipeline + crew leveling", metrics: "Craft headcount filled to 95% of need; <5% project schedule slip from labor", vroMetrics: '{"velocity":"+18%","predictability":"+12pp"}', coreFields: '["Craft headcount","Schedule slip from labor","Apprentice graduation rate"]', icon: "Users", themes: '["Workforce","Self-Perform","Mega-Projects"]', related: '["bm-prj-sunzia","bm-prj-atl-concourse-f","bm-prj-ercot-bess"]', alignment: "OKR: Maintain self-perform craft capacity through 2028 mega-project execution peak" },
  { id: "bm-ch-2", number: 2, title: "Capturing the AI Infrastructure Wave", problem: "Hyperscale data center buildout for AI training is the defining infrastructure cycle of the decade — Burns & McDonnell needs to convert Phase 1 anchor success into a 6-campus MSA", solution: "Flawless Phase 1 delivery, dedicated executive sponsorship, standardized substation/MEP module library, and proactive cooling capability investment", mechanism: "Reference asset + standardized modules + MSA structure", metrics: "Phase 1 on-time/on-budget; 6-campus MSA executed; $ 412M follow-on revenue", vroMetrics: '{"velocity":"+22%","predictability":"+15pp"}', coreFields: '["MSA execution","Phase 1 EAC","Cooling self-perform capability"]', icon: "Cpu", themes: '["AI","Mission Critical","MSA"]', related: '["bm-prj-hyperscale-dc","bm-prj-substation-twin"]', alignment: "OKR: Lock in long-term hyperscale infrastructure relationships" },
  { id: "bm-ch-3", number: 3, title: "Building Recurring Software Revenue Streams", problem: "Burns & McDonnell is a services-led firm but technology platforms (Substation Digital Twin, GIS ROW, AI Project Delivery) offer software-margin recurring revenue that diversifies the business model", solution: "Investment in platform-grade engineering, dedicated customer success function, anchor utility client commitments, and bundled-with-services go-to-market", mechanism: "Platform engineering + anchor clients + services bundling", metrics: "$ 18M ARR by 2027; 90% gross retention; SOC 2 Type II achieved", vroMetrics: '{"velocity":"+25%","predictability":"+10pp"}', coreFields: '["ARR","NRR","Anchor client count"]', icon: "Code", themes: '["Software","Recurring Revenue","Diversification"]', related: '["bm-prj-substation-twin","bm-prj-gis-row","bm-prj-ai-iot"]', alignment: "OKR: Build $ 50M ARR software revenue stream by 2030" },
  { id: "bm-ch-4", number: 4, title: "Integrating Climate Resilience Across All Practices", problem: "Climate risks (drought, wildfire, surge, heat) cut across water, transmission, transportation, and federal — clients increasingly require integrated resilience planning rather than single-discipline solutions", solution: "Cross-practice resilience planning capability, climate scenario modeling, and integrated EPC delivery", mechanism: "Resilience practice + climate modeling + integrated delivery", metrics: "Resilience scope on 70% of new water/transmission proposals; $ 280M resilience-tagged revenue by 2027", vroMetrics: '{"velocity":"+15%","predictability":"+8pp"}', coreFields: '["Resilience scope attach rate","Climate-tagged revenue","Cross-practice teams formed"]', icon: "Leaf", themes: '["Climate","Resilience","Integration"]', related: '["bm-prj-abcwa","bm-prj-houston-drainage","bm-prj-phoenix-reuse"]', alignment: "OKR: Position Burns & McDonnell as the trusted climate resilience integrator" },
  { id: "bm-ch-5", number: 5, title: "Domestic Battery & Critical Mineral Sourcing for Federal & Utility Programs", problem: "DPA Title III, FY24 NDAA Section 154, and IRA domestic content requirements create supply chain risk for any program touching battery storage — Cherry Point Microgrid was rejected over this exact risk", solution: "Domestic-cell-only specifications, dual-source qualification of US manufacturers (KORE Power, ABF), and active engagement with policy on cell sourcing waivers", mechanism: "Procurement standards + qualified vendor list + policy engagement", metrics: "Zero project rejections from cell sourcing risk; 100% domestic cell qualification on federal programs", vroMetrics: '{"velocity":"+10%","predictability":"+12pp"}', coreFields: '["Domestic cell qualification","Federal program approvals","Sourcing exception count"]', icon: "Battery", themes: '["Federal","Supply Chain","Compliance"]', related: '["bm-prj-tinker-afb","bm-prj-ercot-bess"]', alignment: "OKR: Eliminate battery sourcing as a deal-breaker risk" },
  { id: "bm-ch-6", number: 6, title: "Scaling Permitting Throughput Across Federal Agencies", problem: "USACE Section 408 (18-24 months), FAA Part 139, EPA Title V, BLM ROW, and PHMSA approvals are the single largest schedule risks across the portfolio — historical timelines block project starts and inflate carrying costs", solution: "Specialized federal permitting practice, agency liaison roles, early-coordination protocols, and parallel state-level filings", mechanism: "Federal permitting practice + agency liaisons + parallel paths", metrics: "Permitting cycle time reduced 25%; <2 projects per year delayed by federal permits", vroMetrics: '{"velocity":"+18%","predictability":"+15pp"}', coreFields: '["Permitting cycle time","Federal permit slip count","Liaison engagement frequency"]', icon: "FileCheck", themes: '["Permitting","Federal","Schedule"]', related: '["bm-prj-houston-drainage","bm-prj-permian-basin","bm-prj-sunzia"]', alignment: "OKR: Make federal permitting a Burns & McDonnell competitive advantage" },
];

// ── Policies (US engineering compliance) ──
const POLICIES = [
  { id: "bm-pol-1", name: "OSHA 29 CFR 1926 — Construction Safety Standards", provider: "OSHA - Occupational Safety and Health Administration", documentId: "OSHA-1926", source: "Federal construction safety standards covering fall protection, scaffolding, electrical, excavation, and PPE requirements applicable to all Burns & McDonnell self-perform construction operations.", code: "construction_safety:\n  fall_protection_height_ft: 6\n  scaffolding_inspection: daily\n  ppe_required: [hardhat, safety_glasses, hi_vis_vest, steel_toe_boots]\n  trir_target: 0.7\n  audits: quarterly", format: "yaml" },
  { id: "bm-pol-2", name: "NERC CIP-005-7 — Electronic Security Perimeters", provider: "NERC - North American Electric Reliability Corporation", documentId: "NERC-CIP-005-7", source: "Standard requiring electronic security perimeters around BES Cyber Systems with controlled electronic access points for all transmission and substation engagements.", code: "cyber_security:\n  electronic_security_perimeter: required\n  esp_documentation: annual\n  access_logging: continuous\n  intrusion_detection: required", format: "yaml" },
  { id: "bm-pol-3", name: "NERC CIP-014-3 — Physical Security of Critical Substations", provider: "NERC - North American Electric Reliability Corporation", documentId: "NERC-CIP-014-3", source: "Standard requiring physical security plans for substations critical to BES reliability, applied across all Burns & McDonnell substation engineering and construction work.", code: "physical_security:\n  vulnerability_assessment: triennial\n  security_plan: documented\n  threat_evaluation: continuous\n  third_party_review: required", format: "yaml" },
  { id: "bm-pol-4", name: "FAA Part 139 — Airport Operating Certificates", provider: "FAA - Federal Aviation Administration", documentId: "14-CFR-139", source: "Federal regulation governing certification and operations of land airports, including construction phasing requirements during active aviation operations.", code: "airport_construction:\n  part_139_compliance: required\n  phasing_plan: faa_approved\n  notam_coordination: continuous\n  airfield_safety_self_inspection: daily", format: "yaml" },
  { id: "bm-pol-5", name: "PHMSA 49 CFR 192 — Pipeline Safety (Gas)", provider: "PHMSA - Pipeline & Hazardous Materials Safety Administration", documentId: "49-CFR-192", source: "Federal pipeline safety regulations governing gas pipeline design, construction, integrity management, and operations applied across midstream engagements.", code: "pipeline_integrity:\n  integrity_management_program: required\n  ili_inspection_interval_years: 5\n  hca_assessment: continuous\n  api_1163_qualification: required", format: "yaml" },
  { id: "bm-pol-6", name: "EPA Title V Air Operating Permits", provider: "EPA - Environmental Protection Agency", documentId: "40-CFR-70", source: "Federal program requiring operating permits for major sources of air pollution, applied across gas processing, hydrogen production, and industrial facility engagements.", code: "air_permits:\n  title_v_required: major_source\n  monitoring: continuous\n  emissions_inventory: annual\n  cam_plan: required", format: "yaml" },
  { id: "bm-pol-7", name: "USACE Section 408 — Alterations to USACE Projects", provider: "USACE - US Army Corps of Engineers", documentId: "33-USC-408", source: "Federal authority governing alterations to civil works projects (levees, channels, dams) applied to flood control, drainage, and waterfront resilience projects.", code: "usace_408:\n  early_coordination: required\n  alteration_request_package: complete\n  technical_review_typical_months: 18\n  parallel_state_filings: encouraged", format: "yaml" },
  { id: "bm-pol-8", name: "DoD UFC 3-540-01 — Engine Driven Generator Systems", provider: "DoD - Department of Defense", documentId: "UFC-3-540-01", source: "Unified Facilities Criteria for engine-driven generator systems on DoD installations including microgrid integration, fuel storage, and mission assurance requirements.", code: "dod_microgrid:\n  ufc_3_540_01: required\n  mission_assurance_islanding_sec: 60\n  fuel_storage_days: 14\n  cybersecurity_rmf: required", format: "yaml" },
  { id: "bm-pol-9", name: "FDA 21 CFR Part 211 — cGMP for Pharmaceutical Manufacturing", provider: "FDA - Food and Drug Administration", documentId: "21-CFR-211", source: "Current Good Manufacturing Practice regulations for finished pharmaceutical products including cleanroom classification, validation, and QC requirements.", code: "pharma_gmp:\n  cleanroom_iso_class: [5, 7, 8]\n  validation_master_plan: required\n  environmental_monitoring: continuous\n  audit_trail: 21_cfr_part_11", format: "yaml" },
  { id: "bm-pol-10", name: "EPA Lead and Copper Rule Revisions (LCRR)", provider: "EPA - Environmental Protection Agency", documentId: "EPA-LCRR-2021", source: "Federal drinking water rule requiring lead service line inventories, replacement plans, and corrosion control treatment, applied across municipal water engagements.", code: "drinking_water:\n  lcrr_compliance: required\n  lead_service_line_inventory: complete_by_2024\n  trigger_level_ppb: 10\n  action_level_ppb: 15", format: "yaml" },
];

// ── Enterprise KPIs ──
const KPIS = [
  { id: "bm-kpi-1", name: "Total Revenue", desc: "Total Burns & McDonnell consolidated revenue (services + self-perform construction)", category: "financial", current: "6800", target: "8200", baseline: "5900", unit: "$M", trend: "up", weight: "5", source: "Internal financials", freq: "annual" },
  { id: "bm-kpi-2", name: "Self-Perform Revenue %", desc: "Share of total revenue from self-perform construction services", category: "financial", current: "42", target: "48", baseline: "38", unit: "%", trend: "up", weight: "4", source: "Internal financials", freq: "quarterly" },
  { id: "bm-kpi-3", name: "Mega-Project Win Rate", desc: "Win rate on pursued projects > $ 250M total installed cost", category: "growth", current: "38", target: "45", baseline: "32", unit: "%", trend: "up", weight: "4", source: "BD pipeline", freq: "quarterly" },
  { id: "bm-kpi-4", name: "Recordable Injury Rate (TRIR)", desc: "OSHA Total Recordable Incident Rate per 200,000 hours worked", category: "safety", current: "0.62", target: "0.45", baseline: "0.84", unit: "per 200k hrs", trend: "down", weight: "5", source: "Safety dashboard", freq: "monthly" },
  { id: "bm-kpi-5", name: "Mega-Project Schedule Adherence", desc: "% of mega-projects within 5% of baseline schedule at quarterly checkpoint", category: "delivery", current: "78", target: "88", baseline: "70", unit: "%", trend: "up", weight: "5", source: "Project controls", freq: "quarterly" },
  { id: "bm-kpi-6", name: "Mega-Project Budget Adherence (CPI)", desc: "Cost Performance Index across active mega-projects", category: "delivery", current: "0.96", target: "1.00", baseline: "0.92", unit: "CPI", trend: "up", weight: "5", source: "Project controls", freq: "monthly" },
  { id: "bm-kpi-7", name: "100% Employee Ownership Engagement Index", desc: "Annual employee engagement survey index — Burns & McDonnell is 100% employee-owned", category: "people", current: "82", target: "88", baseline: "78", unit: "Index", trend: "up", weight: "4", source: "HR survey", freq: "annual" },
  { id: "bm-kpi-8", name: "Craft Apprenticeship Pipeline Fill %", desc: "% of forecasted craft headcount supplied via apprenticeship and journeyman pipelines", category: "people", current: "76", target: "92", baseline: "68", unit: "%", trend: "up", weight: "4", source: "Workforce planning", freq: "quarterly" },
  { id: "bm-kpi-9", name: "Software/Recurring Revenue (ARR)", desc: "Annual Recurring Revenue from software platforms (Substation Digital Twin, GIS ROW, AI Project Delivery)", category: "growth", current: "8.4", target: "18", baseline: "2.1", unit: "$M", trend: "up", weight: "3", source: "Platform billing", freq: "monthly" },
  { id: "bm-kpi-10", name: "Federal Permitting Cycle Time", desc: "Average federal permitting cycle time for mega-projects (USACE 408, FAA 139, EPA Title V)", category: "delivery", current: "16.4", target: "12.0", baseline: "18.8", unit: "months", trend: "down", weight: "3", source: "Project controls", freq: "quarterly" },
  { id: "bm-kpi-11", name: "Cybersecurity ATO Achievement Rate", desc: "First-pass success rate on Risk Management Framework (RMF) authorization-to-operate for federal programs", category: "compliance", current: "72", target: "92", baseline: "60", unit: "%", trend: "up", weight: "3", source: "Federal programs", freq: "quarterly" },
  { id: "bm-kpi-12", name: "Resilience Scope Attach Rate", desc: "% of new water and transmission proposals that include integrated climate resilience scope", category: "growth", current: "48", target: "70", baseline: "32", unit: "%", trend: "up", weight: "3", source: "Proposals desk", freq: "quarterly" },
  { id: "bm-kpi-13", name: "MSA Pull-Through Multiplier", desc: "Average follow-on revenue multiplier from MSA engagements (vs. one-off projects)", category: "growth", current: "3.4", target: "4.5", baseline: "2.8", unit: "x", trend: "up", weight: "4", source: "Account analytics", freq: "annual" },
  { id: "bm-kpi-14", name: "Net Promoter Score (Owner Clients)", desc: "NPS from owner-clients on completed mega-projects", category: "client", current: "62", target: "75", baseline: "55", unit: "NPS", trend: "up", weight: "4", source: "Client survey", freq: "semi-annual" },
];

// ── Executive Insights ──
const INSIGHTS = [
  { headline: "Burns & McDonnell mega-project pipeline reaches all-time high — execution discipline is the single biggest lever", health: "yellow", summary: "$ 14B+ of mega-projects in active execution simultaneously. Self-perform craft capacity, BHS commissioning crews, and federal permitting throughput are the three constraints that will define whether 2027-2028 delivers record results or slip-driven losses.", risks: '["Self-perform craft demand peaks Q3 2027","Battery cell sourcing on federal programs","USACE Section 408 timelines (Houston Ship Channel)","Class VI sequestration partner risk (Gulf Coast hydrogen)"]', opportunities: '["Hyperscale 6-campus MSA execution ($ 412M)","HVDC follow-on pipeline ($ 14B identified)","Substation Digital Twin SaaS ARR ramp","Aviation reference asset compounding (KCI → ATL → Phoenix)"]', recommendations: '["Pre-stage second BHS commissioning crew now","Stand up domestic battery cell qualified vendor list","Add USACE 408 specialist role to federal permitting practice","Dedicate executive sponsor to Hyperscale Phase 1"]', kpis: '[{"name":"Mega-Project Schedule Adherence","value":"78%","trend":"up"},{"name":"Mega-Project CPI","value":"0.96","trend":"up"},{"name":"TRIR","value":"0.62","trend":"down"},{"name":"Self-Perform Revenue %","value":"42%","trend":"up"}]' },
  { headline: "Software platforms emerging as a strategic recurring-revenue lever", health: "green", summary: "Three internal technology platforms (Substation Digital Twin, GIS + Drone ROW, AI Project Delivery via 1898 & Co.) are building toward $ 18M ARR by 2027. The 4x services pull-through on each platform deployment makes the ROI compelling beyond the software margin alone.", risks: '["3 unfilled ML/MLOps roles delaying Substation Digital Twin GA","SOC 2 Type II audit timeline","Internal adoption inertia on GIS ROW across 14 offices"]', opportunities: '["Bundle Substation Digital Twin into all new substation EPC proposals (78% attach modeled)","External licensing of GIS ROW platform to owner clients","AI Project Delivery as differentiator on next 5 mega-pursuits"]', recommendations: '["Engage specialized recruiter on ML hiring with $ 280K retainer","Open public REST API on Substation Digital Twin for ecosystem development","Tie all platform deployments to services pull-through revenue tracking"]', kpis: '[{"name":"Software ARR","value":"$ 8.4M","trend":"up"},{"name":"MSA Pull-Through Multiplier","value":"3.4x","trend":"up"}]' },
  { headline: "Two RED business cases (Cherry Point Microgrid, Pipeline AI) validate investment discipline", health: "yellow", summary: "Investment Committee rejected two material business cases for the right reasons: Cherry Point Microgrid (DPA Title III battery sourcing risk) and AI Pipeline Integrity Predictive Maintenance (PHMSA framework gap, insurer E&O unavailability). Both decisions preserve $ 192M of capital and re-direct ML talent to higher-confidence platforms.", risks: '["Reputational risk if Cherry Point pursuit reopens prematurely","Williams Cos. relationship management on AI integrity advisory pivot"]', opportunities: '["Re-pursue Cherry Point in FY28 once domestic cell capacity online","Reposition Pipeline AI as billable feature in existing integrity advisory ($ 1.4M near-term)","Re-deploy 8 ML engineers to Substation Digital Twin (4-month MVP pull-forward)"]', recommendations: '["Set 2027 PHMSA standards meeting as re-pursuit gate for Pipeline AI","Hold quarterly check-ins with NAVFAC Cherry Point energy manager to maintain relationship"]', kpis: '[{"name":"Capital Preserved","value":"$ 192M","trend":"up"},{"name":"ML Engineers Re-deployed","value":"8","trend":"up"}]' },
  { headline: "Climate resilience emerging as the cross-practice integration play", health: "green", summary: "Houston Ship Channel Drainage, ABCWA Resilience, and Phoenix Water Reuse demonstrate growing client demand for integrated resilience scope across water, transmission, and federal. Resilience attach rate on new proposals has grown from 32% to 48% in 12 months.", risks: '["USACE Section 408 timelines remain the largest schedule constraint","Wildfire watershed risk to Santa Fe interconnect","Drought variability on Southwest reuse pursuits"]', opportunities: '["Position firm as the trusted climate resilience integrator","Bundle resilience modeling into all water and transmission proposals","Cross-practice resilience COE to coordinate climate, seismic, wildfire scenario modeling"]', recommendations: '["Stand up Climate Resilience Center of Excellence in 2026","Hire 2 senior climate scientists to anchor the practice","Update all proposal templates with resilience attach by Q3 2026"]', kpis: '[{"name":"Resilience Scope Attach Rate","value":"48%","trend":"up"},{"name":"Climate-Tagged Revenue","value":"$ 168M","trend":"up"}]' },
];

// ── Climate Metrics ──
const CLIMATE = [
  { category: "Operational Emissions", name: "Scope 1 GHG Emissions (Direct)", value: 18400, unit: "tCO2e", desc: "Direct emissions from owned fleet and self-perform construction equipment", target: 11000, targetYear: 2030, baseYear: 2022, progress: 38, source: "GHG Inventory" },
  { category: "Operational Emissions", name: "Scope 2 GHG Emissions (Electricity)", value: 14200, unit: "tCO2e", desc: "Indirect emissions from purchased electricity at offices and self-perform sites", target: 5000, targetYear: 2030, baseYear: 2022, progress: 42, source: "GHG Inventory" },
  { category: "Operational Emissions", name: "Scope 3 GHG Emissions (Value Chain)", value: 612000, unit: "tCO2e", desc: "Indirect emissions across supply chain, business travel, and downstream construction", target: 430000, targetYear: 2030, baseYear: 2022, progress: 22, source: "Supply chain disclosure" },
  { category: "Energy", name: "Renewable Electricity %", value: 38, unit: "%", desc: "Share of electricity from renewable sources at all Burns & McDonnell offices", target: 100, targetYear: 2028, baseYear: 2022, progress: 38, source: "Office utility records" },
  { category: "Project Impact", name: "Avoided Emissions from Delivered Renewable Generation", value: 4_200_000, unit: "tCO2e/yr", desc: "Annual avoided emissions from Burns & McDonnell-delivered solar, wind, and storage projects", target: 8_500_000, targetYear: 2030, baseYear: 2022, progress: 49, source: "Delivered project portfolio" },
  { category: "Project Impact", name: "Carbon Captured via Delivered CCS Projects", value: 0, unit: "tCO2e/yr", desc: "Annual CO2 captured via Burns & McDonnell-delivered CCS projects (Gulf Coast hydrogen first online 2028)", target: 2_400_000, targetYear: 2032, baseYear: 2026, progress: 0, source: "Delivered project portfolio" },
  { category: "Water", name: "Water Reuse Capacity Delivered", value: 28, unit: "MGD", desc: "Cumulative potable and non-potable reuse capacity delivered (Tulsa, Phoenix pilot)", target: 180, targetYear: 2030, baseYear: 2024, progress: 16, source: "Project portfolio" },
  { category: "Water", name: "Office Water Withdrawal", value: 142_000, unit: "kgal", desc: "Total water withdrawal across all Burns & McDonnell offices", target: 95_000, targetYear: 2030, baseYear: 2022, progress: 28, source: "Office utility records" },
  { category: "Workforce", name: "Apprenticeship Pipeline Diversity", value: 28, unit: "%", desc: "Share of new apprenticeship enrollees from underrepresented groups", target: 45, targetYear: 2030, baseYear: 2023, progress: 36, source: "HR data" },
  { category: "Climate Resilience", name: "Resilience-Tagged Project Revenue", value: 168, unit: "$M/yr", desc: "Revenue from projects with explicit integrated climate resilience scope", target: 280, targetYear: 2027, baseYear: 2024, progress: 60, source: "Project tagging" },
  { category: "Climate Resilience", name: "Resilience Scope Attach Rate", value: 48, unit: "%", desc: "Share of new water and transmission proposals with integrated resilience scope", target: 70, targetYear: 2027, baseYear: 2024, progress: 69, source: "Proposals desk" },
  { category: "Materials", name: "Embodied Carbon Reduction (Mass-Timber Adoption)", value: 27, unit: "%", desc: "Embodied carbon reduction vs steel baseline in projects deploying mass-timber alternatives (KCI Phase 2)", target: 40, targetYear: 2030, baseYear: 2022, progress: 68, source: "LCA reviews" },
  { category: "Climate Risk", name: "Wildfire-Exposed Project Sites", value: 14, unit: "count", desc: "Active project sites in HHRA Tier 1 or 2 wildfire risk zones", target: null as any, targetYear: 2030, baseYear: 2024, progress: 0, source: "USFS HHRA mapping" },
  { category: "Climate Risk", name: "Drought-Exposed Active Projects", value: 22, unit: "count", desc: "Active projects in U.S. Drought Monitor D2+ zones", target: null as any, targetYear: 2030, baseYear: 2024, progress: 0, source: "U.S. Drought Monitor" },
];

// ───────────────────────────── EXECUTION ─────────────────────────────
async function seed() {
  console.log("[B&M Full Seed] Starting…");

  // Clear prior seed-tagged rows so script is idempotent
  // We delete only rows we own (ID prefix or config) — safe.
  for (const slug of NEW_PROJECTS.map(p => p.slug)) {
    const pid = projId(slug);
    await db.delete(milestones).where(and(eq(milestones.configId, C), eq(milestones.projectId, pid)));
    await db.delete(dependencies).where(and(eq(dependencies.configId, C), eq(dependencies.projectId, pid)));
    await db.delete(risks).where(and(eq(risks.configId, C), eq(risks.projectId, pid)));
    await db.delete(projects).where(and(eq(projects.configId, C), eq(projects.id, pid)));
  }
  await db.delete(capabilities).where(and(eq(capabilities.configId, C), like(capabilities.id, "bm-cap-%")));
  await db.delete(challenges).where(and(eq(challenges.configId, C), like(challenges.id, "bm-ch-%")));
  await db.delete(policies).where(and(eq(policies.configId, C), like(policies.id, "bm-pol-%")));
  await db.delete(kpis).where(and(eq(kpis.configId, C), like(kpis.id, "bm-kpi-%")));
  await db.delete(executiveInsights).where(eq(executiveInsights.configId, C));
  await db.delete(climateMetrics).where(eq(climateMetrics.configId, C));
  console.log("[B&M Full Seed] Cleared prior seed rows");

  // Insert projects
  for (const p of NEW_PROJECTS) {
    const start = new Date(p.start);
    const end = new Date(p.end);
    const totalDays = Math.round((end.getTime() - start.getTime()) / 86400000);
    const elapsedDays = Math.min(totalDays, Math.round((Date.now() - start.getTime()) / 86400000));
    await db.insert(projects).values({
      id: projId(p.slug),
      name: p.name,
      description: p.description,
      status: p.status,
      businessUnitId: DIV[p.divKey],
      startDate: start,
      endDate: end,
      priority: p.priority,
      expectedRoi: p.expectedRoi,
      roiValue: p.roiValue,
      artName: `${p.divKey === "oilgas" ? "Oil, Gas & Chemicals" : p.divKey === "mfg" ? "Manufacturing & Industrial" : p.divKey === "transp" ? "Transportation" : p.divKey === "govmil" ? "Government & Military" : p.divKey === "water" ? "Water" : "Power"} ART`,
      portfolioTheme: p.portKey === "digTrans" ? "Digital Transformation" : p.portKey === "custExp" ? "Customer Experience" : p.portKey === "riskComp" ? "Risk & Compliance" : "Operational Excellence",
      safeStage: "iteration-execution",
      currentPi: p.currentPi,
      totalPis: String(p.totalPis),
      velocity: String(p.velocity),
      predictability: `${p.predictability}%`,
      flowEfficiency: `${p.flowEff}%`,
      epicId: p.epicId,
      epicName: p.epicName,
      epicProgress: String(p.epicProgress),
      budgetSpent: String(p.budgetSpent),
      budgetTotal: String(p.budgetTotal),
      budgetUnit: "$m",
      divisionId: DIV[p.divKey],
      portfolioId: PORT[p.portKey],
      valueStreamId: VS[p.vsKey],
      artId: ART[p.artKey],
      teamId: teamId(p.divKey, true, 1),
      okrObjective: p.okrObj,
      okrKeyResult: p.okrKr,
      okrProgress: p.okrProgress,
      aiRecommendation: p.aiInsight,
      timelineElapsed: elapsedDays,
      timelineTotal: totalDays,
      aiSignals: JSON.stringify(p.aiSignals),
      proactiveActions: JSON.stringify(p.proactiveActions),
      trendData: JSON.stringify([5, 12, 18, 24, 30, 36]),
      piTrend: JSON.stringify([
        { pi: "PI 25.2", velocity: p.velocity - 4, predictability: p.predictability - 8 },
        { pi: "PI 25.3", velocity: p.velocity - 3, predictability: p.predictability - 6 },
        { pi: "PI 25.4", velocity: p.velocity - 2, predictability: p.predictability - 4 },
        { pi: "PI 26.1", velocity: p.velocity - 1, predictability: p.predictability - 2 },
        { pi: p.currentPi, velocity: p.velocity, predictability: p.predictability },
      ]),
      deliverablesDone: p.delivDone,
      deliverablesTotal: p.delivTotal,
      nextMilestone: p.nextMilestone,
      valueStatus: p.valueStatus,
      strategicAlignment: p.strategicAlign,
      aiInsight: p.aiInsight,
      prediction: p.prediction,
      keyOutcomes: JSON.stringify(p.keyOutcomes),
      collaborators: JSON.stringify(p.collaborators),
      riskMitigation: "Active risk register with weekly steering reviews",
      scopeDelivered: p.scopeDone,
      scopeTotal: p.scopeTotal,
      scopeUnit: "features",
      configId: C,
    });
    console.log(`[B&M Full Seed] Project: ${p.name}`);
  }

  // Milestones
  for (const m of MILESTONES) {
    await db.insert(milestones).values({
      projectId: projId(m.projSlug),
      name: m.name,
      targetDate: new Date(m.date),
      status: m.status,
      deliverables: m.deliverables,
      piNumber: m.pi,
      configId: C,
    });
  }
  console.log(`[B&M Full Seed] Milestones: ${MILESTONES.length}`);

  // Dependencies
  for (const d of DEPS) {
    await db.insert(dependencies).values({
      projectId: projId(d.srcSlug),
      name: d.name,
      dependencyType: d.type,
      status: d.status,
      description: d.description,
      targetProjectId: projId(d.targetSlug),
      impactIfDelayed: d.impact,
      configId: C,
    });
  }
  console.log(`[B&M Full Seed] Dependencies: ${DEPS.length}`);

  // Risks
  for (const r of RISKS) {
    await db.insert(risks).values({
      projectId: projId(r.projSlug),
      name: r.name,
      probability: r.probability,
      impact: r.impact,
      status: r.status,
      mitigation: r.mitigation,
      owner: r.owner,
      configId: C,
    });
  }
  console.log(`[B&M Full Seed] Risks: ${RISKS.length}`);

  // Capabilities
  for (const c of CAPABILITIES) {
    await db.insert(capabilities).values({
      id: c.id,
      epicId: null,
      valueStreamId: VS[c.vsKey as keyof typeof VS],
      name: c.name,
      description: c.description,
      type: c.type,
      status: c.status,
      owner: c.owner,
      storyPoints: String(c.points),
      completedPoints: String(c.done),
      wsjfScore: String(c.wsjf),
      targetPi: c.pi,
      acceptanceCriteria: c.criteria,
      configId: C,
    });
  }
  console.log(`[B&M Full Seed] Capabilities: ${CAPABILITIES.length}`);

  // Challenges
  for (const ch of CHALLENGES) {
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
  console.log(`[B&M Full Seed] Challenges: ${CHALLENGES.length}`);

  // Policies
  for (const p of POLICIES) {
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
  console.log(`[B&M Full Seed] Policies: ${POLICIES.length}`);

  // KPIs
  for (const k of KPIS) {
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
  console.log(`[B&M Full Seed] KPIs: ${KPIS.length}`);

  // Executive Insights
  for (const i of INSIGHTS) {
    await db.insert(executiveInsights).values({
      headline: i.headline,
      portfolioHealth: i.health,
      healthSummary: i.summary,
      keyRisks: i.risks,
      opportunities: i.opportunities,
      recommendations: i.recommendations,
      kpiHighlights: i.kpis,
      configId: C,
    });
  }
  console.log(`[B&M Full Seed] Executive insights: ${INSIGHTS.length}`);

  // Climate Metrics
  for (const cm of CLIMATE) {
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
  console.log(`[B&M Full Seed] Climate metrics: ${CLIMATE.length}`);

  // Summary
  const counts = {
    projects: NEW_PROJECTS.length,
    milestones: MILESTONES.length,
    dependencies: DEPS.length,
    risks: RISKS.length,
    capabilities: CAPABILITIES.length,
    challenges: CHALLENGES.length,
    policies: POLICIES.length,
    kpis: KPIS.length,
    executiveInsights: INSIGHTS.length,
    climateMetrics: CLIMATE.length,
  };
  console.log(`[B&M Full Seed] DONE: ${JSON.stringify(counts, null, 2)}`);
  process.exit(0);
}

seed().catch(err => {
  console.error("[B&M Full Seed] FAILED:", err);
  process.exit(1);
});
