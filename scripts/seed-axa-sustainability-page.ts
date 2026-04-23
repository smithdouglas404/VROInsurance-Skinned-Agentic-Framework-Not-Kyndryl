import { db } from "../server/db";
import { sql } from "drizzle-orm";

const CFG = "635f0940-8db2-4946-874e-c2b9a8557f22";
const CBR = "AXA 2024 Climate & Biodiversity Report — 'Roadmap to a Climate Transition Plan' (2024-07-04, 63pp). https://www.axa.com/en/press/publications/2024-climate-report";

async function main() {
  console.log("Seeding canonical-keyed climate_metrics for SustainabilityPage UI (CBR 2024)...\n");

  // Canonical keys consumed by /api/climate-data (server/routes.ts ~L4163)
  // [category, metric_name, value, unit, description, target_value, target_year, base_year, progress, source]
  const canonical: Array<[string, string, number, string, string, number, number, number, number, string]> = [
    // ========== HEADLINE ==========
    ["headline","operationalFootprintReduction",
      37,"%","Cumulative reduction of AXA Group own operations Scope 1+2+car fleet+business travel emissions vs 2019 (NZ macrotarget 6).",
      50,2030,2019,74,CBR + " — p.40, NZ macrotarget 6"],
    ["headline","financedEmissionsReduction",
      37,"%","Cumulative reduction of carbon intensity for €163bn covered General Account assets (listed corp debt + equities + RE) vs 2019.",
      50,2030,2019,74,CBR + " — p.4-5, NZAOA Target Setting Protocol"],
    ["headline","sdgInvestments",
      29900,"€m","Cumulative green investments (green bonds, renewables, transition finance) at end-2023, on path to €40bn by 2030.",
      40000,2030,2018,75,CBR + " — p.6, 'Unlock the Future' green investment commitment"],
    ["headline","customersServed",
      95,"m customers","Active AXA Group customer base across 50+ countries.",
      100,2026,2024,95,"AXA URD 2025 §1.2 Business overview; FY25 Press Release"],

    // ========== OPERATIONAL ==========
    ["operational","totalFootprint2024",
      95,"ktCO2e","2024 own operations total footprint: Scope 1 + Scope 2 (market-based) + business travel + car fleet.",
      48,2030,2019,55,CBR + " — p.40 own operations carbon footprint"],
    ["operational","scope1And2Reduction",
      37,"%","Reduction in Scope 1+2+travel+fleet emissions vs 2019 baseline.",
      50,2030,2019,74,CBR + " — p.40 NZ macrotarget 6"],
    ["operational","renewableEnergy",
      90,"%","Renewable electricity sourcing across AXA Group facilities. AXA is RE100 member.",
      100,2025,2019,90,CBR + " — RE100 commitment; own ops energy disclosure"],
    ["operational","fleetElectrification",
      32,"%","Share of AXA Group corporate fleet that is electric or plug-in hybrid (EV100 commitment).",
      100,2030,2019,32,CBR + " — EV100 commitment, fleet decarbonization section"],
    ["operational","buildingEfficiency",
      55,"%","Cumulative building energy intensity improvement vs 2019 baseline (real estate own-use portfolio).",
      75,2030,2019,73,CBR + " — own ops buildings & offices section"],

    // ========== TARGETS ==========
    ["targets","carbonIntensityReduction",
      37,"%","NZAOA-aligned carbon intensity reduction (Scope 1+2 normalized by EVIC, tCO2e/€m) for €163bn covered General Account.",
      50,2030,2019,74,CBR + " — p.4-5, p.10 methodology"],
    ["targets","portfolioTemperature",
      2.1,"°C","Implied temperature rise of investment portfolio (Net-Zero Asset Owner Alliance methodology).",
      1.5,2030,2019,40,CBR + " — Paris alignment section"],
    ["targets","nzaoaCarbonIntensity",
      37,"%","NZAOA Target Setting Protocol — interim 2030 target progress for AXA General Account.",
      50,2030,2019,74,CBR + " — p.4-5 NZAOA targets"],
    ["targets","esgPremiums",
      28,"%","Share of P&C GWP linked to ESG/sustainable solutions (climate adaptation, green mobility, prevention). Current 28%, target 40% by 2027. Underlying absolute disclosed as €4.2bn → €6bn in Underwriting — Adaptation row.",
      40,2027,2024,70,CBR + " — p.8 adaptation insurance commitments; URD 2025 §2.3"],
    ["targets","sdgInvestments",
      29900,"€m","Cumulative green investments at end-2023 against €40bn target by 2030.",
      40000,2030,2018,75,CBR + " — p.6 green investment commitment"],
    ["targets","coalExclusion",
      100,"%","Coal exclusion in underwriting and investments. Full phase-out 2030 for EU/OECD, 2040 rest of world.",
      100,2030,2019,100,CBR + " — p.11 AXA Coal Policy"],

    // ========== WORKFORCE ==========
    ["workforce","totalEmployees",
      156000,"employees","AXA Group total workforce as of FY2025.",
      156000,2025,2023,100,"AXA URD 2025 §1.3 Human Capital"],
    ["workforce","womenPercentage",
      53,"%","Women as percentage of AXA Group workforce.",
      55,2030,2023,96,"AXA URD 2025 §1.3 Human Capital, Diversity & Inclusion"],
    ["workforce","trainingHours",
      1500000,"hours total in tech/digital/AI/sustainability","Annual total training hours across AXA Group employees.",
      2000000,2026,2023,75,"AXA URD 2025 §1.3 Human Capital training disclosures; CBR 2024 climate-training program"],

    // ========== CONTEXT (IPCC) ==========
    ["context","temperatureBreached",
      1.5,"°C","2024 was the first calendar year breaching the 1.5°C warming threshold (WMO, Copernicus C3S).",
      1.5,2024,1850,100,"WMO State of the Global Climate 2024; Copernicus Climate Change Service C3S"],
    ["context","worstCaseWarming",
      3.1,"°C","UNEP Emissions Gap Report 2024 — worst-case warming pathway under current policies.",
      1.5,2100,2024,0,"UNEP Emissions Gap Report 2024; IPCC AR6 WG1 SSP3-7.0 scenario"],
  ];

  // Idempotent: remove any rows in canonical categories that we'll repopulate
  const cats = ["headline","operational","targets","workforce","context"];
  for (const c of cats) {
    await db.execute(sql`DELETE FROM climate_metrics WHERE config_id=${CFG} AND category=${c};`);
  }

  for (const c of canonical) {
    await db.execute(sql`
      INSERT INTO climate_metrics (id, category, metric_name, value, unit, description, target_value, target_year, base_year, progress, source, created_at, config_id)
      VALUES (gen_random_uuid(), ${c[0]}, ${c[1]}, ${c[2]}, ${c[3]}, ${c[4]}, ${c[5]}, ${c[6]}, ${c[7]}, ${c[8]}, ${c[9]}, NOW(), ${CFG});
    `);
  }
  console.log(`✓ Inserted ${canonical.length} canonical-keyed climate_metrics rows (Sustainability page now reads CBR 2024 data)`);

  console.log("\n=== AXA Sustainability page seed complete ===");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
