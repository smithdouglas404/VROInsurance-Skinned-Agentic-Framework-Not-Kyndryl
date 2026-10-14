// User-supplied request lists are reusable controls, not proof that a deal
// completed diligence or that a suggested target is approved company policy.
export const imoCadence = [
  "Proposed PMI cadence: weekly Steering Committee; daily IMO standups during Days 1–30, then bi-weekly workstream synchronization.",
  "Proposed synergy cadence: weekly owner review, monthly financial steering review, quarterly Board reporting.",
  "Escalation playbook: functional lead within 48 hours; cross-functional blockers to IMO within 24 hours; strategic/security risks immediately to Steering Committee. Monetary thresholds require company approval.",
];

const diligenceRows = [
  ["Corporate & Legal", "Constitution and governance", "Incorporation, bylaws, organizational charts, board and shareholder minutes.", "General Counsel"],
  ["Corporate & Legal", "Ownership and capitalization", "Cap table, equity awards, options, warrants, voting rights and subsidiaries.", "General Counsel"],
  ["Corporate & Legal", "Litigation and disputes", "Pending/threatened litigation, settlements, investigations and contingent obligations.", "General Counsel"],
  ["Corporate & Legal", "Material contracts", "Customer, supplier, partnership, financing and change-of-control/assignment provisions.", "General Counsel"],
  ["Corporate & Legal", "Compliance and permits", "Operating licenses, regulatory approvals, privacy, export controls and compliance history.", "Chief Compliance Officer"],
  ["Finance & Accounting", "Financial statements and interim accounts", "Three to five years of audited statements, management accounts and latest interim results.", "CFO / Controller"],
  ["Finance & Accounting", "Quality of earnings", "Normalize one-offs, revenue recognition, EBITDA adjustments and accounting policies.", "Finance Diligence Lead"],
  ["Finance & Accounting", "Debt and working capital", "Debt-like items, covenants, cash, receivables/payables, working-capital peg and seasonality.", "Treasurer"],
  ["Finance & Accounting", "Forecasts and budgets", "Business plans, assumptions, forecast-to-actual bridges and capital requirements.", "FP&A Lead"],
  ["Finance & Accounting", "Tax exposure", "Returns, audits, jurisdictions, transfer pricing, tax assets and transaction tax structure.", "Tax Lead"],
  ["Commercial & Sales", "Customers and retention", "Concentration, contracts, renewals, churn, service performance and account profitability.", "Chief Revenue Officer"],
  ["Commercial & Sales", "Sales pipeline", "Pipeline quality, bookings, win/loss analysis, sales incentives and channel overlap.", "Sales Operations Lead"],
  ["Commercial & Sales", "Market and pricing", "Market position, competitors, pricing/discount practices and growth assumptions.", "Commercial Diligence Lead"],
  ["Technology & IP", "Intellectual property ownership", "Patents, trademarks, copyrights, trade secrets, assignment and chain of title.", "General Counsel / CTO"],
  ["Technology & IP", "Architecture and technical debt", "Systems inventory, integrations, scalability, cloud infrastructure and technical debt.", "CTO"],
  ["Technology & IP", "Software and licensing", "Software agreements, open-source obligations, SaaS licenses and portability.", "CIO / Legal"],
  ["Technology & IP", "Cybersecurity and continuity", "Security controls, penetration tests, incidents, access, backups and disaster recovery.", "CISO"],
  ["People & HR", "Workforce and critical talent", "Employee census, leadership dependencies, roles, locations and retention risk.", "Chief People Officer"],
  ["People & HR", "Employment and executive agreements", "Employment terms, severance, restrictive covenants and change-of-control obligations.", "HR / Legal"],
  ["People & HR", "Benefits, equity and HR compliance", "Compensation, pension/benefits, equity plans, labor relations and HR compliance.", "HR Lead"],
  ["Operations & Supply Chain", "Suppliers and continuity", "Vendor concentration, critical dependencies, contracts and change-of-control clauses.", "Head of Operations"],
  ["Operations & Supply Chain", "Inventory and logistics", "Inventory quality, obsolescence, logistics capacity, service levels and resilience.", "Supply Chain Lead"],
  ["Operations & Supply Chain", "Quality and operating controls", "Manufacturing/service quality, maintenance, safety controls and operating capacity.", "Operations Lead"],
  ["Real Estate & Facilities", "Property and leases", "Leases, titles, mortgages, liens, environmental/property assessments and exit obligations.", "Facilities / Legal"],
  ["Real Estate & Facilities", "Fixed assets and equipment", "Asset register, condition, ownership, maintenance and replacement requirements.", "Asset Management Lead"],
  ["EHS & ESG", "Environmental liabilities", "Phase I/II assessments, permits, hazardous materials, spills and remediation obligations.", "Environmental Lead"],
  ["EHS & ESG", "Safety and workforce practices", "OSHA/regulatory records, injury rates, worker protections and DEI disclosures.", "EHS / HR Lead"],
  ["EHS & ESG", "Sustainability and carbon boundaries", "ESG claims, emissions inventories, reporting boundaries, assurance and transition obligations.", "Sustainability Lead"],
];

const integrationRows = [
  ["IMO & Governance", "VP Integration / Chief of Staff", "Finalize IMO charter, decision rights, risk register and baseline dashboard.", "Establish weekly Steering Committee reporting and issue tracking.", "Audit synergy forecasts against the underwriting thesis.", "Transfer long-term initiatives to named BAU owners; complete retrospective and formal IMO closeout."],
  ["People & HR", "Chief People Officer", "Secure critical-talent retention agreements and Day 1 communication kits.", "Complete key-talent stay interviews and culture baseline survey.", "Align roles, compensation bands, benefits and target organization.", "Launch integrated performance management and HRIS; evidence workforce handoff."],
  ["Go-To-Market", "Chief Revenue Officer", "Prepare joint customer/partner announcements and approved Day 1 sales messaging.", "Contact priority accounts; resolve territory overlap and renewal escalation paths.", "Deliver cross-sell enablement and harmonize pricing, discounts and incentives.", "Roll out approved unified branding and joint commercial plans."],
  ["Finance & Accounting", "CFO / VP Finance", "Confirm signing authorities, payroll continuity and cash/wire approval controls.", "Reconcile banks, align close calendars and map charts of accounts.", "Integrate expense controls and agree tax consolidation approach.", "Produce consolidated monthly financial and Board reports; approve finance handoff."],
  ["IT & Cybersecurity", "CIO / CISO", "Enable communications and identity access; secure endpoints and isolate unassessed networks.", "Complete security assessment, systems inventory and technical-debt register.", "Approve target architecture and consolidate selected duplicate software.", "Execute tested migration/domain consolidation with validation and rollback evidence."],
  ["Operations & Supply Chain", "Head of Operations", "Map critical vendors, business continuity dependencies and joint contacts.", "Review duplicate contracts and procurement quick wins without disrupting service.", "Renegotiate approved vendor categories and capture source-backed savings.", "Optimize logistics/facilities only after operational readiness and accountable BAU acceptance."],
];
const windows = ["Pre-close to Day 1", "Days 2–30", "Days 31–60", "Days 61–100"];
export const mnaChecklistTemplates = [
  ...diligenceRows.map(([section, title, description, ownerRole], i) => ({
    phase: "due_diligence", templateKey: `dd-${i + 1}`, section, title, description, ownerRole,
    priority: ["Corporate & Legal", "Finance & Accounting", "Technology & IP"].includes(section) ? "high" : "medium",
    targetWindow: "Before close / as agreed", successMeasure: "Evidence reviewed and disposition recorded", proposedTarget: null,
  })),
  ...integrationRows.flatMap(([section, ownerRole, ...steps], i) => steps.map((description, phase) => ({
    phase: "post_merger", templateKey: `pmi-${i + 1}-${phase + 1}`, section,
    title: `${section}: ${windows[phase]}`, description, ownerRole,
    priority: phase === 0 ? "high" : "medium", targetWindow: windows[phase],
    successMeasure: "Owner acceptance and completion evidence recorded", proposedTarget: null,
  }))),
  ...[
    ["People & HR", "Critical talent retention", "Chief People Officer", ">90% of identified critical talent retained", "Bi-weekly"],
    ["Go-To-Market", "Customer retention", "Chief Revenue Officer", ">95% net revenue retention; confirm account cohort and period", "Monthly"],
    ["Finance & Accounting", "Cost synergy realization", "CFO / IMO Lead", "At least 40% of Year 1 run-rate cost synergies achieved", "Monthly"],
    ["Go-To-Market", "Cross-sell engagement", "Chief Revenue Officer", "100% of identified cross-sell accounts engaged", "Bi-weekly"],
    ["IT & Cybersecurity", "Endpoint security coverage", "CISO", "100% of in-scope endpoints covered by Day 15", "Day 15"],
  ].map(([section, title, ownerRole, proposedTarget, frequency], i) => ({
    phase: "post_merger", templateKey: `scorecard-${i + 1}`, section, title,
    description: `Suggested scorecard from the supplied PMI template; not a NextEra commitment or actual. Measurement: ${frequency}. Confirm denominator, baseline, owner and approval before use.`,
    ownerRole, priority: "high", targetWindow: title === "Endpoint security coverage" ? "Day 15" : "Day 100",
    successMeasure: title, proposedTarget,
  })),
];

export const mnaRiskTemplates = [
  { code: "TAL-01", category: "Talent", title: "Loss of key talent / leadership flight", probability: "high", severity: "high", leadingIndicators: "Engagement declines, decision delays, unexpected departures and direct retention feedback.", mitigation: "Agree approved retention packages, Day 1 stay interviews and clear career paths.", owner: "Chief People Officer", escalationTier: 3 },
  { code: "CULT-01", category: "Culture", title: "Cultural friction and disillusionment", probability: "medium", severity: "high", leadingIndicators: "Negative pulse surveys, tool/process resistance and voluntary turnover.", mitigation: "Baseline culture during diligence, pair leaders across companies and hold joint town halls.", owner: "Head of HR / Chief of Staff", escalationTier: 2 },
  { code: "CUST-01", category: "Commercial", title: "Customer attrition / competitor poaching", probability: "medium", severity: "medium", leadingIndicators: "Slower ticket resolution, delayed renewals and contract-review requests.", mitigation: "Assign executive sponsors and engage priority accounts promptly after close with approved continuity messaging.", owner: "Chief Revenue Officer", escalationTier: 3 },
  { code: "CUST-02", category: "Commercial", title: "Sales channel conflict", probability: "high", severity: "low", leadingIndicators: "Duplicate CRM outreach and customer complaints about overlapping channels.", mitigation: "Set Day 1 rules of engagement and align territories/incentives by Day 30.", owner: "VP Sales Operations", escalationTier: 1 },
  { code: "TECH-01", category: "IT & Cyber", title: "Cybersecurity breach / legacy vulnerabilities", probability: "medium", severity: "high", leadingIndicators: "Unpatched systems, unreviewed SaaS and backup/control failures.", mitigation: "Secure endpoints, isolate unassessed networks and require independent security testing before connection.", owner: "CISO / IT Lead", escalationTier: 3 },
  { code: "TECH-02", category: "IT & Cyber", title: "ERP / CRM data migration failure", probability: "low", severity: "high", leadingIndicators: "Data mapping inconsistencies, missing invoices and extended test downtime.", mitigation: "Dry-run migrations, parallel operations, reconciliations and tested rollback.", owner: "VP Enterprise Applications", escalationTier: 2 },
  { code: "OPS-01", category: "Operations", title: "Supply-chain and operational friction", probability: "high", severity: "medium", leadingIndicators: "Backlog increases, supplier SLA failures and stockouts.", mitigation: "Protect operating continuity and review change-of-control clauses before consolidation.", owner: "VP Supply Chain / Operations", escalationTier: 2 },
  { code: "FIN-01", category: "Financial", title: "Synergy realization slippage", probability: "high", severity: "medium", leadingIndicators: "Delayed renegotiations and weak cross-sell conversion.", mitigation: "Assign initiative owners and review realized evidence against the underwriting baseline. Detailed source row rating is used; pasted overview heatmap conflicts.", owner: "CFO / IMO Lead", escalationTier: 2 },
  { code: "FIN-02", category: "Financial", title: "Integration cost-to-achieve overruns", probability: "low", severity: "medium", leadingIndicators: "Advisory cost increases, lease-exit penalties and extended contractor commitments.", mitigation: "Ring-fence CTA budget and apply company-approved expenditure authorities. Template monetary thresholds are proposals, not active policy.", owner: "IMO Lead / Finance Controller", escalationTier: 2 },
].map((row) => ({ ...row, description: `Reusable PMI risk scenario from the supplied matrix. Validate applicability and ratings for the selected deal; this is not a confirmed company risk.` }));
