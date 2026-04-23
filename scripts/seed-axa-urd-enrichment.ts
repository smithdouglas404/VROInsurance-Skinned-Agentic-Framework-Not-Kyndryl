import { db } from "../server/db";
import { sql } from "drizzle-orm";

const CFG = "635f0940-8db2-4946-874e-c2b9a8557f22";
const VS_PC = `${CFG}-vs-property-casualty`;
const VS_LS = `${CFG}-vs-life-savings`;

async function main() {
  console.log("Enriching AXA with URD 2025 (575-page Universal Registration Document) data...\n");

  // 1. UPGRADE existing 5 enterprise risks with URD-grounded descriptions (AXA URD §5.1)
  const upgrades = [
    ["rc-climate","Climate Risk","Physical & transition climate risk (URD §5.1.1, §5.1.2). Includes Nat Cat exposure (hurricane, wildfire, severe convective storms), portfolio carbon transition risk, ACPR climate stress test outcomes, and Energy-Climate Law (ECL) compliance. Group monitors via Climate VAR and PCAF insurance-associated emissions.","high","volatile"],
    ["rc-market","Market Risk","Interest rate, credit spread, equity, FX and inflation risk (URD §5.1.1 Financial Risks, §5.3). 224% Solvency II ratio sensitive to ±50bp rates, ±100bp spreads, and equity shock. USD/JPY/HKD net investment exposure caused -2pp UEPS FX impact in FY25.","medium","worsening"],
    ["rc-operational","Operational Risk","Process, people, systems failure (URD §5.1.2.2, §5.7). Covers transaction processing errors, fraud, model risk (PRA SS1/23), business continuity, and outsourcing/third-party dependencies (DORA effective 17-Jan-2025).","medium","stable"],
    ["rc-regulatory","Regulatory Risk","Solvency II revision (+17pts SII expected Q1 2027), Insurance Capital Standard (ICS), IAIG Common Framework, ECL, EU AI Act conformity for high-risk underwriting/claims AI, CSRD ESRS reporting (URD §5.1.2.2, §5.8).","high","volatile"],
    ["rc-technology","Technology & Cyber Risk","Cyber-attacks of increasing sophistication, AI tool failure (newly flagged in URD 2025), enterprise collaboration tool risk, and third-party concentration on cloud/LLM providers. Group cyber program centrally governed; AXA was among first insurers to disclose AI-tool-failure as a top risk factor.","high","worsening"],
  ];

  for (const [key, name, desc, sev, trend] of upgrades) {
    await db.execute(sql`
      UPDATE enterprise_risks
         SET name = ${name + " — AXA Group"},
             description = ${desc},
             severity = ${sev},
             trend = ${trend}
       WHERE config_id = ${CFG} AND category_id = ${`${CFG}-${key}`};
    `);
  }
  console.log(`✓ Upgraded ${upgrades.length} enterprise risks with URD §5 risk-factor narrative`);

  // 2a. ADD 3 missing risk categories first (FK requirement)
  const newCats = [
    ["rc-insurance","Insurance Risk","Underwriting, reserve, mortality and Cat","umbrella","#0F766E"],
    ["rc-strategic","Strategic Risk","Plan execution and M&A","compass","#9333EA"],
    ["rc-credit","Credit & Counterparty","Credit spread and counterparty","banknote","#DC2626"],
  ];
  for (const [key, name, sub, icon, color] of newCats) {
    await db.execute(sql`
      INSERT INTO enterprise_risk_categories (id, name, subtitle, icon, color, created_at, config_id)
      VALUES (${`${CFG}-${key}`}, ${name}, ${sub}, ${icon}, ${color}, NOW(), ${CFG})
      ON CONFLICT (id) DO NOTHING;
    `);
  }
  console.log(`✓ Added ${newCats.length} risk categories (Insurance, Strategic, Credit)`);

  // 2b. ADD 3 missing enterprise risk entries from URD taxonomy
  const newRisks = [
    ["rc-insurance","Insurance Risk","P&C reserve risk, life mortality/longevity risk, catastrophic events (Nat Cat, pandemic, terrorism), and reinsurance counterparty risk (URD §5.1.2.1, §5.6). Reserve prudence enhanced in FY25; XL Re alternative-capital (sidecars/ILS) supports +8% growth.","high","stable"],
    ["rc-strategic","Strategic Risk","Execution risk on 'Unlock the Future' 2024-26 plan, AXA IM divestiture transition (TSA with BNP Paribas through 2026), Nobis/Prima integration in Italy, and 2027-2029 plan delivery at CMD on Sept 21, 2026 (URD §5.8.1).","high","volatile"],
    ["rc-credit","Credit & Counterparty Risk","Concentration in fixed-income portfolio (€406bn AUM), reinsurance recoverable concentration, and bank counterparty exposure (URD §5.1.1, §5.4). Investment grade portfolio average; sovereign exposure managed under SAA framework.","medium","stable"],
  ];

  for (const [key, name, desc, sev, trend] of newRisks) {
    await db.execute(sql`
      INSERT INTO enterprise_risks (id, category_id, name, description, severity, trend, created_at, config_id)
      VALUES (gen_random_uuid(), ${`${CFG}-${key}`}, ${name + " — AXA Group"}, ${desc}, ${sev}, ${trend}, NOW(), ${CFG})
      ON CONFLICT DO NOTHING;
    `);
  }
  console.log(`✓ Added ${newRisks.length} new enterprise risk categories (Insurance, Strategic, Credit)`);

  // 3. ADD 3 project-level risks for URD-flagged emerging exposures
  const newProjectRisks = [
    [`${CFG}-axa-secure-gpt`,"AI tool failure causing customer detriment (URD §5.1.2.2 newly flagged 2025)","medium","high","open","Conformity assessment per EU AI Act; bias monitoring; human-in-the-loop on customer-facing decisions; AI Risk Committee oversight","Group CIO + Group CRO"],
    [`${CFG}-move-to-the-cloud-initiative`,"Third-party concentration risk under DORA (cloud + LLM providers)","high","high","open","Multi-vendor architecture (AWS+Azure+GCP); contractual SLAs aligned to DORA Art. 28-30; critical third-party register maintained","Group CISO"],
    [`${CFG}-p-c-commercial-lines-growth`,"Catastrophic event accumulation (URD §5.1.2.1 — hurricane, wildfire, severe convective storms)","medium","high","mitigating","Sidecar capacity; Nat Cat XOL retention review; PML monitoring; Florida/Caribbean exit reviews","Head of Cat Underwriting + CEO AXA XL"],
  ];

  for (const r of newProjectRisks) {
    await db.execute(sql`
      INSERT INTO risks (id, project_id, name, probability, impact, status, mitigation, owner, created_at, config_id)
      VALUES (gen_random_uuid(), ${r[0]}, ${r[1]}, ${r[2]}, ${r[3]}, ${r[4]}, ${r[5]}, ${r[6]}, NOW(), ${CFG})
      ON CONFLICT DO NOTHING;
    `);
  }
  console.log(`✓ Added ${newProjectRisks.length} URD-flagged project risks (AI tool failure, DORA third-party, Cat accumulation)`);

  // 4. ADD 4 capabilities to reach B&M parity (10 → 14)
  const newCaps = [
    ["axa-cap-11", VS_PC, "Nat Cat Modeling & PML Engine",
      "Group catastrophe modeling, PML aggregation, and reinsurance program optimization aligned to URD §5.1.2.1 catastrophic event risk factor.",
      "enabler","active","Head of Cat Underwriting","160","60","27","PI 26.4"],
    ["axa-cap-12", VS_PC, "Cyber Defense & SOC Operations",
      "24x7 SOC, threat intelligence, EDR/XDR, and incident response capabilities. Centrally governed per URD §5.1.2.2 cyber-attack risk factor.",
      "enabler","active","Group CISO","210","145","33","PI 26.3"],
    ["axa-cap-13", VS_LS, "ALM & SAA Optimization Platform",
      "Group asset-liability management, strategic asset allocation, and ORSA simulation engine. Critical to managing market/inflation/credit risks per URD §5.1.1.",
      "enabler","active","Group CIO Investments","180","95","30","PI 27.1"],
    ["axa-cap-14", VS_PC, "Reserve Adequacy & Actuarial Validation",
      "Group reserve setting, actuarial peer review, and reserve prudence framework supporting Buberl's FY25 'enhance reserve prudence' commitment.",
      "enabler","active","Group Chief Actuary","150","80","28","PI 26.4"],
  ];

  for (const c of newCaps) {
    await db.execute(sql`
      INSERT INTO capabilities (id, value_stream_id, name, description, type, status, owner, story_points, completed_points, wsjf_score, target_pi, created_at, updated_at, config_id, sync_status)
      VALUES (${c[0]}, ${c[1]}, ${c[2]}, ${c[3]}, ${c[4]}, ${c[5]}, ${c[6]}, ${c[7]}, ${c[8]}, ${c[9]}, ${c[10]}, NOW(), NOW(), ${CFG}, 'none')
      ON CONFLICT (id) DO NOTHING;
    `);
  }
  console.log(`✓ Added ${newCaps.length} URD-derived capabilities (Cat Modeling, Cyber SOC, ALM/SAA, Reserve Validation)`);

  // 5. ADD 1 governance policy newly emphasised in URD: Energy-Climate Law (ECL)
  await db.execute(sql`
    INSERT INTO policies (id, name, provider, document_id, source_text, generated_code, code_format, created_at, config_id)
    VALUES ('axa-pol-13', 'French Energy-Climate Law (Loi Énergie-Climat — Article 29)', 'French Government / ACPR', 'FR-LEC-Art29',
      'French national law requiring institutional investors and insurers to disclose ESG and climate strategy alignment with national low-carbon strategy. AXA Group reports under Article 29 LEC annually.',
      ${`ecl_article_29:\n  scope: institutional_investors_and_insurers\n  disclosures: [esg_strategy, climate_strategy, biodiversity, alignment_with_lec]\n  reporting_frequency: annual\n  audit: required\n  enforcement_authority: amf_acpr`},
      'yaml', NOW(), ${CFG})
    ON CONFLICT (id) DO NOTHING;
  `);
  console.log(`✓ Added Energy-Climate Law governance policy (URD-flagged regulatory framework)`);

  // 6. SET climate director on company_overview (Group CSO is part of Brand/Sust portfolio, name not in URD — leave null but note source)
  await db.execute(sql`
    UPDATE company_overview
       SET source = source || ' | URD 2025 Annual Financial Report (575pp, AMF filing 2026-03-19)',
           updated_at = NOW()
     WHERE config_id = ${CFG};
  `);
  console.log(`✓ Tagged company_overview source with URD reference`);

  console.log("\n=== AXA URD enrichment complete ===");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
