import { db } from "../server/db";
import { sql } from "drizzle-orm";

const CFG = "635f0940-8db2-4946-874e-c2b9a8557f22";
const D_PC = `${CFG}-property-casualty`;
const D_LS = `${CFG}-life-savings`;
const D_AM = `${CFG}-asset-management`;

// AXA project ids
const PRJ = {
  ai_claims: `${CFG}-ai-powered-claims-systems`,
  am_restruct: `${CFG}-axa-asset-management-restructuring`,
  portal: `${CFG}-axa-customer-portal-redesign`,
  next: `${CFG}-axa-next-innovation-division`,
  gpt: `${CFG}-axa-secure-gpt`,
  climate: `${CFG}-climate-change-mitigation-program`,
  digital_comm: `${CFG}-digital-commercial-platform`,
  emerging: `${CFG}-emerging-markets-acceleration`,
  health_prot: `${CFG}-health-and-protection-expansion`,
  healthanea: `${CFG}-healthanea-digital-platform`,
  integrated_health: `${CFG}-integrated-health-solutions`,
  cloud: `${CFG}-move-to-the-cloud-initiative`,
  pc_growth: `${CFG}-p-c-commercial-lines-growth`,
  upskill: `${CFG}-workforce-upskilling-program`,
};

async function main() {
  console.log("Filling AXA gaps to full population...\n");

  // ===================================================================
  // 1. TOP-LEVEL KPIs (currently 0; B&M has 25)
  // ===================================================================
  const kpis: Array<[string, string, string, string, number, number, number, string, string, number, string]> = [
    // [id, name, description, category, current, target, baseline, unit, trend, weight, source]
    ["axa-kpi-1","Solvency II Ratio","Group SCR coverage ratio","financial",224,220,216,"%","up",10,"AXA FY25 Press Release"],
    ["axa-kpi-2","Underlying Earnings","Group underlying earnings","financial",8368,8800,8078,"€m","up",10,"AXA FY25 Press Release"],
    ["axa-kpi-3","Underlying EPS","Underlying earnings per share","financial",3.86,4.10,3.57,"€","up",10,"AXA FY25 Press Release"],
    ["axa-kpi-4","Underlying Return on Equity","UROE","financial",16.0,16.5,15.2,"%","up",9,"AXA FY25 Press Release"],
    ["axa-kpi-5","Gross Written Premiums","Group GWP","financial",115524,121000,110316,"€m","up",9,"AXA FY25 Press Release"],
    ["axa-kpi-6","Net Income","Group net income","financial",9797,10200,7886,"€m","up",8,"AXA FY25 Press Release"],
    ["axa-kpi-7","Debt Gearing","Group debt gearing ratio","financial",22.3,21.0,20.6,"%","down",7,"AXA FY25 Press Release"],
    ["axa-kpi-8","Cash at Holding","Holding company cash","financial",5600,5800,4000,"€m","up",7,"AXA FY25 Press Release"],
    ["axa-kpi-9","CSM (Contractual Service Margin)","Insurance future profits liability","financial",33300,34500,33900,"€m","stable",8,"AXA FY25 Press Release"],
    ["axa-kpi-10","Dividend Per Share","Annual dividend","financial",2.32,2.50,2.15,"€","up",8,"AXA FY25 Press Release"],
    ["axa-kpi-11","P&C Combined Ratio","Property & Casualty combined ratio","operational",90.5,89.5,91.6,"%","down",10,"AXA FY25 Activity Report"],
    ["axa-kpi-12","P&C Expense Ratio","P&C operating expense ratio","operational",26.8,26.0,27.5,"%","down",8,"AXA FY25 Activity Report"],
    ["axa-kpi-13","New Business Contribution","Life NB contribution","operational",2200,2400,2050,"€m","up",9,"AXA FY25 Press Release"],
    ["axa-kpi-14","CSM Normalized Growth","CSM organic growth rate","operational",2.0,3.0,1.5,"%","up",7,"AXA FY25 Press Release"],
    ["axa-kpi-15","Health Underlying Earnings Growth","YoY Health UE growth","operational",17,12,8,"%","up",9,"AXA FY25 Press Release"],
    ["axa-kpi-16","Customer NPS","Group net promoter score","customer",42,48,38,"pts","up",8,"AXA Customer Survey 2025"],
    ["axa-kpi-17","Digital Adoption Rate","Customers using digital channels","customer",62,72,55,"%","up",7,"AXA Digital Quarterly"],
    ["axa-kpi-18","Active Customers","Group active customer base","customer",95,100,93,"M","up",6,"AXA Group reporting"],
    ["axa-kpi-19","Claims Cycle Time","Avg P&C claims settlement days","customer",12,9,15,"days","down",7,"AXA Operations"],
    ["axa-kpi-20","STP Rate (Claims)","Straight-through-processed claims","operational",48,65,38,"%","up",7,"AXA Claims Ops"],
    ["axa-kpi-21","Carbon Footprint - Investments","Scope 3 financed emissions intensity","esg",65,55,80,"tCO2e/€m","down",8,"AXA Climate Report 2025"],
    ["axa-kpi-22","Green Investments","Cumulative green investments","esg",30,40,26,"€bn","up",8,"AXA Climate Report 2025"],
    ["axa-kpi-23","Coal Exposure Reduction","% reduction vs 2019 baseline","esg",78,100,55,"%","up",7,"AXA Net-Zero Asset Owner Alliance"],
    ["axa-kpi-24","Employee Engagement","Annual engagement survey score","people",78,82,75,"%","up",7,"AXA People Survey 2025"],
    ["axa-kpi-25","AI Use Cases in Production","Group AI deployments","operational",18,30,8,"count","up",7,"AXA Tech Office"],
  ];

  // idempotent: clear prior pass for these IDs
  await db.execute(sql`DELETE FROM kpis WHERE config_id=${CFG} AND id LIKE 'axa-kpi-%';`);
  for (const k of kpis) {
    await db.execute(sql`
      INSERT INTO kpis (id, name, description, category, current_value, target_value, baseline_value, unit, trend, weight, data_source, measurement_frequency, created_at, updated_at, config_id)
      VALUES (${k[0]}, ${k[1]}, ${k[2]}, ${k[3]}, ${k[4]}, ${k[5]}, ${k[6]}, ${k[7]}, ${k[8]}, ${k[9]}, ${k[10]}, 'quarterly', NOW(), NOW(), ${CFG});
    `);
  }
  console.log(`✓ ${kpis.length} top-level KPIs`);

  // ===================================================================
  // 2. PROJECT-LEVEL RISKS (currently 0; ~2 per project = 28)
  // ===================================================================
  const risks: Array<[string, string, string, string, string, string, string]> = [
    // [project_id, name, probability, impact, status, mitigation, owner]
    [PRJ.ai_claims,"EU AI Act high-risk conformity assessment delays","high","high","open","Engage external notified body Q2 2026; phase rollout starting with low-risk use cases","Group CIO"],
    [PRJ.ai_claims,"Model bias in personal lines claims triage","medium","high","open","Quarterly fairness audit; human-in-the-loop on edge cases; bias monitoring dashboard","Head of P&C Claims"],
    [PRJ.am_restruct,"Asset Management transition value leakage post-disposal","high","high","mitigating","Transition Services Agreement with BNP Paribas through 2026; retention bonuses","Group CFO"],
    [PRJ.am_restruct,"Client retention risk in Alts platform","medium","high","open","Dedicated client success team; quarterly NPS tracking","Head of AXA IM Alts"],
    [PRJ.portal,"GDPR compliance gap in new portal session telemetry","medium","medium","mitigating","DPIA completed; consent management platform integrated","Group DPO"],
    [PRJ.portal,"Mobile adoption below 60% target","medium","medium","open","Push notification strategy; in-app onboarding journeys","Group Chief Customer Officer"],
    [PRJ.next,"Venture investment write-down risk","high","medium","open","Disciplined stage-gating; €15m max single ticket","CEO AXA Next"],
    [PRJ.next,"Talent flight from Innovation Division","medium","medium","open","Retention LTI plan; clear product P&L ownership","Group CHRO"],
    [PRJ.gpt,"LLM hallucination in customer-facing copilot","high","high","mitigating","Retrieval-augmented generation only; human approval for outbound","Group CIO"],
    [PRJ.gpt,"DORA ICT third-party risk concentration on Anthropic/OpenAI","medium","high","open","Multi-vendor architecture; contractual SLAs aligned to DORA","Group CISO"],
    [PRJ.climate,"ACPR climate stress test underperformance","medium","high","open","Pre-test pilot Q3 2026; transition plan refresh","Group CRO"],
    [PRJ.climate,"Net-zero portfolio decarbonization trajectory off-track","medium","high","mitigating","Annual NZAOA progress review; coal exit acceleration","Group CSO"],
    [PRJ.digital_comm,"AXA XL platform integration scope creep","high","medium","open","Fixed-scope SOW; biweekly steerco; change-control board","CEO AXA XL Insurance"],
    [PRJ.digital_comm,"Broker NPS regression during migration","medium","high","mitigating","Parallel-run periods; broker advisory council","Head of Distribution"],
    [PRJ.emerging,"FX exposure on Mexico/Brazil/HK earnings","high","high","mitigating","Strategic net investment hedging program expansion","Group CFO"],
    [PRJ.emerging,"Local regulator pushback on cross-border product launches","medium","medium","open","In-country regulatory engagement; phased market entry","CEO Asia & EME-LATAM"],
    [PRJ.health_prot,"Mexico VAT treatment further deterioration","medium","high","open","Tax restructuring under review; margin offset via repricing","Mexico Country CEO"],
    [PRJ.health_prot,"Health utilization spike post-pandemic normalization","high","medium","mitigating","Predictive utilization models; provider network re-contracting","Health Pricing Director"],
    [PRJ.healthanea,"Telemedicine regulatory fragmentation across markets","medium","medium","open","Country-by-country compliance roadmap; modular feature toggles","Healthanea PM"],
    [PRJ.healthanea,"User adoption below 1M target","high","medium","open","Health-plan bundling; member onboarding journey rebuild","CEO Health Business"],
    [PRJ.integrated_health,"Provider network capacity constraints","medium","high","open","Strategic provider M&A pipeline; capacity contracts","Head of Health Networks"],
    [PRJ.integrated_health,"Care management software integration delays","medium","medium","mitigating","Vendor accountability framework; weekly delivery checkpoints","Health CIO"],
    [PRJ.cloud,"Cloud migration cost overrun (FinOps)","high","high","mitigating","FinOps office of CIO; reserved instances; daily spend alerts","Group CIO"],
    [PRJ.cloud,"Data sovereignty / DORA compliance for non-EU regions","medium","high","open","EU sovereign cloud zones; dual-region active-active","Group CISO"],
    [PRJ.pc_growth,"Soft commercial pricing cycle in 2026-27","high","high","open","Disciplined underwriting; reduced exposure in soft lines","CEO AXA XL Insurance"],
    [PRJ.pc_growth,"Cat exposure accumulation in Atlantic basin","medium","high","mitigating","Sidecar capacity; PML monitoring; Florida/Caribbean exit reviews","Head of Cat Underwriting"],
    [PRJ.upskill,"Skills gap in AI/data engineering","high","medium","mitigating","Internal academy with Coursera; targeted hiring; partner with INRIA","Group CHRO"],
    [PRJ.upskill,"Change fatigue from concurrent transformation programs","medium","high","open","Change-saturation index; sequencing governance forum","Group COO"],
  ];

  // idempotent
  await db.execute(sql`DELETE FROM risks WHERE config_id=${CFG};`);
  for (const r of risks) {
    await db.execute(sql`
      INSERT INTO risks (id, project_id, name, probability, impact, status, mitigation, owner, created_at, config_id)
      VALUES (gen_random_uuid(), ${r[0]}, ${r[1]}, ${r[2]}, ${r[3]}, ${r[4]}, ${r[5]}, ${r[6]}, NOW(), ${CFG});
    `);
  }
  console.log(`✓ ${risks.length} project risks`);

  // ===================================================================
  // 3. CLIMATE METRICS (delete placeholders, add 22 real)
  // ===================================================================
  await db.execute(sql`DELETE FROM climate_metrics WHERE config_id=${CFG};`);

  const climate: Array<[string, string, number, string, string, number, number, number, number, string]> = [
    // [category, metric_name, value, unit, description, target, target_year, base_year, progress, source]
    ["Emissions","Scope 1 GHG Emissions",18,"ktCO2e","Direct emissions from owned facilities and vehicles",10,2030,2019,55,"AXA Climate Report 2025"],
    ["Emissions","Scope 2 GHG Emissions (market-based)",42,"ktCO2e","Purchased electricity, steam, heating, cooling",18,2030,2019,52,"AXA Climate Report 2025"],
    ["Emissions","Scope 3 GHG Emissions (operations)",195,"ktCO2e","Business travel, supply chain, employee commuting",110,2030,2019,48,"AXA Climate Report 2025"],
    ["Emissions","Scope 3 Financed Emissions Intensity",65,"tCO2e/€m","Investment portfolio carbon intensity",55,2030,2019,42,"AXA Climate Report 2025"],
    ["Emissions","Scope 3 Insurance-Associated Emissions",72,"tCO2e/€m premium","P&C corporate underwriting carbon intensity",60,2030,2023,28,"PCAF Insurance-Associated Emissions Standard"],
    ["Net Zero","Net Zero Asset Owner Alliance Progress",78,"%","Cumulative coal exposure reduction vs 2019",100,2030,2019,78,"AXA NZAOA disclosure"],
    ["Net Zero","Listed Equity Decarbonization",24,"%","Reduction in listed equity portfolio carbon intensity vs 2019",50,2030,2019,48,"AXA NZAOA progress report"],
    ["Net Zero","Corporate Bond Decarbonization",27,"%","Reduction in corporate bond carbon intensity vs 2019",50,2030,2019,54,"AXA NZAOA progress report"],
    ["Transition","Green Investments",30,"€bn","Cumulative green investments (renewables, green bonds, transition)",40,2030,2018,75,"AXA Sustainability Report 2025"],
    ["Transition","Coal Insurance Phase-Out",92,"%","Reduction in thermal coal underwriting vs 2019 baseline",100,2030,2019,92,"AXA Coal Policy 2024"],
    ["Transition","Oil & Gas Underwriting Restrictions",65,"%","Coverage of new conventional oil & gas exclusions",100,2030,2023,65,"AXA O&G Policy 2024"],
    ["Transition","Sustainable Insurance Premiums",4.2,"€bn","P&C premiums on green / transition projects",6.0,2027,2024,40,"AXA P&C Sustainability"],
    ["Climate Risk","Physical Risk-Weighted Exposure (P&C)",18,"% portfolio","P&C portfolio in high physical risk zones",12,2030,2024,0,"AXA Climate VAR model"],
    ["Climate Risk","Transition Risk-Weighted Exposure (Investments)",14,"% portfolio","Investment exposure to high-transition-risk sectors",8,2030,2024,0,"AXA Investment Climate VAR"],
    ["Climate Risk","ACPR Climate Stress Test Rating (3=A,2=B,1=C,0=D)",2,"score","Most recent ACPR climate scenario test outcome encoded numerically",3,2027,2023,67,"ACPR 2023 Climate Pilot"],
    ["Climate Risk","Hurricane Atlantic Cat PML 1-in-200",1.85,"€bn","P&C 1-in-200 hurricane modeled loss",1.50,2030,2023,0,"AXA Cat Modeling"],
    ["Climate Risk","Wildfire-Exposed Underwriting Sites",2400,"count","Active P&C policies in wildfire HHRA Tier 1-2",1500,2030,2024,0,"USFS HHRA / AXA underwriting"],
    ["Adaptation","Climate Adaptation Solutions Premiums",1.8,"€bn","Premiums from parametric / adaptation-focused products",3.0,2028,2024,30,"AXA Climate Adaptation Initiative"],
    ["Adaptation","Climate Resilience R&D",45,"€m","Annual investment in climate science research (AXA Research Fund)",60,2028,2023,42,"AXA Research Fund"],
    ["Disclosure","CSRD ESRS E1 Compliance Score",92,"%","Coverage of mandatory ESRS E1 climate disclosures",100,2026,2024,75,"CSRD readiness assessment"],
    ["Disclosure","TCFD Reporting Alignment (0-3)",3,"score","Climate-related financial disclosure alignment (0=None,1=Partial,2=Substantial,3=Full)",3,2025,2018,100,"AXA Climate Report 2025"],
    ["Disclosure","Sustainability Assurance Level (1-3)",1,"score","External assurance over CSRD report (1=Limited,2=Moderate,3=Reasonable)",3,2028,2024,33,"PwC assurance statement (target: reasonable by 2028)"],
  ];

  for (const c of climate) {
    await db.execute(sql`
      INSERT INTO climate_metrics (id, category, metric_name, value, unit, description, target_value, target_year, base_year, progress, source, created_at, config_id)
      VALUES (gen_random_uuid(), ${c[0]}, ${c[1]}, ${String(c[2])}, ${c[3]}, ${c[4]}, ${String(c[5])}, ${c[6]}, ${c[7]}, ${c[8]}, ${c[9]}, NOW(), ${CFG});
    `);
  }
  console.log(`✓ ${climate.length} climate metrics (placeholders removed)`);

  // ===================================================================
  // 4. DIVISION RISKS (top up to 4/division = 12)
  // ===================================================================
  const divRisks: Array<[string, string, string, string, string]> = [
    // [division_id, type, level, description, mitigation]
    [D_PC,"Underwriting cycle","high","Soft cycle in commercial P&C 2026-27 may compress margins below plan","Disciplined underwriting; reduce soft-line capacity; pursue specialty lines"],
    [D_PC,"Catastrophe","high","Increasing frequency of secondary perils (wildfire, severe convective storms)","Sidecar capacity; cat XOL retention review; portfolio geographic rebalancing"],
    [D_PC,"Regulatory","medium","Solvency II revision (+17pts) may invite supervisor scrutiny on capital deployment","Pre-engage ACPR with deployment plan; transparent investor communication"],
    [D_LS,"Long-term rates","high","Sustained low rates impact G/A profitability and reinvestment yields","Shift product mix to capital-light (Protection, Unit-Linked); ALM optimization"],
    [D_LS,"Mortality / morbidity","medium","Adverse mortality trends in Switzerland Group Life duration","Re-pricing on next renewal; mortality modeling refresh"],
    [D_LS,"FX","medium","HKD/JPY depreciation impacts CSM and Asian earnings","Net investment hedging; capital structure review"],
    [D_AM,"Client concentration","high","Post-AXA-IM disposal, top 3 clients represent 28% of remaining AUM","Client diversification plan; dedicated key-account management"],
    [D_AM,"Transition execution","high","TSA with BNP Paribas runs through 2026 — operational handoff risk","Joint steering committee; weekly issue tracker; defined exit criteria"],
    [D_AM,"Talent","medium","Key portfolio managers may exit during transition","Retention LTI tied to 2027 milestones; succession planning"],
  ];

  // idempotent — keep original 6 + add only if our descriptions don't already exist
  const existingDivRisks = await db.execute(sql`SELECT description FROM division_risks WHERE config_id=${CFG};`);
  const existingDescs = new Set((existingDivRisks.rows as any[]).map((r: any) => r.description));
  let divRisksAdded = 0;
  for (const r of divRisks) {
    if (existingDescs.has(r[3])) continue;
    await db.execute(sql`
      INSERT INTO division_risks (id, division_id, type, level, description, mitigation, created_at, config_id)
      VALUES (gen_random_uuid(), ${r[0]}, ${r[1]}, ${r[2]}, ${r[3]}, ${r[4]}, NOW(), ${CFG});
    `);
    divRisksAdded++;
  }
  console.log(`✓ ${divRisksAdded} division risks added`);

  // ===================================================================
  // 5. PROJECT DEPENDENCIES (currently 8; add 18 → 26)
  // ===================================================================
  const deps: Array<[string, string, string, string, string, string]> = [
    // [project_id, name, dependency_type, status, target_project_id, impact_if_delayed]
    [PRJ.ai_claims,"Cloud platform readiness","blocks","green",PRJ.cloud,"Delayed cloud migration blocks AI claims production deployment"],
    [PRJ.ai_claims,"Secure GPT model registry","depends_on","green",PRJ.gpt,"AI claims systems consume Secure GPT model governance"],
    [PRJ.gpt,"Cloud migration","blocks","green",PRJ.cloud,"Secure GPT requires cloud-hosted infrastructure"],
    [PRJ.gpt,"Workforce upskilling for AI literacy","depends_on","yellow",PRJ.upskill,"Adoption depends on workforce AI fluency"],
    [PRJ.portal,"Cloud migration","blocks","green",PRJ.cloud,"Portal modernization requires cloud edge services"],
    [PRJ.portal,"Customer data unification","depends_on","yellow",PRJ.digital_comm,"Portal pulls unified customer profile from commercial platform"],
    [PRJ.digital_comm,"Cloud migration","blocks","green",PRJ.cloud,"Commercial platform runs on cloud-native stack"],
    [PRJ.healthanea,"Health & Protection product expansion","depends_on","green",PRJ.health_prot,"Healthanea features new Protection products"],
    [PRJ.healthanea,"Integrated health solutions backbone","depends_on","yellow",PRJ.integrated_health,"Care management integration is upstream of Healthanea features"],
    [PRJ.integrated_health,"Cloud migration","blocks","yellow",PRJ.cloud,"Integrated health solutions require cloud-hosted FHIR services"],
    [PRJ.health_prot,"Workforce upskilling for distribution","depends_on","green",PRJ.upskill,"Protection distribution effectiveness depends on agent enablement"],
    [PRJ.emerging,"Health & Protection expansion","depends_on","green",PRJ.health_prot,"Emerging market growth concentrated in Health/Protection products"],
    [PRJ.emerging,"Digital commercial platform","depends_on","yellow",PRJ.digital_comm,"Emerging market commercial uses unified platform"],
    [PRJ.pc_growth,"AI claims","depends_on","green",PRJ.ai_claims,"Commercial growth STP relies on AI claims throughput"],
    [PRJ.pc_growth,"Climate program","depends_on","green",PRJ.climate,"Commercial growth gated by climate underwriting policies"],
    [PRJ.am_restruct,"Cloud migration","blocks","yellow",PRJ.cloud,"Asset Mgmt restructuring requires cloud-hosted Alts platform"],
    [PRJ.next,"Secure GPT","depends_on","green",PRJ.gpt,"Innovation ventures use Secure GPT as foundation"],
    [PRJ.climate,"Workforce upskilling","depends_on","green",PRJ.upskill,"Climate program needs trained climate underwriters & risk teams"],
  ];

  const existingDeps = await db.execute(sql`SELECT name FROM dependencies WHERE config_id=${CFG};`);
  const existingDepNames = new Set((existingDeps.rows as any[]).map((r: any) => r.name));
  let depsAdded = 0;
  for (const d of deps) {
    if (existingDepNames.has(d[1])) continue;
    await db.execute(sql`
      INSERT INTO dependencies (id, project_id, name, dependency_type, status, description, target_project_id, impact_if_delayed, created_at, config_id)
      VALUES (gen_random_uuid(), ${d[0]}, ${d[1]}, ${d[2]}, ${d[3]}, 'See impact_if_delayed', ${d[4]}, ${d[5]}, NOW(), ${CFG});
    `);
    depsAdded++;
  }
  console.log(`✓ ${depsAdded} dependencies added`);

  // ===================================================================
  // 6. BENCHMARKS (currently 20; add 11 industry benchmarks for insurance)
  // ===================================================================
  const benchmarks: Array<[string, string, number, string, string]> = [
    // [key_suffix, name, value, unit, category]
    ["industry-combined-ratio","European Insurance Avg Combined Ratio",95.5,"%","operational"],
    ["industry-uroe","European Insurance Avg UROE",13.2,"%","financial"],
    ["industry-solvency-ii","European Insurance Avg Solvency II Ratio",205,"%","financial"],
    ["industry-expense-ratio","P&C Industry Avg Expense Ratio",28.5,"%","operational"],
    ["industry-claims-cycle","P&C Industry Avg Claims Cycle",18,"days","customer"],
    ["industry-stp-rate","P&C Industry Avg STP Claims Rate",35,"%","operational"],
    ["industry-customer-nps","Insurance Industry Avg NPS",28,"pts","customer"],
    ["industry-life-csm-growth","Life Insurance CSM Normalized Growth",1.5,"%","financial"],
    ["industry-financed-emissions","NZAOA Avg Financed Emissions Intensity",78,"tCO2e/€m","esg"],
    ["industry-employee-engagement","Financial Services Engagement Score",72,"%","people"],
    ["industry-ai-deployments","Tier-1 Insurer AI Use Cases in Production",12,"count","operational"],
  ];

  const existingBm = await db.execute(sql`SELECT benchmark_key FROM benchmarks WHERE config_id=${CFG};`);
  const existingBmKeys = new Set((existingBm.rows as any[]).map((r: any) => r.benchmark_key));
  let bmAdded = 0;
  for (const b of benchmarks) {
    const key = `${CFG}-${b[0]}`;
    if (existingBmKeys.has(key)) continue;
    await db.execute(sql`
      INSERT INTO benchmarks (id, benchmark_key, name, value, unit, category, industry, source, year, is_active, created_at, config_id)
      VALUES (gen_random_uuid(), ${key}, ${b[1]}, ${String(b[2])}, ${b[3]}, ${b[4]}, 'Insurance', 'Industry benchmark for European Insurance', 2025, true, NOW(), ${CFG});
    `);
    bmAdded++;
  }
  console.log(`✓ ${bmAdded} industry benchmarks added`);

  // ===================================================================
  // 7. DIVISION KPIs (top up Asset Management from 5 → 6)
  // ===================================================================
  const existingAumKpi = await db.execute(sql`SELECT id FROM division_kpis WHERE config_id=${CFG} AND name='AUM Net Inflows';`);
  if ((existingAumKpi.rows as any[]).length === 0) {
    await db.execute(sql`
      INSERT INTO division_kpis (id, division_id, name, value_2023, value_2024, target_2025, unit, trend, status, source, created_at, config_id)
      VALUES (gen_random_uuid(), ${D_AM}, 'AUM Net Inflows', '12.5', '8.2', '10.0', '€bn', 'down', 'at-risk', 'AXA IM transition reporting', NOW(), ${CFG});
    `);
    console.log(`✓ +1 Asset Management division KPI`);
  } else { console.log(`✓ AUM Net Inflows already present`); }

  console.log("\n=== AXA full-population pass complete ===");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
