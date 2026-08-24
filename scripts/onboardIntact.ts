/**
 * Onboard "Intact Insurance" as a new white-label tenant, grounded in the
 * uploaded Intact 2025 Annual Report + Social Impact & ESG Report PDFs
 * (Intact Financial Corporation files on SEDAR, not EDGAR, so the documents
 * replace the EDGAR 10-K as the grounding source — same downstream process).
 *
 * Stages (run sequentially; each is resumable/idempotent):
 *   tsx scripts/onboardIntact.ts research            -> creates config, prints configId
 *   tsx scripts/onboardIntact.ts docs <configId>     -> parses + persists the 2 PDFs
 *   tsx scripts/onboardIntact.ts extract <configId>  -> grounded-facts extraction from docs
 *   tsx scripts/onboardIntact.ts apply <configId>    -> full applyWhiteLabel + enrichment
 */
import { db } from "../server/db";
import { whiteLabelConfigs, uploadedDocumentFiles } from "../shared/schema";
import { eq, sql } from "drizzle-orm";
import { readFile } from "node:fs/promises";

const COMPANY = "Intact Insurance";
const PDFS = [
  "attached_assets/Intact_AnnualReport_2025_1787534712460.pdf",
  "attached_assets/social-impact-and-esg-report-2025_1787534712460.pdf",
];

async function stageResearch() {
  const existing = await db
    .select({ id: whiteLabelConfigs.id, status: whiteLabelConfigs.status })
    .from(whiteLabelConfigs)
    .where(sql`LOWER(${whiteLabelConfigs.companyName}) = LOWER(${COMPANY})`);
  if (existing.length > 0) {
    console.log(`ALREADY_EXISTS configId=${existing[0].id} status=${existing[0].status}`);
    return;
  }
  const { researchCompany } = await import("../server/whiteLabelWizard");
  const research = await researchCompany(COMPANY, async (step, pct) => {
    console.log(`[research ${pct}%] ${step}`);
  });
  // Keep the user's requested display name; research may resolve the parent
  // (Intact Financial Corporation) — its facts still apply.
  research.companyName = COMPANY;
  const [config] = await db
    .insert(whiteLabelConfigs)
    .values({
      companyName: COMPANY,
      industry: research.industry,
      ticker: research.ticker || null,
      primaryColor: research.brandColors?.primary || "#183A56",
      secondaryColor: research.brandColors?.secondary || "#2E7D32",
      accentColor: research.brandColors?.accent || "#C8102E",
      ceo: research.ceo,
      cfo: research.cfo,
      cro: research.cro || null,
      employees: research.employees,
      revenue: research.revenue,
      currency: research.currency || "CAD",
      locale: research.locale || "en-CA",
      headquarters: research.headquarters,
      fiscalYear: research.fiscalYear,
      aiResearchData: JSON.stringify(research),
      divisionsData: JSON.stringify(research.divisions),
      projectsData: JSON.stringify(research.projects),
      strategicPlan: JSON.stringify(research.strategicPlan),
      sustainabilityData: JSON.stringify(research.sustainabilityData),
      aiQuestions: JSON.stringify(research.questions),
      status: "researched",
    })
    .returning();
  console.log(`RESEARCH_DONE configId=${config.id} ticker=${research.ticker} currency=${research.currency} divisions=${research.divisions?.length} projects=${research.projects?.length}`);
}

async function stageDocs(configId: string) {
  const { PDFParse } = await import("pdf-parse");
  for (const path of PDFS) {
    const filename = path.split("/").pop()!;
    const already = await db
      .select({ id: uploadedDocumentFiles.id })
      .from(uploadedDocumentFiles)
      .where(sql`${uploadedDocumentFiles.configId} = ${configId} AND ${uploadedDocumentFiles.filename} = ${filename}`);
    if (already.length > 0) {
      console.log(`SKIP already persisted: ${filename}`);
      continue;
    }
    const buffer = await readFile(path);
    const parser = new PDFParse({ data: buffer });
    const textResult = await parser.getText();
    const pageCount = textResult.pages?.length || 0;
    const text = textResult.text.trim();
    await parser.destroy();
    await db.insert(uploadedDocumentFiles).values({
      configId,
      filename,
      text,
      fileSize: buffer.length,
      pageCount,
    });
    console.log(`PERSISTED ${filename} pages=${pageCount} chars=${text.length}`);
  }
}

async function stageExtract(configId: string) {
  const cfgRows = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!cfgRows.length) throw new Error("Config not found");
  const persistedFiles = await db
    .select()
    .from(uploadedDocumentFiles)
    .where(eq(uploadedDocumentFiles.configId, configId));
  if (!persistedFiles.length) throw new Error("No uploaded documents; run docs stage first");
  const docTexts = persistedFiles.map((f) => ({ filename: f.filename, text: f.text }));
  const { extractGroundedFacts, saveGroundedFacts, getGroundedFacts, carryOverDeckFacts, overrideConfigWithGroundedFacts } =
    await import("../server/documentGrounding");
  const prevFacts = await getGroundedFacts(configId);
  const facts = await extractGroundedFacts(cfgRows[0].companyName, docTexts);
  carryOverDeckFacts(prevFacts, facts);
  await saveGroundedFacts(configId, facts);
  const overrideResult = await overrideConfigWithGroundedFacts(configId);
  console.log(
    `EXTRACT_DONE executives=${facts.executives?.length} kpis=${facts.financialKpis?.length} climate=${facts.climateMetrics?.length} policies=${facts.policies?.length} capabilities=${facts.capabilities?.length} challenges=${facts.challenges?.length} risks=${facts.enterpriseRisks?.length} segments=${(facts as any).businessSegments?.length} objectives=${(facts as any).strategicObjectives?.length} initiatives=${(facts as any).initiatives?.length} overridden=${JSON.stringify(overrideResult.overridden)}`
  );
}

async function stageApply(configId: string) {
  const { applyWhiteLabel } = await import("../server/whiteLabelWizard");
  const result = await applyWhiteLabel(configId);
  console.log(`APPLY_DONE success=${result.success}`);
  console.log(result.summary);
}

async function main() {
  const [stage, configId] = process.argv.slice(2);
  if (stage === "research") await stageResearch();
  else if (stage === "docs") await stageDocs(configId);
  else if (stage === "extract") await stageExtract(configId);
  else if (stage === "apply") await stageApply(configId);
  else throw new Error(`Unknown stage: ${stage}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("FAILED:", err);
  process.exit(1);
});
