import { deepResearchWithPerplexity } from "../server/perplexityClient";
import { getCached } from "../server/aiResponseCache";

const name = process.argv[2];
if (!name) { console.error("usage: tsx prewarm-one.ts '<Company Name>'"); process.exit(1); }

(async () => {
  const key = `deep_research:${name.toLowerCase().trim()}`;
  if (await getCached(key)) { console.log(`✓ already cached: ${name}`); process.exit(0); }
  const t = Date.now();
  const out = await deepResearchWithPerplexity(name, undefined, undefined, undefined, undefined, undefined, (m) => console.log(`  ${m}`));
  const rounds = [out.overview, out.financials, out.projects, out.governance, out.okrsKpis, out.climateEsg, out.risks, out.ocmPeople].filter(Boolean).length;
  console.log(`✓ ${name}: ${((Date.now()-t)/1000).toFixed(1)}s, ${rounds} rounds, ${out.allCitations.length} citations`);
  process.exit(0);
})().catch(e => { console.error("✖", e?.message ?? e); process.exit(1); });
