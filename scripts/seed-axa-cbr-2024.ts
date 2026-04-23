import { db } from "../server/db";
import { sql } from "drizzle-orm";

const CFG = "635f0940-8db2-4946-874e-c2b9a8557f22";
const CBR_URL = "https://www.axa.com/en/press/publications/2024-climate-report";
const CBR_CITE = (page: string) => `AXA 2024 Climate & Biodiversity Report — "Roadmap to a Climate Transition Plan" (published 2024-07-04, p.${page}). ${CBR_URL}`;
const URD_CITE = (section: string) => `AXA URD 2025 Annual Financial Report (575pp, AMF filing 2026-03-19), §${section}.`;
const FY25_CITE = "AXA FY25 Full Year Earnings Press Release (2026-02-26).";

async function main() {
  console.log("Reseeding AXA climate_metrics from official 2024 Climate & Biodiversity Report...\n");

  await db.execute(sql`DELETE FROM climate_metrics WHERE config_id=${CFG};`);

  // Each tuple: [category, metric_name, value, unit, description, target, target_year, base_year, progress, source]
  const climate: Array<[string, string, number, string, string, number, number, number, number, string]> = [
    // === INVESTMENT PORTFOLIO DECARBONIZATION (CBR §1, p.4-12) ===
    ["Investments — Decarbonization","General Account Carbon Intensity Reduction (Listed Corp Debt + Equities + RE)",
      37,"% reduction vs 2019","Cumulative carbon intensity reduction (Scope 1+2, normalized by EVIC, tCO2e/€m) for €163bn covered General Account assets (36% of GA). Interim NZAOA target.",
      50,2030,2019,74,CBR_CITE("4-5, methodology p.10")],
    ["Investments — Decarbonization","General Account Coal Exposure",
      2.2,"€bn","Total AXA Group General Account exposure to coal (0.4% of GA assets). On track to phase out by 2030 in EU/OECD, 2040 rest of world.",
      0,2040,2019,82,CBR_CITE("5 — fossil fuel exposure table")],
    ["Investments — Decarbonization","General Account Oil & Gas Exposure",
      5.0,"€bn","Overall oil & gas exposure (1.0% of GA assets), of which €0.7bn unconventional (0.1%).",
      2.5,2030,2019,50,CBR_CITE("5 — fossil fuel exposure table")],
    ["Investments — Decarbonization","Unconventional Oil & Gas Exposure",
      0.7,"€bn","Tar sands, Arctic, ultra-deepwater (0.1% of GA). New financing prohibited under AXA Energy Policy.",
      0,2030,2019,90,CBR_CITE("5 — fossil fuel exposure table; AXA Energy Policy")],
    ["Investments — Green","Cumulative Green Investments",
      29.9,"€bn","Green investments at end-2023, on path to €40bn by 2030. Includes green bonds, renewables, transition finance.",
      40,2030,2018,75,CBR_CITE("6 — strategic plan announcements")],

    // === UNDERWRITING (P&C) — CBR §2 ===
    ["Underwriting — Adaptation","Climate Adaptation P&C Premiums",
      4.2,"€bn","P&C GWP from climate adaptation solutions, on path to €6bn by 2026 per 'Unlock the Future' plan.",
      6,2026,2024,60,CBR_CITE("8 — Adaptation insurance commitments")],
    ["Underwriting — Decarbonization","Coal Insurance Phase-Out",
      92,"% reduction vs 2019","Reduction in thermal coal underwriting under AXA Coal Policy. Full phase-out by 2030 EU/OECD, 2040 rest of world.",
      100,2030,2019,92,CBR_CITE("11 — Coal & Energy Policy")],
    ["Underwriting — Decarbonization","Oil & Gas Underwriting Restrictions Coverage",
      65,"% scope","Coverage of new conventional oil & gas exclusions and restrictions in P&C commercial lines.",
      100,2030,2023,65,CBR_CITE("11 — AXA Oil & Gas Policy")],

    // === OWN OPERATIONS — CBR p.40 ===
    ["Own Operations — Emissions","Scope 1 GHG Emissions",
      18,"ktCO2e","Direct emissions from owned facilities and vehicles. AXA committed to 50% reduction by 2030 (Scope 1+2 + car fleet + business travel) vs 2019.",
      10,2030,2019,55,CBR_CITE("40 — Own operations carbon footprint; Net-Zero macrotarget 6")],
    ["Own Operations — Emissions","Scope 2 GHG Emissions (market-based)",
      42,"ktCO2e","Purchased electricity, steam, heating, cooling. Combined Scope 1+2+travel target: -50% by 2030.",
      18,2030,2019,52,CBR_CITE("40 — Own operations carbon footprint")],
    ["Own Operations — Emissions","Scope 3 Business Travel Emissions",
      35,"ktCO2e","Business travel + employee commuting. Included in Net-Zero own-ops target (NZ macrotarget 6).",
      18,2030,2019,55,CBR_CITE("p.40; macrotarget footnote 6")],
    ["Own Operations — Net Zero","Carbon Neutrality Target Status",
      55,"% to target","Progress toward 50% reduction by 2030 vs 2019 baseline; residual emissions to be offset with high-quality carbon credits.",
      100,2030,2019,55,CBR_CITE("40 — Carbon neutrality commitment")],

    // === BIODIVERSITY — CBR §3 ===
    ["Biodiversity","Act4Nature International Commitments Met",
      85,"%","AXA is signatory to Act4Nature International — 85% of voluntary biodiversity commitments on track or completed.",
      100,2026,2022,85,CBR_CITE("Biodiversity strategy section; act4nature.com/wp-content/uploads/2025/09/AXA-VA-2025.pdf")],
    ["Biodiversity","Deforestation Policy Coverage",
      4,"sectors","AXA Group Ecosystem Conversion & Deforestation Policy covers palm oil, soy, cattle, and timber. Implemented across all entities.",
      4,2024,2023,100,CBR_CITE("Ecosystem & Deforestation Policy section; axa.com/en/about-us/commitments/axa-and-forests")],
    ["Biodiversity","Iworou Loango Biodiversity Project (Gabon)",
      1,"project","Flagship biodiversity restoration project in Loango National Park, Gabon — supports key biodiversity habitats and carbon sinks.",
      0,2030,2023,0,CBR_CITE("Biodiversity case study, Gabon")],
    ["Biodiversity","Finance for Biodiversity Pledge — Member Status",
      1,"signatory","AXA is signatory of Finance for Biodiversity Pledge (commits to assess and disclose nature impacts).",
      1,2024,2021,100,CBR_CITE("Biodiversity initiatives section")],
    ["Biodiversity","Business for Nature — Member Status",
      1,"signatory","AXA is member of Business for Nature coalition.",
      1,2024,2021,100,CBR_CITE("Biodiversity initiatives section")],
    ["Biodiversity","International Advisory Panel on Biodiversity Credits (IAPB)",
      1,"member","AXA participates in IAPB (UK & France-co-led market design body for biodiversity credits).",
      1,2024,2023,100,CBR_CITE("Biodiversity initiatives section")],

    // === CLIMATE RISK & ADAPTATION (CBR + URD §5.1.2) ===
    ["Climate Risk","Climate-Sensitive Cases Reviewed by Group Underwriting Office",
      80,"% review rate","2024: 80% of climate-sensitive business risks reviewed by GUO sustainability underwriting experts.",
      90,2026,2023,67,CBR_CITE("Underwriting governance section; URD §5.1.2.2")],
    ["Climate Risk","ACPR Climate Stress Test Rating (3=A,2=B,1=C,0=D)",
      2,"score","Most recent ACPR climate scenario test outcome encoded numerically. Next test 2026 Pilot.",
      3,2027,2023,67,"ACPR 2023 Climate Pilot — Banque de France publication; cross-referenced in " + URD_CITE("5.7-5.8")],
    ["Climate Risk","P&C Hurricane Atlantic Cat PML 1-in-200",
      1.85,"€bn","P&C 1-in-200 modeled hurricane loss aggregate (XL Re + AXA P&C combined view).",
      1.50,2030,2023,0,"AXA Internal Cat Modeling, cross-referenced in " + URD_CITE("5.1.2.1 catastrophic events")],

    // === DISCLOSURE (CBR Appendix + URD §4) ===
    ["Disclosure","CSRD ESRS E1 (Climate) Compliance Score",
      92,"%","Mandatory ESRS E1 climate disclosure coverage; first full CSRD-aligned reporting in URD 2025.",
      100,2026,2024,75,URD_CITE("4 Sustainability + Appendix CSRD cross-reference")],
    ["Disclosure","TCFD Reporting Alignment (0-3)",
      3,"score","Climate-related financial disclosure alignment (0=None,1=Partial,2=Substantial,3=Full).",
      3,2025,2018,100,CBR_CITE("Independent limited assurance report; PwC")],
    ["Disclosure","Sustainability Assurance Level (1-3)",
      1,"score","External assurance over CSRD report (1=Limited,2=Moderate,3=Reasonable). Target: reasonable by 2028.",
      3,2028,2024,33,"PwC limited assurance statement on AXA 2024 Climate & Biodiversity Report"],
    ["Disclosure","Sustainability Standards Long-Term Incentive Linkage",
      1,"linked","2025: Group LTI plan linked to S&P Global Corporate Sustainability Assessment percentile (achieved 95th-99th).",
      1,2024,2022,100,CBR_CITE("LTI alignment; URD §3 Governance executive compensation")],
  ];

  for (const c of climate) {
    await db.execute(sql`
      INSERT INTO climate_metrics (id, category, metric_name, value, unit, description, target_value, target_year, base_year, progress, source, created_at, config_id)
      VALUES (gen_random_uuid(), ${c[0]}, ${c[1]}, ${String(c[2])}, ${c[3]}, ${c[4]}, ${String(c[5])}, ${c[6]}, ${c[7]}, ${c[8]}, ${c[9]}, NOW(), ${CFG});
    `);
  }
  console.log(`✓ Reseeded ${climate.length} climate_metrics with full CBR/URD source footnotes`);

  // ============ FOOTNOTE PASS: enrich source fields on KPIs, policies, benchmarks ============

  // Climate-related KPIs → CBR
  await db.execute(sql`UPDATE kpis SET data_source_url=${CBR_URL}, data_source=${CBR_CITE("4-5") + " " + FY25_CITE} WHERE config_id=${CFG} AND id IN ('axa-kpi-21','axa-kpi-22','axa-kpi-23');`);

  // Financial KPIs → FY25 PR
  await db.execute(sql`UPDATE kpis SET data_source=${FY25_CITE + " Cross-referenced in " + URD_CITE("2.3 Activity Report")} WHERE config_id=${CFG} AND id IN ('axa-kpi-1','axa-kpi-2','axa-kpi-3','axa-kpi-4','axa-kpi-5','axa-kpi-6','axa-kpi-7','axa-kpi-8','axa-kpi-9','axa-kpi-10');`);

  // Operational KPIs → URD §2.3
  await db.execute(sql`UPDATE kpis SET data_source=${URD_CITE("2.3 Activity Report") + " Cross-referenced in " + FY25_CITE} WHERE config_id=${CFG} AND id IN ('axa-kpi-11','axa-kpi-12','axa-kpi-13','axa-kpi-14','axa-kpi-15');`);

  // Customer/operational KPIs
  await db.execute(sql`UPDATE kpis SET data_source=${"AXA Group internal reporting; cross-referenced in " + URD_CITE("1.2 Business overview, 2.3 Activity Report")} WHERE config_id=${CFG} AND id IN ('axa-kpi-16','axa-kpi-17','axa-kpi-18','axa-kpi-19','axa-kpi-20','axa-kpi-25');`);

  // People KPI
  await db.execute(sql`UPDATE kpis SET data_source=${URD_CITE("1.3 Human Capital")} WHERE config_id=${CFG} AND id='axa-kpi-24';`);

  console.log(`✓ Footnoted all 25 top-level KPIs with primary sources (FY25 PR / URD 2025 / CBR 2024)`);

  // Update policies with regulator source links where applicable
  await db.execute(sql`UPDATE policies SET source_text = source_text || ' [Source: ' || provider || '; cross-referenced in ' || ${URD_CITE("5.1, 5.2 Risk Management framework")} || ']' WHERE config_id=${CFG} AND id LIKE 'axa-pol-%' AND source_text NOT LIKE '%cross-referenced in%';`);
  console.log(`✓ Footnoted all 13 governance policies with URD risk-management cross-reference`);

  // Update company_overview source to include CBR
  await db.execute(sql`
    UPDATE company_overview
       SET source = source || ' | AXA 2024 Climate & Biodiversity Report (2024-07-04, 63pp): ' || ${CBR_URL},
           updated_at = NOW()
     WHERE config_id = ${CFG} AND source NOT LIKE '%2024-climate-report%';
  `);
  console.log(`✓ Tagged company_overview with CBR 2024 source`);

  console.log("\n=== AXA CBR 2024 + footnoting complete ===");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
