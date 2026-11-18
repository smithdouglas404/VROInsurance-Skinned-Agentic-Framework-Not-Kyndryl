import test from "node:test";
import assert from "node:assert/strict";
import { BUPA_GROUP_ID, BUPA_GROUP_PROFIT_MARKER, bupaGroupGovernance, bupaGroupReconciliation as totals, bupaGroupRisks, bupaGroupSegments } from "../shared/bupaGroupReport";
import { discloseRecordedProfits } from "../shared/dataProvenance";
import { enrichBupaGroup } from "../server/bupaGroupEnrichment";

test("Bupa report market units reconcile to Group with central adjustments", () => {
  assert.equal(totals.revenue.marketUnits.reduce((a,b) => a+b, 0) + totals.revenue.otherBusinesses + totals.revenue.adjustment, totals.revenue.total);
  assert.equal(totals.profit.marketUnits.reduce((a,b) => a+b, 0) + totals.profit.otherBusinesses + totals.profit.groupFunctions + totals.profit.borrowing + totals.profit.investmentFund, totals.profit.total);
  const units = bupaGroupSegments.filter(s => s.parent === "bupa-group" && s.profit !== undefined);
  assert.deepEqual(units.map(s => s.profit), totals.profit.marketUnits);
  assert.deepEqual(units.map(s => s.priorProfit), [446,442,228]); // AER, not CER.
  assert.equal(bupaGroupSegments.find(s => s.key === "associate-businesses")?.profit, undefined);
});
test("all Bupa report metrics have scope, page and valid hierarchy without invented targets", () => {
  assert.equal(new Set(bupaGroupSegments.map(s => s.key)).size, bupaGroupSegments.length);
  for (const segment of bupaGroupSegments) {
    if (segment.parent) assert.ok(bupaGroupSegments.some(s => s.key === segment.parent));
    for (const kpi of segment.metrics) {
      assert.ok(Number.isFinite(kpi.current)); assert.ok(kpi.page > 0); assert.ok(kpi.unit);
    }
  }
});
test("Bupa actual profit verification requires the right company and report marker", () => {
  assert.equal(discloseRecordedProfits({configId:BUPA_GROUP_ID,description:BUPA_GROUP_PROFIT_MARKER}).profitProvenance.status,"verified");
  assert.equal(discloseRecordedProfits({configId:"another-company",description:BUPA_GROUP_PROFIT_MARKER}).profitProvenance.status,"unverified");
  assert.equal(discloseRecordedProfits({configId:BUPA_GROUP_ID,description:"Synthetic demo profit"}).profitProvenance.status,"unverified");
});
test("Bupa risk and committee changes retain the source-period distinctions", () => {
  assert.equal(bupaGroupRisks.length,11);
  assert.deepEqual(bupaGroupRisks.filter(r=>r.trend==="worsening").map(r=>r.key),["regulatory","geopolitical"]);
  assert.equal(bupaGroupRisks.find(r=>r.key==="reputation")?.trend,"new");
  assert.equal(bupaGroupGovernance.committees.filter(c=>c.status==="standing").length,4);
  assert.match(bupaGroupGovernance.committees.find(c=>c.name==="Sustainability Committee")!.status,/dissolved/);
  assert.match(bupaGroupGovernance.committees.find(c=>c.name==="Clinical Governance and Oversight Committee")!.status,/planned/);
});
test("report enrichment rejects every non-Group company before touching the database", async () => {
  await assert.rejects(enrichBupaGroup("3fcab2c4-5700-4058-a7ab-1cb1fe6b828f"), /Bupa Group scope/);
  await assert.rejects(enrichBupaGroup("ce735bf9-0af1-4f6c-a5d6-2bc36204a9de"), /Bupa Group scope/);
});
