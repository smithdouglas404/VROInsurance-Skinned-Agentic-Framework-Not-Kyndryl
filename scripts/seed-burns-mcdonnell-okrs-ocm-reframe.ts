/**
 * Burns & McDonnell — upgrade OKR objective titles + add 3 enterprise OKRs
 * (ESOP value, AI Project Delivery Platform adoption, Climate Resilience COE).
 */
import { db } from "../server/db";
import { okrs, keyResults } from "../shared/schema";
import { and, eq, sql } from "drizzle-orm";

const C = "07b2d006-615e-48d8-a1e0-1a00951b2159";

const OBJECTIVE_REWRITES: Record<string, string> = {
  [`${C}-okr-1`]: "Lead the U.S. transmission, BESS and substation backlog conversion — set the multi-year revenue trajectory for the Power practice",
  [`${C}-okr-2`]: "Establish Burns & McDonnell as the engineering partner of choice for hyperscale data-center campuses and Gulf-Coast hydrogen build-out",
  [`${C}-okr-3`]: "Lock in the federal microgrid + mission-assurance franchise across DoD installations and federal civilian programs",
  [`${C}-okr-4`]: "Win the U.S. industrial reshoring decade — pharma cleanrooms, EV battery, semiconductor and advanced manufacturing",
  [`${C}-okr-5`]: "Convert climate resilience from proposal differentiator to multi-year backlog franchise across water, transmission and federal practices",
};

const NEW_OKRS = [
  {
    id: `${C}-okr-6`,
    objective: "Compound ESOP per-share value through disciplined backlog conversion, project gross margin and engineering utilization",
    owner: "Leslie Duke",
    priority: "high",
    division: `${C}-power-division`,
    krs: [
      { description: "Grow internal ESOP per-share fair-market value", current: "1850", target: "2400", unit: "$ / share", progress: "62" },
      { description: "Maintain Project Gross Margin across all global practices", current: "22.4", target: "26.0", unit: "%", progress: "70" },
      { description: "Sustain enterprise engineering utilization", current: "78", target: "84", unit: "%", progress: "65" },
    ],
  },
  {
    id: `${C}-okr-7`,
    objective: "Scale the AI Project Delivery Platform across all six global practices to lift productivity and protect margin",
    owner: "Alissa Schuessler",
    priority: "high",
    division: `${C}-power-division`,
    krs: [
      { description: "Engineer adoption of AI Project Delivery Platform (active monthly users)", current: "1860", target: "8500", unit: "engineers", progress: "22" },
      { description: "Measured productivity uplift on instrumented design tasks", current: "12", target: "30", unit: "%", progress: "40" },
      { description: "1898 & Co. Software & Recurring Revenue from internal platforms", current: "8.4", target: "18", unit: "$M ARR", progress: "47" },
    ],
  },
  {
    id: `${C}-okr-8`,
    objective: "Stand up the Climate Resilience Center of Excellence — make resilience scope a default attach across all proposals",
    owner: "VP, Sustainability & Climate Resilience",
    priority: "high",
    division: `${C}-water-division`,
    krs: [
      { description: "Resilience scope attach rate across all new proposals", current: "48", target: "70", unit: "%", progress: "70" },
      { description: "Climate-tagged backlog converted to active projects", current: "412", target: "700", unit: "$M", progress: "59" },
      { description: "Senior climate scientists hired into the COE", current: "0", target: "2", unit: "hires", progress: "0" },
    ],
  },
];

async function seed() {
  console.log("[B&M OKR/OCM Reframe] Starting…");

  // 1) Rewrite existing 5 OKR objective titles
  for (const [id, objective] of Object.entries(OBJECTIVE_REWRITES)) {
    await db.update(okrs).set({ objective }).where(and(eq(okrs.configId, C), eq(okrs.id, id)));
  }
  console.log(`[B&M OKR/OCM Reframe] Rewrote ${Object.keys(OBJECTIVE_REWRITES).length} objective titles`);

  // 2) Insert 3 new enterprise OKRs (idempotent)
  await db.delete(keyResults).where(sql`${keyResults.okrId} IN (${sql.raw(NEW_OKRS.map(o => `'${o.id}'`).join(","))})`);
  await db.delete(okrs).where(sql`${okrs.id} IN (${sql.raw(NEW_OKRS.map(o => `'${o.id}'`).join(","))})`);

  for (const okr of NEW_OKRS) {
    await db.insert(okrs).values({
      id: okr.id,
      objective: okr.objective,
      owner: okr.owner,
      strategicPriority: okr.priority,
      businessUnitId: okr.division,
      status: "active",
      configId: C,
      fiscalYear: "2026",
      overallProgress: String(Math.round(okr.krs.reduce((s, k) => s + Number(k.progress), 0) / okr.krs.length)),
    });
    let i = 0;
    for (const kr of okr.krs) {
      await db.insert(keyResults).values({
        id: `${okr.id}-kr-${++i}`,
        okrId: okr.id,
        description: kr.description,
        currentValue: kr.current,
        targetValue: kr.target,
        unit: kr.unit,
        progress: kr.progress,
        configId: C,
      });
    }
  }
  console.log(`[B&M OKR/OCM Reframe] Inserted ${NEW_OKRS.length} new enterprise OKRs (with ${NEW_OKRS.reduce((s, o) => s + o.krs.length, 0)} key results)`);

  console.log("[B&M OKR/OCM Reframe] DONE");
  process.exit(0);
}
seed().catch(err => { console.error(err); process.exit(1); });
