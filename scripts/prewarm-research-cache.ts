import { deepResearchWithPerplexity } from "../server/perplexityClient";
import { getCached } from "../server/aiResponseCache";
import { getAiCostSettings } from "../server/aiCostSettings";

const COMPANIES = [
  "Burns & McDonnell, Inc",
  "Willis Towers Watson PLC",
  "AXA S.A.",
];

async function main() {
  const settings = await getAiCostSettings();
  console.log(`[prewarm] cache TTL = ${settings.deepResearchCacheTtlHours}h`);

  for (const name of COMPANIES) {
    const key = `deep_research:${name.toLowerCase().trim()}`;
    const existing = await getCached(key);
    if (existing) {
      console.log(`[prewarm] ✓ CACHED already: ${name}`);
      continue;
    }
    console.log(`[prewarm] → running deep research for ${name}...`);
    const t = Date.now();
    try {
      const out = await deepResearchWithPerplexity(
        name,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        (msg) => console.log(`  [${name}] ${msg}`),
      );
      const rounds = [out.overview, out.financials, out.projects, out.governance, out.okrsKpis, out.climateEsg, out.risks, out.ocmPeople].filter(Boolean).length;
      console.log(`[prewarm] ✓ ${name} done in ${((Date.now()-t)/1000).toFixed(1)}s, ${rounds} rounds, ${out.allCitations.length} citations`);
    } catch (err: any) {
      console.error(`[prewarm] ✖ ${name} FAILED:`, err?.message ?? err);
    }
  }
  console.log(`[prewarm] all done.`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
