import { db } from "../server/db";
import { businessCases, divisions } from "../shared/schema";
import { eq } from "drizzle-orm";

const BM_CONFIG_ID = "07b2d006-615e-48d8-a1e0-1a00951b2159";

type Case = {
  name: string;
  description: string;
  category: string;
  divisionSlug: string;
  status: "approved" | "review" | "rejected";
  riskLevel: "low" | "medium" | "high" | "critical";
  investment: string;
  expectedRoi: string;
  npv: string;
  irr: string;
  paybackPeriod: string;
  aiScore: string;
  goNoGoScore: string;
  healthFlags?: string[] | null;
  regulatoryImpact: string;
  nextMilestone: string;
  sponsor: string;
  score: number;
  strategicAlignment: number;
  governanceStage: string;
  benefitCategories: { type: string; label: string; value: number }[];
  investmentBreakdown: { category: string; capex: number; opex: number; year1: number; year2: number; year3: number }[];
  goNoGoCriteria: { criterion: string; weight: number; score: number; status: string; evidence: string }[];
  stakeholderFeedback: { name: string; role: string; division: string; vote: string; comment: string; date: string }[];
  pipelineSchedule: { phase: string; plannedStart: string; plannedEnd: string; dependencies: string[]; resourceConflicts: string[]; riskFactors: string[]; confidence: number }[];
  aiRecommendations: { type: string; text: string; impact: string }[];
  linkedProjects: string[];
};

const CEO = "Leslie Duke";
const CFO = "Alissa Schuessler";

const CASES: Case[] = [
  // ── 1. Transportation — Approved ──
  {
    name: "Kansas City International Airport — Phase 2 Concourse Expansion",
    description: "Design-build delivery of a third concourse and 12 new gates at MCI, building on Burns & McDonnell's prior delivery of the New Terminal (opened 2023). Includes apron, taxiway reconfiguration, baggage handling system upgrade, and integrated security checkpoint expansion.",
    category: "Aviation",
    divisionSlug: "transportation-division",
    status: "approved",
    riskLevel: "medium",
    investment: "$ 845.0M",
    expectedRoi: "22%",
    npv: "$ 312.0M",
    irr: "18.4%",
    paybackPeriod: "38 months",
    aiScore: "87",
    goNoGoScore: "5/5",
    regulatoryImpact: "FAA Part 139 certification maintained throughout phased construction. NEPA Environmental Assessment complete; Section 106 historic preservation review cleared. KCAD and Kansas City Aviation Department capital plan alignment confirmed.",
    nextMilestone: "GMP (Guaranteed Maximum Price) lock — June 30, 2026",
    sponsor: "Pat Berryhill — President, Transportation Group",
    score: 87,
    strategicAlignment: 92,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { type: "revenue", label: "Design-Build Fee Revenue (3-Year)", value: 142_000_000 },
      { type: "revenue", label: "Follow-On O&M Services & Asset Management", value: 38_000_000 },
      { type: "capability", label: "Aviation Practice Reference Asset & Talent Build", value: 28_000_000 },
      { type: "cost-savings", label: "Standardized Module Reuse from KCI Phase 1", value: 18_000_000 },
    ],
    investmentBreakdown: [
      { category: "Self-Perform Construction (Steel, MEP, Civil)", capex: 412_000_000, opex: 8_000_000, year1: 180_000_000, year2: 188_000_000, year3: 52_000_000 },
      { category: "A&E Design & BIM Coordination", capex: 78_000_000, opex: 4_000_000, year1: 42_000_000, year2: 32_000_000, year3: 8_000_000 },
      { category: "Baggage Handling System (BHS) Integration", capex: 96_000_000, opex: 3_000_000, year1: 28_000_000, year2: 52_000_000, year3: 19_000_000 },
      { category: "Apron, Taxiway & Airfield Civil Works", capex: 138_000_000, opex: 0, year1: 64_000_000, year2: 60_000_000, year3: 14_000_000 },
      { category: "Owner Reserve & Contingency (12%)", capex: 101_000_000, opex: 0, year1: 50_000_000, year2: 38_000_000, year3: 13_000_000 },
    ],
    goNoGoCriteria: [
      { criterion: "FAA Part 139 operational continuity plan accepted by Airport Operations", weight: 25, score: 92, status: "met", evidence: "Phasing plan accepted by KCAD operations leadership; mirrors KCI Phase 1 sequencing playbook." },
      { criterion: "Kansas City Council bond authorization for $845M", weight: 25, score: 90, status: "met", evidence: "Council Resolution 250187 passed 12-1 on 2026-03-19; senior bond issuance scheduled Q3 2026." },
      { criterion: "Self-perform craft labor commitment for peak 2027 demand", weight: 20, score: 78, status: "met", evidence: "PLA negotiated with KC Building Trades Council; peak craft headcount of 1,400 secured." },
      { criterion: "BHS vendor selection (Vanderlande vs Daifuku) finalized", weight: 15, score: 85, status: "met", evidence: "Down-select complete; Vanderlande recommended pending final price negotiation." },
      { criterion: "ESG / sustainability — LEED Gold target reaffirmed", weight: 15, score: 88, status: "met", evidence: "Mass-timber structural option preserved 27% embodied carbon reduction vs steel baseline." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "approve", comment: "Anchor reference asset for the Aviation practice. Directly leverages the KCI New Terminal delivery model that won us 4 follow-on airport pursuits in the last 18 months.", date: "2026-04-12" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "approve", comment: "GMP structure caps downside; self-perform fee uplift is meaningful. Want monthly EAC reviews once GMP is locked.", date: "2026-04-10" },
      { name: "Pat Berryhill", role: "President, Transportation Group", division: "Transportation", vote: "approve", comment: "Team is mobilized and ready. KCI 1.0 lessons-learned register has been integrated into the Phase 2 risk plan.", date: "2026-04-13" },
      { name: "Justin Meyer", role: "Director of Aviation, KCAD", division: "Client (KCAD)", vote: "approve", comment: "Burns & McDonnell remains the trusted partner for MCI. Phasing plan preserves operational continuity through completion.", date: "2026-04-09" },
    ],
    pipelineSchedule: [
      { phase: "Pre-Construction & GMP Development", plannedStart: "2026-05-01", plannedEnd: "2026-08-31", dependencies: ["Council bond approval", "BHS vendor lock"], resourceConflicts: ["BIM team shared with Phoenix Sky Harbor pursuit"], riskFactors: ["Steel commodity volatility", "Subcontractor bid coverage"], confidence: 88 },
      { phase: "Foundations, Structure & Enclosure", plannedStart: "2026-09-01", plannedEnd: "2027-09-30", dependencies: ["GMP lock", "Long-lead procurement (steel, BHS)"], resourceConflicts: ["Self-perform craft demand peaks Q2 2027"], riskFactors: ["Winter weather impact", "Concrete supply chain"], confidence: 76 },
      { phase: "MEP, BHS & Airfield Tie-In", plannedStart: "2027-10-01", plannedEnd: "2028-09-30", dependencies: ["Enclosure complete", "Vanderlande BHS factory acceptance test"], resourceConflicts: ["Commissioning team overlap with Hyperscale Data Center go-live"], riskFactors: ["BHS integration testing complexity", "FAA airfield closures"], confidence: 70 },
      { phase: "Commissioning, FAA Certification & Open", plannedStart: "2028-10-01", plannedEnd: "2029-03-31", dependencies: ["Pre-ORAT readiness reviews", "TSA checkpoint commissioning"], resourceConflicts: ["Operational readiness team in high demand across 3 aviation pursuits"], riskFactors: ["TSA staffing", "Airline cutover coordination"], confidence: 68 },
    ],
    aiRecommendations: [
      { type: "improvement", text: "Reuse 9 modular gate-arm assemblies from KCI Phase 1 as-built; saves 14 weeks on long-lead procurement.", impact: "$ 8.4M avoided cost, 14-week schedule pull-in" },
      { type: "risk", text: "BHS commissioning overlaps with Hyperscale Data Center go-live in same quarter — recommend pre-staging a second commissioning crew now.", impact: "Mitigates $ 22M LD exposure if BHS slips" },
      { type: "opportunity", text: "Bundle a 5-year O&M services contract at GMP signing — KCAD has signaled willingness; would lock recurring revenue at attractive margin.", impact: "+$ 38M follow-on revenue, 14% margin" },
    ],
    linkedProjects: ["KCI New Terminal — As-Built Reference", "Phoenix Sky Harbor T3 Modernization (pursuit)"],
  },

  // ── 2. Power — Approved ──
  {
    name: "SunZia Wind & Transmission — HVDC Converter Stations",
    description: "Engineer-procure-construct (EPC) two ±525 kV HVDC converter stations and the AC switchyard tie-ins for the 550-mile SunZia Transmission line, delivering 3,000 MW of New Mexico wind power into the Arizona grid. Largest clean-energy infrastructure project in U.S. history.",
    category: "Transmission & Renewables",
    divisionSlug: "power-division",
    status: "approved",
    riskLevel: "high",
    investment: "$ 1,250.0M",
    expectedRoi: "31%",
    npv: "$ 612.0M",
    irr: "23.8%",
    paybackPeriod: "32 months",
    aiScore: "91",
    goNoGoScore: "5/5",
    regulatoryImpact: "BLM Record of Decision in place. WECC interconnection studies complete. CAISO and Arizona Corporation Commission approvals secured. NERC TPL-001-5 compliance plan filed.",
    nextMilestone: "First converter valve hall energization — Q3 2027",
    sponsor: "Mark Konchar — President, Transmission & Distribution",
    score: 91,
    strategicAlignment: 95,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { type: "revenue", label: "EPC Fee Revenue (4-Year)", value: 218_000_000 },
      { type: "capability", label: "HVDC Converter Self-Perform Capability Build", value: 64_000_000 },
      { type: "revenue", label: "Follow-On HVDC Pipeline ($14B identified)", value: 145_000_000 },
      { type: "cost-savings", label: "Modular Skid Reuse Across 3 Future HVDC Awards", value: 32_000_000 },
    ],
    investmentBreakdown: [
      { category: "Power Electronics — IGBT Valve Halls (Hitachi Energy)", capex: 488_000_000, opex: 6_000_000, year1: 142_000_000, year2: 218_000_000, year3: 128_000_000 },
      { category: "Civil, Structural & AC Switchyard Self-Perform", capex: 286_000_000, opex: 4_000_000, year1: 88_000_000, year2: 124_000_000, year3: 74_000_000 },
      { category: "Engineering, Studies & Protective Relaying", capex: 122_000_000, opex: 8_000_000, year1: 78_000_000, year2: 38_000_000, year3: 14_000_000 },
      { category: "Logistics, Heavy-Haul & Site Infrastructure", capex: 142_000_000, opex: 0, year1: 52_000_000, year2: 64_000_000, year3: 26_000_000 },
      { category: "Risk Reserve (Schedule & Commodity, 16%)", capex: 200_000_000, opex: 0, year1: 60_000_000, year2: 80_000_000, year3: 60_000_000 },
    ],
    goNoGoCriteria: [
      { criterion: "Hitachi Energy converter valve hall slot secured (global capacity constrained to 2030)", weight: 30, score: 95, status: "met", evidence: "Reservation agreement signed 2026-02; deposit of $ 48M paid; manufacturing slot Q1 2028 confirmed." },
      { criterion: "BLM right-of-way and tribal consultation complete", weight: 20, score: 88, status: "met", evidence: "ROD issued 2024; Mescalero Apache and Hopi tribal MOUs executed; ongoing consultation cadence established." },
      { criterion: "Self-perform craft mobilization across two remote sites in NM and AZ", weight: 20, score: 72, status: "partial", evidence: "Workforce plan filed; man-camps secured; 18% craft gap projected for 2027 peak — recruitment campaign initiated." },
      { criterion: "WECC dynamic stability studies pass", weight: 15, score: 90, status: "met", evidence: "Studies complete; system protection scheme designed; no remediation required at neighboring substations." },
      { criterion: "Off-taker creditworthiness and tariff mechanics", weight: 15, score: 85, status: "met", evidence: "Pattern Energy creditworthiness validated; PPAs in place with anchor utilities through 2050." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "approve", comment: "Defines the next decade of our T&D practice. Execution risk is real but the strategic moat we build with HVDC self-perform capability is generational.", date: "2026-04-08" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "approve", comment: "Margin profile is strong but cash flow timing on heavy procurement is significant. Want a separate cash management dashboard for this program.", date: "2026-04-09" },
      { name: "Mark Konchar", role: "President, T&D", division: "Power", vote: "approve", comment: "Mobilizing the largest single-program team in firm history. Risk register is mature; weekly steering with Pattern Energy in cadence.", date: "2026-04-11" },
      { name: "Pattern Energy Project Director", role: "Owner Representative", division: "Client (Pattern Energy)", vote: "approve", comment: "Burns & McDonnell selected for execution certainty. Tracking IPC delivery against PPA commercial operation date is non-negotiable.", date: "2026-04-04" },
    ],
    pipelineSchedule: [
      { phase: "Detailed Engineering & Long-Lead Procurement", plannedStart: "2026-04-15", plannedEnd: "2027-04-30", dependencies: ["Hitachi factory schedule", "BLM final permits"], resourceConflicts: ["HVDC engineers shared with Champlain Hudson pursuit"], riskFactors: ["Valve hall delivery slip", "Steel & copper price volatility"], confidence: 82 },
      { phase: "Site Civils, Foundations & Mobilization", plannedStart: "2026-09-01", plannedEnd: "2027-08-31", dependencies: ["BLM notice-to-proceed", "Man-camp commissioning"], resourceConflicts: ["Heavy civil crews shared with Marine Corps Microgrid"], riskFactors: ["Remote site logistics", "Monsoon season closures"], confidence: 74 },
      { phase: "Equipment Erection & Valve Hall Assembly", plannedStart: "2027-09-01", plannedEnd: "2028-12-31", dependencies: ["Equipment delivery", "Civil completion"], resourceConflicts: ["Specialty millwright crews — global shortage"], riskFactors: ["Heavy-lift crane availability", "Tribal land access windows"], confidence: 68 },
      { phase: "Commissioning, Energization & Trial Operation", plannedStart: "2029-01-01", plannedEnd: "2029-09-30", dependencies: ["WECC commissioning sign-off", "Off-taker readiness"], resourceConflicts: ["Commissioning engineers in 3-way demand with KCI and Hyperscale DC"], riskFactors: ["First-time HVDC commissioning for our team", "WECC schedule windows"], confidence: 64 },
    ],
    aiRecommendations: [
      { type: "risk", text: "18% craft gap in 2027 peak — recommend launching a partnership with NM/AZ community colleges now for accelerated electrical apprenticeship pipeline.", impact: "Mitigates $ 64M productivity exposure" },
      { type: "opportunity", text: "Three additional HVDC pursuits ($ 14B aggregate) are in our pipeline — invest $ 6M in HVDC Center of Excellence now to capture 2 of 3.", impact: "+$ 1.8B follow-on revenue potential" },
      { type: "improvement", text: "Standardize converter station civil/structural design as a reusable Burns & McDonnell module library — cuts engineering hours 22% on next two HVDC awards.", impact: "$ 38M engineering cost avoidance" },
    ],
    linkedProjects: ["Champlain Hudson Power Express (pursuit)", "Grain Belt Express (pursuit)"],
  },

  // ── 3. Government & Military — RED (Rejected) ──
  {
    name: "Marine Corps Air Station Cherry Point — Microgrid + 80 MWh Battery Storage",
    description: "Resilient islanded microgrid for MCAS Cherry Point integrating 18 MW solar, 80 MWh battery storage, and existing diesel generation under a 25-year ESPC. Mission assurance for flight operations during grid outages.",
    category: "Energy Resilience",
    divisionSlug: "government-military-division",
    status: "rejected",
    riskLevel: "high",
    investment: "$ 168.0M",
    expectedRoi: "9%",
    npv: "$ -22.0M",
    irr: "6.2%",
    paybackPeriod: "164 months",
    aiScore: "48",
    goNoGoScore: "2/5",
    regulatoryImpact: "DoD UFC 3-540-01 compliance achievable. NAVFAC ESPC vehicle available. However, Defense Production Act Title III battery sourcing restrictions create supply chain risk for Korean/Chinese cells.",
    nextMilestone: "Re-scope review with NAVFAC — defer 9-12 months",
    sponsor: "Suzanne McCarron — President, Federal Solutions",
    score: 48,
    strategicAlignment: 62,
    governanceStage: "Rejected — Investment Committee",
    benefitCategories: [
      { type: "revenue", label: "ESPC Energy Savings Share (25-Year)", value: 42_000_000 },
      { type: "revenue", label: "EPC Fee Revenue", value: 18_000_000 },
      { type: "capability", label: "DoD Microgrid Reference Asset", value: 8_000_000 },
      { type: "risk-reduction", label: "Mission Assurance Value (Notional)", value: 22_000_000 },
    ],
    investmentBreakdown: [
      { category: "Battery Energy Storage System (80 MWh)", capex: 78_000_000, opex: 2_400_000, year1: 78_000_000, year2: 2_400_000, year3: 2_400_000 },
      { category: "Solar PV Array (18 MW DC)", capex: 32_000_000, opex: 380_000, year1: 32_000_000, year2: 380_000, year3: 380_000 },
      { category: "Microgrid Controls, Switchgear & Interconnection", capex: 28_000_000, opex: 1_200_000, year1: 22_000_000, year2: 6_000_000, year3: 1_200_000 },
      { category: "Engineering, Construction Mgmt & Cybersecurity (RMF)", capex: 18_000_000, opex: 800_000, year1: 12_000_000, year2: 6_000_000, year3: 800_000 },
      { category: "Contingency (8% — inadequate per Risk Committee)", capex: 12_000_000, opex: 0, year1: 12_000_000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "Battery cell sourcing compliant with DPA Title III & FY24 NDAA Section 154", weight: 30, score: 35, status: "not-met", evidence: "Primary tier-1 vendors are Korean (LG, Samsung); domestic alternatives (American Battery Factory, KORE Power) not at scale until 2028. Waiver path uncertain." },
      { criterion: "ESPC payback within 22-year limit per 10 USC 2913", weight: 25, score: 40, status: "not-met", evidence: "Current model shows 24.3-year payback at current PPA pricing — exceeds statutory limit. Requires unrealistic 18% energy escalation assumption to clear." },
      { criterion: "NAVFAC project authorization & ECIP funding letter", weight: 20, score: 70, status: "partial", evidence: "Verbal support from NAVFAC Atlantic; written authorization pending FY27 budget cycle." },
      { criterion: "Cybersecurity (RMF) authorization-to-operate path defined", weight: 15, score: 65, status: "partial", evidence: "Reference architecture exists from Fort Bliss; 14-month ATO timeline assumed but historically slipped on similar programs." },
      { criterion: "Self-perform craft availability in eastern NC market", weight: 10, score: 55, status: "not-met", evidence: "Cherry Point market depth thin; would require importing crews — 22% premium on labor rates." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "reject", comment: "Strategically attractive but the battery sourcing risk is unmanageable today. Recommend re-pursuing in FY28 once domestic cell capacity is online.", date: "2026-04-15" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "reject", comment: "Negative NPV under any reasonable scenario without aggressive escalation assumptions. Cannot endorse to the board on the current financials.", date: "2026-04-14" },
      { name: "Suzanne McCarron", role: "President, Federal Solutions", division: "Government & Military", vote: "defer", comment: "Disappointing — but the analysis is right. Recommend repositioning as a smaller 25 MWh pilot and resubmitting in 18 months.", date: "2026-04-13" },
      { name: "MCAS Cherry Point Energy Manager", role: "Owner Representative", division: "Client (NAVFAC)", vote: "defer", comment: "Mission requirements unchanged but acknowledge market timing is poor. Will hold the requirement open for 18-24 months.", date: "2026-04-10" },
    ],
    pipelineSchedule: [
      { phase: "Original — Detailed Design & RMF (Cancelled)", plannedStart: "2026-06-01", plannedEnd: "2027-08-31", dependencies: ["NAVFAC PA letter", "Cell sourcing waiver"], resourceConflicts: ["Federal RMF specialists shared with Fort Bliss"], riskFactors: ["DPA Title III compliance", "Cell vendor lead times"], confidence: 38 },
      { phase: "Recommended Re-Scope — 25 MWh Pilot Resubmit FY28", plannedStart: "2027-10-01", plannedEnd: "2028-03-31", dependencies: ["Domestic battery capacity online (KORE / ABF)", "Updated NAVFAC ESPC pricing"], resourceConflicts: [], riskFactors: ["Competitive landscape shift", "ESPC policy changes"], confidence: 60 },
    ],
    aiRecommendations: [
      { type: "risk", text: "Hold pursuit until domestic battery cell capacity exceeds 30 GWh annual production (forecast Q2 2028) to eliminate DPA Title III sourcing exposure.", impact: "Removes single largest deal-breaker risk" },
      { type: "improvement", text: "Re-scope to 25 MWh pilot with a single solar + storage block. Cuts capex by 78% and brings ESPC payback inside the 22-year statutory window.", impact: "Converts NPV from negative to +$ 6M" },
      { type: "opportunity", text: "Reposition the $ 1.4M of completed engineering as a paid feasibility study deliverable to NAVFAC — preserves client relationship and recovers sunk cost.", impact: "$ 1.4M sunk cost recovery" },
    ],
    linkedProjects: ["Fort Bliss Microgrid (reference)", "Tinker AFB Resilience Program (pursuit)"],
  },

  // ── 4. Manufacturing & Industrial — Approved ──
  {
    name: "Hyperscale Data Center Campus — 480 MW Power Delivery & Liquid Cooling",
    description: "EPC delivery of 480 MW of utility-grade power delivery, on-site 230/34.5 kV substation, dual-feed redundancy, and Tier IV liquid cooling plant for a confidential hyperscale client's first AI training campus in central Ohio. 3-building, 1.4M sq ft program.",
    category: "Mission Critical",
    divisionSlug: "manufacturing-industrial-division",
    status: "approved",
    riskLevel: "medium",
    investment: "$ 1,420.0M",
    expectedRoi: "28%",
    npv: "$ 488.0M",
    irr: "22.1%",
    paybackPeriod: "30 months",
    aiScore: "89",
    goNoGoScore: "5/5",
    regulatoryImpact: "AEP Ohio interconnection agreement executed (480 MW firm). Ohio EPA NPDES permit for cooling water in place. Local zoning (City of New Albany) approved through Joint Economic Development District. Master NDA with hyperscale client governs all data handling.",
    nextMilestone: "Substation energization — November 15, 2026",
    sponsor: "Brian Walsh — President, Global Facilities Group",
    score: 89,
    strategicAlignment: 90,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { type: "revenue", label: "EPC Fee Revenue (Phase 1, 30 months)", value: 268_000_000 },
      { type: "revenue", label: "Master Service Agreement — 6 Future Campuses", value: 412_000_000 },
      { type: "capability", label: "Liquid Cooling Self-Perform Capability", value: 38_000_000 },
      { type: "cost-savings", label: "Standardized Substation Skid Reuse", value: 28_000_000 },
    ],
    investmentBreakdown: [
      { category: "On-Site Substation (230/34.5 kV) & Switchgear", capex: 312_000_000, opex: 4_000_000, year1: 142_000_000, year2: 168_000_000, year3: 6_000_000 },
      { category: "Critical Power Distribution (UPS, Gensets, Switchgear)", capex: 484_000_000, opex: 6_000_000, year1: 188_000_000, year2: 248_000_000, year3: 54_000_000 },
      { category: "Liquid Cooling Plant (CDU, Cold Plates, Piping)", capex: 318_000_000, opex: 5_000_000, year1: 96_000_000, year2: 184_000_000, year3: 43_000_000 },
      { category: "Engineering, Commissioning & Cx Authority", capex: 142_000_000, opex: 8_000_000, year1: 78_000_000, year2: 56_000_000, year3: 16_000_000 },
      { category: "Contingency (12%)", capex: 164_000_000, opex: 0, year1: 64_000_000, year2: 80_000_000, year3: 20_000_000 },
    ],
    goNoGoCriteria: [
      { criterion: "AEP Ohio firm 480 MW interconnection executed", weight: 30, score: 95, status: "met", evidence: "ISA executed 2026-01-22. CIP-014 substation hardening plan approved." },
      { criterion: "Long-lead switchgear (24-month lead time) reservation", weight: 25, score: 92, status: "met", evidence: "ABB and Eaton dual-source reservations in place; deposits paid. Manufacturing slots Q3 2026 confirmed." },
      { criterion: "MSA negotiated with hyperscale client for follow-on campuses", weight: 20, score: 80, status: "met", evidence: "Term sheet signed; 6-campus MSA in legal review; expected execution Q3 2026." },
      { criterion: "Liquid cooling self-perform capability stood up", weight: 15, score: 78, status: "met", evidence: "12 mechanical engineers hired; partnership with Vertiv on CDU integration; design review with client passed." },
      { criterion: "NDA-controlled program management infrastructure", weight: 10, score: 90, status: "met", evidence: "Air-gapped collaboration environment provisioned; client cleared 28 named team members." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "approve", comment: "Anchor program for the AI infrastructure wave. The 6-campus MSA is the prize — execute Phase 1 flawlessly to lock it in.", date: "2026-04-12" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "approve", comment: "Margin profile is excellent. Cash flow is front-loaded on long-lead procurement — managed within working capital facility.", date: "2026-04-10" },
      { name: "Brian Walsh", role: "President, Global Facilities Group", division: "Manufacturing & Industrial", vote: "approve", comment: "Strongest mission-critical pursuit win in firm history. Delivery team is set, client governance cadence weekly.", date: "2026-04-13" },
      { name: "Hyperscale Client Program Director", role: "Owner Representative", division: "Client (Confidential)", vote: "approve", comment: "Burns & McDonnell selected for execution certainty and self-perform depth. Phase 1 success determines MSA execution.", date: "2026-04-04" },
    ],
    pipelineSchedule: [
      { phase: "Substation & Backbone Power", plannedStart: "2026-04-15", plannedEnd: "2026-12-31", dependencies: ["AEP energization slot", "Switchgear delivery"], resourceConflicts: ["Substation team shared with SunZia"], riskFactors: ["AEP construction window", "Transformer delivery slip"], confidence: 86 },
      { phase: "Critical Power Distribution Build-Out", plannedStart: "2026-10-01", plannedEnd: "2027-12-31", dependencies: ["Substation energized", "UPS delivery"], resourceConflicts: ["Critical power engineers in 3-way demand"], riskFactors: ["UPS lead times", "Genset emissions permitting"], confidence: 78 },
      { phase: "Liquid Cooling Plant & White Space Fit-Out", plannedStart: "2027-04-01", plannedEnd: "2028-06-30", dependencies: ["Building enclosure complete", "Vertiv CDU delivery"], resourceConflicts: ["Mechanical commissioning crews"], riskFactors: ["First-time liquid cooling deployment at scale", "Leak detection commissioning"], confidence: 72 },
      { phase: "Commissioning, Tier IV Cert & Client Acceptance", plannedStart: "2028-04-01", plannedEnd: "2028-10-31", dependencies: ["All systems live", "Uptime Institute certification"], resourceConflicts: ["Cx authority team overlap with KCI"], riskFactors: ["Integrated systems testing", "Client SLA acceptance"], confidence: 70 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Flawless Phase 1 execution unlocks 6-campus MSA (~$ 412M lifetime fee revenue). Recommend dedicating an executive sponsor full-time to Phase 1.", impact: "+$ 412M MSA lock" },
      { type: "improvement", text: "Standardize the 230/34.5 kV substation as a reusable Burns & McDonnell module — cuts engineering 28% on subsequent campuses.", impact: "$ 28M cost avoidance across 6 campuses" },
      { type: "risk", text: "Critical power and Liquid Cooling commissioning windows overlap with KCI Phase 2 — pre-stage a second commissioning crew now.", impact: "Mitigates $ 18M LD exposure" },
    ],
    linkedProjects: ["Hyperscale MSA — Campuses 2-7 (pursuit)", "Vertiv Liquid Cooling Strategic Partnership"],
  },

  // ── 5. Power [TECH] — Approved ──
  {
    name: "Digital Twin Platform for Substation Asset Management",
    description: "Build a Burns & McDonnell-branded SaaS digital twin platform that ingests substation as-built BIM, SCADA telemetry, and IEC 61850 protective relay data to deliver predictive asset health scoring, outage planning simulation, and cybersecurity (CIP-014) monitoring. Initial deployment across 12 utility clients.",
    category: "Technology",
    divisionSlug: "power-division",
    status: "approved",
    riskLevel: "medium",
    investment: "$ 38.0M",
    expectedRoi: "42%",
    npv: "$ 64.0M",
    irr: "31.4%",
    paybackPeriod: "26 months",
    aiScore: "85",
    goNoGoScore: "4/5",
    regulatoryImpact: "NERC CIP-005 (Electronic Security Perimeter) and CIP-014 (Physical Security) compliant by design. SOC 2 Type II certification on roadmap. Utility client data segregation architecture reviewed by 3 anchor clients.",
    nextMilestone: "Anchor client (Evergy) pilot go-live — September 2026",
    sponsor: "Mark Konchar — President, Transmission & Distribution",
    score: 85,
    strategicAlignment: 88,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { type: "revenue", label: "SaaS Subscription Revenue (12 clients, 3-Year)", value: 84_000_000 },
      { type: "revenue", label: "Pull-Through Engineering Services", value: 38_000_000 },
      { type: "capability", label: "Recurring-Revenue Software IP Asset", value: 28_000_000 },
      { type: "cost-savings", label: "Internal Engineering Productivity Lift", value: 12_000_000 },
    ],
    investmentBreakdown: [
      { category: "Platform Engineering (Cloud, Data Pipeline, ML)", capex: 14_000_000, opex: 4_800_000, year1: 14_000_000, year2: 4_800_000, year3: 4_800_000 },
      { category: "BIM-to-Digital Twin Conversion Engine", capex: 6_200_000, opex: 1_400_000, year1: 6_200_000, year2: 1_400_000, year3: 1_400_000 },
      { category: "SCADA/IEC 61850 Integration Connectors", capex: 4_800_000, opex: 1_200_000, year1: 4_800_000, year2: 1_200_000, year3: 1_200_000 },
      { category: "CIP Cybersecurity & SOC 2 Compliance", capex: 3_200_000, opex: 1_800_000, year1: 3_200_000, year2: 1_800_000, year3: 1_800_000 },
      { category: "Go-to-Market, Customer Success & Implementation", capex: 1_800_000, opex: 4_800_000, year1: 4_800_000, year2: 4_800_000, year3: 4_800_000 },
    ],
    goNoGoCriteria: [
      { criterion: "Anchor utility client commitments (3+) at $ 1.5M+ ARR each", weight: 30, score: 92, status: "met", evidence: "Evergy, Ameren, and Xcel Energy LOIs signed; combined ARR commitment $ 6.8M for Year 1." },
      { criterion: "NERC CIP-005/CIP-014 compliance architecture review", weight: 25, score: 85, status: "met", evidence: "Independent CIP audit firm (Burns & McDonnell internal CIP practice) completed architectural review." },
      { criterion: "Engineering talent acquisition (12 cloud/ML engineers)", weight: 20, score: 65, status: "partial", evidence: "9 of 12 hired; remaining 3 ML/MLOps roles competitive in current market — recruitment continues." },
      { criterion: "Vertiv & Hitachi data integration partnerships", weight: 15, score: 80, status: "met", evidence: "Hitachi Energy data exchange agreement executed; Vertiv partnership in negotiation." },
      { criterion: "Platform vs. services revenue model approved by Board", weight: 10, score: 78, status: "met", evidence: "Board endorsed the recurring-revenue software model; quarterly KPIs tied to ARR/NRR." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "approve", comment: "First true software product in the firm's portfolio. Recurring revenue and IP asset value justify the patient capital. Prove it with the 3 anchor clients.", date: "2026-04-08" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "approve", comment: "Margin profile is software-like — far above services baseline. Want monthly ARR, NRR, and CAC payback dashboards.", date: "2026-04-09" },
      { name: "Mark Konchar", role: "President, T&D", division: "Power", vote: "approve", comment: "Pull-through services revenue is the multiplier. Each platform deployment historically drives 4x in adjacent engineering work.", date: "2026-04-11" },
      { name: "Evergy CIO", role: "Anchor Client", division: "Client (Evergy)", vote: "approve", comment: "Looking for a CIP-aware digital twin from a partner who understands the substation. Burns & McDonnell uniquely qualified.", date: "2026-04-04" },
    ],
    pipelineSchedule: [
      { phase: "Platform MVP & Anchor Client Pilot", plannedStart: "2026-05-01", plannedEnd: "2026-09-30", dependencies: ["3 ML hires complete", "Evergy data exchange live"], resourceConflicts: ["Cloud architects shared with internal IT modernization"], riskFactors: ["Anchor client onboarding complexity", "Data quality from legacy BIM"], confidence: 78 },
      { phase: "GA Release & 12-Client Rollout", plannedStart: "2026-10-01", plannedEnd: "2027-09-30", dependencies: ["Pilot success metrics met", "SOC 2 Type I audit"], resourceConflicts: ["Customer success team build-out"], riskFactors: ["SOC 2 audit timeline", "Multi-tenant data isolation testing"], confidence: 70 },
      { phase: "Platform Scale & Capability Expansion", plannedStart: "2027-10-01", plannedEnd: "2028-12-31", dependencies: ["12-client base stable", "SOC 2 Type II"], resourceConflicts: ["ML engineering team capacity"], riskFactors: ["Competitive entry from Hitachi/GE", "Customer churn"], confidence: 64 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Bundle the platform into all new substation EPC proposals — 78% attach rate at competitive utilities accelerates ARR base by 18 months.", impact: "+$ 14M ARR pull-forward" },
      { type: "risk", text: "3 unfilled ML/MLOps roles is the single largest schedule risk — recommend engaging a specialized recruiting firm with $ 280K retainer.", impact: "Mitigates 4-month MVP delay" },
      { type: "improvement", text: "Open a public REST API for substation asset health — drives ecosystem development and lock-in vs. closed Hitachi/GE platforms.", impact: "Strategic differentiation" },
    ],
    linkedProjects: ["Evergy Substation Modernization Program", "Burns & McDonnell CIP Compliance Practice"],
  },

  // ── 6. Oil, Gas & Chemicals [TECH] — RED (Rejected) ──
  {
    name: "AI-Driven Predictive Maintenance for Pipeline Integrity Management",
    description: "Develop and commercialize an AI/ML platform to predict pipeline integrity threats (corrosion, third-party damage, geohazard) by ingesting in-line inspection (ILI) data, SCADA pressure cycles, and satellite SAR ground motion. Targeted at midstream operators with 5,000+ mile networks.",
    category: "Technology",
    divisionSlug: "oil-gas-chemicals-division",
    status: "rejected",
    riskLevel: "high",
    investment: "$ 24.0M",
    expectedRoi: "12%",
    npv: "$ -3.0M",
    irr: "8.4%",
    paybackPeriod: "78 months",
    aiScore: "44",
    goNoGoScore: "1/5",
    regulatoryImpact: "PHMSA 49 CFR 192/195 IM rule applicability creates legal exposure if AI predictions miss anomalies that an operator would otherwise have caught. API 1163 (ILI Qualification) provides no clear AI/ML qualification framework. Insurer feedback on E&O coverage is unfavorable.",
    nextMilestone: "Reposition as a feature within client integrity programs — defer 12 months",
    sponsor: "Greg Graves — President, Oil, Gas & Chemicals",
    score: 44,
    strategicAlignment: 58,
    governanceStage: "Rejected — Investment Committee",
    benefitCategories: [
      { type: "revenue", label: "Platform Subscription Revenue (3-Year — Optimistic)", value: 18_000_000 },
      { type: "revenue", label: "Pull-Through Engineering Services", value: 12_000_000 },
      { type: "capability", label: "AI/ML Practice Build (Re-deployable)", value: 8_000_000 },
      { type: "risk-reduction", label: "Client Operational Risk Reduction (Notional)", value: 4_000_000 },
    ],
    investmentBreakdown: [
      { category: "Data Engineering & ML Model Development", capex: 8_400_000, opex: 2_800_000, year1: 8_400_000, year2: 2_800_000, year3: 2_800_000 },
      { category: "ILI/SCADA Vendor Integrations (Rosen, NDT, Honeywell)", capex: 4_200_000, opex: 1_200_000, year1: 4_200_000, year2: 1_200_000, year3: 1_200_000 },
      { category: "Satellite SAR Data Procurement (ICEYE, Sentinel)", capex: 0, opex: 1_800_000, year1: 1_800_000, year2: 1_800_000, year3: 1_800_000 },
      { category: "PHMSA / API 1163 Regulatory Engagement", capex: 800_000, opex: 600_000, year1: 800_000, year2: 600_000, year3: 600_000 },
      { category: "E&O Insurance Premium Uplift", capex: 0, opex: 1_400_000, year1: 1_400_000, year2: 1_400_000, year3: 1_400_000 },
    ],
    goNoGoCriteria: [
      { criterion: "PHMSA / API 1163 AI qualification framework available or in flight", weight: 30, score: 25, status: "not-met", evidence: "No regulatory framework exists for AI-based integrity decisions. PHMSA standards committee not expected to issue guidance before 2028." },
      { criterion: "E&O insurance available at acceptable premium", weight: 25, score: 30, status: "not-met", evidence: "AIG and Marsh quoted 4-7x baseline E&O premium with carve-outs for AI prediction errors. Coverage is effectively unavailable." },
      { criterion: "Anchor midstream client commitments (2+) at $ 2M+ ARR", weight: 20, score: 55, status: "partial", evidence: "Williams Cos. exploratory; Energy Transfer LP declined citing PHMSA risk; only 1 viable anchor (Williams) at $ 1.4M LOI." },
      { criterion: "Model accuracy demonstrated >92% precision on benchmark dataset", weight: 15, score: 68, status: "partial", evidence: "Internal model at 78% precision on Pipeline Open Data benchmark. Materially below threshold; gap closure cost not bounded." },
      { criterion: "Internal AI/ML practice can be re-deployed if shelved", weight: 10, score: 75, status: "met", evidence: "8 ML engineers re-deployable to the Substation Digital Twin platform without termination cost." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "reject", comment: "Right strategic direction, wrong moment. Without a PHMSA-blessed framework, we are accepting regulatory risk we cannot price or insure. Reject and redirect ML talent to the Substation platform.", date: "2026-04-15" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "reject", comment: "Negative NPV; insurance premium alone exceeds projected operating margin. Recommend hard reject with re-pursuit gate at 2027 PHMSA standards meeting.", date: "2026-04-14" },
      { name: "Greg Graves", role: "President, Oil, Gas & Chemicals", division: "Oil, Gas & Chemicals", vote: "reject", comment: "Hard but correct call. Reposition as a feature inside our existing integrity advisory engagements rather than a standalone platform.", date: "2026-04-13" },
      { name: "General Counsel", role: "GC", division: "Enterprise", vote: "reject", comment: "Cannot support a product the firm cannot insure. Reject pending regulatory clarity.", date: "2026-04-12" },
    ],
    pipelineSchedule: [
      { phase: "Original — Platform Build (Cancelled)", plannedStart: "2026-05-01", plannedEnd: "2027-06-30", dependencies: ["Anchor client commitments", "PHMSA engagement"], resourceConflicts: ["8 ML engineers competing with Substation Digital Twin"], riskFactors: ["Regulatory uncertainty", "Insurability"], confidence: 28 },
      { phase: "Recommended — Re-deploy ML Talent to Substation Digital Twin", plannedStart: "2026-05-15", plannedEnd: "2026-08-31", dependencies: ["Substation Digital Twin program absorbs headcount"], resourceConflicts: [], riskFactors: ["Knowledge transfer overhead"], confidence: 88 },
    ],
    aiRecommendations: [
      { type: "risk", text: "Defer the entire pursuit until PHMSA issues an AI qualification framework (forecast 2028). Re-pursuit cost at that point is $ 4M, not $ 24M.", impact: "Avoids $ 20M write-down risk" },
      { type: "improvement", text: "Re-deploy the 8 ML engineers to the Substation Digital Twin program — accelerates that program's MVP by 4 months.", impact: "+$ 4.8M ARR pull-forward" },
      { type: "opportunity", text: "Reposition the predictive maintenance work as a billable feature within existing integrity advisory engagements with Williams Cos. — captures $ 1.4M revenue with zero platform investment.", impact: "+$ 1.4M near-term revenue" },
    ],
    linkedProjects: ["Williams Cos. Integrity Advisory (existing)", "Substation Digital Twin Platform (re-deployment target)"],
  },

  // ── 7. Transportation [TECH] — Approved ──
  {
    name: "GIS & Drone-Based Right-of-Way Optimization Platform",
    description: "Internal GIS platform combining LiDAR-equipped drone surveys, parcel data, and AI-driven route optimization for transmission, pipeline, and rail right-of-way (ROW) acquisition. Cuts ROW survey time 60%, ROW acquisition cycle 35%, and reduces re-routing change orders.",
    category: "Technology",
    divisionSlug: "transportation-division",
    status: "approved",
    riskLevel: "low",
    investment: "$ 12.4M",
    expectedRoi: "58%",
    npv: "$ 28.0M",
    irr: "44.2%",
    paybackPeriod: "18 months",
    aiScore: "82",
    goNoGoScore: "5/5",
    regulatoryImpact: "FAA Part 107 commercial drone operations licensed (existing). Survey practice maintains state-by-state Professional Land Surveyor (PLS) stamps. Customer data isolation per project NDAs.",
    nextMilestone: "Production rollout to T&D group — June 2026",
    sponsor: "Pat Berryhill — President, Transportation Group",
    score: 82,
    strategicAlignment: 84,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { type: "cost-savings", label: "ROW Survey Cost Reduction (Internal)", value: 18_000_000 },
      { type: "cost-savings", label: "Avoided Re-Route Change Orders", value: 14_000_000 },
      { type: "capability", label: "Differentiated Bid-Win Capability on Linear Infrastructure", value: 12_000_000 },
      { type: "revenue", label: "External Licensing to Owner Clients", value: 6_000_000 },
    ],
    investmentBreakdown: [
      { category: "Drone Fleet (12x LiDAR-Equipped) & Pilots", capex: 4_200_000, opex: 1_400_000, year1: 4_200_000, year2: 1_400_000, year3: 1_400_000 },
      { category: "GIS Platform Engineering & ML Routing Engine", capex: 3_800_000, opex: 1_200_000, year1: 3_800_000, year2: 1_200_000, year3: 1_200_000 },
      { category: "Parcel Data Subscriptions (Regrid, ATTOM)", capex: 0, opex: 480_000, year1: 480_000, year2: 480_000, year3: 480_000 },
      { category: "Internal Training & Adoption Across Practices", capex: 800_000, opex: 320_000, year1: 800_000, year2: 320_000, year3: 320_000 },
      { category: "Contingency (10%)", capex: 1_240_000, opex: 0, year1: 1_240_000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "Adoption commitment from T&D, Pipeline, and Rail practices", weight: 30, score: 92, status: "met", evidence: "All three practice presidents signed adoption charters with target utilization of 80% on linear projects within 12 months." },
      { criterion: "FAA Part 107 fleet expansion approved", weight: 20, score: 95, status: "met", evidence: "FAA waiver in place for BVLOS operations on three pilot corridors. Fleet expansion routine." },
      { criterion: "Demonstrated 35% acquisition cycle reduction in pilot", weight: 25, score: 85, status: "met", evidence: "SunZia segment pilot achieved 38% cycle reduction; Champlain Hudson segment 32%." },
      { criterion: "Internal training plan funded across 14 offices", weight: 15, score: 78, status: "met", evidence: "Training calendar built; office leads identified; first cohort May 2026." },
      { criterion: "External licensing model approved by Strategy Committee", weight: 10, score: 70, status: "met", evidence: "Strategy Committee endorsed selective external licensing to owner clients with pull-through services." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "approve", comment: "Concrete payback, repeatable across the firm, builds the technology DNA. Greenlight without reservation.", date: "2026-04-12" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "approve", comment: "Best ROI in the current investment slate. Standard quarterly tracking sufficient.", date: "2026-04-10" },
      { name: "Pat Berryhill", role: "President, Transportation Group", division: "Transportation", vote: "approve", comment: "Linear infrastructure is our strategic emphasis — this is foundational tooling. Ready to mobilize.", date: "2026-04-13" },
      { name: "Mark Konchar", role: "President, T&D", division: "Power", vote: "approve", comment: "T&D adoption is critical given SunZia and our HVDC pipeline. Already integrated into Champlain Hudson pursuit.", date: "2026-04-11" },
    ],
    pipelineSchedule: [
      { phase: "Platform Hardening & Pilot Expansion", plannedStart: "2026-05-01", plannedEnd: "2026-08-31", dependencies: ["Drone fleet delivery", "Office training schedule"], resourceConflicts: ["Pilot allocation across 3 active programs"], riskFactors: ["Drone supply chain", "BVLOS waiver expansion"], confidence: 88 },
      { phase: "Production Rollout — T&D, Pipeline, Rail", plannedStart: "2026-09-01", plannedEnd: "2027-06-30", dependencies: ["Pilot success metrics", "Training cohort 1"], resourceConflicts: ["Office IT for GIS rollout"], riskFactors: ["Adoption inertia", "Data integration with project controls"], confidence: 80 },
      { phase: "External Licensing & Owner-Side Pilots", plannedStart: "2027-04-01", plannedEnd: "2027-12-31", dependencies: ["Internal adoption stable", "Licensing contracts"], resourceConflicts: ["Customer success build-out"], riskFactors: ["Channel conflict", "Pricing discovery"], confidence: 72 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Bundle ROW Optimization into all linear EPC proposals — initial data shows 3-5% bid premium acceptance with measurable shortened schedule promise.", impact: "+$ 18M competitive bid uplift" },
      { type: "improvement", text: "Standardize the LiDAR processing pipeline as a Burns & McDonnell module — opens reuse for railway condition assessment and substation site surveys.", impact: "Cross-practice reuse value $ 8M" },
      { type: "risk", text: "BVLOS regulations vary state-to-state; recommend a single FAA liaison role to manage 14-state operating authority centrally.", impact: "Avoids ad-hoc $ 1.2M compliance costs" },
    ],
    linkedProjects: ["SunZia HVDC (in-flight)", "Champlain Hudson Power Express (pursuit)"],
  },

  // ── 8. Water — Approved (under review of risk) ──
  {
    name: "Tulsa Metropolitan Water Reuse & Resilience Program",
    description: "Design-build of a 60 MGD potable water reuse facility for the City of Tulsa, integrating membrane bioreactor, reverse osmosis, and UV-AOP advanced treatment trains. Includes 14 miles of tie-in conveyance and a 28-MGD raw-water resilience interconnect with neighboring utilities.",
    category: "Municipal Water",
    divisionSlug: "water-division",
    status: "approved",
    riskLevel: "medium",
    investment: "$ 412.0M",
    expectedRoi: "19%",
    npv: "$ 88.0M",
    irr: "15.2%",
    paybackPeriod: "44 months",
    aiScore: "76",
    goNoGoScore: "4/5",
    regulatoryImpact: "Oklahoma DEQ potable reuse permit framework finalized 2025. EPA Lead and Copper Rule Revisions (LCRR) compliant. SRF financing approved. NEPA Categorical Exclusion confirmed.",
    nextMilestone: "60% design submittal — August 2026",
    sponsor: "John Olander — President, Water Group",
    score: 76,
    strategicAlignment: 82,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { type: "revenue", label: "Design-Build Fee Revenue", value: 78_000_000 },
      { type: "revenue", label: "Follow-On 10-Year O&M Services", value: 64_000_000 },
      { type: "capability", label: "Potable Reuse Reference Asset (Largest in Region)", value: 22_000_000 },
      { type: "cost-savings", label: "Modular Treatment Train Reuse Across 4 Future Pursuits", value: 18_000_000 },
    ],
    investmentBreakdown: [
      { category: "Membrane Bioreactor & RO Trains", capex: 168_000_000, opex: 4_200_000, year1: 64_000_000, year2: 78_000_000, year3: 26_000_000 },
      { category: "UV-AOP Advanced Treatment & Chemical Systems", capex: 64_000_000, opex: 2_400_000, year1: 22_000_000, year2: 32_000_000, year3: 10_000_000 },
      { category: "Conveyance & Interconnect Pipelines (14 miles)", capex: 88_000_000, opex: 800_000, year1: 28_000_000, year2: 42_000_000, year3: 18_000_000 },
      { category: "Engineering, Pilot Studies & Permitting", capex: 38_000_000, opex: 1_800_000, year1: 22_000_000, year2: 12_000_000, year3: 4_000_000 },
      { category: "Contingency (12%)", capex: 54_000_000, opex: 0, year1: 22_000_000, year2: 22_000_000, year3: 10_000_000 },
    ],
    goNoGoCriteria: [
      { criterion: "Oklahoma DEQ potable reuse permit pathway secured", weight: 30, score: 88, status: "met", evidence: "DEQ pre-application meeting complete; pilot study protocol approved; permit issuance forecast Q1 2027." },
      { criterion: "City of Tulsa bond authorization", weight: 25, score: 90, status: "met", evidence: "$ 412M revenue bond authorization passed by City Council 2026-01." },
      { criterion: "Public acceptance — potable reuse outreach", weight: 20, score: 72, status: "partial", evidence: "Phase 1 outreach complete with 68% favorable response; 3 community town halls scheduled for Phase 2 messaging." },
      { criterion: "Membrane vendor partnership (Suez, Veolia, Toray) negotiated", weight: 15, score: 85, status: "met", evidence: "Toray and Suez dual-source MOUs in place; technical evaluation favors Suez for RO and Toray for MBR." },
      { criterion: "Modular treatment train design as reusable IP", weight: 10, score: 70, status: "met", evidence: "Modular design library being captured in Burns & McDonnell water module catalog." },
    ],
    stakeholderFeedback: [
      { name: CEO, role: "CEO", division: "Enterprise", vote: "approve", comment: "Largest water reuse program in firm history. Establishes the regional reference for the next decade of Southwest water resilience pursuits.", date: "2026-04-12" },
      { name: CFO, role: "CFO", division: "Enterprise", vote: "approve", comment: "Steady margin profile, long O&M tail. Financing structure clean.", date: "2026-04-10" },
      { name: "John Olander", role: "President, Water Group", division: "Water", vote: "approve", comment: "Team is mobilized. Pilot study results have de-risked the treatment train sizing.", date: "2026-04-13" },
      { name: "City of Tulsa Public Works Director", role: "Owner Representative", division: "Client (City of Tulsa)", vote: "approve", comment: "Burns & McDonnell selected on technical depth and water reuse experience. Public outreach partnership is key.", date: "2026-04-04" },
    ],
    pipelineSchedule: [
      { phase: "30%/60% Design & Permitting", plannedStart: "2026-04-15", plannedEnd: "2026-12-31", dependencies: ["DEQ pilot protocol", "Membrane vendor selection"], resourceConflicts: ["Water process engineers shared with Phoenix reuse pursuit"], riskFactors: ["Public outreach sentiment shift", "DEQ permit timing"], confidence: 82 },
      { phase: "Long-Lead Procurement & Site Prep", plannedStart: "2027-01-01", plannedEnd: "2027-09-30", dependencies: ["60% design", "DEQ permit issuance"], resourceConflicts: ["Pipeline crews shared with Tulsa interconnect"], riskFactors: ["Membrane lead times", "Conveyance ROW conflicts"], confidence: 76 },
      { phase: "Construction & Treatment Train Build-Out", plannedStart: "2027-10-01", plannedEnd: "2029-12-31", dependencies: ["Permits", "Membrane delivery"], resourceConflicts: ["Mechanical commissioning crews"], riskFactors: ["Construction labor", "Weather"], confidence: 70 },
      { phase: "Commissioning & Public Acceptance Testing", plannedStart: "2030-01-01", plannedEnd: "2030-09-30", dependencies: ["Construction complete", "DEQ acceptance protocol"], resourceConflicts: ["Cx authority team"], riskFactors: ["Public acceptance testing", "Regulatory final sign-off"], confidence: 66 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Partner with the City on a public outreach docu-series — turns potable reuse messaging into a regional differentiator and supports 4 follow-on Southwest pursuits.", impact: "+$ 6M brand value, follow-on pipeline acceleration" },
      { type: "improvement", text: "Standardize the modular MBR-RO-UV treatment train as Burns & McDonnell IP — reuses across Phoenix, Albuquerque, and El Paso pursuits.", impact: "$ 18M cost avoidance across pipeline" },
      { type: "risk", text: "Public acceptance softness in Phase 1 outreach (68% favorable) — recommend a $ 600K integrated comms program tied to outreach milestones.", impact: "Mitigates schedule slip risk" },
    ],
    linkedProjects: ["Phoenix Water Reuse Master Plan (pursuit)", "Albuquerque Bernalillo County Water Authority (pursuit)"],
  },
];

async function seed() {
  const divs = await db.select().from(divisions).where(eq(divisions.configId, BM_CONFIG_ID));
  const divIdBySlug: Record<string, string> = {};
  for (const d of divs) {
    const suffix = d.id.replace(`${BM_CONFIG_ID}-`, "");
    divIdBySlug[suffix] = d.id;
  }

  await db.delete(businessCases).where(eq(businessCases.configId, BM_CONFIG_ID));
  console.log(`[Seed B&M] Cleared existing business cases`);

  for (const c of CASES) {
    const divisionId = divIdBySlug[c.divisionSlug] || null;
    const divisionName = divs.find(d => d.id === divisionId)?.name || c.category;
    await db.insert(businessCases).values({
      configId: BM_CONFIG_ID,
      name: c.name,
      description: c.description,
      category: c.category,
      divisionId,
      divisionName,
      status: c.status,
      riskLevel: c.riskLevel,
      investment: c.investment,
      expectedRoi: c.expectedRoi,
      npv: c.npv,
      irr: c.irr,
      paybackPeriod: c.paybackPeriod,
      aiScore: c.aiScore,
      goNoGoScore: c.goNoGoScore,
      healthFlags: c.healthFlags ?? null,
      competitiveContext: null,
      regulatoryImpact: c.regulatoryImpact,
      nextMilestone: c.nextMilestone,
      source: "manual_seed",
      sponsor: c.sponsor,
      score: c.score,
      strategicAlignment: c.strategicAlignment,
      governanceStage: c.governanceStage,
      benefitCategories: c.benefitCategories,
      investmentBreakdown: c.investmentBreakdown,
      goNoGoCriteria: c.goNoGoCriteria,
      stakeholderFeedback: c.stakeholderFeedback,
      pipelineSchedule: c.pipelineSchedule,
      aiRecommendations: c.aiRecommendations,
      linkedProjects: c.linkedProjects,
    });
    console.log(`[Seed B&M] Inserted: ${c.name} (${c.status}, ${c.riskLevel})`);
  }

  const summary = {
    total: CASES.length,
    approved: CASES.filter(c => c.status === "approved").length,
    rejected: CASES.filter(c => c.status === "rejected").length,
    review: CASES.filter(c => c.status === "review").length,
    technology: CASES.filter(c => c.category === "Technology").length,
    red: CASES.filter(c => c.riskLevel === "high" || c.status === "rejected").length,
  };
  console.log(`[Seed B&M] Done: ${JSON.stringify(summary)}`);
  process.exit(0);
}

seed().catch(err => {
  console.error("[Seed B&M] Failed:", err);
  process.exit(1);
});
