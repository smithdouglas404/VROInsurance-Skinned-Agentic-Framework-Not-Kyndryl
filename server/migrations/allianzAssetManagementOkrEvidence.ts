import { and, eq } from "drizzle-orm";
import { db, pool } from "../db";
import { divisionKpis, divisionOkrs, whiteLabelConfigs } from "../../shared/schema";

const CONFIG_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
const DIVISION_ID = `${CONFIG_ID}-DIV-AM`;
const OKR_ID = "11d8aa00-baa7-4474-b3ac-cadb6eb2c46c";
const OPERATING_PROFIT_KPI_ID = "cddb118c-ba8a-4a2c-a13a-5847b528c273";
const ANNUAL_REPORT_URL =
  "https://www.allianz.com/content/dam/onemarketing/azcom/Allianz_com/investor-relations/en/results-reports/annual-report/ar-2025/en-allianz-group-annual-report-2025.pdf";
const FY2025_SOURCE = "Allianz Group Annual Report 2025";

const keyResultEvidence = [
  {
    matches: /operating profit/i,
    progress: 3345,
    target: 3300,
    unit: "EUR mn",
    kpiId: OPERATING_PROFIT_KPI_ID,
    source: `${FY2025_SOURCE}, printed p. 212 for the FY2025 operating-profit actual; printed p. 2 for the €3,300m FY2025 target.`,
    sourceUrl: ANNUAL_REPORT_URL,
  },
  {
    matches: /third.party net inflows/i,
    progress: 139.3,
    target: null,
    unit: "EUR bn",
    source: `${FY2025_SOURCE}, Executive Summary of 2025 Results; FY2025 third-party net inflows of €139.3bn. No target stated.`,
    sourceUrl: ANNUAL_REPORT_URL,
  },
  {
    matches: /third.party AUM/i,
    progress: 2.0,
    target: null,
    unit: "EUR tn",
    source: `${FY2025_SOURCE}, Executive Summary of 2025 Results; third-party AUM up 3.6% to €2.0tn in FY2025. No target stated.`,
    sourceUrl: ANNUAL_REPORT_URL,
  },
] as const;

export async function applyAllianzAssetManagementOkrEvidence() {
  return db.transaction(async tx => {
    const [config] = await tx.select({
      id: whiteLabelConfigs.id,
      companyName: whiteLabelConfigs.companyName,
    }).from(whiteLabelConfigs).where(eq(whiteLabelConfigs.id, CONFIG_ID)).limit(1);
    if (!config || !config.companyName.toLowerCase().includes("allianz")) {
      throw new Error("The configured Allianz tenant was not found; no data was changed.");
    }

    const [operatingProfitKpi] = await tx.select().from(divisionKpis)
      .where(and(
        eq(divisionKpis.id, OPERATING_PROFIT_KPI_ID),
        eq(divisionKpis.configId, CONFIG_ID),
        eq(divisionKpis.divisionId, DIVISION_ID),
      )).limit(1);
    if (
      !operatingProfitKpi
      || operatingProfitKpi.name !== "Operating profit"
      || operatingProfitKpi.value2024 !== "3,345"
      || operatingProfitKpi.target2025 !== "3,300"
      || !operatingProfitKpi.source?.includes("Allianz Group Annual Report 2025")
    ) {
      throw new Error("The expected source-backed Asset Management operating-profit KPI was not found; no OKR data was changed.");
    }

    const [okr] = await tx.select().from(divisionOkrs)
      .where(and(
        eq(divisionOkrs.id, OKR_ID),
        eq(divisionOkrs.configId, CONFIG_ID),
        eq(divisionOkrs.divisionId, DIVISION_ID),
      )).limit(1);
    if (!okr || !okr.objective.includes("Asset Management operating profit growth")) {
      throw new Error("The expected Asset Management objective was not found; no OKR data was changed.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(okr.keyResults || "");
    } catch {
      throw new Error("Asset Management key results are not valid JSON; no OKR data was changed.");
    }
    if (!Array.isArray(parsed) || parsed.length !== keyResultEvidence.length) {
      throw new Error("Asset Management key result structure changed; refusing to overwrite it.");
    }

    let matched = 0;
    const enriched = parsed.map((entry: unknown) => {
      if (!entry || typeof entry !== "object") return entry;
      const item = entry as Record<string, unknown>;
      const result = String(item.result ?? "");
      const evidence = keyResultEvidence.find(candidate => candidate.matches.test(result));
      if (!evidence) return entry;
      matched++;

      const priorProgress = Number(item.progress);
      if (
        Number.isFinite(priorProgress)
        && priorProgress !== 0
        && priorProgress !== evidence.progress
      ) {
        throw new Error(`Key result "${result}" already has a different measured value; refusing to overwrite it.`);
      }
      const priorTarget = String(item.target ?? "").trim();
      if (priorTarget && priorTarget !== String(evidence.target ?? "")) {
        throw new Error(`Key result "${result}" already has a different target; refusing to overwrite it.`);
      }

      return {
        ...item,
        progress: evidence.progress,
        target: evidence.target,
        unit: evidence.unit,
        progressReported: true,
        period: "FY2025",
        source: evidence.source,
        sourceUrl: evidence.sourceUrl,
        ...("kpiId" in evidence ? { kpiId: evidence.kpiId } : {}),
      };
    });
    if (matched !== keyResultEvidence.length) {
      throw new Error(`Expected ${keyResultEvidence.length} recognizable Asset Management key results; found ${matched}.`);
    }

    await tx.update(divisionOkrs).set({ keyResults: JSON.stringify(enriched) })
      .where(and(
        eq(divisionOkrs.id, OKR_ID),
        eq(divisionOkrs.configId, CONFIG_ID),
        eq(divisionOkrs.divisionId, DIVISION_ID),
      ));

    return { objectiveId: OKR_ID, reportedKeyResults: matched, linkedKpis: 1 };
  });
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/allianzAssetManagementOkrEvidence.ts")) {
  applyAllianzAssetManagementOkrEvidence()
    .then(result => console.log("Allianz Asset Management OKR evidence:", result))
    .catch(error => {
      console.error("Allianz Asset Management OKR evidence update failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}