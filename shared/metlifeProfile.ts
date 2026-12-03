/**
 * Curated MetLife, Inc. company profile for the applied MetLife tenant.
 *
 * Reported facts carry the document, printed page and period. Dated news and
 * deals carry the publication date and source URL. Project delivery data
 * (budgets, dates, status, OKR progress) is modeled planning scaffolding and is
 * labeled as such; it is never presented as company-reported.
 */
export const METLIFE_CONFIG_ID = "42d130af-ebc6-445c-9093-ab95d61614a2";
export const METLIFE_COMPANY_NAME = "MetLife, Inc.";
export const METLIFE_PROFILE_VERSION = "metlife-profile-1";
export const METLIFE_REVIEWED_AT = "2026-12-02";

export const METLIFE_SOURCES = {
  ar: "MetLife, Inc. 2025 Annual Report (Form 10-K)",
  qfs: "MetLife 3Q26 Quarterly Financial Supplement",
  call: "MetLife 3Q26 Earnings Call Presentation",
  investor: "MetLife 3Q26 Investor Presentation",
} as const;
export const METLIFE_2025_ANNUAL_REPORT_URL =
  "https://www.sec.gov/Archives/edgar/data/1099219/000109921926000013/met-20251231.htm";
export const METLIFE_RIS_ANNUAL_REPORT_SOURCE =
  "MetLife, Inc. 2025 Annual Report (Form 10-K), Note 2: Segment Information";
export const METLIFE_RIS_ANNUAL_REPORT_PERIOD = "FY2025 vs FY2024";
export const METLIFE_RIS_ANNUAL_REPORT_SCOPE = "Retirement and Income Solutions (RIS) segment";
/**
 * Audited annual-report facts that replace three unsupported/stale RIS scaffold
 * cards. The source table reports millions of USD and does not report RIS ROE
 * or a RIS combined ratio.
 */
export const METLIFE_RIS_ANNUAL_REPORT_KPI_REPLACEMENTS = [
  {
    oldName: "Retirement and Income Solutions Revenue (Prior Year)",
    expectedValue2023: "$17.2B",
    expectedValue2024: "$18.7B",
    expectedSource: "AI Research for MetLife, Inc.",
    name: "Total RIS segment revenues",
    value2023: "17076",
    value2024: "21036",
    unit: "USD m",
  },
  {
    oldName: "Combined Ratio",
    expectedValue2023: "<UNKNOWN>",
    expectedValue2024: "<UNKNOWN>",
    expectedSource: "SEC EDGAR insurance segment data",
    name: "RIS premiums",
    value2023: "8034",
    value2024: "11569",
    unit: "USD m",
  },
  {
    oldName: "Return on Equity (ROE)",
    expectedValue2023: "<UNKNOWN>",
    expectedValue2024: "<UNKNOWN>",
    expectedSource: "Financial Modeling Prep / SEC EDGAR",
    name: "RIS adjusted earnings",
    value2023: "1667",
    value2024: "1671",
    unit: "USD m",
  },
] as const;
type SourceKey = keyof typeof METLIFE_SOURCES;
export const cite = (doc: SourceKey, page: number | string) => `${METLIFE_SOURCES[doc]}, printed p. ${page}`;

export type MetlifeNews = {
  key: string; date: string; title: string; summary: string; url: string;
  kind: "acquisition" | "risk-transfer" | "partnership" | "results" | "leadership";
  segment: string; projects: string[];
};

/** Verified public items; each was checked against the linked page. */
export const METLIFE_NEWS: MetlifeNews[] = [
  { key: "pinebridge", date: "2025-12-30", kind: "acquisition", segment: "seg-metlife-investment-mgmt", projects: ["metlife-investment-management-capability-build"],
    title: "MIM completes acquisition of PineBridge Investments",
    summary: "MetLife Investment Management closed its acquisition of PineBridge Investments; MetLife reported the combined business manages $734.7B.",
    url: "https://www.metlife.com/about-us/newsroom/2025/december/metlife-investment-management-completes-acquisition-of-pinebridge-investments/" },
  { key: "talcott", date: "2025-12-01", kind: "risk-transfer", segment: "seg-metlife-investment-mgmt", projects: ["metlife-insurance-platform-modernization"],
    title: "MetLife completes $10B variable annuity risk transfer to Talcott",
    summary: "Announced 30 April 2025 and completed 1 December 2025. MIM is to manage about $6B of assets for Talcott as part of the transaction.",
    url: "https://www.metlife.com/about-us/newsroom/2025/december/metlife-completes-10-billion-variable-annuity-risk-transfer-transaction/" },
  { key: "chariot-launch", date: "2025-07-01", kind: "risk-transfer", segment: "seg-retirement-income", projects: ["group-variable-universal-life-gvul-digital-distribution"],
    title: "Chariot Re launches with MetLife and General Atlantic as co-sponsors",
    summary: "Chariot Re launched with an initial reinsurance transaction covering about $10B of MetLife liabilities.",
    url: "https://www.metlife.com/about-us/newsroom/2025/july/chariot-re-launches-with-co-sponsorship-by-metlife-and-general-atlantic/" },
  { key: "chariot-second", date: "2026-01-06", kind: "risk-transfer", segment: "seg-retirement-income", projects: ["group-variable-universal-life-gvul-digital-distribution"],
    title: "Chariot Re announces second reinsurance transaction",
    summary: "Second transaction, covering a Metropolitan Tower Life whole-life block; Chariot Re reported more than $1B of equity raised.",
    url: "https://chariotre.com/2026/01/06/chariot-reinsurance-ltd-announces-second-reinsurance-transaction/" },
  { key: "chariot-japan", date: "2026-10-13", kind: "risk-transfer", segment: "seg-asia", projects: ["asia-japan-usd-policy-reinsurance"],
    title: "Chariot Re's fourth transaction is its first on Japanese liabilities",
    summary: "Chariot Re reinsures about US$1.6B of U.S. dollar-denominated policies written in Japan.",
    url: "https://chariotre.com/2026/10/13/chariot-re-announces-fourth-reinsurance-transaction-its-first-covering-japanese-liabilities/" },
  { key: "mesirow", date: "2025-01-08", kind: "acquisition", segment: "seg-metlife-investment-mgmt", projects: ["pet-insurance-product-launch"],
    title: "MIM agrees to acquire Mesirow's fixed income and equity teams",
    summary: "MetLife Investment Management agreed to acquire Mesirow's traditional fixed income and equity portfolio management teams, managing about $6B.",
    url: "https://www.metlife.com/about-us/newsroom/2025/january/metlife-investment-management-agrees-to-acquire-traditional-fixed-income-and-equity-portfolio-management-teams-managing-6-billion-from-mesirow" },
  { key: "nexcore", date: "2026-11-20", kind: "partnership", segment: "seg-metlife-investment-mgmt", projects: ["pet-insurance-product-launch"],
    title: "NexCore and MetLife Investment Management form ~$1.3B senior-housing venture",
    summary: "Joint venture of about $1.3B to invest in senior-housing properties.",
    url: "https://www.seniorshousingbusiness.com/nexcore-metlife-partner-on-1-3b-investment-venture" },
  { key: "kodak", date: "2025-10-28", kind: "risk-transfer", segment: "seg-retirement-income", projects: ["retirement-income-solutions-expansion"],
    title: "Metropolitan Tower Life takes on $1.8bn Kodak pension risk transfer",
    summary: "Kodak transferred about $1.8bn of pension obligations to MetLife's Metropolitan Tower Life Insurance Company.",
    url: "https://beinsure.com/news/metlifes-metropolitan-tower-takes-kodak-pension-transfer/" },
  { key: "bbc-longevity", date: "2025-11-20", kind: "risk-transfer", segment: "seg-retirement-income", projects: ["customer-experience-portal-unification"],
    title: "BBC Pension Scheme £6bn longevity swap with Zurich, reinsured with MetLife",
    summary: "The BBC Pension Scheme hedged longevity risk on about £6bn of liabilities through Zurich, with MetLife as reinsurer.",
    url: "https://www.artemis.bm/news/bbc-pension-gets-6bn-longevity-swap-protection-from-zurich-and-metlife/" },
  { key: "souhoola", date: "2026-11-03", kind: "partnership", segment: "seg-emea", projects: ["emea-embedded-credit-insurance"],
    title: "Souhoola and MetLife Egypt partner on credit-life cover",
    summary: "Exclusive partnership to provide insurance coverage for Souhoola customers; announced coverage of EGP 7B of financing for about 300,000 customers.",
    url: "https://www.zawya.com/en/press-release/companies-news/souhoola-announces-exclusive-partnership-with-metlife-life-insurance-to-provide-insurance-coverage-for-its-customers-1888876" },
  { key: "japan-concierge", date: "2026-11-13", kind: "partnership", segment: "seg-asia", projects: ["sustainability-and-esg-reporting-program"],
    title: "MetLife Japan launches AI concierge for family caregivers",
    summary: "MetLife Insurance K.K. began offering a 24/7 AI care-support concierge chat as a policy add-on service from 13 November 2026, developed with specialist partners.",
    url: "https://www.metlife.co.jp/about/press/2026/261113/" },
  { key: "asia-3q26", date: "2026-11-04", kind: "results", segment: "seg-asia", projects: ["asia-market-growth-initiative"],
    title: "MetLife Asia 3Q26 adjusted earnings rise 17%",
    summary: "Asia adjusted earnings excluding notable items were $550M, up 17%; Asia sales were down 6% on a constant-currency basis.",
    url: "https://www.insurancebusinessmag.com/asia/news/life-insurance/metlife-asia-earnings-rise-17-as-investment-returns-and-volume-growth-offset-sales-dip-596308.aspx" },
  { key: "3q26", date: "2026-11-04", kind: "results", segment: "", projects: [],
    title: "MetLife announces third quarter 2026 results",
    summary: "Net income of $2.4B and adjusted earnings excluding total notable items of $1,826M, up 17% from $1,566M.",
    url: "https://www.metlife.com/about-us/newsroom/2026/november/metlife-announces-third-quarter-2026-results/" },
  { key: "mim-japan", date: "2026-11-05", kind: "leadership", segment: "seg-metlife-investment-mgmt", projects: ["metlife-investment-management-capability-build"],
    title: "Omar Slim named Head of MIM Japan",
    summary: "MetLife Investment Management appointed Omar Slim to lead MIM Japan (announced in Tokyo, 5 November 2026).",
    url: "https://www.metlife.com/investments/en-us/about-us/news-and-events/2026/november/omar-slim-appointed-head-of-metlife-investment-management-japan/" },
];

export type MetlifeKpi = { key: string; name: string; prior: number; current: number; unit: string; period: string; priorPeriod: string; doc: SourceKey; page: number };
const quarterly = (key: string, name: string, prior: number, current: number, doc: SourceKey, page: number): MetlifeKpi =>
  ({ key, name, prior, current, unit: "USD m", period: "3Q26", priorPeriod: "3Q25", doc, page });
const ytd = (prior: number, current: number, page: number): MetlifeKpi =>
  ({ key: "ytd-revenues", name: "Total adjusted revenues (nine months)", prior, current, unit: "USD m", period: "9M26", priorPeriod: "9M25", doc: "qfs", page });

/** Reported segment results; quarterly figures compare 3Q26 with 3Q25. */
export const METLIFE_SEGMENT_KPIS: Record<string, MetlifeKpi[]> = {
  "seg-group-benefits": [
    quarterly("adj-earnings", "Adjusted earnings excl. total notable items", 458, 523, "call", 5),
    quarterly("revenues", "Total adjusted revenues", 6662, 6883, "qfs", 10), ytd(20236, 20643, 10)],
  "seg-retirement-income": [
    quarterly("adj-earnings", "Adjusted earnings excl. total notable items", 428, 478, "call", 5),
    quarterly("revenues", "Total adjusted revenues", 3403, 4420, "qfs", 12), ytd(11598, 13050, 12)],
  "seg-asia": [
    quarterly("adj-earnings", "Adjusted earnings excl. total notable items", 470, 550, "call", 5),
    quarterly("revenues", "Total adjusted revenues", 3091, 3425, "qfs", 15), ytd(8879, 9697, 15)],
  "seg-latin-america": [
    quarterly("adj-earnings", "Adjusted earnings excl. total notable items", 223, 229, "call", 5),
    quarterly("revenues", "Total adjusted revenues", 2079, 2436, "qfs", 17), ytd(6079, 7228, 17)],
  "seg-emea": [
    quarterly("adj-earnings", "Adjusted earnings excl. total notable items", 88, 114, "call", 5),
    quarterly("revenues", "Total adjusted revenues", 793, 905, "qfs", 19), ytd(2299, 2642, 19)],
  "seg-metlife-investment-mgmt": [
    quarterly("adj-earnings", "Adjusted earnings excl. total notable items", 58, 63, "call", 5),
    quarterly("revenues", "Total adjusted revenues", 239, 322, "qfs", 21), ytd(697, 960, 21),
    { key: "total-aum", name: "Total assets under management (period end)", prior: 632594, current: 723441, unit: "USD m", period: "30 Sep 2026", priorPeriod: "30 Sep 2025", doc: "qfs", page: 22 },
    { key: "institutional-aum", name: "Institutional client AUM (period end)", prior: 212390, current: 307962, unit: "USD m", period: "30 Sep 2026", priorPeriod: "30 Sep 2025", doc: "qfs", page: 22 }],
};

export type MetlifeProject = {
  slug: string; isNew?: boolean; segment: string; name: string; summary: string;
  basis: "reported" | "modeled"; source: string; news?: string[];
  features: [string, string, string]; okrObjective: string; okrKeyResult: string;
  /** Only for new projects: modeled planning scaffolding. */
  plan?: { status: string; priority: string; budget: number; start: string; end: string };
};

const NF = "New Frontier pillar";
export const METLIFE_PROJECTS: MetlifeProject[] = [
  // Group Benefits — "Extend our leadership in Group Benefits"
  { slug: "ai-powered-claims-intelligence-platform", segment: "seg-group-benefits", basis: "modeled",
    name: "Group Benefits Claims Automation & AI Triage",
    summary: `Modeled proposal under the ${NF} "Extend our leadership in Group Benefits": automate disability, life and supplemental-health claim intake and triage. Group Benefits reported underwriting margins as the favorable 3Q26 earnings driver.`,
    source: `${cite("ar", 5)}; ${cite("call", 5)}`,
    features: ["Digital claim intake for life and supplemental health", "AI triage with human adjudication review", "Claims-cycle and margin reporting"],
    okrObjective: "Protect Group Benefits underwriting margins", okrKeyResult: "Modeled target: reduce median claim-decision time for straight-through claims" },
  { slug: "disability-and-leave-management-solutions-expansion", segment: "seg-group-benefits", basis: "modeled",
    name: "Disability & Paid Leave Administration Scale-Up",
    summary: "Modeled proposal to scale administration for group short- and long-term disability and paid family and medical leave, products the annual report lists in the Group Benefits offering.",
    source: cite("ar", 6),
    features: ["State paid-leave rules engine", "Employer leave and disability case portal", "Return-to-work case management"],
    okrObjective: "Grow absence and disability share with large employers", okrKeyResult: "Modeled target: onboard new state paid-leave programs on one platform" },
  { slug: "group-benefits-digital-platform-modernization", segment: "seg-group-benefits", basis: "modeled",
    name: "Core & Voluntary Benefits Growth Platform",
    summary: "Modeled proposal to modernize enrollment and administration for core and voluntary benefits. The annual report attributes Group Benefits revenue growth to both core and voluntary products.",
    source: cite("ar", 71),
    features: ["Employer and broker quoting for voluntary products", "Employee enrollment experience", "Billing and eligibility data feeds"],
    okrObjective: "Grow core and voluntary benefits revenue", okrKeyResult: "Modeled target: increase voluntary product enrollment rate at renewal" },
  { slug: "enterprise-data-and-analytics-cloud-migration", segment: "seg-group-benefits", basis: "reported",
    name: "Direct Expense Ratio Efficiency Program",
    summary: "Enterprise efficiency program supporting MetLife's reported direct expense ratio targets of 12.1% for 2026 and 11.3% for 2029 (excluding notable items related to direct expenses and PRT); 3Q26 was reported at 11.9%. Hosted in Group Benefits for portfolio reporting; scope is enterprise-wide. Delivery plan is modeled.",
    source: `${cite("ar", 47)}; ${cite("call", 8)}`,
    features: ["Operations and technology cost baseline", "Automation of high-volume servicing work", "Expense-ratio tracking against 2026 and 2029 targets"],
    okrObjective: "Meet the reported direct expense ratio targets", okrKeyResult: "Reported target: 12.1% in 2026 and 11.3% in 2029" },
  // Retirement and Income Solutions — "Capitalize on our unique retirement platform"
  { slug: "retirement-income-solutions-expansion", segment: "seg-retirement-income", basis: "reported", news: ["kodak"],
    name: "Pension Risk Transfer Growth Program",
    summary: `Supports the ${NF} "Capitalize on our unique retirement platform". The annual report attributes 2025 revenue growth to pension risk transfer and U.K. longevity reinsurance; the Kodak transfer (about $1.8bn, October 2025) is a recent example. Delivery plan is modeled.`,
    source: cite("ar", 71),
    features: ["PRT pricing and bid workflow", "Plan-sponsor onboarding and data transfer", "Annuitant administration at scale"],
    okrObjective: "Grow pension risk transfer volumes", okrKeyResult: "Modeled target: shorten time from bid award to first annuity payment" },
  { slug: "group-variable-universal-life-gvul-digital-distribution", segment: "seg-retirement-income", basis: "reported", news: ["chariot-launch", "chariot-second"],
    name: "Chariot Re Reinsurance Partnership",
    summary: "MetLife co-sponsors Chariot Re with General Atlantic. In 2025 MetLife ceded structured settlement and PRT group annuities and a participating whole life block to Chariot Re on a funds-withheld basis. Ongoing transaction governance and reporting work is modeled.",
    source: `${cite("ar", 215)}; ${cite("ar", 307)}`,
    features: ["Funds-withheld asset and reporting controls", "Block identification for future transactions", "Related-party governance and disclosure"],
    okrObjective: "Release capital from in-force blocks through Chariot Re", okrKeyResult: "Modeled target: complete quarterly settlement and reporting on time" },
  { slug: "customer-experience-portal-unification", segment: "seg-retirement-income", basis: "reported", news: ["bbc-longevity"],
    name: "U.K. Longevity Reinsurance Expansion",
    summary: "U.K. longevity reinsurance is a reported growth driver for RIS; MetLife reinsured the BBC Pension Scheme's £6bn longevity swap through Zurich (November 2025). First-phase delivery is modeled as complete.",
    source: cite("ar", 71),
    features: ["Longevity pricing and experience studies", "Cedant data onboarding", "Collateral and settlement reporting"],
    okrObjective: "Grow U.K. longevity reinsurance", okrKeyResult: "Modeled target: standardize cedant onboarding for new swaps" },
  // MetLife Investment Management — "Accelerate our growth in asset management"
  { slug: "metlife-investment-management-capability-build", segment: "seg-metlife-investment-mgmt", basis: "reported", news: ["pinebridge"],
    name: "PineBridge Integration into MIM",
    summary: `MIM completed the PineBridge acquisition on 30 December 2025 to add scale and broaden products and distribution (${NF} "Accelerate our growth in asset management"). MIM total AUM was $723.4B at 30 September 2026. Integration plan is modeled.`,
    source: `${cite("ar", 9)}; ${cite("qfs", 22)}`,
    features: ["Investment platform and data consolidation", "Combined distribution and client coverage", "Product shelf rationalization"],
    okrObjective: "Grow institutional client AUM after PineBridge", okrKeyResult: "Reported: institutional client AUM $308.0B at 30 Sep 2026 vs $212.4B a year earlier" },
  { slug: "metlife-insurance-platform-modernization", segment: "seg-metlife-investment-mgmt", basis: "reported", news: ["talcott"],
    name: "Talcott Asset Mandate & VA Risk Transfer Transition",
    summary: "MetLife ceded variable annuity contracts and rider reserves to Talcott on a funds-withheld basis in December 2025; MIM is to manage about $6B of assets for Talcott. Post-close transition work is modeled.",
    source: cite("ar", 215),
    features: ["Funds-withheld account transition", "Talcott mandate onboarding", "Retained separate-account reporting"],
    okrObjective: "Complete the Talcott transition cleanly", okrKeyResult: "Modeled target: all transferred accounts reconciled each month" },
  { slug: "pet-insurance-product-launch", segment: "seg-metlife-investment-mgmt", basis: "reported", news: ["mesirow", "nexcore"],
    name: "MIM Capability Additions: Mesirow Teams & NexCore Venture",
    summary: "Integrate the Mesirow fixed income and equity portfolio management teams (about $6B, agreed January 2025) and launch the ~$1.3B NexCore senior-housing venture (November 2026). Delivery plan is modeled.",
    source: cite("ar", 9),
    features: ["Mesirow team and client transition", "Senior-housing venture investment pipeline", "Combined client reporting"],
    okrObjective: "Grow fee-earning third-party AUM", okrKeyResult: "Modeled target: deploy committed venture capital on plan" },
  // Asia — "Expand in high growth international markets"
  { slug: "asia-market-growth-initiative", segment: "seg-asia", basis: "reported", news: ["asia-3q26", "mim-japan"],
    name: "Asia Growth Program: Japan & Korea",
    summary: `Asia adjusted earnings excluding notable items were $550M in 3Q26 versus $470M in 3Q25 (${NF} "Expand in high growth international markets"). Sales fell 6% on a constant-currency basis, so the modeled plan focuses on distribution productivity.`,
    source: cite("call", 5),
    features: ["Agency productivity tools in Japan", "Bancassurance partner integration in Korea", "Sales and value-of-new-business tracking"],
    okrObjective: "Restore Asia sales growth while keeping earnings momentum", okrKeyResult: "Modeled target: return Asia sales to constant-currency growth" },
  { slug: "sustainability-and-esg-reporting-program", segment: "seg-asia", basis: "reported", news: ["japan-concierge"],
    name: "MetLife Japan Care-Support AI Concierge",
    summary: "MetLife Japan launched an AI concierge for family caregivers in November 2026. Scale-up and governance work is modeled.",
    source: "MetLife Insurance K.K. press release, 13 November 2026",
    features: ["Concierge content and escalation to human advisers", "Policyholder sign-up and consent", "AI governance and usage monitoring"],
    okrObjective: "Differentiate Japan products with care-support services", okrKeyResult: "Modeled target: adoption among eligible policyholders" },
  { slug: "asia-japan-usd-policy-reinsurance", isNew: true, segment: "seg-asia", basis: "reported", news: ["chariot-japan"],
    name: "Japan USD Policy Block Reinsurance with Chariot Re",
    summary: "Chariot Re's fourth transaction reinsures about US$1.6B of U.S. dollar-denominated policies written in Japan (October 2026). Post-close servicing and reporting work is modeled.",
    source: "Chariot Re announcement, 13 October 2026",
    features: ["Policy data transfer and reconciliation", "Funds-withheld reporting for Japan block", "Regulatory notifications and controls"],
    okrObjective: "Free capital in Japan for new business", okrKeyResult: "Modeled target: complete first quarterly settlement on time",
    plan: { status: "active", priority: "high", budget: 14.5, start: "2026-10-15", end: "2027-09-30" } },
  // Latin America
  { slug: "latam-market-penetration-program", segment: "seg-latin-america", basis: "reported",
    name: "Latin America Sales & Persistency Program",
    summary: "The annual report cites strong sales and solid persistency across Latin America. 3Q26 adjusted earnings excluding notable items were $229M versus $223M, down 5% at constant rates. Delivery plan is modeled.",
    source: `${cite("ar", 71)}; ${cite("call", 5)}`,
    features: ["Retention analytics for in-force policies", "Direct marketing and partner channels", "Mexico and Chile servicing improvements"],
    okrObjective: "Sustain sales and persistency across the region", okrKeyResult: "Modeled target: improve 13-month persistency" },
  { slug: "latam-chile-pension-reform-readiness", isNew: true, segment: "seg-latin-america", basis: "reported",
    name: "Chile Pension Reform Readiness",
    summary: "Chile enacted a pension reform in 2025, including biannual competitive bidding for up to 10% of certain pension accounts, expected to begin in 2027. MetLife says it is evaluating the impact on its Chilean pension business. Readiness work is modeled.",
    source: `${cite("ar", 20)}; ${cite("ar", 9)}`,
    features: ["Reform impact assessment for the Chilean pension business", "Account-bidding readiness and pricing", "Member retention and digital servicing"],
    okrObjective: "Protect the Chilean pension business through reform", okrKeyResult: "Modeled target: bidding-readiness plan approved before 2027",
    plan: { status: "active", priority: "high", budget: 9.8, start: "2026-03-01", end: "2027-12-15" } },
  { slug: "latam-earnings-resilience-review", isNew: true, segment: "seg-latin-america", basis: "modeled",
    name: "Latin America Earnings Resilience Review",
    summary: "Modeled proposal responding to reported 3Q26 results: earnings rose 3% as reported but fell 5% at constant rates, with equity markets the unfavorable driver.",
    source: cite("call", 5),
    features: ["Currency and equity sensitivity model", "Product margin review by country", "Hedging and pricing actions"],
    okrObjective: "Reduce earnings sensitivity to markets and currency", okrKeyResult: "Modeled target: documented actions for each major country",
    plan: { status: "planning", priority: "medium", budget: 3.2, start: "2027-01-15", end: "2027-07-30" } },
  // EMEA
  { slug: "emea-regulatory-compliance-transformation", segment: "seg-emea", basis: "reported",
    name: "EU AI Act Readiness for EMEA",
    summary: "The annual report notes the EU AI Act became effective in 2024 with general application from August 2026. Inventory, classification and control work for AI used in EMEA underwriting, claims and servicing is modeled.",
    source: cite("ar", 19),
    features: ["AI system inventory and risk classification", "Model documentation and human oversight controls", "Ongoing compliance monitoring"],
    okrObjective: "Meet EU AI Act obligations for AI used in EMEA", okrKeyResult: "Modeled target: all in-scope AI systems classified and documented" },
  { slug: "emea-embedded-credit-insurance", isNew: true, segment: "seg-emea", basis: "reported", news: ["souhoola"],
    name: "Embedded Credit-Life Partnerships (Souhoola, Egypt)",
    summary: "MetLife Egypt's exclusive partnership with consumer-finance provider Souhoola (November 2026) covers EGP 7B of financing for about 300,000 customers. Partner integration work is modeled.",
    source: "Souhoola announcement, 3 November 2026",
    features: ["Partner API enrollment at point of sale", "Automated claims for credit-life events", "Partner performance reporting"],
    okrObjective: "Grow embedded insurance in EMEA", okrKeyResult: "Modeled target: live integration and first-year enrollment volume",
    plan: { status: "active", priority: "high", budget: 4.6, start: "2026-11-10", end: "2027-08-31" } },
  { slug: "emea-volume-growth-program", isNew: true, segment: "seg-emea", basis: "reported",
    name: "EMEA Volume Growth Program",
    summary: "EMEA adjusted earnings excluding notable items were $114M in 3Q26 versus $88M in 3Q25 (+37% at constant rates), with volume growth the favorable driver. The scaling plan is modeled.",
    source: cite("call", 5),
    features: ["Employee benefits growth in Gulf and U.K. markets", "Bancassurance and partner channel expansion", "Product and pricing localization"],
    okrObjective: "Sustain EMEA volume growth", okrKeyResult: "Modeled target: grow total adjusted revenues above 3Q26 run-rate",
    plan: { status: "active", priority: "medium", budget: 12.4, start: "2026-02-01", end: "2027-11-30" } },
];

export const METLIFE_VALUE_STREAMS: Record<string, { name: string; description: string; valueProposition: string; customerSegment: string }> = {
  "seg-group-benefits": { name: "Employer Benefits: Enroll-to-Claim", customerSegment: "U.S. employers and their employees",
    description: "From employer quote and employee enrollment through eligibility, billing and claim payment for life, dental, disability, leave and supplemental health.",
    valueProposition: "Employees are covered and paid quickly; employers administer benefits with less effort." },
  "seg-retirement-income": { name: "Pension Risk Transfer: Bid-to-Annuity", customerSegment: "Plan sponsors, cedants and annuitants",
    description: "From pension-plan bid and reinsurance structuring through data transfer and lifetime annuity or longevity payments.",
    valueProposition: "Sponsors remove pension risk; retirees receive secure lifetime income." },
  "seg-metlife-investment-mgmt": { name: "Institutional Mandate: Win-to-Manage", customerSegment: "Institutional investors and MetLife's general account",
    description: "From institutional mandate win and onboarding through portfolio management, reporting and client retention.",
    valueProposition: "Clients get insurer-grade private and public markets capabilities." },
  "seg-asia": { name: "Asia Advice-to-Policy", customerSegment: "Retail customers in Japan, Korea and other Asian markets",
    description: "From agency or bancassurance advice through policy issue, servicing and benefit payment.",
    valueProposition: "Customers get protection and savings products through trusted advisers." },
  "seg-latin-america": { name: "Latin America Sell-to-Service", customerSegment: "Retail, pension and group customers in Mexico, Chile and the region",
    description: "From sale through direct, partner and agency channels to policy and pension servicing.",
    valueProposition: "Customers keep their coverage and pension savings with simple servicing." },
  "seg-emea": { name: "EMEA Partner-to-Payout", customerSegment: "Partners, employers and retail customers across EMEA",
    description: "From partner or employer onboarding through embedded enrollment to claim payout.",
    valueProposition: "Partners offer protection at the point of need; customers are paid when events occur." },
};

/** Risk factors from the 2025 Form 10-K; severity is not disclosed and stays unrated. */
export const METLIFE_RISKS: Record<string, { name: string; description: string; page: number }> = {
  "Market Risk": { name: "Economic environment and capital markets", page: 27,
    description: "Interest rates, credit spreads, equity and real estate markets, currency rates and other market factors may affect MetLife's results, capital and liquidity." },
  "Operational Risk": { name: "Risk management and models", page: 37,
    description: "Enterprise risk management and business-continuity policies, procedures or models may not identify or protect against every risk." },
  "Regulatory Risk": { name: "Laws, regulation and supervision", page: 31,
    description: "Changes in laws, regulation or supervisory and enforcement policies may reduce profitability or limit growth." },
  "Technology Risk": { name: "AI, data and technology regulation", page: 19,
    description: "Regulators continue to focus on big data and AI; the EU AI Act applies generally from August 2026 and prohibits certain AI practices." },
  "Climate Risk": { name: "Climate change as a market factor", page: 27,
    description: "The annual report lists climate change among the market factors that could affect MetLife's investments and results." },
};

export const METLIFE_EXECUTIVES = [
  { title: "EVP & Chief Financial Officer; Head of MetLife Investment Management", name: "John D. McCallion" },
  { title: "EVP & Chief Risk Officer; Head of MetLife Insurance Investments", name: "Marlene Debel" },
  { title: "EVP, Global Technology and Operations", name: "Bill Pappas" },
  { title: "Regional President, U.S. Business; Head of MetLife Holdings", name: "Ramy Tadros" },
  { title: "EVP & Chief Human Resources Officer", name: "Shurawl Sibblies" },
  { title: "EVP, Chief Legal Officer and Head of Government Relations", name: "Monica M. Curtis" },
].map(e => ({ ...e, focus: `Listed as executive officer in ${cite("ar", 25)}.` }));
