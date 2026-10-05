// Proposed work packages, not claims of announced Allianz projects.
// The strategic anchors below must exist in this tenant's extracted report facts.
export const ALLIANZ_STREAMS = {
  operations: "Corporate Services & Operations",
  risk: "Regulatory Compliance & Risk Platform",
  digital: "Digital Customer Experience Delivery",
  pcService: "Property-Casualty Policy Servicing",
  pcClaims: "Property-Casualty Claims-to-Settlement",
  climate: "Climate & Resilience Risk Platform",
  lifeSales: "Life & Health Quote-to-Bind",
  lifeService: "Life & Health Policy Servicing",
  lifeBilling: "Life & Health Premium Billing-to-Collections",
  lifeClaims: "Life & Health Claims-to-Settlement",
  investments: "Asset Management Platform",
} as const;

export type AllianzStream = keyof typeof ALLIANZ_STREAMS;
export interface AllianzWorkPackage {
  slug: string;
  name: string;
  division: string;
  stream: AllianzStream;
  anchor: string;
  purpose: string;
  features: [string, string, string];
  measure: string;
  unit: string;
  dependsOn: string[];
}

const growth = "Driving smart growth";
const productivity = "Reinforcing our productivity";
const resilience = "Further strengthening Allianz's resilience";
const ai = "AI Solutions";
const climate = "Strengthening climate adaptation and resilience";
const investment = "Support the transition by insuring and investing in low-carbon solutions";
const customer = "customer data strategy";

export const ALLIANZ_WORK_PACKAGES: AllianzWorkPackage[] = [
  {
    slug: "direct-policy-self-service", name: "Allianz Direct policy self-service and renewal handoff",
    division: "DIV-PC-WSE", stream: "pcService", anchor: growth,
    purpose: "Propose a consistent digital journey for policy changes, renewal decisions and adviser escalation across the Direct business scope.",
    features: ["Policy change eligibility and routing", "Renewal decision and disclosure journey", "Assisted-service handoff with case history"],
    measure: "Policy change requests completed without repeat contact", unit: "%", dependsOn: ["customer-data-consent"],
  },
  {
    slug: "renewal-underwriting-referral", name: "P&C renewal underwriting referral workbench",
    division: "DIV-PC-GSC", stream: "pcService", anchor: productivity,
    purpose: "Propose an exception-led renewal workbench that separates routine policy servicing from underwriting decisions requiring review.",
    features: ["Renewal exception classification", "Underwriter evidence and decision record", "Policyholder notification and referral closure"],
    measure: "Renewal referral turnaround", unit: "days", dependsOn: ["customer-data-consent"],
  },
  {
    slug: "climate-policy-endorsements", name: "Climate-sensitive commercial policy endorsement controls",
    division: "DIV-PC-GL", stream: "pcService", anchor: climate,
    purpose: "Propose consistent handling of commercial cover changes when climate exposures or prevention commitments alter underwriting assumptions.",
    features: ["Exposure-change intake", "Endorsement review and approval trail", "Broker communication and cover reconciliation"],
    measure: "Endorsements with complete exposure-review evidence", unit: "%", dependsOn: ["climate-prevention-alerts"],
  },
  {
    slug: "partner-protection-handoff", name: "Partner protection distribution-to-servicing handoff",
    division: "DIV-PC-WSE", stream: "pcService", anchor: growth,
    purpose: "Propose traceable transfer of policy and customer consent information from partner distribution into post-sale servicing.",
    features: ["Partner policy and consent intake", "Coverage and service entitlement reconciliation", "Complaint and exception ownership routing"],
    measure: "Partner policies with reconciled service entitlements", unit: "%", dependsOn: ["customer-data-consent"],
  },
  {
    slug: "claims-document-triage", name: "Human-reviewed P&C claims document triage",
    division: "DIV-PC-GL", stream: "pcClaims", anchor: ai,
    purpose: "Propose AI-assisted document classification with human review for coverage, liability and settlement decisions; no autonomous claims denial.",
    features: ["Claim-document ingestion and consent controls", "Human-review queue and model explanations", "Settlement evidence and exception audit"],
    measure: "Claim-document triage turnaround", unit: "hours", dependsOn: ["human-led-ai-controls"],
  },
  {
    slug: "catastrophe-claims-routing", name: "Catastrophe claims surge case routing",
    division: "DIV-PC-WSE", stream: "pcClaims", anchor: climate,
    purpose: "Propose catastrophe-event case prioritisation and assessor capacity routing while retaining claimant communications and decision accountability.",
    features: ["Event-linked claim intake", "Assessor capacity and vulnerable-customer routing", "Claimant status and escalation communications"],
    measure: "Catastrophe claims awaiting initial assessment", unit: "count", dependsOn: ["climate-prevention-alerts"],
  },
  {
    slug: "motor-repair-reconciliation", name: "Motor repair network settlement reconciliation",
    division: "DIV-PC-GSC", stream: "pcClaims", anchor: productivity,
    purpose: "Propose matching of authorised repairs, invoices and claim settlement evidence to reduce manual rework and disputed payments.",
    features: ["Repair authorisation and estimate capture", "Invoice-to-authorisation reconciliation", "Settlement exceptions and supplier feedback"],
    measure: "Repair invoices requiring manual reconciliation", unit: "%", dependsOn: [],
  },
  {
    slug: "climate-prevention-alerts", name: "Climate adaptation customer prevention alerts",
    division: "DIV-PC-WSE", stream: "climate", anchor: climate,
    purpose: "Propose consent-aware prevention alerts and customer actions tied to climate exposure, rather than presenting alerts as measured loss reductions.",
    features: ["Exposure and alert eligibility rules", "Customer prevention action journey", "Alert delivery and follow-up evidence"],
    measure: "Eligible customers reached with actionable alerts", unit: "%", dependsOn: ["customer-data-consent"],
  },
  {
    slug: "low-carbon-cover-screening", name: "Low-carbon commercial cover screening",
    division: "DIV-PC-GL", stream: "climate", anchor: investment,
    purpose: "Propose documented sustainability screening for commercial insurance opportunities supporting renewable energy and low-carbon infrastructure.",
    features: ["Opportunity and transition evidence intake", "Sensitive-business screening workflow", "Underwriting decision and rationale register"],
    measure: "Screened opportunities with a recorded decision rationale", unit: "%", dependsOn: [],
  },
  {
    slug: "third-party-exit-testing", name: "Critical third-party service register and exit testing",
    division: "DIV-CO", stream: "risk", anchor: resilience,
    purpose: "Propose a delivery work package for critical supplier inventory, concentration-risk review and tested exit options alongside the existing DORA initiative.",
    features: ["Critical service and supplier inventory", "Concentration and exit-option assessment", "Recovery exercise evidence and remediation"],
    measure: "Critical services with reviewed and exercised exit options", unit: "%", dependsOn: [],
  },
  {
    slug: "protection-gap-suitability", name: "Life protection-gap needs and suitability workbench",
    division: "DIV-LH-GSC", stream: "lifeSales", anchor: growth,
    purpose: "Propose a needs-led adviser journey linking protection gaps to suitable life cover, with explicit review of affordability and disclosures.",
    features: ["Customer protection-needs assessment", "Product suitability and affordability review", "Advice record and application handoff"],
    measure: "Applications with complete suitability evidence", unit: "%", dependsOn: ["customer-data-consent"],
  },
  {
    slug: "life-adviser-handoff", name: "Life adviser proposal-to-application digital handoff",
    division: "DIV-LH-APAC", stream: "lifeSales", anchor: productivity,
    purpose: "Propose reusable proposal and document handoffs so life applications reach underwriting with fewer avoidable missing-information loops.",
    features: ["Proposal and disclosure package", "Application completeness checks", "Underwriting referral and adviser status"],
    measure: "Applications returned for missing information", unit: "%", dependsOn: ["protection-gap-suitability"],
  },
  {
    slug: "annuity-premium-reconciliation", name: "Annuity premium exception and reconciliation workbench",
    division: "DIV-LH-USA", stream: "lifeBilling", anchor: productivity,
    purpose: "Propose reconciliation of annuity premiums, contract allocation and unmatched payment exceptions without implying a reported US implementation.",
    features: ["Premium receipt and contract matching", "Unmatched-payment review queue", "Allocation confirmation and accounting evidence"],
    measure: "Unmatched premium exceptions awaiting resolution", unit: "count", dependsOn: [],
  },
  {
    slug: "contribution-collection-visibility", name: "Life contribution collection and arrears visibility",
    division: "DIV-LH-USA", stream: "lifeBilling", anchor: growth,
    purpose: "Propose clear contribution status, customer notifications and review of arrears exceptions before adverse policy actions.",
    features: ["Contribution schedule and receipt visibility", "Customer notification and assisted resolution", "Arrears review and policy-action controls"],
    measure: "Collection exceptions resolved before policy action", unit: "%", dependsOn: ["annuity-premium-reconciliation"],
  },
  {
    slug: "beneficiary-retirement-servicing", name: "Life beneficiary and retirement servicing journey",
    division: "DIV-LH-USA", stream: "lifeService", anchor: growth,
    purpose: "Propose auditable beneficiary changes and retirement servicing with identity checks, understandable disclosures and adviser escalation.",
    features: ["Identity and beneficiary-change validation", "Retirement service request workflow", "Customer confirmation and audit history"],
    measure: "Servicing requests completed without repeat documentation", unit: "%", dependsOn: ["customer-data-consent"],
  },
  {
    slug: "customer-data-consent", name: "Consent-aware customer data activation",
    division: "DIV-LH-APAC", stream: "digital", anchor: customer,
    purpose: "Propose reusable customer identity, consent and data-quality controls supporting the reported customer data strategy across insurance journeys.",
    features: ["Customer identity and consent lineage", "Journey data-quality and access controls", "Activation approval and customer preference handling"],
    measure: "Activated customer records with valid consent lineage", unit: "%", dependsOn: [],
  },
  {
    slug: "sustainable-mandate-onboarding", name: "Sustainable investment mandate onboarding",
    division: "DIV-AM", stream: "investments", anchor: investment,
    purpose: "Propose a mandate onboarding process that records client sustainability preferences, investment constraints and review responsibilities.",
    features: ["Mandate preferences and constraints intake", "Investment screening and exception review", "Client mandate reporting and approval trail"],
    measure: "Mandates with reconciled sustainability constraints", unit: "%", dependsOn: ["investment-emissions-lineage"],
  },
  {
    slug: "investment-emissions-lineage", name: "Financed-emissions data lineage for investment review",
    division: "DIV-AM", stream: "investments", anchor: investment,
    purpose: "Propose traceable issuer data and coverage disclosures for investment review; distinguish third-party asset-management mandates from proprietary investment targets.",
    features: ["Issuer data and reporting-scope registry", "Data-quality and coverage reconciliation", "Investment review evidence and limitations"],
    measure: "Covered investment records with traceable issuer data", unit: "%", dependsOn: [],
  },
  {
    slug: "human-led-ai-controls", name: "Human-led AI controls and role-based reskilling",
    division: "DIV-CO", stream: "operations", anchor: ai,
    purpose: "Propose controls, human accountability and role-based learning for the AI use cases described by Allianz; separate model evaluation from observed business outcomes.",
    features: ["AI use-case and accountable-owner registry", "Human-review and model evaluation controls", "Role-based training and adoption evidence"],
    measure: "Proposed AI use cases with accountable review controls", unit: "%", dependsOn: ["third-party-exit-testing"],
  },
  {
    slug: "business-master-platform-assurance", name: "Business Master Platform post-implementation assurance",
    division: "DIV-CO", stream: "operations", anchor: "Business Master Platform",
    purpose: "Propose an assurance work package around the report's post-implementation review focus, without asserting a new group-wide platform rollout.",
    features: ["Control and process conformance evidence", "Exception remediation and accountable ownership", "Post-implementation assurance sign-off"],
    measure: "Review exceptions with accepted remediation evidence", unit: "%", dependsOn: ["third-party-exit-testing"],
  },
  {
    slug: "life-claims-beneficiary-evidence", name: "Life claim beneficiary evidence and settlement handoff",
    division: "DIV-LH-GL", stream: "lifeClaims", anchor: productivity,
    purpose: "Propose coordinated beneficiary evidence collection and reviewed settlement handoffs that reduce repeat requests without weakening claims controls.",
    features: ["Beneficiary and claim evidence checklist", "Human-reviewed eligibility and exceptions", "Settlement confirmation and customer communication"],
    measure: "Life claims returned for repeat beneficiary evidence", unit: "%", dependsOn: ["beneficiary-retirement-servicing"],
  },
  {
    slug: "health-claims-review-routing", name: "Life and health claims human-review routing",
    division: "DIV-LH-GL", stream: "lifeClaims", anchor: ai,
    purpose: "Propose assisted document routing and human review for complex life and health claims, retaining accountable coverage decisions and sensitive-data controls.",
    features: ["Sensitive claim-data intake controls", "Review routing and documented decisions", "Claimant escalation and settlement evidence"],
    measure: "Complex claims awaiting accountable review", unit: "count", dependsOn: ["human-led-ai-controls"],
  },
];

/** Only retired, explicitly modeled floor rows are eligible for link repair. */
export function modeledAllianzStream(project: {
  id: string; name: string; description?: string | null; divisionId?: string | null;
}): AllianzStream | null {
  if (!/-segproj-\d+$/.test(project.id) || !project.description?.includes("Modeled portfolio initiative")) return null;
  if (/Cloud Modernization|AI-Powered Operations/.test(project.name)) return "operations";
  if (/Cybersecurity/.test(project.name)) return "risk";
  if (/Data & Analytics|Customer Experience/.test(project.name)) return "digital";
  if (/ESG & Compliance/.test(project.name)) return "climate";
  if (/Process Automation/.test(project.name)) {
    if (project.divisionId?.includes("DIV-LH-")) return "lifeService";
    if (project.divisionId?.endsWith("DIV-AM")) return "investments";
    return project.divisionId?.includes("DIV-PC-") ? "pcService" : null;
  }
  if (/Digital Transformation/.test(project.name)) return project.divisionId?.includes("DIV-LH-") ? "lifeService" : null;
  return null;
}