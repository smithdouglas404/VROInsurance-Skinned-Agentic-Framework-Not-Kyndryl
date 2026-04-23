import { db } from "../server/db";
import { sql } from "drizzle-orm";

const CFG = "635f0940-8db2-4946-874e-c2b9a8557f22";
const VS_PC = `${CFG}-vs-property-casualty`;
const VS_LS = `${CFG}-vs-life-savings`;
const VS_AM = `${CFG}-vs-asset-management`;

async function main() {
  console.log("Seeding AXA Governance + OCM data...");

  await db.execute(sql`
    UPDATE company_overview
       SET cfo = 'Alban de Mailly Nesle',
           cro = 'Guillaume Borie',
           updated_at = NOW()
     WHERE config_id = ${CFG};
  `);
  console.log("✓ Fixed CFO/CRO");

  const policies = [
    ["axa-pol-1", "Solvency II Directive 2009/138/EC", "EIOPA - European Insurance and Occupational Pensions Authority", "EU-2009-138",
      "EU prudential regime governing capital adequacy, governance, and disclosure for AXA Group entities. AXA's Solvency II ratio was 224% at 31-Dec-2025 (215% on 1-Jan-2026 post grandfathering). Group expects +17pt uplift from Solvency II revision in Q1 2027.",
      "solvency_ii:\n  group_scr_ratio_min: 100\n  group_target_range: [190, 230]\n  pillar3_disclosure: annual\n  orsa_frequency: annual\n  reporting: quarterly_qrt"],
    ["axa-pol-2", "IFRS 17 Insurance Contracts", "IASB - International Accounting Standards Board", "IFRS-17",
      "Accounting standard for insurance contracts applied across AXA Group from 1-Jan-2023. Drives CSM (€33.3bn at FY25) and underlying earnings disclosure. New business contribution €2.2bn in FY25.",
      "ifrs17:\n  measurement_models: [GMM, PAA, VFA]\n  csm_release_method: coverage_units\n  oci_option: enabled\n  transition: full_retrospective_where_practicable\n  audit: annual"],
    ["axa-pol-3", "GDPR — General Data Protection Regulation (EU) 2016/679", "European Commission", "EU-2016-679",
      "EU personal data protection regulation. Applies to all AXA customer interactions across France, Europe, and EU-resident clients of AXA XL.",
      "gdpr:\n  dpia_required_for_high_risk: true\n  breach_notification_hours: 72\n  dpo_appointed: true\n  retention_review: annual\n  cross_border_safeguards: scc_or_bcr"],
    ["axa-pol-4", "DORA — Digital Operational Resilience Act (EU) 2022/2554", "European Commission / EIOPA", "EU-2022-2554",
      "EU regulation effective 17-Jan-2025 governing ICT risk management, incident reporting, third-party risk, and resilience testing for financial entities including AXA insurance subsidiaries.",
      "dora:\n  ict_risk_framework: required\n  major_incident_reporting_hours: 4\n  threat_led_pen_testing: triennial\n  critical_third_party_register: maintained\n  oversight_authority: eiopa"],
    ["axa-pol-5", "EU AI Act (Regulation 2024/1689)", "European Commission", "EU-2024-1689",
      "Risk-based AI regulation phased 2025-2027. Directly impacts AXA's underwriting, fraud, and claims AI systems (high-risk category for insurance pricing/eligibility). 'AXA Secure GPT' and AI claims systems require conformity assessment.",
      "eu_ai_act:\n  high_risk_use_cases: [underwriting, claims_eligibility, fraud_scoring]\n  conformity_assessment: required\n  human_oversight: documented\n  bias_testing: continuous\n  registration: eu_ai_database"],
    ["axa-pol-6", "CSRD — Corporate Sustainability Reporting Directive (EU) 2022/2464", "European Commission / EFRAG", "EU-2022-2464",
      "Mandatory ESG disclosure under ESRS standards. AXA Group reporting from FY24. Covers double materiality, climate transition plan, and Scope 1-3 emissions.",
      "csrd:\n  esrs_standards: [E1, E2, E3, S1, S4, G1]\n  double_materiality: required\n  assurance_level: limited_then_reasonable\n  reporting_year: fy25\n  digital_taxonomy: xbrl"],
    ["axa-pol-7", "ACPR Notice 2020-01 — Climate Risk Governance", "ACPR - Autorité de contrôle prudentiel et de résolution", "ACPR-2020-01",
      "French regulator guidance on climate-related risk integration into governance, risk appetite, and ORSA for insurers. AXA participates in biennial ACPR climate stress tests.",
      "climate_risk:\n  scenarios: [orderly, disorderly, hot_house]\n  horizon_years: 30\n  physical_and_transition: both\n  orsa_integration: required\n  board_oversight: quarterly"],
    ["axa-pol-8", "PRA SS1/23 — Model Risk Management Principles", "Bank of England — Prudential Regulation Authority", "PRA-SS1-23",
      "UK supervisory statement on model risk management for AXA XL Insurance UK and AXA UK entities. Covers model identification, validation, governance, and use.",
      "model_risk:\n  model_inventory: maintained\n  validation_frequency: annual\n  tier1_independent_validation: required\n  board_attestation: annual\n  effective_date: 2024-05-17"],
    ["axa-pol-9", "NAIC ORSA Model Act", "NAIC - National Association of Insurance Commissioners", "NAIC-ORSA",
      "Own Risk and Solvency Assessment requirement for AXA XL Insurance US (Bermuda + US subsidiaries). Annual filing with state of domicile.",
      "naic_orsa:\n  filing_frequency: annual\n  sections: [risk_management, risk_assessment, capital_adequacy]\n  premium_threshold_usd_m: 500\n  confidentiality: protected"],
    ["axa-pol-10", "Hong Kong Insurance Authority Guidelines (GL10, GL21)", "HKIA - Hong Kong Insurance Authority", "HKIA-GL10-GL21",
      "Enterprise risk management and group-wide supervision standards for AXA Hong Kong (Protection +11% growth driver in FY25).",
      "hkia:\n  erm_framework: required\n  risk_appetite_statement: board_approved\n  rbc_regime: phased_implementation\n  conduct_supervision: ongoing"],
    ["axa-pol-11", "AML/CFT — 5AMLD & 6AMLD (EU)", "European Commission / FATF", "EU-AML-5-6",
      "Anti-money laundering and counter-financing of terrorism obligations across AXA distribution channels. Customer due diligence, beneficial ownership, suspicious transaction reporting.",
      "aml_cft:\n  cdd_for_all_new_business: true\n  edd_for_high_risk: required\n  pep_screening: continuous\n  sar_filing: 30_days\n  training_frequency: annual"],
    ["axa-pol-12", "MiFID II — Markets in Financial Instruments Directive 2014/65/EU", "ESMA - European Securities and Markets Authority", "EU-MIFID-II",
      "Distribution conduct rules for unit-linked products (Unit-Linked +13% in FY25) and historical AXA IM relationship. Suitability assessment, costs disclosure, product governance.",
      "mifid_ii:\n  suitability_assessment: documented\n  costs_and_charges: ex_ante_and_ex_post\n  product_governance: target_market_defined\n  call_recording: required"],
  ];

  for (const [id, name, provider, doc, src, code] of policies) {
    await db.execute(sql`
      INSERT INTO policies (id, name, provider, document_id, source_text, generated_code, code_format, created_at, config_id)
      VALUES (${id}, ${name}, ${provider}, ${doc}, ${src}, ${code}, 'yaml', NOW(), ${CFG})
      ON CONFLICT (id) DO NOTHING;
    `);
  }
  console.log(`✓ Inserted ${policies.length} governance policies`);

  const challenges: Array<[string, number, string, string, string, string, string, string, string, string, string, string, string]> = [
    ["axa-ch-1", 1, "Rejuvenating the Life Insurance Business",
      "Life premiums grew +9% in FY25 but the franchise needs to shift toward higher-margin Protection and Unit-Linked while maintaining G/A momentum in Italy and France. Buberl flagged 'early benefits' of rejuvenation strategy — the question is sustaining it.",
      "Re-weight new business toward Protection (Hong Kong, Switzerland, Japan), accelerate Unit-Linked digital distribution, and preserve G/A flows in core European markets.",
      "Product mix re-engineering + digital distribution + capital-light Protection focus",
      "Protection NB +11%; Unit-Linked NB +13%; CSM normalized growth >2%",
      `{"velocity":"+15%","predictability":"+10pp"}`,
      `["Protection NB growth","Unit-Linked share","CSM normalized growth"]`,
      "Heart",
      `["Life rejuvenation","Protection","Unit-Linked"]`,
      `["axa-prj-health-protection-expansion","axa-prj-emerging-markets-acceleration"]`,
      "OKR: Sustain Life rejuvenation through Plan 2027-2029"],
    ["axa-ch-2", 2, "Solvency II Revision Capital Uplift Capture (+17pts in Q1 2027)",
      "EIOPA's Solvency II revision is expected to add +17 points to AXA's SCR ratio (currently 215% post-grandfathering on 1-Jan-26). Effective Q1 2027. The challenge is converting that capital headroom into accretive deployment, not just reported strength.",
      "Pre-position capital deployment plan ahead of Q1 2027: targeted M&A pipeline, expanded share buyback envelope, and selective reinsurance retention.",
      "Capital plan + M&A readiness + buyback optionality",
      "SCR ratio post-revision >225%; capital return / deployment plan board-approved Q4 2026",
      `{"velocity":"+12%","predictability":"+18pp"}`,
      `["Solvency II ratio","Capital return announced","M&A pipeline value"]`,
      "Shield",
      `["Solvency II","Capital","M&A"]`,
      `["axa-prj-axa-asset-management-restructuring"]`,
      "OKR: Convert SII revision into shareholder value"],
    ["axa-ch-3", 3, "AI & Automation Efficiency Realization Across Operations",
      "Buberl: 'investments in automation and Artificial Intelligence are paying off, driving efficiency gains' — but the EU AI Act high-risk classification of underwriting/claims AI requires conformity assessment, slowing rollout pace.",
      "Dual-track: (a) accelerate low-risk AI use cases (back-office, document processing) for immediate cost-out; (b) build EU AI Act conformity framework for high-risk underwriting/claims AI to unlock at scale in 2026-27.",
      "Use-case triage + conformity assessment factory + dual-track delivery",
      "Expense ratio improvement -50bps; AI use cases in production: 25+; AI Act conformity assessments completed: 8",
      `{"velocity":"+22%","predictability":"+8pp"}`,
      `["Expense ratio","AI use cases live","Conformity assessments"]`,
      "Cpu",
      `["AI","Automation","Efficiency"]`,
      `["axa-prj-ai-powered-claims-systems","axa-prj-axa-secure-gpt","axa-prj-move-to-the-cloud-initiative"]`,
      "OKR: Deliver tech-driven efficiency gains under EU AI Act"],
    ["axa-ch-4", 4, "Health Business Scale-Up After +17% Growth",
      "Health earnings grew +17% in FY25 even after absorbing adverse VAT change in Mexico. Sustaining this requires risk-pricing discipline as the portfolio scales, especially in international and individual segments.",
      "Strengthen health risk-pricing models, expand digital health platforms (Healthanea), and selectively exit unprofitable segments.",
      "Pricing actuarial uplift + digital platform scale + portfolio pruning",
      "Health combined ratio <94%; Healthanea active users >1M; Health UE growth >10%",
      `{"velocity":"+18%","predictability":"+12pp"}`,
      `["Health combined ratio","Health UE growth","Healthanea adoption"]`,
      "HeartPulse",
      `["Health","Pricing","Digital"]`,
      `["axa-prj-integrated-health-solutions","axa-prj-healthanea-digital-platform","axa-prj-health-and-protection-expansion"]`,
      "OKR: Compound Health franchise growth profitably"],
    ["axa-ch-5", 5, "AXA XL Reinsurance Alternative Capital Strategy",
      "AXA XL Reinsurance grew +8% in FY25, supported by alternative capital (sidecars, ILS). Continued growth requires maintaining alternative capital partnerships through soft-market cycles.",
      "Deepen sidecar relationships, develop ILS issuance program, and retain disciplined underwriting selection on cat exposures.",
      "Alternative capital partnerships + ILS program + cat discipline",
      "Alternative capital deployed >$2bn; XL Re combined ratio <90%; cat loss ratio within plan",
      `{"velocity":"+10%","predictability":"+15pp"}`,
      `["Alternative capital deployed","XL Re combined ratio","Cat loss ratio"]`,
      "Layers",
      `["Reinsurance","Alternative Capital","Cat"]`,
      `["axa-prj-p-c-commercial-lines-growth"]`,
      "OKR: Sustain XL Re leadership through cycle"],
    ["axa-ch-6", 6, "Reserve Prudence Enhancement Cycle",
      "Buberl: 'We have taken advantage of these excellent results to further enhance reserve prudence.' This signals a counter-cyclical reserve strengthening that needs to be sustained without distorting reported underlying earnings trajectory.",
      "Codify reserve prudence framework into ORSA, communicate buffer levels transparently to analysts, and preserve flexibility for soft-cycle releases.",
      "Reserve framework + ORSA integration + analyst communication",
      "P&C reserve confidence level maintained >75th percentile; analyst alignment on prudence narrative; no material adverse development",
      `{"velocity":"+8%","predictability":"+22pp"}`,
      `["Reserve confidence level","Adverse development","Analyst alignment"]`,
      "ShieldCheck",
      `["Reserves","Prudence","ORSA"]`,
      `[]`,
      "OKR: Maintain through-cycle reserve strength"],
    ["axa-ch-7", 7, "2027-2029 Strategic Plan Readiness (Capital Markets Day Sept 21, 2026)",
      "AXA presents its new strategic plan on September 21, 2026 — the largest external commitment of the year. Plan must rebase ambitions post-AXA IM disposal, integrate Nobis & Prima acquisitions, and set credible 2029 targets.",
      "Run integrated plan workstreams: ambition setting, capital allocation framework, tech & AI roadmap, M&A integration, and ESG transition plan.",
      "Plan integration + investor narrative + financial framework",
      "Plan delivered Sept 21 2026; UEPS CAGR ambition set; SII ratio target communicated; investor reaction NPS >+30",
      `{"velocity":"+25%","predictability":"+20pp"}`,
      `["Plan delivery date","Investor NPS","Analyst consensus uplift"]`,
      "Map",
      `["Strategic Plan","Capital Markets Day","2027-2029"]`,
      `["axa-prj-axa-asset-management-restructuring","axa-prj-axa-next-innovation-division"]`,
      "OKR: Deliver credible 2027-2029 plan"],
    ["axa-ch-8", 8, "Foreign Exchange Headwind Mitigation",
      "FX cost AXA -2pp on UEPS in FY25, principally USD depreciation. Plus -€3.5bn shareholders' equity FX impact and -€1.5bn CSM FX impact. Material drag if not hedged.",
      "Expand strategic FX hedging program for USD/JPY/HKD net investment exposures, and review natural hedges from Bermuda/HK capital structure.",
      "Net investment hedging + capital structure review + tactical overlay",
      "FX impact on UEPS within ±1pp; shareholders equity FX impact <€1bn",
      `{"velocity":"+5%","predictability":"+25pp"}`,
      `["UEPS FX impact","Equity FX impact","CSM FX impact"]`,
      "Globe",
      `["FX","Hedging","Capital"]`,
      `[]`,
      "OKR: Insulate UEPS growth from FX volatility"],
  ];

  for (const c of challenges) {
    await db.execute(sql`
      INSERT INTO challenges (id, number, title, problem, solution, mechanism, metrics, vro_metrics, core_tracking_fields, icon_name, themes, related_ids, strategic_alignment, config_id)
      VALUES (${c[0]}, ${c[1]}, ${c[2]}, ${c[3]}, ${c[4]}, ${c[5]}, ${c[6]}, ${c[7]}, ${c[8]}, ${c[9]}, ${c[10]}, ${c[11]}, ${c[12]}, ${CFG})
      ON CONFLICT (id) DO NOTHING;
    `);
  }
  console.log(`✓ Inserted ${challenges.length} OCM challenges`);

  const capabilities: Array<[string, string, string, string, string, string, string, string, string, string]> = [
    ["axa-cap-1", VS_PC, "AXA Secure GPT — Enterprise LLM Platform",
      "Group-wide secure generative AI platform for underwriting assist, document Q&A, and internal knowledge retrieval. EU AI Act conformity-assessed.",
      "enabler", "active", "Group CIO", "240", "108", "30", "PI 26.3"],
    ["axa-cap-2", VS_PC, "AI-Powered Claims Triage & Settlement",
      "ML-driven claims FNOL triage, fraud scoring, and straight-through-processing for personal lines. EU AI Act high-risk conformity assessment in progress.",
      "business", "active", "Head of P&C Claims", "320", "145", "34", "PI 26.4"],
    ["axa-cap-3", VS_PC, "Reinsurance Pricing & Alternative Capital Engine (XL Re)",
      "Cat modeling, treaty pricing, and sidecar/ILS deal structuring platform supporting XL Re's +8% FY25 growth.",
      "business", "active", "CEO AXA XL Reinsurance", "180", "120", "32", "PI 26.2"],
    ["axa-cap-4", VS_LS, "Protection Sales Enablement (HK / CH / JP)",
      "Agent productivity platform driving Protection NB +11% growth in priority Asian markets.",
      "business", "active", "CEO AXA Asia & EME-LATAM", "200", "85", "28", "PI 27.1"],
    ["axa-cap-5", VS_LS, "Unit-Linked Digital Distribution",
      "Embedded digital advice and product configuration for Unit-Linked sales (FY25 NB +13%) across France, Italy, Switzerland.",
      "business", "active", "Head of Life & Savings", "160", "70", "26", "PI 26.4"],
    ["axa-cap-6", VS_LS, "Healthanea Digital Health Platform",
      "Member-facing digital health portal with telemedicine, claims tracking, and wellness journeys. Anchor capability for Health +17% growth.",
      "business", "active", "CEO Health Business", "220", "95", "31", "PI 27.2"],
    ["axa-cap-7", VS_PC, "ESG Underwriting Screening Engine",
      "Portfolio-level ESG risk screening for commercial underwriting, aligned to CSRD ESRS reporting requirements.",
      "enabler", "active", "Group Chief Sustainability Officer", "120", "60", "22", "PI 26.4"],
    ["axa-cap-8", VS_PC, "Customer NPS & Experience Platform",
      "Group-wide customer feedback, journey analytics, and NPS measurement supporting AXA's 'leading brand & high customer NPS' right-to-win.",
      "business", "active", "Group Chief Customer Officer", "140", "82", "24", "PI 26.3"],
    ["axa-cap-9", VS_AM, "Capital Allocation & Solvency II Optimization Engine",
      "Group capital optimization platform — scenario modeling for SII revision (+17pts Q1 2027), reinsurance retention, and M&A capital impact.",
      "enabler", "active", "Group CFO", "180", "75", "29", "PI 27.1"],
    ["axa-cap-10", VS_PC, "Climate Stress Testing & Transition Planning",
      "ACPR-aligned climate scenario engine, transition plan modeling, and ORSA climate integration for Group + key entities.",
      "enabler", "active", "Group Chief Risk Officer", "150", "55", "25", "PI 27.2"],
  ];

  for (const c of capabilities) {
    await db.execute(sql`
      INSERT INTO capabilities (id, value_stream_id, name, description, type, status, owner, story_points, completed_points, wsjf_score, target_pi, created_at, updated_at, config_id, sync_status)
      VALUES (${c[0]}, ${c[1]}, ${c[2]}, ${c[3]}, ${c[4]}, ${c[5]}, ${c[6]}, ${c[7]}, ${c[8]}, ${c[9]}, ${c[10]}, NOW(), NOW(), ${CFG}, 'none')
      ON CONFLICT (id) DO NOTHING;
    `);
  }
  console.log(`✓ Inserted ${capabilities.length} capabilities`);

  console.log("\nDone seeding AXA Governance + OCM data.");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
