import { db } from "../server/db";
import { businessCases } from "../shared/schema";
import { eq } from "drizzle-orm";

const RIMAC_CONFIG_ID = "dbc36cda-cbf6-4075-93d4-2a880b8d4437";

type Enrichment = {
  name: string;
  sponsor: string;
  score: number;
  strategicAlignment: number;
  governanceStage: string;
  benefitCategories: { label: string; value: number; type: string }[];
  investmentBreakdown: { category: string; capex: number; opex: number; year1: number; year2: number; year3: number }[];
  goNoGoCriteria: { criterion: string; weight: number; score: number; status: string; evidence: string }[];
  stakeholderFeedback: { name: string; role: string; division: string; vote: string; comment: string; date: string }[];
  pipelineSchedule: { phase: string; plannedStart: string; plannedEnd: string; dependencies: string[]; resourceConflicts: string[]; riskFactors: string[]; confidence: number }[];
  aiRecommendations: { type: string; text: string; impact: string }[];
  linkedProjects: string[];
  regulatoryImpact: string;
  nextMilestone: string;
};

const ENRICHMENTS: Enrichment[] = [
  {
    name: "Digital Sales Channel Expansion",
    sponsor: "Mario Luis Angel Potestá Martinez — Head of General Risks",
    score: 84,
    strategicAlignment: 88,
    governanceStage: "Investment Committee",
    benefitCategories: [
      { label: "New Premium Revenue (Direct-to-Consumer)", value: 12400000, type: "revenue" },
      { label: "Broker Commission Cost Reduction", value: 2800000, type: "cost-savings" },
      { label: "Customer Acquisition Cost Reduction", value: 1900000, type: "cost-savings" },
      { label: "Underwriting Capability Expansion", value: 3500000, type: "capability" },
    ],
    investmentBreakdown: [
      { category: "Digital Platform & Mobile App Development", capex: 2200000, opex: 480000, year1: 2200000, year2: 480000, year3: 480000 },
      { category: "Quote-to-Bind Engine & Underwriting Rules", capex: 1400000, opex: 320000, year1: 1400000, year2: 320000, year3: 320000 },
      { category: "Data Integration (RENIEC, Sunarp, SOAT)", capex: 850000, opex: 240000, year1: 850000, year2: 240000, year3: 240000 },
      { category: "Performance Marketing & SEO/SEM", capex: 0, opex: 1100000, year1: 1100000, year2: 1100000, year3: 1100000 },
      { category: "Contingency (15%)", capex: 700000, opex: 0, year1: 700000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "SBS approval for online policy issuance (Reglamento de Comercialización a Distancia)", weight: 25, score: 80, status: "met", evidence: "SBS Resolución SBS N° 0884-2017 framework satisfied; circular de comercialización a distancia compliant" },
      { criterion: "Defensoría del Asegurado consumer protection compliance", weight: 15, score: 90, status: "met", evidence: "Disclosure flows reviewed by Legal; cooling-off period implemented per Ley 29946" },
      { criterion: "Integration with RENIEC for identity verification", weight: 15, score: 100, status: "met", evidence: "RENIEC convenio active; biometric verification API live in sandbox" },
      { criterion: "Fraud detection model achieves <2% false positive rate", weight: 20, score: 65, status: "partial", evidence: "Current model at 3.4% FPR; tuning iteration scheduled with Data Science team" },
      { criterion: "Broker channel conflict mitigation plan approved", weight: 25, score: 70, status: "partial", evidence: "Hybrid model proposed: brokers retain renewal commissions; new acquisition split 60/40" },
    ],
    stakeholderFeedback: [
      { name: "Mario Luis Angel Potestá Martinez", role: "Head of General Risks", division: "General Risks", vote: "approve", comment: "Critical for closing the digital gap. SOAT renewals alone justify the investment — 1.2M annual transactions today via assisted channels.", date: "2026-04-10" },
      { name: "Silvana Sarabia Quiroz", role: "CFO", division: "Enterprise", vote: "approve", comment: "Payback period of 18 months is acceptable. Request quarterly CAC tracking against the S/ 89 target.", date: "2026-04-08" },
      { name: "Carlos Herrera Cornejo", role: "CRO", division: "Enterprise", vote: "defer", comment: "Fraud model FPR must reach 2% before launch. Current 3.4% would generate ~14K false declines annually — reputational risk.", date: "2026-04-09" },
      { name: "Head of Broker Channel", role: "Head of Broker Channel", division: "Distribution", vote: "defer", comment: "Need explicit written commitment that broker book will not be poached. Recommend 18-month no-touch policy on existing customers.", date: "2026-04-07" },
      { name: "Head of Customer Experience", role: "Head of Customer Experience", division: "Enterprise", vote: "approve", comment: "NPS data shows 67% of under-35 segment prefers digital. This closes the most-requested gap from the 2025 Voice of Customer survey.", date: "2026-04-11" },
    ],
    pipelineSchedule: [
      { phase: "Phase 1: SOAT & Vehicular Online", plannedStart: "2026-05-15", plannedEnd: "2026-10-31", dependencies: ["SBS comercialización a distancia filing", "RENIEC integration go-live"], resourceConflicts: ["Shares 4 engineers with Pharmacy Integration"], riskFactors: ["Fraud model tuning", "Mobile app store approval"], confidence: 76 },
      { phase: "Phase 2: SCTR & Health Quote-to-Bind", plannedStart: "2026-11-01", plannedEnd: "2027-04-30", dependencies: ["Phase 1 stable", "Broker commission policy ratified"], resourceConflicts: ["Overlaps with Habla Claro Q1 2027 push"], riskFactors: ["SCTR pricing complexity per riesgo nivel", "Medical questionnaire UX"], confidence: 64 },
      { phase: "Phase 3: Life & Savings Products Online", plannedStart: "2027-05-01", plannedEnd: "2027-11-30", dependencies: ["Phase 2 learnings", "Life actuarial digital pricing engine"], resourceConflicts: ["Life Insurance team at capacity Q3"], riskFactors: ["Ley del SPP changes pending", "Suitability assessment automation"], confidence: 52 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Bundle SOAT + vehicular extended coverage at point of sale — 38% of SOAT-only buyers convert within 90 days based on 2024 cohort data", impact: "+S/ 3.1M Year 2 premium" },
      { type: "risk", text: "Fraud model at 3.4% FPR exceeds 2% threshold; recommend delay of 6 weeks for retraining with Q1 2026 fraud signals", impact: "S/ 850K reputational exposure" },
      { type: "improvement", text: "Reuse RENIEC integration from Habla Claro project to avoid duplicate convenio negotiation — saves 8 weeks", impact: "S/ 420K timeline savings" },
      { type: "opportunity", text: "WhatsApp Business API as conversational quote channel — Peru has 28M WhatsApp users vs 14M app downloads sector-wide", impact: "Channel reach +2.1x" },
    ],
    linkedProjects: ["RIMAC Habla Claro Initiative", "RIMAC Digital Pharmacy Integration"],
    regulatoryImpact: "Compliant with SBS Resolución N° 0884-2017 (comercialización a distancia) and Ley 29946 (Ley del Contrato de Seguro). Defensoría del Asegurado disclosure requirements built into UX flow. Datos personales handling per Ley 29733 (Protección de Datos Personales).",
    nextMilestone: "SBS Filing Confirmation — May 12, 2026",
  },
  {
    name: "Educational Prevention Program",
    sponsor: "Pablo Andrés Yarmuch Fierro — Head of Health Risks",
    score: 91,
    strategicAlignment: 95,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { label: "Health Claims Cost Avoidance (Chronic Disease)", value: 6800000, type: "cost-savings" },
      { label: "EPS Member Retention Premium", value: 2400000, type: "revenue" },
      { label: "Brand & Social License Value", value: 1200000, type: "capability" },
      { label: "Public-Private Partnership Eligibility (MINSA)", value: 900000, type: "capability" },
    ],
    investmentBreakdown: [
      { category: "Curriculum Design (Pediatric, Adolescent, Workplace)", capex: 380000, opex: 120000, year1: 380000, year2: 120000, year3: 120000 },
      { category: "Digital Learning Platform & Content", capex: 520000, opex: 180000, year1: 520000, year2: 180000, year3: 180000 },
      { category: "Field Educator Network (Lima, Arequipa, Trujillo)", capex: 240000, opex: 410000, year1: 240000, year2: 410000, year3: 410000 },
      { category: "Impact Measurement & Outcomes Tracking", capex: 180000, opex: 95000, year1: 180000, year2: 95000, year3: 95000 },
      { category: "Contingency (10%)", capex: 175000, opex: 0, year1: 175000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "MINSA endorsement for school-based health curriculum", weight: 30, score: 100, status: "met", evidence: "MoU signed with Dirección General de Intervenciones Estratégicas en Salud Pública on March 14, 2026" },
      { criterion: "SUSALUD compliance for member-facing health education", weight: 20, score: 95, status: "met", evidence: "Content reviewed by SUSALUD; aligned with Plan Esencial de Aseguramiento en Salud (PEAS) prevention pillars" },
      { criterion: "Outcomes measurement framework defined (5-year cohort)", weight: 25, score: 85, status: "met", evidence: "Partnership with Universidad Cayetano Heredia for longitudinal study; baseline cohort N=12,400" },
      { criterion: "Field educator certification program operational", weight: 15, score: 80, status: "met", evidence: "First cohort of 28 educators certified via Colegio Médico del Perú accredited program" },
      { criterion: "Year 1 reach target: 85,000 participants", weight: 10, score: 70, status: "partial", evidence: "Pilot reached 14K in Q1; on track if Arequipa/Trujillo expansion launches by July" },
    ],
    stakeholderFeedback: [
      { name: "Pablo Andrés Yarmuch Fierro", role: "Head of Health Risks", division: "Health Risks", vote: "approve", comment: "Strongest ROI program in the Health portfolio. Chronic disease cost curve bends meaningfully by Year 3 based on Cayetano Heredia projections.", date: "2026-03-22" },
      { name: "Fernando Ríos Sarmiento", role: "CEO", division: "Enterprise", vote: "approve", comment: "Aligns with our 2030 Sustainability Plan and ESG narrative. MINSA partnership opens doors for future PPPs.", date: "2026-03-25" },
      { name: "Silvana Sarabia Quiroz", role: "CFO", division: "Enterprise", vote: "approve", comment: "Modest CAPEX, predictable OPEX. The 52% ROI is largely cost-avoidance — conservative model assumptions.", date: "2026-03-23" },
      { name: "Head of Sustainability", role: "Head of Sustainability", division: "Enterprise", vote: "approve", comment: "Counts toward our 2030 commitment of 500K beneficiaries in preventive health. Reportable under SBTi and GRI 203.", date: "2026-03-21" },
      { name: "Head of EPS Operations", role: "Head of EPS Operations", division: "Health Risks", vote: "approve", comment: "Member NPS uplift in pilot zones was +18 points. Retention impact will materialize in 2027 renewals.", date: "2026-03-24" },
    ],
    pipelineSchedule: [
      { phase: "Phase 1: Lima Metropolitan Pilot Expansion", plannedStart: "2026-04-01", plannedEnd: "2026-09-30", dependencies: ["MINSA MoU activation", "Educator certification batch 2"], resourceConflicts: ["None"], riskFactors: ["School calendar coordination", "Parent consent collection rate"], confidence: 88 },
      { phase: "Phase 2: Arequipa & Trujillo Rollout", plannedStart: "2026-10-01", plannedEnd: "2027-03-31", dependencies: ["Phase 1 outcomes data", "Regional educator hiring"], resourceConflicts: ["Logistics overlap with Habla Claro Trujillo launch"], riskFactors: ["Regional MINSA office variance", "Travel logistics for field staff"], confidence: 78 },
      { phase: "Phase 3: Workplace Wellness B2B Module", plannedStart: "2027-04-01", plannedEnd: "2027-09-30", dependencies: ["Corporate client design partner secured", "EPS sales integration"], resourceConflicts: ["Sales team capacity Q2 2027"], riskFactors: ["B2B procurement cycles", "ROI measurement for employer buyers"], confidence: 70 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Layer telemedicine follow-up via existing RIMAC EPS telehealth platform — converts education touchpoints into clinical engagement at marginal cost", impact: "+S/ 1.4M Year 2 EPS revenue" },
      { type: "improvement", text: "Cayetano Heredia partnership can co-publish outcomes data — peer-reviewed credibility for SUSALUD and MINSA stakeholder reporting", impact: "Brand & policy influence" },
      { type: "opportunity", text: "Workplace module qualifies employer clients for SBS-recognized wellness premium discounts under Reglamento SCTR", impact: "+12% B2B retention" },
      { type: "risk", text: "Field educator turnover risk in regional cities — recommend retention bonus structure tied to 24-month commitment", impact: "S/ 280K rehiring cost avoided" },
    ],
    linkedProjects: ["RIMAC Digital Pharmacy Integration", "Emission Reduction Commitment"],
    regulatoryImpact: "Aligned with MINSA Plan Nacional de Salud Pública 2025-2030 and SUSALUD Plan Esencial de Aseguramiento en Salud (PEAS). Counts toward RIMAC's commitments under the Ley General de Salud (Ley 26842) prevention articles. ESG reporting eligible under GRI 203 (Indirect Economic Impacts) and SBTi targets.",
    nextMilestone: "Arequipa Educator Cohort Graduation — June 18, 2026",
  },
  {
    name: "Emission Reduction Commitment",
    sponsor: "Carlos Herrera Cornejo — CRO & Sustainability Sponsor",
    score: 76,
    strategicAlignment: 90,
    governanceStage: "Investment Committee",
    benefitCategories: [
      { label: "Carbon Cost Avoidance (Voluntary Offsets)", value: 1200000, type: "cost-savings" },
      { label: "Green Building Operating Cost Reduction", value: 1800000, type: "cost-savings" },
      { label: "Sustainability-Linked Financing Eligibility", value: 2400000, type: "capability" },
      { label: "Reputational & ESG Rating Uplift", value: 950000, type: "capability" },
    ],
    investmentBreakdown: [
      { category: "Lima HQ LEED Gold Retrofit", capex: 1400000, opex: 80000, year1: 1400000, year2: 80000, year3: 80000 },
      { category: "Fleet Electrification (38 vehicles)", capex: 980000, opex: 140000, year1: 540000, year2: 440000, year3: 140000 },
      { category: "Solar PV at Surco & Miraflores Branches", capex: 620000, opex: 45000, year1: 620000, year2: 45000, year3: 45000 },
      { category: "Carbon Accounting & Verification (SGS)", capex: 0, opex: 180000, year1: 180000, year2: 180000, year3: 180000 },
      { category: "Contingency (12%)", capex: 380000, opex: 0, year1: 380000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "SBTi target validation (1.5°C aligned)", weight: 25, score: 75, status: "partial", evidence: "Submission filed Feb 2026; SBTi review in progress, expected validation Q3 2026" },
      { criterion: "Lima Municipality permits for HQ retrofit", weight: 20, score: 90, status: "met", evidence: "Municipalidad de San Isidro permits issued; works can commence May 2026" },
      { criterion: "Fleet electrification supplier contracted", weight: 15, score: 85, status: "met", evidence: "BYD Peru framework agreement signed; charging infrastructure via Enel X" },
      { criterion: "Sustainability-linked loan term sheet from BBVA Continental", weight: 25, score: 60, status: "partial", evidence: "Term sheet under negotiation; KPIs require 20% Scope 1+2 reduction by 2028" },
      { criterion: "Internal carbon accounting baseline verified", weight: 15, score: 100, status: "met", evidence: "SGS Peru completed 2024 baseline verification per ISO 14064-1" },
    ],
    stakeholderFeedback: [
      { name: "Fernando Ríos Sarmiento", role: "CEO", division: "Enterprise", vote: "approve", comment: "Non-negotiable for our 2030 ESG positioning. Sustainability-linked financing alone covers the financial case.", date: "2026-04-02" },
      { name: "Carlos Herrera Cornejo", role: "CRO", division: "Enterprise", vote: "approve", comment: "Climate risk is now a board-level KRI. This program de-risks our property book exposure to physical climate events.", date: "2026-04-03" },
      { name: "Silvana Sarabia Quiroz", role: "CFO", division: "Enterprise", vote: "defer", comment: "ROI of 22% is the lowest in the portfolio. Want BBVA term sheet signed before final approval — that's the financial linchpin.", date: "2026-04-01" },
      { name: "Head of Sustainability", role: "Head of Sustainability", division: "Enterprise", vote: "approve", comment: "Year-on-year progress essential for our public 2030 target. Delaying erodes credibility with rating agencies.", date: "2026-04-04" },
      { name: "Head of Real Estate & Facilities", role: "Head of Real Estate & Facilities", division: "Enterprise", vote: "approve", comment: "LEED Gold retrofit was already in 2027 plan; pulling forward saves on energy costs at current Lima electricity rates.", date: "2026-04-02" },
    ],
    pipelineSchedule: [
      { phase: "Phase 1: HQ Retrofit & Solar Installation", plannedStart: "2026-05-15", plannedEnd: "2026-12-31", dependencies: ["Municipal permits", "SBTi validation in progress"], resourceConflicts: ["HQ disruption affects 1,400 staff during phased work"], riskFactors: ["Construction delays in rainy season", "Equipment import delays via Callao port"], confidence: 75 },
      { phase: "Phase 2: Fleet Electrification & Charging Network", plannedStart: "2026-07-01", plannedEnd: "2027-06-30", dependencies: ["BYD vehicle delivery schedule", "Enel X charging permits"], resourceConflicts: ["Branch operations during charger installation"], riskFactors: ["Grid capacity in Surco branch area", "EV maintenance training for staff"], confidence: 68 },
      { phase: "Phase 3: Branch Solar & Scope 3 Engagement", plannedStart: "2027-01-15", plannedEnd: "2027-12-31", dependencies: ["Phase 1 lessons learned", "Supplier engagement framework"], resourceConflicts: ["Procurement team capacity for supplier surveys"], riskFactors: ["Branch landlord cooperation", "Scope 3 data quality from suppliers"], confidence: 58 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "BCR (Banco Central de Reserva) green bond framework eligibility unlocks 40-60bps spread reduction on the BBVA sustainability-linked loan", impact: "S/ 540K interest savings over 5 years" },
      { type: "improvement", text: "Combine LEED retrofit with WELL Building Standard certification — incremental cost ~S/ 80K but improves employee NPS scoring used in talent retention metrics", impact: "Employee NPS +6 points" },
      { type: "risk", text: "BYD fleet delivery dependent on Callao port congestion — recommend dual-source with Hyundai Peru for 12 vehicles to derisk Phase 2", impact: "S/ 220K schedule risk" },
      { type: "opportunity", text: "Carbon credits from solar generation can be retired against insurance underwriting Scope 3 — first Peruvian insurer to do this would set market standard", impact: "ESG rating uplift, 1 notch" },
    ],
    linkedProjects: ["Educational Prevention Program", "Infrastructure Insurance Protection"],
    regulatoryImpact: "Aligns with MINAM (Ministerio del Ambiente) Contribuciones Determinadas a Nivel Nacional (NDC) commitments under Acuerdo de París. Eligible for tax benefits under Ley 30327 (promotion of investment in renewable energy). Reporting per CDP, GRI 305 (Emissions), and TCFD. Supports Compromiso Climático sectorial pledges via APESEG.",
    nextMilestone: "SBTi Target Validation Decision — September 2026",
  },
  {
    name: "Infrastructure Insurance Protection",
    sponsor: "Mario Luis Angel Potestá Martinez — Head of General Risks",
    score: 79,
    strategicAlignment: 86,
    governanceStage: "Investment Committee",
    benefitCategories: [
      { label: "New Premium (Engineering & Mining Lines)", value: 22500000, type: "revenue" },
      { label: "Reinsurance Treaty Optimization", value: 3200000, type: "cost-savings" },
      { label: "Underwriting Capability (Specialty Lines)", value: 4100000, type: "capability" },
      { label: "Loss Ratio Improvement (Engineered Risks)", value: 5800000, type: "risk-reduction" },
    ],
    investmentBreakdown: [
      { category: "Engineering Underwriting Team Build (8 specialists)", capex: 0, opex: 1850000, year1: 1850000, year2: 1850000, year3: 1850000 },
      { category: "Risk Engineering Tools (BIM, GIS, Drone Inspection)", capex: 2400000, opex: 380000, year1: 2400000, year2: 380000, year3: 380000 },
      { category: "Mining & Energy Sector Capability (Casualty + Property)", capex: 1800000, opex: 520000, year1: 1800000, year2: 520000, year3: 520000 },
      { category: "Reinsurance Treaty Restructure (Munich Re, Swiss Re, Mapfre Re)", capex: 0, opex: 290000, year1: 290000, year2: 290000, year3: 290000 },
      { category: "Contingency (12%)", capex: 1320000, opex: 0, year1: 1320000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "SBS approval for Engineering & Construction All Risks (CAR/EAR) products", weight: 25, score: 85, status: "met", evidence: "Reglamento de Pólizas (Resolución SBS 1928-2019) updated forms approved March 2026" },
      { criterion: "Reinsurance treaty capacity confirmed for mining vertical", weight: 25, score: 75, status: "partial", evidence: "Munich Re confirmed S/ 180M capacity; Swiss Re negotiation ongoing for top layer" },
      { criterion: "MINEM (Ministerio de Energía y Minas) qualified insurer status", weight: 15, score: 100, status: "met", evidence: "Listed as qualified insurer in DGAAM registry; eligible to underwrite all 67 mining concessions in pipeline" },
      { criterion: "MTC qualified for highway concession bonding", weight: 15, score: 90, status: "met", evidence: "Carta fianza framework approved for ProInversión PPP projects" },
      { criterion: "8 underwriting specialists hired by Q3 2026", weight: 20, score: 50, status: "partial", evidence: "4 of 8 hired; engineering underwriter scarcity in Lima market — recruiting in Chile and Colombia" },
    ],
    stakeholderFeedback: [
      { name: "Mario Luis Angel Potestá Martinez", role: "Head of General Risks", division: "General Risks", vote: "approve", comment: "Largest growth lever in General Risks. Peru's S/ 47B infrastructure pipeline 2026-2030 is materially under-insured by domestic capacity.", date: "2026-04-05" },
      { name: "Carlos Herrera Cornejo", role: "CRO", division: "Enterprise", vote: "defer", comment: "Concentration risk in mining and large infrastructure needs board-level reinsurance review. Recommend 60% cession minimum on mining single risks above S/ 80M.", date: "2026-04-04" },
      { name: "Silvana Sarabia Quiroz", role: "CFO", division: "Enterprise", vote: "approve", comment: "Capital efficiency strong — most growth comes from existing capital base via reinsurance leverage. Loss ratio assumption (62%) needs CRO endorsement.", date: "2026-04-06" },
      { name: "Chief Actuary", role: "Chief Actuary", division: "Enterprise", vote: "approve", comment: "Engineering line loss ratio assumptions are conservative based on APESEG sector data. NPV upside likely understated by 15-20%.", date: "2026-04-03" },
      { name: "Head of Reinsurance", role: "Head of Reinsurance", division: "Enterprise", vote: "approve", comment: "Reinsurance market appetite is strong for Peruvian infrastructure post-2024 mining cycle. Window is open through 2026 renewal season.", date: "2026-04-05" },
    ],
    pipelineSchedule: [
      { phase: "Phase 1: Mining & Energy Underwriting Stand-Up", plannedStart: "2026-05-01", plannedEnd: "2026-11-30", dependencies: ["8 specialist hires", "Munich Re treaty signed", "MINEM registry confirmation"], resourceConflicts: ["Compete for actuarial resources with Digital Sales project"], riskFactors: ["Talent scarcity in Lima for engineering underwriters", "Mining cycle volatility"], confidence: 70 },
      { phase: "Phase 2: Highway Concessions & PPP Bonding", plannedStart: "2026-12-01", plannedEnd: "2027-06-30", dependencies: ["Phase 1 stable", "MTC carta fianza activation", "ProInversión pipeline visibility"], resourceConflicts: ["Legal team capacity on PPP documentation"], riskFactors: ["Government PPP pipeline timing", "Political risk on infrastructure spending"], confidence: 62 },
      { phase: "Phase 3: Renewable Energy & Transmission Lines", plannedStart: "2027-07-01", plannedEnd: "2028-03-31", dependencies: ["Renewable PPA market maturation", "Climate risk modeling capability"], resourceConflicts: ["Phase 1 underwriters at capacity"], riskFactors: ["MINEM renewable auction timing", "Transmission line concentration risk"], confidence: 55 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Quellaveco, Cerro Verde expansion, and 4 lithium concessions enter renewal cycle 2026-2027 — combined premium opportunity S/ 14M if engineered properly", impact: "+S/ 14M Year 2 premium pipeline" },
      { type: "risk", text: "Mining concentration risk: top 5 concessions could represent 38% of new portfolio. Recommend single-risk limit of 12% of new book and mandatory facultative on >S/ 100M risks", impact: "Tail risk capped at S/ 22M" },
      { type: "improvement", text: "Drone inspection capability through partnership with Universidad de Ingeniería y Tecnología (UTEC) — reduces survey cost 60% and improves underwriting data quality", impact: "S/ 380K annual savings" },
      { type: "opportunity", text: "MTC requires insurance for all PPP concessions; carta fianza market is currently dominated by 2 international players — domestic offering would win on speed and local servicing", impact: "+S/ 6M Year 3 PPP bonding" },
    ],
    linkedProjects: ["Digital Sales Channel Expansion", "Emission Reduction Commitment"],
    regulatoryImpact: "Compliant with SBS Reglamento de Pólizas (Resolución SBS N° 1928-2019). Qualified under MINEM DGAAM for mining concession underwriting and MTC for ProInversión PPP carta fianza issuance. Reinsurance treaties subject to SBS Resolución 7437-2008 (cesiones al exterior). Climate risk disclosure per TCFD aligns with future SBS climate stress testing requirements expected 2027.",
    nextMilestone: "Munich Re Treaty Signing — May 22, 2026",
  },
  {
    name: "RIMAC Digital Pharmacy Integration",
    sponsor: "Pablo Andrés Yarmuch Fierro — Head of Health Risks",
    score: 89,
    strategicAlignment: 92,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { label: "EPS Pharmacy Cost Reduction (Direct Negotiation)", value: 7200000, type: "cost-savings" },
      { label: "Member Adherence & Reduced Hospital Readmissions", value: 4100000, type: "cost-savings" },
      { label: "EPS Premium Differentiation Revenue", value: 3800000, type: "revenue" },
      { label: "Health Data Asset for Predictive Underwriting", value: 2200000, type: "capability" },
    ],
    investmentBreakdown: [
      { category: "InkaFarma & Mifarma API Integration", capex: 980000, opex: 220000, year1: 980000, year2: 220000, year3: 220000 },
      { category: "Member-Facing Mobile Pharmacy Module", capex: 740000, opex: 180000, year1: 740000, year2: 180000, year3: 180000 },
      { category: "Drug Adherence Engine (ML-Based Reminders)", capex: 540000, opex: 145000, year1: 540000, year2: 145000, year3: 145000 },
      { category: "Pharmacy Benefit Manager (PBM) Build-Out", capex: 880000, opex: 320000, year1: 880000, year2: 320000, year3: 320000 },
      { category: "DIGEMID Compliance & E-Prescription Integration", capex: 240000, opex: 95000, year1: 240000, year2: 95000, year3: 95000 },
      { category: "Contingency (10%)", capex: 420000, opex: 0, year1: 420000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "DIGEMID e-prescription compliance certification", weight: 25, score: 95, status: "met", evidence: "DIGEMID Resolución Directoral approved RIMAC e-prescription module March 2026" },
      { criterion: "Pharmacy chain commercial agreements signed", weight: 20, score: 90, status: "met", evidence: "Inkafarma (InRetail) master agreement signed; Mifarma agreement signed Feb 2026; BTL covered by Inkafarma framework" },
      { criterion: "SUSALUD approval for integrated PBM model", weight: 20, score: 85, status: "met", evidence: "SUSALUD opinion letter favorable; aligned with PEAS pharmacy access guarantees" },
      { criterion: "INDECOPI competition review (no adverse opinion)", weight: 15, score: 100, status: "met", evidence: "INDECOPI confirmed no merger control filing required; commercial agreements within bounds of free competition framework" },
      { criterion: "Datos personales (Ley 29733) compliance for prescription data", weight: 20, score: 80, status: "met", evidence: "Privacy impact assessment completed by Estudio Echecopar; consent flows operationalized" },
    ],
    stakeholderFeedback: [
      { name: "Pablo Andrés Yarmuch Fierro", role: "Head of Health Risks", division: "Health Risks", vote: "approve", comment: "Single largest cost lever in EPS book. Pharmacy is 23% of total medical loss ratio — even 8% reduction is transformational.", date: "2026-03-30" },
      { name: "Fernando Ríos Sarmiento", role: "CEO", division: "Enterprise", vote: "approve", comment: "Member experience leap and cost structure improvement in one move. Sets up RIMAC EPS as the digital health benchmark in Peru.", date: "2026-04-01" },
      { name: "Silvana Sarabia Quiroz", role: "CFO", division: "Enterprise", vote: "approve", comment: "ROI 46% with conservative adherence assumptions. Cost-savings basis is verifiable from claims data within 6 months of go-live.", date: "2026-03-31" },
      { name: "Chief Medical Officer", role: "Chief Medical Officer", division: "Health Risks", vote: "approve", comment: "Adherence engine has clinical merit beyond cost — diabetes and hypertension cohorts will see measurable HbA1c and BP improvements.", date: "2026-03-29" },
      { name: "Head of Member Experience", role: "Head of Member Experience", division: "Health Risks", vote: "approve", comment: "Voice of Member surveys consistently rank pharmacy reimbursement complexity as top friction. This eliminates it.", date: "2026-04-02" },
    ],
    pipelineSchedule: [
      { phase: "Phase 1: Inkafarma Integration & Lima Soft Launch", plannedStart: "2026-04-15", plannedEnd: "2026-09-30", dependencies: ["InRetail API access", "DIGEMID certification active"], resourceConflicts: ["Shares mobile dev capacity with Digital Sales Channel"], riskFactors: ["InRetail API SLA performance", "Member onboarding flow completion"], confidence: 85 },
      { phase: "Phase 2: Mifarma + BTL & National Rollout", plannedStart: "2026-10-01", plannedEnd: "2027-03-31", dependencies: ["Phase 1 KPIs hit", "Mifarma technical onboarding"], resourceConflicts: ["EPS support team training capacity"], riskFactors: ["Out-of-Lima pharmacy network coverage gaps", "Adherence model precision in regional cohorts"], confidence: 76 },
      { phase: "Phase 3: PBM Standalone Service & B2B Offer", plannedStart: "2027-04-01", plannedEnd: "2027-12-31", dependencies: ["EPS book at scale", "Corporate health benefit clients ready"], resourceConflicts: ["Sales team capacity Q3 2027"], riskFactors: ["B2B PBM market education", "Pharmacy chain renegotiation leverage"], confidence: 64 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Adherence engine generates real-world evidence dataset that can be commercialized to pharma partners (anonymized) under Ley 29733 compliant framework", impact: "+S/ 1.8M Year 3 data revenue" },
      { type: "improvement", text: "Integrate with MINSA Receta Electrónica national initiative — positions RIMAC as preferred private partner for public health interoperability", impact: "Strategic policy positioning" },
      { type: "opportunity", text: "Diabetes and hypertension cohorts (estimated 78K EPS members) see 14% reduced ER admissions when adherent — feed insight back to wellness coaching", impact: "S/ 2.4M Year 2 hospital cost avoidance" },
      { type: "risk", text: "InRetail commercial leverage post-launch — recommend dual-source guarantee in Phase 1 contract to prevent renegotiation pressure in Year 2", impact: "S/ 900K negotiation risk" },
    ],
    linkedProjects: ["Educational Prevention Program", "RIMAC Habla Claro Initiative"],
    regulatoryImpact: "DIGEMID certified per Resolución Directoral framework for e-prescription. SUSALUD aligned with Plan Esencial de Aseguramiento en Salud (PEAS) and Ley Marco de Aseguramiento Universal en Salud (Ley 29344). INDECOPI competition review favorable. Datos personales compliant per Ley 29733 (Protección de Datos Personales) and DS 003-2013-JUS.",
    nextMilestone: "Inkafarma Lima Soft Launch — May 5, 2026",
  },
  {
    name: "RIMAC Habla Claro Initiative",
    sponsor: "Mario Luis Angel Potestá Martinez — Head of Life Insurance",
    score: 82,
    strategicAlignment: 89,
    governanceStage: "Approved — In Mobilization",
    benefitCategories: [
      { label: "Life & Savings New Premium (Underserved Segment)", value: 4200000, type: "revenue" },
      { label: "Defensoría del Asegurado Complaints Reduction", value: 380000, type: "cost-savings" },
      { label: "Customer Lifetime Value (Trust-Driven Retention)", value: 1900000, type: "revenue" },
      { label: "Brand Equity & Plain-Language Leadership", value: 720000, type: "capability" },
    ],
    investmentBreakdown: [
      { category: "Policy Document Plain-Language Rewrite (Legal + Linguistic Review)", capex: 280000, opex: 95000, year1: 280000, year2: 95000, year3: 95000 },
      { category: "Quechua & Aymara Translation (Lima, Cusco, Puno, Arequipa)", capex: 145000, opex: 80000, year1: 145000, year2: 80000, year3: 80000 },
      { category: "Visual Policy Summaries & Animated Explainers", capex: 220000, opex: 110000, year1: 220000, year2: 110000, year3: 110000 },
      { category: "Branch & Call Center Training Program", capex: 95000, opex: 165000, year1: 95000, year2: 165000, year3: 165000 },
      { category: "Member Self-Service Portal Update", capex: 240000, opex: 75000, year1: 240000, year2: 75000, year3: 75000 },
      { category: "Contingency (10%)", capex: 100000, opex: 0, year1: 100000, year2: 0, year3: 0 },
    ],
    goNoGoCriteria: [
      { criterion: "SBS approval for revised policy wordings (all life/savings products)", weight: 30, score: 80, status: "met", evidence: "SBS Resolución 1928-2019 revised forms submitted; positive informal feedback; formal approval expected May 2026" },
      { criterion: "Defensoría del Asegurado endorsement of plain-language framework", weight: 20, score: 95, status: "met", evidence: "Defensoría issued public commendation; positioned as sector best practice" },
      { criterion: "Quechua/Aymara translation accuracy (academic review)", weight: 15, score: 90, status: "met", evidence: "Universidad Nacional Mayor de San Marcos linguistic department validated Cusco-Quechua and Aymara variants" },
      { criterion: "Branch & call center staff certification (1,200 employees)", weight: 20, score: 70, status: "partial", evidence: "780 of 1,200 certified; on track for August 2026 completion" },
      { criterion: "INDECOPI consumer protection alignment (Código de Protección y Defensa del Consumidor)", weight: 15, score: 100, status: "met", evidence: "INDECOPI workshop participant; framework aligned with Ley 29571 transparency requirements" },
    ],
    stakeholderFeedback: [
      { name: "Mario Luis Angel Potestá Martinez", role: "Head of Life Insurance", division: "Life Insurance", vote: "approve", comment: "Trust is the single biggest blocker for life insurance penetration in Peru. Plain language is the foundation — everything else rests on it.", date: "2026-03-28" },
      { name: "Fernando Ríos Sarmiento", role: "CEO", division: "Enterprise", vote: "approve", comment: "This is the brand commitment of the decade. Defensoría endorsement validates RIMAC's customer-first positioning publicly.", date: "2026-03-30" },
      { name: "Silvana Sarabia Quiroz", role: "CFO", division: "Enterprise", vote: "approve", comment: "Modest investment with strong reputational and complaint-cost ROI. Recommend tracking complaint volume monthly as primary KPI.", date: "2026-03-29" },
      { name: "Head of Customer Experience", role: "Head of Customer Experience", division: "Enterprise", vote: "approve", comment: "Pilot reduced complaint volume by 31% in test branches. National rollout will move our Defensoría ranking from #4 to top 2 in the sector.", date: "2026-03-27" },
      { name: "Head of Compliance", role: "Head of Compliance", division: "Enterprise", vote: "approve", comment: "Plain-language framework reduces legal exposure on policy interpretation disputes. Estoppel risk materially lower with revised wordings.", date: "2026-03-31" },
    ],
    pipelineSchedule: [
      { phase: "Phase 1: Life & Savings Wordings Rewrite + Lima Branches", plannedStart: "2026-04-15", plannedEnd: "2026-08-31", dependencies: ["SBS wordings approval", "Lima branch staff certification"], resourceConflicts: ["Compliance team capacity overlapped with Pharmacy compliance work"], riskFactors: ["SBS approval timing", "Linguistic review iteration"], confidence: 84 },
      { phase: "Phase 2: Health & SCTR Wordings + National Rollout", plannedStart: "2026-09-01", plannedEnd: "2027-02-28", dependencies: ["Phase 1 stable", "Quechua/Aymara branch material distribution"], resourceConflicts: ["Branch operations during training cycles"], riskFactors: ["Regional staff turnover", "Member adoption of new self-service portal"], confidence: 76 },
      { phase: "Phase 3: General Risks Wordings + Continuous Improvement", plannedStart: "2027-03-01", plannedEnd: "2027-09-30", dependencies: ["Phase 2 KPIs validated", "Voice of Member feedback loop operational"], resourceConflicts: ["Legal team capacity for general risks complexity"], riskFactors: ["General risks technical complexity vs plain-language goals", "Reinsurer cooperation on wordings"], confidence: 68 },
    ],
    aiRecommendations: [
      { type: "opportunity", text: "Plain-language framework qualifies for Defensoría 'Sello de Transparencia' designation — first insurer to receive it would gain durable brand asset", impact: "Brand equity +S/ 720K annual" },
      { type: "improvement", text: "Reuse plain-language wordings as training data for AI-assisted policy explanation chatbot — extends Habla Claro principles into self-service", impact: "Call center cost -S/ 340K Year 2" },
      { type: "opportunity", text: "Quechua and Aymara coverage opens MICRO-insurance distribution via Cooperativas in Cusco, Puno, Apurímac — currently underserved by formal insurance", impact: "+S/ 1.6M Year 3 micro-insurance premium" },
      { type: "risk", text: "Sector imitation risk after Year 1 — recommend trademark 'Habla Claro' brand and patent the visual summary methodology to maintain differentiation", impact: "Differentiation defensibility" },
    ],
    linkedProjects: ["RIMAC Digital Pharmacy Integration", "Digital Sales Channel Expansion"],
    regulatoryImpact: "Aligned with SBS Resolución N° 1928-2019 (Reglamento de Pólizas) and Ley 29946 (Contrato de Seguro). Endorsed by Defensoría del Asegurado as sector best practice. INDECOPI Código de Protección y Defensa del Consumidor (Ley 29571) transparency requirements exceeded. Quechua and Aymara provision aligns with Ley 29735 (Lenguas Originarias).",
    nextMilestone: "SBS Wordings Final Approval — May 18, 2026",
  },
];

async function run() {
  console.log(`[seed] Updating ${ENRICHMENTS.length} RIMAC business cases with rich nested data...`);
  const existing = await db.select().from(businessCases).where(eq(businessCases.configId, RIMAC_CONFIG_ID));
  console.log(`[seed] Found ${existing.length} existing RIMAC cases in DB`);

  for (const enrichment of ENRICHMENTS) {
    const target = existing.find(e => e.name === enrichment.name);
    if (!target) {
      console.warn(`[seed] WARN: no DB row for "${enrichment.name}" — skipping`);
      continue;
    }
    await db.update(businessCases).set({
      sponsor: enrichment.sponsor,
      score: enrichment.score,
      strategicAlignment: enrichment.strategicAlignment,
      governanceStage: enrichment.governanceStage,
      benefitCategories: enrichment.benefitCategories,
      investmentBreakdown: enrichment.investmentBreakdown,
      goNoGoCriteria: enrichment.goNoGoCriteria,
      stakeholderFeedback: enrichment.stakeholderFeedback,
      pipelineSchedule: enrichment.pipelineSchedule,
      aiRecommendations: enrichment.aiRecommendations,
      linkedProjects: enrichment.linkedProjects,
      regulatoryImpact: enrichment.regulatoryImpact,
      nextMilestone: enrichment.nextMilestone,
      competitiveContext: null,
    }).where(eq(businessCases.id, target.id));
    console.log(`[seed] Updated: ${enrichment.name}`);
  }

  console.log(`[seed] Done.`);
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
