import { researchCompany } from "../server/whiteLabelWizard";
import * as fs from "fs";

async function main() {
  const name = "GuideWell Mutual Holding Corporation";
  console.log(`\n===== RE-RESEARCHING: ${name} =====\n`);
  const research = await researchCompany(
    name,
    async (step: string, pct: number) => { if (pct % 10 === 0) console.log(`  [${pct}%] ${step}`); },
    async (f: any) => console.log(`  findings: ${f.label}: ${f.value}`),
  );

  const summary = {
    companyName: research.companyName,
    industry: research.industry,
    ticker: research.ticker,
    ceo: research.ceo,
    cfo: research.cfo,
    cro: research.cro,
    employees: research.employees,
    revenue: research.revenue,
    currency: research.currency,
    headquarters: research.headquarters,
    divisionCount: research.divisions.length,
    divisions: research.divisions.map((d: any) => ({ name: d.name, head: d.head, revenue: d.revenue, level: d.level, parentId: d.parentId })),
    projectCount: research.projects.length,
    confidence: research.confidence,
  };
  console.log("\n===== SUMMARY =====");
  console.log(JSON.stringify(summary, null, 2));
  fs.writeFileSync("/tmp/guidewell_research.json", JSON.stringify(research, null, 2));
  fs.writeFileSync("/tmp/guidewell_summary.json", JSON.stringify(summary, null, 2));
  console.log("\nSaved full result to /tmp/guidewell_research.json");
  process.exit(0);
}

main().catch((e) => { console.error("FATAL:", e); process.exit(1); });
