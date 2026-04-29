import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { db } from "./db";
import {
  whiteLabelConfigs,
  policies,
  podcasts,
  capabilities,
  challenges,
  climateMetrics,
  enterpriseRisks,
  enterpriseRiskCategories,
  dependencies,
  companyOverview,
  divisionKpis,
  divisions,
  projects as projectsTable,
} from "@shared/schema";
import { eq, and, sql } from "drizzle-orm";

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

export interface GroundedFacts {
  source: string;
  extractedAt: string;
  documents: string[];
  executives: Array<{
    title: string;
    name: string;
    since?: string;
    sourceQuote?: string;
  }>;
  companyFacts: {
    employees?: number;
    revenue?: string;
    currency?: string;
    ticker?: string;
    headquarters?: string;
    founded?: string;
    fiscalYear?: string;
    regulatoryBody?: string;
    tagline?: string;
    competitors?: string[];
  };
  financialKpis: Array<{
    name: string;
    value2024?: string;
    value2023?: string;
    target2025?: string;
    unit?: string;
    category?: string;
    sourceQuote?: string;
  }>;
  climateMetrics: Array<{
    category: string;
    name: string;
    value?: number;
    unit?: string;
    description?: string;
    targetValue?: number;
    targetYear?: number;
    baseYear?: number;
  }>;
  policies: Array<{
    name: string;
    provider?: string;
    description?: string;
    sourceText?: string;
  }>;
  capabilities: Array<{
    name: string;
    description?: string;
    owner?: string;
    type?: string;
    status?: string;
  }>;
  challenges: Array<{
    title: string;
    problem: string;
    solution: string;
    mechanism?: string;
    metrics?: string;
    themes?: string;
  }>;
  externalInfluences: Array<{
    type: "regulatory" | "market" | "technology";
    name: string;
    description: string;
    impact?: string;
  }>;
  enterpriseRisks: Array<{
    category: string;
    name: string;
    description: string;
    severity?: "low" | "medium" | "high";
    trend?: "improving" | "stable" | "worsening";
  }>;
  executiveQuotes: Array<{
    speaker: string;
    role: string;
    quote: string;
    topic?: string;
  }>;
}

const EXTRACTION_SYSTEM_PROMPT = `You are a senior financial analyst extracting AUTHORITATIVE structured facts from official corporate documents (annual reports, 10-Ks, sustainability reports).

YOUR ROLE: Be the source of truth that overrides any prior AI guesses. Only extract facts EXPLICITLY stated in the documents. Never speculate or infer beyond what is written.

CRITICAL RULES:
1. For executives: Extract the CURRENT CEO, CFO, CRO/Chief Risk Officer, COO, and Chairman exactly as written. Look in "Leadership", "Management", "Board of Directors", "Letter from the CEO" sections. Include the verbatim source quote.
2. For each financial KPI: Use the EXACT figures and units from the document (e.g., "USD 1.65B", "EUR 14.6 billion"). Include current and prior year.
3. For climate metrics: Extract scope 1/2/3 emissions, renewable energy %, water consumption, etc. with units and base/target years.
4. For policies: Extract regulatory frameworks the company is subject to (e.g., SBS, IFRS 17, Solvency II, GDPR, TCFD).
5. For capabilities: Extract strategic capabilities, platforms, or programs explicitly named in the strategy section.
6. For challenges: Extract specific business problems discussed in management discussion or risk sections, with the solution approach.
7. For external influences: Categorize as REGULATORY (laws, supervisors), MARKET (competitors, demand shifts), or TECHNOLOGY (AI, cloud, digital trends).
8. For enterprise risks: Extract from the risk factors section with the company's own categorization (strategic, operational, financial, compliance, etc.).
9. For executive quotes: Capture verbatim statements from the CEO/CFO letter or leadership messages.

If a field cannot be confidently extracted from the documents, OMIT it entirely. Empty arrays are acceptable. Never fabricate.`;

export async function extractGroundedFacts(
  companyName: string,
  documentTexts: Array<{ filename: string; text: string }>
): Promise<GroundedFacts> {
  if (!documentTexts.length) {
    throw new Error("No documents provided for grounding extraction");
  }

  const docSummaries = documentTexts
    .map((d) => `--- Document: ${d.filename} ---\n${d.text.substring(0, 40000)}\n`)
    .join("\n");

  const prompt = `${EXTRACTION_SYSTEM_PROMPT}

COMPANY: ${companyName}

DOCUMENTS:
${docSummaries}

Extract authoritative facts as a JSON object with this EXACT structure:
{
  "executives": [{"title":"CEO","name":"Full Name","since":"2018","sourceQuote":"verbatim quote"}],
  "companyFacts": {"employees":0,"revenue":"<value with currency>","currency":"<ISO code>","ticker":"<exchange.symbol>","headquarters":"<city, country>","founded":"<year>","fiscalYear":"<FYxxxx>","regulatoryBody":"<primary regulator>","tagline":"<official tagline>","competitors":["<competitor 1>","<competitor 2>"]},
  "financialKpis": [{"name":"<KPI name>","value2024":"<value>","value2023":"<value>","unit":"<unit>","category":"financial","sourceQuote":"<verbatim quote>"}],
  "climateMetrics": [{"category":"operational","name":"Scope 1+2 Emissions","value":1234,"unit":"tCO2e","baseYear":2020,"targetValue":617,"targetYear":2030}],
  "policies": [{"name":"<policy name>","provider":"<issuing body>","description":"<short description>"}],
  "capabilities": [{"name":"Digital Claims Platform","description":"...","type":"business","owner":"COO"}],
  "challenges": [{"title":"Climate Risk Pricing","problem":"...","solution":"...","mechanism":"...","metrics":"..."}],
  "externalInfluences": [{"type":"regulatory","name":"IFRS 17 Adoption","description":"...","impact":"high"}],
  "enterpriseRisks": [{"category":"strategic","name":"Climate Transition Risk","description":"...","severity":"high","trend":"worsening"}],
  "executiveQuotes": [{"speaker":"<full name>","role":"<title>","quote":"<verbatim quote>","topic":"<topic>"}]
}

Return ONLY the JSON object. No markdown, no commentary. If a section has no extractable facts, return an empty array [].`;

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 180000);

  try {
    const message = await anthropic.messages.create(
      {
        model: "claude-sonnet-4-5",
        max_tokens: 16000,
        messages: [{ role: "user", content: prompt }],
      },
      { signal: abort.signal }
    );
    clearTimeout(timer);

    const responseText = message.content[0].type === "text" ? message.content[0].text : "";
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON in extraction response");

    const rawParsed = JSON.parse(jsonMatch[0]);

    // Validate Claude's output against a strict schema; coerce/drop malformed entries.
    const ExecutiveSchema = z.object({
      title: z.string().min(1),
      name: z.string().min(1),
      since: z.string().optional(),
      sourceQuote: z.string().optional(),
    });
    const CompanyFactsSchema = z.object({
      employees: z.number().int().positive().optional(),
      revenue: z.string().optional(),
      currency: z.string().optional(),
      ticker: z.string().optional(),
      headquarters: z.string().optional(),
      founded: z.string().optional(),
      fiscalYear: z.string().optional(),
      regulatoryBody: z.string().optional(),
      tagline: z.string().optional(),
      competitors: z.array(z.string()).optional(),
    }).partial();
    const FinKpiSchema = z.object({
      name: z.string().min(1),
      value2024: z.string().optional(),
      value2023: z.string().optional(),
      target2025: z.string().optional(),
      unit: z.string().optional(),
      category: z.string().optional(),
      sourceQuote: z.string().optional(),
    });
    const ClimateSchema = z.object({
      category: z.string().min(1),
      name: z.string().min(1),
      value: z.union([z.number(), z.string()]).optional().transform((v) => {
        if (v === undefined || v === "") return undefined;
        const n = typeof v === "number" ? v : parseFloat(String(v));
        return isNaN(n) ? undefined : n;
      }),
      unit: z.string().optional(),
      description: z.string().optional(),
      targetValue: z.union([z.number(), z.string()]).optional().transform((v) => {
        if (v === undefined || v === "") return undefined;
        const n = typeof v === "number" ? v : parseFloat(String(v));
        return isNaN(n) ? undefined : n;
      }),
      targetYear: z.union([z.number(), z.string()]).optional().transform((v) => {
        if (v === undefined || v === "") return undefined;
        const n = typeof v === "number" ? v : parseInt(String(v), 10);
        return isNaN(n) ? undefined : n;
      }),
      baseYear: z.union([z.number(), z.string()]).optional().transform((v) => {
        if (v === undefined || v === "") return undefined;
        const n = typeof v === "number" ? v : parseInt(String(v), 10);
        return isNaN(n) ? undefined : n;
      }),
    });
    const PolicySchema = z.object({
      name: z.string().min(1),
      provider: z.string().optional(),
      description: z.string().optional(),
      sourceText: z.string().optional(),
    });
    const CapabilitySchema = z.object({
      name: z.string().min(1),
      description: z.string().optional(),
      owner: z.string().optional(),
      type: z.string().optional(),
      status: z.string().optional(),
    });
    const ChallengeSchema = z.object({
      title: z.string().min(1),
      problem: z.string().min(1),
      solution: z.string().min(1),
      mechanism: z.string().optional(),
      metrics: z.string().optional(),
      themes: z.string().optional(),
    });
    const ExtInfSchema = z.object({
      type: z.enum(["regulatory", "market", "technology"]),
      name: z.string().min(1),
      description: z.string().min(1),
      impact: z.string().optional(),
    });
    const EntRiskSchema = z.object({
      category: z.string().min(1),
      name: z.string().min(1),
      description: z.string().min(1),
      severity: z.enum(["low", "medium", "high"]).optional(),
      trend: z.enum(["improving", "stable", "worsening"]).optional(),
    });
    const QuoteSchema = z.object({
      speaker: z.string().min(1),
      role: z.string().min(1),
      quote: z.string().min(1),
      topic: z.string().optional(),
    });

    const safeArr = <T>(input: any, schema: z.ZodType<T>): T[] => {
      if (!Array.isArray(input)) return [];
      const out: T[] = [];
      for (const item of input) {
        const r = schema.safeParse(item);
        if (r.success) out.push(r.data);
      }
      return out;
    };

    const facts: GroundedFacts = {
      source: documentTexts.map((d) => d.filename).join(", "),
      extractedAt: new Date().toISOString(),
      documents: documentTexts.map((d) => d.filename),
      executives: safeArr(rawParsed.executives, ExecutiveSchema),
      companyFacts: CompanyFactsSchema.safeParse(rawParsed.companyFacts || {}).data || {},
      financialKpis: safeArr(rawParsed.financialKpis, FinKpiSchema),
      climateMetrics: safeArr(rawParsed.climateMetrics, ClimateSchema) as any,
      policies: safeArr(rawParsed.policies, PolicySchema),
      capabilities: safeArr(rawParsed.capabilities, CapabilitySchema),
      challenges: safeArr(rawParsed.challenges, ChallengeSchema),
      externalInfluences: safeArr(rawParsed.externalInfluences, ExtInfSchema),
      enterpriseRisks: safeArr(rawParsed.enterpriseRisks, EntRiskSchema),
      executiveQuotes: safeArr(rawParsed.executiveQuotes, QuoteSchema),
    };

    const totalExtracted =
      facts.executives.length +
      facts.financialKpis.length +
      facts.climateMetrics.length +
      facts.policies.length +
      facts.capabilities.length +
      facts.challenges.length +
      facts.externalInfluences.length +
      facts.enterpriseRisks.length +
      facts.executiveQuotes.length;
    if (totalExtracted === 0) {
      throw new Error("Grounding extraction returned zero valid facts after schema validation");
    }

    return facts;
  } catch (err: any) {
    clearTimeout(timer);
    abort.abort();
    throw new Error(`Grounded fact extraction failed: ${err.message}`);
  }
}

/**
 * Match an executive entry by canonical role (CEO/CFO/CRO) using the same
 * regex rules `overrideConfigWithGroundedFacts` and `applyGroundedFactsToDashboard`
 * use, so override behaviour stays consistent. Exposed for regression tests.
 */
export function findExecutiveByRole<T extends { title: string }>(
  executives: T[] | undefined | null,
  role: 'ceo' | 'cfo' | 'cro',
): T | undefined {
  if (!executives) return undefined;
  const patterns: Record<typeof role, RegExp> = {
    ceo: /chief\s+executive|^ceo$/i,
    cfo: /chief\s+financial|^cfo$/i,
    cro: /chief\s+risk|^cro$/i,
  };
  const pat = patterns[role];
  return executives.find((e) => pat.test(e.title));
}

export async function getGroundedFacts(configId: string): Promise<GroundedFacts | null> {
  const rows = await db
    .select({ groundedFacts: whiteLabelConfigs.groundedFacts })
    .from(whiteLabelConfigs)
    .where(eq(whiteLabelConfigs.id, configId));
  if (!rows.length || !rows[0].groundedFacts) return null;
  try {
    return JSON.parse(rows[0].groundedFacts);
  } catch {
    return null;
  }
}

export async function saveGroundedFacts(configId: string, facts: GroundedFacts): Promise<void> {
  await db
    .update(whiteLabelConfigs)
    .set({ groundedFacts: JSON.stringify(facts), updatedAt: new Date() })
    .where(eq(whiteLabelConfigs.id, configId));
}

/**
 * Override executive/company config fields with grounded facts.
 * Called BEFORE applyWhiteLabel to make Perplexity research match the PDF.
 */
export async function overrideConfigWithGroundedFacts(configId: string): Promise<{
  overridden: string[];
  facts: GroundedFacts | null;
}> {
  const facts = await getGroundedFacts(configId);
  if (!facts) return { overridden: [], facts: null };

  const updates: any = {};
  const overridden: string[] = [];

  const ceo = findExecutiveByRole(facts.executives, 'ceo');
  const cfo = findExecutiveByRole(facts.executives, 'cfo');
  const cro = findExecutiveByRole(facts.executives, 'cro');

  if (ceo?.name) {
    updates.ceo = ceo.name;
    overridden.push(`ceo→${ceo.name}`);
  }
  if (cfo?.name) {
    updates.cfo = cfo.name;
    overridden.push(`cfo→${cfo.name}`);
  }
  if (cro?.name) {
    updates.cro = cro.name;
    overridden.push(`cro→${cro.name}`);
  }

  const cf = facts.companyFacts;
  if (cf.employees) {
    updates.employees = cf.employees;
    overridden.push(`employees→${cf.employees}`);
  }
  if (cf.revenue) {
    updates.revenue = cf.revenue;
    overridden.push(`revenue→${cf.revenue}`);
  }
  if (cf.currency) updates.currency = cf.currency;
  if (cf.ticker) updates.ticker = cf.ticker;
  if (cf.headquarters) updates.headquarters = cf.headquarters;
  if (cf.fiscalYear) updates.fiscalYear = cf.fiscalYear;
  if (cf.regulatoryBody) updates.regulatoryBody = cf.regulatoryBody;
  if (cf.tagline) updates.tagline = cf.tagline;
  if (cf.competitors?.length) updates.competitors = JSON.stringify(cf.competitors);

  // Also patch the aiResearchData blob so applyWhiteLabel uses correct values downstream
  const cfgRows = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (cfgRows.length && cfgRows[0].aiResearchData) {
    try {
      const research = JSON.parse(cfgRows[0].aiResearchData);
      if (ceo?.name) research.ceo = ceo.name;
      if (cfo?.name) research.cfo = cfo.name;
      if (cro?.name) research.cro = cro.name;
      if (cf.employees) research.employees = cf.employees;
      if (cf.revenue) research.revenue = cf.revenue;
      if (cf.currency) research.currency = cf.currency;
      if (cf.ticker) research.ticker = cf.ticker;
      if (cf.headquarters) research.headquarters = cf.headquarters;
      if (cf.fiscalYear) research.fiscalYear = cf.fiscalYear;
      if (cf.founded) research.founded = cf.founded;
      updates.aiResearchData = JSON.stringify(research);
    } catch {
      // ignore parse errors
    }
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = new Date();
    await db.update(whiteLabelConfigs).set(updates).where(eq(whiteLabelConfigs.id, configId));
  }

  return { overridden, facts };
}

/**
 * After applyWhiteLabel completes, populate the 8 tables that the wizard skips:
 * policies, capabilities, challenges, climateMetrics, enterpriseRisks,
 * external influence dependencies, podcasts (from quotes), and overrides
 * companyOverview executives.
 */
export async function applyGroundedFactsToDashboard(configId: string): Promise<{
  inserted: Record<string, number>;
}> {
  const facts = await getGroundedFacts(configId);
  if (!facts) return { inserted: {} };

  const inserted: Record<string, number> = {
    policies: 0,
    capabilities: 0,
    challenges: 0,
    climateMetrics: 0,
    enterpriseRisks: 0,
    externalInfluences: 0,
    podcasts: 0,
  };

  const ceo = findExecutiveByRole(facts.executives, 'ceo');
  const cfo = findExecutiveByRole(facts.executives, 'cfo');
  const cro = findExecutiveByRole(facts.executives, 'cro');
  if (ceo || cfo || cro) {
    const ovUpdate: any = {};
    if (ceo?.name) ovUpdate.ceo = ceo.name;
    if (cfo?.name) ovUpdate.cfo = cfo.name;
    if (cro?.name) ovUpdate.cro = cro.name;
    if (Object.keys(ovUpdate).length > 0) {
      await db.update(companyOverview).set(ovUpdate).where(eq(companyOverview.configId, configId));
    }
  }

  // Wipe previously grounded rows for this config so re-runs are idempotent
  await db.delete(policies).where(and(eq(policies.configId, configId), sql`${policies.documentId} LIKE 'grounded-%'`));
  await db.delete(podcasts).where(and(eq(podcasts.configId, configId), sql`${podcasts.title} LIKE 'Grounded:%'`));
  await db.delete(capabilities).where(and(eq(capabilities.configId, configId), sql`${capabilities.externalSystem} = 'grounded'`));
  await db.delete(challenges).where(and(eq(challenges.configId, configId), sql`${challenges.id} LIKE ${configId + '-grounded-ch-%'}`));
  await db.delete(climateMetrics).where(and(eq(climateMetrics.configId, configId), sql`${climateMetrics.source} = 'grounded'`));
  await db.delete(enterpriseRisks).where(and(eq(enterpriseRisks.configId, configId), sql`${enterpriseRisks.id} LIKE ${configId + '-grounded-er-%'}`));
  await db.delete(dependencies).where(and(
    eq(dependencies.configId, configId),
    sql`${dependencies.dependencyType} IN ('regulatory','market','technology')`,
    sql`${dependencies.name} LIKE 'Grounded:%'`
  ));

  // POLICIES
  for (let i = 0; i < facts.policies.length; i++) {
    const p = facts.policies[i];
    await db.insert(policies).values({
      name: p.name,
      provider: p.provider || "Regulatory Authority",
      documentId: `grounded-${i + 1}`,
      sourceText: p.sourceText || p.description || null,
      generatedCode: `# ${p.name}\n\n${p.description || ""}\n\nProvider: ${p.provider || "N/A"}\n`,
      codeFormat: "yaml",
      configId,
    });
    inserted.policies++;
  }

  // CAPABILITIES
  for (const c of facts.capabilities) {
    await db.insert(capabilities).values({
      name: c.name,
      description: c.description || null,
      type: c.type === "enabler" ? "enabler" : "business",
      status: c.status || "in-progress",
      owner: c.owner || null,
      externalSystem: "grounded",
      configId,
    });
    inserted.capabilities++;
  }

  // CHALLENGES
  for (let i = 0; i < facts.challenges.length; i++) {
    const ch = facts.challenges[i];
    await db.insert(challenges).values({
      id: `${configId}-grounded-ch-${i + 1}`,
      number: i + 1,
      title: ch.title,
      problem: ch.problem,
      solution: ch.solution,
      mechanism: ch.mechanism || ch.solution,
      metrics: ch.metrics || "TBD",
      vroMetrics: ch.metrics || "TBD",
      coreTrackingFields: "status,owner,target_date",
      iconName: "Target",
      themes: ch.themes || "transformation",
      relatedIds: "[]",
      strategicAlignment: "Grounded from official documents",
      configId,
    });
    inserted.challenges++;
  }

  // CLIMATE METRICS
  const toNum = (v: any): number | null => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
    return isNaN(n) ? null : n;
  };
  const toInt = (v: any): number | null => {
    const n = toNum(v);
    return n === null ? null : Math.round(n);
  };
  for (const cm of facts.climateMetrics) {
    await db.insert(climateMetrics).values({
      category: cm.category || "operational",
      metricName: cm.name,
      value: toNum(cm.value),
      unit: cm.unit || null,
      description: cm.description || null,
      targetValue: toNum(cm.targetValue),
      targetYear: toInt(cm.targetYear),
      baseYear: toInt(cm.baseYear),
      progress: null,
      source: "grounded",
      configId,
    });
    inserted.climateMetrics++;
  }

  // ENTERPRISE RISKS
  if (facts.enterpriseRisks.length > 0) {
    const categoryMap: Record<string, string> = {};
    const uniqueCategories = Array.from(new Set(facts.enterpriseRisks.map((r) => r.category || "strategic")));
    for (const catName of uniqueCategories) {
      const catId = `${configId}-grounded-cat-${catName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
      categoryMap[catName] = catId;
      await db
        .insert(enterpriseRiskCategories)
        .values({
          id: catId,
          name: catName.charAt(0).toUpperCase() + catName.slice(1),
          subtitle: `${catName} risks`,
          icon: "AlertTriangle",
          color: "#C8102E",
          configId,
        })
        .onConflictDoNothing();
    }
    for (let i = 0; i < facts.enterpriseRisks.length; i++) {
      const r = facts.enterpriseRisks[i];
      await db.insert(enterpriseRisks).values({
        id: `${configId}-grounded-er-${i + 1}`,
        categoryId: categoryMap[r.category || "strategic"],
        name: r.name,
        description: r.description,
        severity: r.severity || "medium",
        trend: r.trend || "stable",
        configId,
      });
      inserted.enterpriseRisks++;
    }
  }

  // EXTERNAL INFLUENCES — need a project to attach to
  if (facts.externalInfluences.length > 0) {
    const projRows = await db
      .select({ id: projectsTable.id })
      .from(projectsTable)
      .where(eq(projectsTable.configId, configId))
      .limit(1);
    if (projRows.length > 0) {
      const projectId = projRows[0].id;
      for (const inf of facts.externalInfluences) {
        await db.insert(dependencies).values({
          projectId,
          name: `Grounded: ${inf.name}`,
          dependencyType: inf.type,
          status: "amber",
          description: inf.description,
          impactIfDelayed: inf.impact || "Strategic impact",
          configId,
        });
        inserted.externalInfluences++;
      }
    }
  }

  // PODCASTS from executive quotes
  for (let i = 0; i < Math.min(facts.executiveQuotes.length, 8); i++) {
    const q = facts.executiveQuotes[i];
    const transcript = `${q.speaker} (${q.role}): "${q.quote}"\n\nTopic: ${q.topic || "Strategic Vision"}`;
    await db.insert(podcasts).values({
      title: `Grounded: ${q.speaker} on ${q.topic || "Strategy"}`,
      transcript,
      audioUrl: null,
      audioBase64: null,
      durationSeconds: Math.max(60, Math.round(q.quote.length * 0.5)),
      status: "ready",
      configId,
    });
    inserted.podcasts++;
  }

  return { inserted };
}
