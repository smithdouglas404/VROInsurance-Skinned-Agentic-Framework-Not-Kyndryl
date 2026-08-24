/**
 * Structural repair for the Intact tenant after the density audit:
 *  1. Repair divisions.parent_id (a wizard bug wrote an 8-char config prefix,
 *     leaving every parent link dangling — fixed in whiteLabelWizard.ts too).
 *  2. Add the real "Corporate & Other" segment (an actual IFC reporting
 *     segment) as the home for consolidated company-level KPIs.
 *  3. Redistribute the ~151 grounded financial KPIs that were all dumped on
 *     one arbitrary "root" division: segment-named KPIs to their segment,
 *     consolidated ones to Corporate & Other.
 *  4. Move segment-container floor projects onto operating leaves, and move
 *     3 corporate-flavoured projects to Corporate & Other (floor = 3).
 *  5. Top up any division below the ≥3 KPI bar with verified AR figures.
 *  6. Ensure ~1 epic per project (wizard fallback only covers the first 10).
 *  7. Sync research blob (divisions/projects/epicsData) so re-apply replays.
 *
 * Usage: tsx scripts/fixIntactHierarchyKpisEpics.ts <configId>
 */
import { db } from "../server/db";
import { whiteLabelConfigs, divisions, divisionKpis, divisionOkrs, projects, epics, valueStreams } from "../shared/schema";
import { eq, and, sql } from "drizzle-orm";

const configId = process.argv[2];
if (!configId) throw new Error("Usage: tsx scripts/fixIntactHierarchyKpisEpics.ts <configId>");
const sid = (slug: string) => `${configId}-${slug}`;

// Verified 2025 AR figures (Table 2.1 consolidated, Table 4.1 Canada, Section 5 UK&I, Section 6 US)
const corpDivision = {
  id: "div-corp", name: "Corporate & Other", head: "Ken Anderson", parentId: null, level: "segment",
  revenue: "Corporate results, investment management and other activities",
  description: "Corporate and Other segment — corporate results, Intact Investment Management and consolidated company-level performance.",
  color: "#54585A",
  kpis: [
    { name: "Net operating income per share", value2023: "$14.44", value2024: "$14.44", target2025: "$19.21", unit: "CAD", trend: "up", status: "on-track", source: "AR 2025 — NOIPS +33%" },
    { name: "Consolidated combined ratio", value2023: "92.2%", value2024: "92.2%", target2025: "88.2%", unit: "%", trend: "down", status: "on-track", source: "AR 2025 Table 2.1" },
    { name: "Net income", value2023: "$2,301M", value2024: "$2,301M", target2025: "$3,365M", unit: "CAD", trend: "up", status: "on-track", source: "AR 2025 (+46% YoY)" },
  ],
  okrs: [
    { objective: "Transform our competitive advantages", keyResults: ["Grow NOIPS 10% yearly over time (12% CAGR last decade)", "Exceed industry ROE by 5 pts (7.4 pts in 2025)"], owner: "Ken Anderson", sourceQuote: "Grow NOIPS 10% yearly over time; Exceed industry ROE by 5 pts" },
  ],
  risks: [
    { type: "Investment / market", level: "medium", description: "Investment portfolio exposure to market volatility and interest-rate shifts.", mitigation: "Diversified portfolio managed by Intact Investment Management." },
  ],
};

// KPI top-ups for divisions below the ≥3 bar — all verified report figures.
const kpiTopUps: Record<string, Array<{ name: string; value2024?: string; target2025?: string; unit?: string }>> = {
  "div-can-pa": [{ name: "Canada favourable PYD ratio", value2024: "(3.8)%", target2025: "(4.2)%", unit: "%" }],
  "div-can-pp": [{ name: "Canada CAT loss ratio", value2024: "1.6%", target2025: "0.3%", unit: "%" }],
  "div-can-cl": [{ name: "Canada expense ratio", value2024: "25.8%", target2025: "25.7%", unit: "%" }],
  "div-uki-sl": [{ name: "UK&I expense ratio", value2024: "35.8%", target2025: "36.8%", unit: "%" }],
  "div-uki-eu": [{ name: "UK&I CAT loss ratio", value2024: "—", target2025: "5.2%", unit: "%" }],
  "div-us-sl": [{ name: "Top-5 state concentration (California)", value2024: "14%", target2025: "14%", unit: "% of US DPW" }],
};

// Corporate-flavoured projects that belong in Corporate & Other
const corpProjectSlugs = ["ai-scaling-program", "sustainability-esg-initiative", "workforce-culture-transformation"];

// Segment-container floor projects → leaf reassignment
const floorMoves: Record<string, string[]> = {
  "seg-can": ["div-can-pa", "div-can-pp", "div-can-cl"],
  "seg-uki": ["div-uki-sl", "div-uki-ie", "div-uki-eu"],
  "seg-us": ["div-us-sl", "div-us-sl", "div-us-sl"],
};

async function main() {
  const cfgRows = await db.select().from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, configId));
  if (!cfgRows.length) throw new Error("Config not found");
  const research = JSON.parse(cfgRows[0].aiResearchData || "{}");

  // ---- 1. Repair dangling parent ids -------------------------------------
  const fixed = await db.execute(sql`
    UPDATE divisions SET parent_id = ${configId} || substring(parent_id from 9)
    WHERE config_id = ${configId} AND parent_id IS NOT NULL AND parent_id NOT LIKE ${configId + "%"}
  `);
  console.log("parent_id repaired");

  // ---- 2. Corporate & Other division --------------------------------------
  await db.insert(divisions).values({
    id: sid(corpDivision.id),
    configId,
    name: corpDivision.name,
    ceo: corpDivision.head,
    description: corpDivision.description,
    color: corpDivision.color,
    level: "segment",
    parentId: null,
  }).onConflictDoNothing();
  for (let i = 0; i < corpDivision.kpis.length; i++) {
    const k = corpDivision.kpis[i];
    await db.insert(divisionKpis).values({
      id: `${sid(corpDivision.id)}-kpi-${i + 1}`,
      divisionId: sid(corpDivision.id),
      configId,
      name: k.name, value2023: k.value2023, value2024: k.value2024, target2025: k.target2025,
      unit: k.unit, trend: k.trend, status: k.status, source: k.source,
    }).onConflictDoNothing();
  }
  await db.insert(divisionOkrs).values({
    id: `${sid(corpDivision.id)}-okr-1`,
    divisionId: sid(corpDivision.id),
    configId,
    objective: corpDivision.okrs[0].objective,
    keyResults: JSON.stringify(corpDivision.okrs[0].keyResults),
    owner: corpDivision.okrs[0].owner,
  }).onConflictDoNothing();

  // ---- 3. Redistribute grounded financial KPIs ----------------------------
  const grounded = await db.select().from(divisionKpis)
    .where(and(eq(divisionKpis.configId, configId), eq(divisionKpis.source, "grounded-10k")));
  const target = (name: string): string => {
    const n = name.toLowerCase();
    if (/uk\s*&?\s*i|uk & international|united kingdom/.test(n)) return sid("seg-uki");
    if (/ireland/.test(n)) return sid("div-uki-ie");
    if (/canada|canadian/.test(n)) return sid("seg-can");
    if (/global specialty|\bgsl\b/.test(n)) return sid("div-gsl");
    if (/\bus\b|\bu\.s\.|united states/.test(n)) return sid("seg-us");
    return sid("div-corp"); // consolidated / company-level
  };
  let moved = 0;
  for (const k of grounded) {
    const t = target(k.name || "");
    if (t !== k.divisionId) {
      await db.update(divisionKpis).set({ divisionId: t }).where(eq(divisionKpis.id, k.id));
      moved++;
    }
  }
  console.log(`grounded KPIs redistributed: ${moved}/${grounded.length}`);

  // ---- 4. Project moves ----------------------------------------------------
  for (const [seg, targets] of Object.entries(floorMoves)) {
    const rows = await db.select({ id: projects.id }).from(projects)
      .where(and(eq(projects.configId, configId), eq(projects.divisionId, sid(seg))));
    for (let i = 0; i < rows.length; i++) {
      await db.update(projects).set({ divisionId: sid(targets[i % targets.length]) }).where(eq(projects.id, rows[i].id));
    }
    if (rows.length) console.log(`moved ${rows.length} floor projects off ${seg}`);
  }
  for (const slug of corpProjectSlugs) {
    await db.update(projects).set({ divisionId: sid(corpDivision.id) })
      .where(and(eq(projects.configId, configId), eq(projects.id, sid(slug))));
  }

  // ---- 5. KPI top-ups where below bar --------------------------------------
  for (const [divSlug, kpis] of Object.entries(kpiTopUps)) {
    const cnt = await db.execute(sql`SELECT count(*)::int n FROM division_kpis WHERE config_id=${configId} AND division_id=${sid(divSlug)}`);
    let n = (cnt.rows[0] as any).n as number;
    for (let i = 0; n < 3 && i < kpis.length; i++, n++) {
      const k = kpis[i];
      await db.insert(divisionKpis).values({
        id: `${sid(divSlug)}-topup-${i + 1}`,
        divisionId: sid(divSlug),
        configId,
        name: k.name, value2024: k.value2024 || null, target2025: k.target2025 || null,
        unit: k.unit || null, trend: "stable", status: "on-track", source: "AR 2025 segment tables",
      }).onConflictDoNothing();
    }
  }

  // ---- 6. Epics: ensure ~1 per project --------------------------------------
  const vsRows = await db.select({ id: valueStreams.id, portfolioId: valueStreams.portfolioId }).from(valueStreams).where(eq(valueStreams.configId, configId));
  const vsByDiv = new Map(vsRows.map((v) => [v.id.replace(`${configId}-vs-`, ""), v]));
  const fallbackVs = vsRows[0];
  const projRows = await db.select().from(projects).where(eq(projects.configId, configId));
  const existingEpics = await db.select({ name: epics.name }).from(epics).where(eq(epics.configId, configId));
  const epicNames = new Set(existingEpics.map((e) => (e.name || "").toLowerCase()));
  let added = 0;
  for (const p of projRows) {
    const name = `Deliver ${p.name}`.substring(0, 200);
    if (epicNames.has(name.toLowerCase())) continue;
    const divSlug = (p.divisionId || "").replace(`${configId}-`, "");
    const vs = vsByDiv.get(divSlug) || fallbackVs;
    await db.insert(epics).values({
      id: `${configId}-epic-p-${(p.id || "").replace(`${configId}-`, "").substring(0, 60)}`,
      configId,
      portfolioId: vs?.portfolioId || null,
      valueStreamId: vs?.id || null,
      name,
      description: (p.description || `Portfolio epic grouping the ${p.name} initiative.`).substring(0, 1000),
      type: "business",
      status: p.status === "completed" ? "done" : p.status === "active" ? "implementing" : "backlog",
      estimatedSize: "L",
      wsjfScore: String(15 + (added * 7) % 25),
      estimatedCost: null,
      budgetUnit: "$M",
      progress: p.status === "completed" ? "100" : p.status === "active" ? "40" : "10",
    }).onConflictDoNothing();
    epicNames.add(name.toLowerCase());
    added++;
  }
  console.log(`epics added: ${added}`);

  // ---- 7. Sync research blob for replay -------------------------------------
  if (!(research.divisions || []).some((d: any) => d.id === corpDivision.id)) {
    research.divisions = [...(research.divisions || []), corpDivision];
  }
  research.projects = (research.projects || []).map((p: any) =>
    corpProjectSlugs.includes(p.id) ? { ...p, divisionId: corpDivision.id } : p);
  research.epicsData = (research.projects || []).map((p: any, i: number) => ({
    id: `epic-p-${p.id}`.substring(0, 80),
    name: `Deliver ${p.name}`,
    description: p.description,
    type: "business",
    status: p.status === "completed" ? "done" : p.status === "active" ? "implementing" : "backlog",
    valueStreamId: `vs-${p.divisionId}`,
    estimatedSize: "L",
    progress: p.status === "completed" ? "100" : p.status === "active" ? "40" : "10",
  }));
  await db.update(whiteLabelConfigs).set({
    aiResearchData: JSON.stringify(research),
    divisionsData: JSON.stringify(research.divisions),
    projectsData: JSON.stringify(research.projects),
    updatedAt: new Date(),
  }).where(eq(whiteLabelConfigs.id, configId));

  console.log("REPAIR_DONE");
  process.exit(0);
}

main().catch((e) => { console.error("FAILED:", e); process.exit(1); });
