export const PACIFICO_CONFIG_ID = "dfee7b2f-be10-4c0c-8aca-a64a39987714";

export const PACIFICO_REPORTS = {
  integrated2025:
    "https://www.pacifico.com.pe/documents/28730/195143110/Memoria+2025.pdf/683b04b6-7896-8764-54b6-dfa803a7692e",
  integrated2024:
    "https://www.pacifico.com.pe/documents/28730/151929053/Memoria+integrada+2024.pdf/74e4c16c-e4b2-e36c-b522-cdaebf9c91cf",
  responsibleInvestment2025:
    "https://pacifico.com.pe/documents/28730/209427323/SPac%C3%ADfico_Informe_IR_2025_V3.pdf/75b75d95-6372-a957-d4e9-6405650e4e3b",
} as const;

export type PacificoDivisionKey = "general" | "life" | "health";

export type PacificoProspectiveCaseSpec = {
  slug: string;
  name: string;
  division: PacificoDivisionKey;
  category: string;
  purpose: string;
  reportBasis: string;
  reportUrl: string;
  features: [string, string, string];
  measure: string;
  investmentM: number;
  annualGrossBenefitM: number;
  annualOperatingCostM: number;
  strategicFit: number;
  controlReadiness: number;
  deliveryReadiness: number;
  measurementReadiness: number;
  startMonth: number;
  durationMonths: number;
  firstRisk: string;
  firstRiskMitigation: string;
  secondRisk: string;
  secondRiskMitigation: string;
  dependencies: [string, string];
};

export const PACIFICO_PROSPECTIVE_CASES: PacificoProspectiveCaseSpec[] = [
  {
    slug: "sme-multirisk-digital-underwriting",
    name: "SME Multi-risk Digital Underwriting and Renewal",
    division: "general",
    category: "Small-business insurance",
    purpose:
      "Proposed work to streamline broker and digital quote-to-bind, renewal, and risk-improvement journeys for small-business multi-risk cover. The 2024 report describes SME multi-risk products and digital distribution; this case is a follow-on proposal, not a reported Pacífico initiative.",
    reportBasis:
      "2024 Integrated Report: SME multi-risk covers and digital/e-commerce distribution; 2025 Integrated Report: growth, convenience and customer-experience priorities.",
    reportUrl: PACIFICO_REPORTS.integrated2024,
    features: [
      "SME risk profile and quote rules",
      "Broker and digital renewal workflow",
      "Risk-improvement follow-up",
    ],
    measure: "Quote-to-bind time and renewal retention",
    investmentM: 7.2,
    annualGrossBenefitM: 3.4,
    annualOperatingCostM: 0.9,
    strategicFit: 86,
    controlReadiness: 62,
    deliveryReadiness: 64,
    measurementReadiness: 58,
    startMonth: 1,
    durationMonths: 12,
    firstRisk: "SME exposure data may be incomplete across broker submissions",
    firstRiskMitigation: "Set minimum evidence rules and pilot with a small broker cohort before broader release.",
    secondRisk: "Digital uptake may shift business from existing channels without increasing retention",
    secondRiskMitigation: "Measure incremental conversion and renewal retention against a finance-approved baseline.",
    dependencies: ["commercial-property-climate-prevention", "motor-repair-settlement"],
  },
  {
    slug: "motor-repair-settlement",
    name: "Motor Repair Network Estimate and Settlement",
    division: "general",
    category: "Claims operations",
    purpose:
      "Proposed extension from fast claim notification to repair estimates, approved workshop hand-offs, and settlement status. The 2025 report says half of minor auto claims are declared in under five minutes and one-click flows reduce payment from days to hours; this proposal focuses on the next repair-and-settlement steps.",
    reportBasis:
      "2025 Integrated Report: minor auto-claim notification and one-click payment improvements; efficiency and customer-experience priorities.",
    reportUrl: PACIFICO_REPORTS.integrated2025,
    features: [
      "Repair estimate and document capture",
      "Workshop assignment and status updates",
      "Settlement exception handling",
    ],
    measure: "Claim cycle time and repeat-contact rate",
    investmentM: 5.8,
    annualGrossBenefitM: 2.9,
    annualOperatingCostM: 0.7,
    strategicFit: 88,
    controlReadiness: 68,
    deliveryReadiness: 70,
    measurementReadiness: 66,
    startMonth: 2,
    durationMonths: 10,
    firstRisk: "Workshop estimate quality and service levels may vary by location",
    firstRiskMitigation: "Define estimate evidence, service-level reporting, and an exception route before piloting.",
    secondRisk: "Automated settlement could mishandle coverage exceptions",
    secondRiskMitigation: "Keep human approval for exceptions and audit a representative sample of straight-through cases.",
    dependencies: ["sme-multirisk-digital-underwriting", "eps-provider-quality-coordination"],
  },
  {
    slug: "commercial-property-climate-prevention",
    name: "Commercial Property Climate Exposure and Prevention",
    division: "general",
    category: "Property risk and resilience",
    purpose:
      "Proposed pilot to improve property exposure data, identify flood and severe-weather concentration, and offer prevention actions to selected commercial policyholders. The annual and responsible-investment reports document climate-risk and portfolio measurement work; they do not announce this project.",
    reportBasis:
      "2025 Integrated Report: climate-risk and resilience disclosures; 2025 Responsible Investment Report: portfolio climate measurement and ESG analysis.",
    reportUrl: PACIFICO_REPORTS.responsibleInvestment2025,
    features: [
      "Commercial property exposure data",
      "Flood and severe-weather screening",
      "Policyholder prevention recommendations",
    ],
    measure: "Exposure data completeness and preventable-loss indicators",
    investmentM: 4.6,
    annualGrossBenefitM: 1.9,
    annualOperatingCostM: 0.7,
    strategicFit: 78,
    controlReadiness: 55,
    deliveryReadiness: 56,
    measurementReadiness: 48,
    startMonth: 3,
    durationMonths: 14,
    firstRisk: "Location and construction data may not support reliable property-level screening",
    firstRiskMitigation: "Validate data quality and geographic coverage before using exposure scores in underwriting.",
    secondRisk: "Prevention benefits may be difficult to separate from normal claims variation",
    secondRiskMitigation: "Use a defined pilot cohort and a documented comparison method approved by actuarial and finance teams.",
    dependencies: ["sme-multirisk-digital-underwriting", "eps-complex-care-navigation"],
  },
  {
    slug: "renta-particular-retirement-service",
    name: "Renta Particular Retirement Guidance and Servicing",
    division: "life",
    category: "Retirement and annuities",
    purpose:
      "Proposed digital guidance and servicing for Renta Particular customers, covering product comparison, application progress, beneficiary details, and post-sale service. The 2025 report identifies Renta Particular as a growing Life product; the proposed experience and returns are planning assumptions.",
    reportBasis:
      "2025 Integrated Report: growth in Private Annuity/Renta Particular and the company's experience and convenient-distribution priorities.",
    reportUrl: PACIFICO_REPORTS.integrated2025,
    features: [
      "Retirement needs and product comparison",
      "Application and document status",
      "Policy servicing and beneficiary updates",
    ],
    measure: "Application completion and servicing resolution time",
    investmentM: 5.1,
    annualGrossBenefitM: 2.6,
    annualOperatingCostM: 0.6,
    strategicFit: 84,
    controlReadiness: 60,
    deliveryReadiness: 61,
    measurementReadiness: 56,
    startMonth: 4,
    durationMonths: 11,
    firstRisk: "Retirement guidance could be interpreted as personalized financial advice",
    firstRiskMitigation: "Define advice boundaries, disclosures, suitability controls, and escalation to licensed specialists.",
    secondRisk: "Application improvements may not translate into persistency or profitable growth",
    secondRiskMitigation: "Track completion, persistency, and contribution margin separately; validate assumptions with actuarial and finance teams.",
    dependencies: ["vida-individual-suitability-onboarding", "vida-credito-coverage-continuity"],
  },
  {
    slug: "vida-individual-suitability-onboarding",
    name: "Vida Individual Suitability and Digital Onboarding",
    division: "life",
    category: "Individual life and savings",
    purpose:
      "Proposed guided onboarding for individual life and savings products, with clearer needs capture, suitability checks, and application follow-through. The 2024 and 2025 reports describe individual-life product development and customer-experience priorities; this project is a proposal, not a disclosed commitment.",
    reportBasis:
      "2024 and 2025 Integrated Reports: individual-life product growth and product diversification, experience, and convenient distribution priorities.",
    reportUrl: PACIFICO_REPORTS.integrated2024,
    features: [
      "Needs capture and coverage explanation",
      "Suitability and disclosure checkpoints",
      "Application follow-through and servicing",
    ],
    measure: "Suitable application completion and early policy persistency",
    investmentM: 6.4,
    annualGrossBenefitM: 3.2,
    annualOperatingCostM: 0.8,
    strategicFit: 85,
    controlReadiness: 64,
    deliveryReadiness: 63,
    measurementReadiness: 61,
    startMonth: 5,
    durationMonths: 13,
    firstRisk: "Simplified journeys could omit suitability or product-disclosure evidence",
    firstRiskMitigation: "Make required suitability and disclosure checks explicit, testable, and auditable in every channel.",
    secondRisk: "Sales conversion targets may conflict with suitability outcomes",
    secondRiskMitigation: "Measure suitability and persistency alongside conversion; do not optimize on volume alone.",
    dependencies: ["renta-particular-retirement-service", "vida-credito-coverage-continuity"],
  },
  {
    slug: "vida-credito-coverage-continuity",
    name: "Vida Crédito Partner Renewal and Coverage Continuity",
    division: "life",
    category: "Credit life",
    purpose:
      "Proposed partner workflow to improve coverage continuity, policy changes, and renewal communications for Vida Crédito customers. The 2025 report identifies Vida Crédito among growing Life products; the project is a prospective case rather than a reported initiative.",
    reportBasis:
      "2025 Integrated Report: growth in Life Credit/Vida Crédito and strategic-partner distribution; 2025 priorities for convenient distribution and customer experience.",
    reportUrl: PACIFICO_REPORTS.integrated2025,
    features: [
      "Partner eligibility and coverage exchange",
      "Renewal and coverage-change journey",
      "Reconciliation and exception controls",
    ],
    measure: "Coverage continuity and partner reconciliation exceptions",
    investmentM: 4.2,
    annualGrossBenefitM: 2.5,
    annualOperatingCostM: 0.6,
    strategicFit: 82,
    controlReadiness: 70,
    deliveryReadiness: 69,
    measurementReadiness: 67,
    startMonth: 6,
    durationMonths: 9,
    firstRisk: "Partner data exchange may create duplicate or mismatched policy records",
    firstRiskMitigation: "Agree identifiers, reconciliation tolerances, and exception ownership before connecting a partner.",
    secondRisk: "Customer communications may not reflect policy or lender event timing",
    secondRiskMitigation: "Pilot timing rules with one partner and require customer-language and compliance review.",
    dependencies: ["vida-individual-suitability-onboarding", "sme-multirisk-digital-underwriting"],
  },
  {
    slug: "eps-member-onboarding-navigation",
    name: "EPS Corporate Member Onboarding and Benefits Navigation",
    division: "health",
    category: "EPS member experience",
    purpose:
      "Proposed employer and member onboarding that explains benefits, routes members to appropriate care, and reduces avoidable support hand-offs. The 2025 report states EPS premiums grew 5.2% and market share reached 42.3%; the proposed service is not reported as an existing program.",
    reportBasis:
      "2025 Integrated Report: EPS premium growth, market share, and health-segment context; company experience and efficiency priorities.",
    reportUrl: PACIFICO_REPORTS.integrated2025,
    features: [
      "Employer enrollment and member activation",
      "Coverage and benefits navigation",
      "Care routing and support hand-off",
    ],
    measure: "Member activation and first-contact resolution",
    investmentM: 5.5,
    annualGrossBenefitM: 2.5,
    annualOperatingCostM: 0.8,
    strategicFit: 87,
    controlReadiness: 61,
    deliveryReadiness: 62,
    measurementReadiness: 59,
    startMonth: 7,
    durationMonths: 12,
    firstRisk: "Coverage and provider information may differ by employer plan",
    firstRiskMitigation: "Create plan-level content ownership and validate benefit details before member release.",
    secondRisk: "Care navigation could expose sensitive health information across channels",
    secondRiskMitigation: "Complete privacy, consent, access-control, and clinical-content reviews before pilot.",
    dependencies: ["eps-provider-quality-coordination", "eps-complex-care-navigation"],
  },
  {
    slug: "eps-complex-care-navigation",
    name: "EPS Complex-care Coordination and Follow-up",
    division: "health",
    category: "Care coordination",
    purpose:
      "Proposed coordination for selected chronic and high-cost care pathways, connecting member outreach, appointment follow-up, and care-team hand-offs. This is a future opportunity aligned with EPS growth and customer experience, not a reported clinical program.",
    reportBasis:
      "2025 Integrated Report: EPS growth and customer-experience priorities; 2025 report describes Pacífico's health-business context.",
    reportUrl: PACIFICO_REPORTS.integrated2025,
    features: [
      "Care-pathway eligibility and consent",
      "Appointment and follow-up coordination",
      "Escalation and outcome reporting",
    ],
    measure: "Follow-up completion and avoidable care hand-offs",
    investmentM: 8.2,
    annualGrossBenefitM: 3.8,
    annualOperatingCostM: 1.0,
    strategicFit: 83,
    controlReadiness: 54,
    deliveryReadiness: 55,
    measurementReadiness: 52,
    startMonth: 8,
    durationMonths: 15,
    firstRisk: "Clinical segmentation or outreach may be inappropriate without validated care protocols",
    firstRiskMitigation: "Require clinical ownership, consent rules, and a small supervised pilot before scaling.",
    secondRisk: "Outcome attribution may be confounded by case mix and provider availability",
    secondRiskMitigation: "Define cohort criteria and comparison measures with clinical, actuarial, and finance reviewers.",
    dependencies: ["eps-member-onboarding-navigation", "eps-provider-quality-coordination"],
  },
  {
    slug: "eps-provider-quality-coordination",
    name: "EPS Provider Quality and Capacity Coordination",
    division: "health",
    category: "Provider network",
    purpose:
      "Proposed provider scorecards and planned-care capacity coordination to help EPS manage access, quality, and referral exceptions as the health business grows. The 2025 report provides segment context; it does not announce this project.",
    reportBasis:
      "2025 Integrated Report: EPS premium growth and 42.3% market share; 2025 strategic priorities for efficiency and customer experience.",
    reportUrl: PACIFICO_REPORTS.integrated2025,
    features: [
      "Provider access and quality measures",
      "Planned-care capacity and referral view",
      "Contract and service-level follow-up",
    ],
    measure: "Referral completion and provider access reliability",
    investmentM: 5.9,
    annualGrossBenefitM: 2.8,
    annualOperatingCostM: 0.8,
    strategicFit: 80,
    controlReadiness: 58,
    deliveryReadiness: 57,
    measurementReadiness: 55,
    startMonth: 9,
    durationMonths: 12,
    firstRisk: "Provider quality measures may be inconsistent across the network",
    firstRiskMitigation: "Agree definitions, data lineage, and provider-level validation before comparing performance.",
    secondRisk: "Capacity indicators may not represent real-time appointment availability",
    secondRiskMitigation: "Label data freshness, start with a limited provider cohort, and keep referral decisions reviewable.",
    dependencies: ["eps-member-onboarding-navigation", "eps-complex-care-navigation"],
  },
];

export type PacificoGoNoGoSignal =
  | "strategicFit"
  | "financial"
  | "controlReadiness"
  | "deliveryReadiness"
  | "measurementReadiness";

export type PacificoGoNoGoGate = {
  criterion: string;
  signal: PacificoGoNoGoSignal;
  weight: number;
  evidence?: string;
};

export const PACIFICO_GO_NO_GO_PROFILES: Record<string, PacificoGoNoGoGate[]> = {
  "sme-multirisk-digital-underwriting": [
    { criterion: "SME quote-to-bind and renewal demand", signal: "strategicFit", weight: 20 },
    { criterion: "Incremental premium and retention economics", signal: "financial", weight: 25 },
    { criterion: "Underwriting appetite and broker evidence", signal: "controlReadiness", weight: 25, evidence: "Confirm delegated underwriting limits, minimum property evidence, and broker-submission quality before pilot." },
    { criterion: "Broker cohort and digital integration readiness", signal: "deliveryReadiness", weight: 15, evidence: "A broker cohort and integration owner are proposed; neither has been assigned." },
    { criterion: "Quote time and renewal baseline", signal: "measurementReadiness", weight: 15, evidence: "Record quote-to-bind time and renewal retention by channel before setting a target." },
  ],
  "motor-repair-settlement": [
    { criterion: "Motor claim hand-off experience", signal: "strategicFit", weight: 20 },
    { criterion: "Repair-to-settlement cost and cycle-time case", signal: "financial", weight: 25 },
    { criterion: "Coverage exceptions and payment audit", signal: "controlReadiness", weight: 25, evidence: "Preserve human review for coverage exceptions and audit a sample of automated settlements." },
    { criterion: "Workshop network and estimate readiness", signal: "deliveryReadiness", weight: 15, evidence: "Validate participating workshops, estimate standards, and service-level reporting before pilot." },
    { criterion: "Claim-cycle and repeat-contact baseline", signal: "measurementReadiness", weight: 15, evidence: "Separate existing fast notification/payment results from the proposed repair-stage measures." },
  ],
  "commercial-property-climate-prevention": [
    { criterion: "Climate resilience in commercial property", signal: "strategicFit", weight: 20 },
    { criterion: "Loss-prevention value versus pilot cost", signal: "financial", weight: 20 },
    { criterion: "Actuarial model validation and underwriting use", signal: "controlReadiness", weight: 25, evidence: "Validate exposure inputs and model use before any underwriting or pricing decision." },
    { criterion: "Location data and pilot cohort readiness", signal: "deliveryReadiness", weight: 20, evidence: "Confirm geographic coverage, construction attributes, and a policyholder cohort for the pilot." },
    { criterion: "Exposure and loss comparison baseline", signal: "measurementReadiness", weight: 15, evidence: "Agree a comparison design with Actuarial and Finance; do not infer avoided losses from modeled exposure." },
  ],
  "renta-particular-retirement-service": [
    { criterion: "Retirement-product growth and customer need", signal: "strategicFit", weight: 20 },
    { criterion: "Renta Particular conversion and servicing economics", signal: "financial", weight: 20 },
    { criterion: "Advice boundary, suitability, and disclosures", signal: "controlReadiness", weight: 25, evidence: "Confirm whether each journey step is information or advice and retain required suitability evidence." },
    { criterion: "Application and beneficiary-service readiness", signal: "deliveryReadiness", weight: 15, evidence: "Map the application, beneficiary-change, and post-sale service hand-offs before build." },
    { criterion: "Completion and persistency baseline", signal: "measurementReadiness", weight: 20, evidence: "Establish application completion and policy persistency by product before defining improvement targets." },
  ],
  "vida-individual-suitability-onboarding": [
    { criterion: "Individual-life product diversification", signal: "strategicFit", weight: 20 },
    { criterion: "Protection and savings contribution model", signal: "financial", weight: 20 },
    { criterion: "Suitability, disclosure, and customer outcomes", signal: "controlReadiness", weight: 25, evidence: "Require product-specific suitability, disclosure, and conduct review across both agent and digital channels." },
    { criterion: "Digital channel and agent hand-off readiness", signal: "deliveryReadiness", weight: 15, evidence: "Test channel hand-offs and exception ownership with representative life applications." },
    { criterion: "Application quality and policy persistency baseline", signal: "measurementReadiness", weight: 20, evidence: "Set a baseline for suitable completion and early persistency; conversion alone is not a success measure." },
  ],
  "vida-credito-coverage-continuity": [
    { criterion: "Vida Crédito growth and coverage continuity", signal: "strategicFit", weight: 20 },
    { criterion: "Partner renewal and contribution economics", signal: "financial", weight: 25 },
    { criterion: "Policy identity and reconciliation controls", signal: "controlReadiness", weight: 25, evidence: "Agree policy identifiers, reconciliation tolerances, correction ownership, and customer-notice controls." },
    { criterion: "Partner exchange and exception readiness", signal: "deliveryReadiness", weight: 15, evidence: "Pilot one partner integration and define ownership for unmatched or late-arriving policy events." },
    { criterion: "Coverage continuity and reconciliation baseline", signal: "measurementReadiness", weight: 15, evidence: "Measure continuity and reconciliation exceptions by partner before setting service targets." },
  ],
  "eps-member-onboarding-navigation": [
    { criterion: "EPS member access and onboarding experience", signal: "strategicFit", weight: 20 },
    { criterion: "Activation and service-efficiency economics", signal: "financial", weight: 20 },
    { criterion: "Health-data consent and privacy controls", signal: "controlReadiness", weight: 25, evidence: "Validate plan-level content, consent, access, and handling of sensitive health information." },
    { criterion: "Employer enrollment and support capacity", signal: "deliveryReadiness", weight: 20, evidence: "Confirm employer data owners, enrollment windows, and member-support capacity for the pilot." },
    { criterion: "Activation and first-contact baseline", signal: "measurementReadiness", weight: 15, evidence: "Measure activation and first-contact resolution by plan before defining success." },
  ],
  "eps-complex-care-navigation": [
    { criterion: "EPS care navigation and member outcomes", signal: "strategicFit", weight: 20 },
    { criterion: "Care-coordination benefit against service cost", signal: "financial", weight: 20 },
    { criterion: "Clinical governance, consent, and safety review", signal: "controlReadiness", weight: 30, evidence: "Obtain clinical ownership, consent rules, escalation pathways, and a supervised pilot protocol." },
    { criterion: "Care-team and provider capacity for pilot", signal: "deliveryReadiness", weight: 15, evidence: "Confirm care-team capacity and provider participation for the selected pathway." },
    { criterion: "Follow-up and avoidable hand-off baseline", signal: "measurementReadiness", weight: 15, evidence: "Define cohort and comparison measures with Clinical, Actuarial, and Finance before attributing outcomes." },
  ],
  "eps-provider-quality-coordination": [
    { criterion: "Provider access and EPS service quality", signal: "strategicFit", weight: 20 },
    { criterion: "Referral completion and service-cost model", signal: "financial", weight: 20 },
    { criterion: "Provider data definitions and contract controls", signal: "controlReadiness", weight: 25, evidence: "Agree provider-level data definitions, lineage, contract terms, and review rights." },
    { criterion: "Network coverage and capacity-data readiness", signal: "deliveryReadiness", weight: 20, evidence: "Validate provider coverage and data freshness before using capacity indicators to route care." },
    { criterion: "Referral completion and access baseline", signal: "measurementReadiness", weight: 15, evidence: "Set a provider and referral baseline; distinguish measured appointment availability from stale capacity feeds." },
  ],
};

export type PacificoCashflowYear = { year: number; grossBenefitM: number; operatingCostM: number; netBenefitM: number };

export function calculatePacificoCaseFinancials(spec: Pick<
  PacificoProspectiveCaseSpec,
  "investmentM" | "annualGrossBenefitM" | "annualOperatingCostM"
>) {
  const ramp = [0.4, 0.7, 0.9, 1, 1];
  const years: PacificoCashflowYear[] = ramp.map((factor, index) => ({
    year: index + 1,
    grossBenefitM: spec.annualGrossBenefitM * factor,
    operatingCostM: spec.annualOperatingCostM,
    netBenefitM: spec.annualGrossBenefitM * factor - spec.annualOperatingCostM,
  }));
  const totalNetBenefitsM = years.reduce((sum, year) => sum + year.netBenefitM, 0);
  const roiPct = ((totalNetBenefitsM - spec.investmentM) / spec.investmentM) * 100;
  const npvM = years.reduce((sum, year) => sum + year.netBenefitM / 1.1 ** year.year, -spec.investmentM);
  let cumulative = 0;
  let paybackMonths: number | null = null;
  for (const year of years) {
    const prior = cumulative;
    cumulative += year.netBenefitM;
    if (prior < spec.investmentM && cumulative >= spec.investmentM && year.netBenefitM > 0) {
      paybackMonths = (year.year - 1 + (spec.investmentM - prior) / year.netBenefitM) * 12;
      break;
    }
  }
  const npvAt = (rate: number) =>
    years.reduce((sum, year) => sum + year.netBenefitM / (1 + rate) ** year.year, -spec.investmentM);
  let low = -0.95;
  let high = 2;
  while (npvAt(high) > 0 && high < 1024) high *= 2;
  const irrPct = npvAt(low) > 0 && npvAt(high) <= 0
    ? (() => {
        for (let i = 0; i < 100; i++) {
          const middle = (low + high) / 2;
          if (npvAt(middle) > 0) low = middle;
          else high = middle;
        }
        return ((low + high) / 2) * 100;
      })()
    : null;
  return { years, totalNetBenefitsM, roiPct, npvM, irrPct, paybackMonths };
}
