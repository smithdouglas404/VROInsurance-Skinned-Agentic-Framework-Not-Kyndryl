import assert from "node:assert/strict";
import test from "node:test";
import { BUPA_GROUP_ID,bupaGroupSegments } from "../shared/bupaGroupReport";
import { bupaGeographicRevenue,bupaNonInsuranceRevenue,bupaRevenueBreakdown,bupaRevenueHeadline,bupaSegmentMetrics,formatBupaReportedMoney } from "../shared/bupaGroupRevenue";
import { searchBupaReport,type BupaReportLibrary } from "../shared/bupaReportLibrary";
import { buildBupaSustainability,bupaEnvironmentalTable } from "../shared/bupaGroupSustainability";

test("insurance and non-insurance revenue reconcile to every reported Group/market total",()=>{
  for(const row of bupaRevenueBreakdown) {
    const segment=bupaGroupSegments.find(s=>s.key===row.key)!;
    assert.equal(row.insurance+row.nonInsurance,segment.revenue);
    assert.equal(row.priorInsurance+row.priorNonInsurance,segment.priorRevenue);
  }
  assert.equal(bupaGeographicRevenue.reduce((n,g)=>n+g.insurance+g.nonInsurance,0),18154);
  assert.equal(bupaGeographicRevenue.reduce((n,g)=>n+g.priorInsurance+g.priorNonInsurance,0),16924);
});
test("all Note 2.2 business units retain their partial revenue scope rather than inventing totals",()=>{
  assert.equal(bupaNonInsuranceRevenue.length,19);
  for(const [key,,,current,prior] of bupaNonInsuranceRevenue) {
    const segment=bupaGroupSegments.find(s=>s.key===key)!;
    assert.equal(segment.nonInsuranceRevenue,current);
    assert.equal(segment.priorNonInsuranceRevenue,prior);
    assert.equal(bupaRevenueHeadline(segment)?.label,"Non-insurance revenue");
    assert.equal(segment.revenue,undefined);
  }
  assert.equal(bupaRevenueHeadline(bupaGroupSegments.find(s=>s.key==="bupa-apac"))?.current,6316);
  assert.equal(bupaRevenueHeadline(bupaGroupSegments.find(s=>s.key==="bupa-global")),null);
  const uk=bupaGroupSegments.find(s=>s.key==="uk-insurance")!;
  assert.equal(uk.name,"Bupa UK Insurance");
  assert.match(uk.metrics.find(m=>m.key==="cor")!.scope!,/domestic and international/);
});
test("reported amounts retain their exact billion/million scale and distinguish revenue from profit",()=>{
  assert.equal(formatBupaReportedMoney(18154),"£18.154B");
  assert.equal(formatBupaReportedMoney(6316),"£6.316B");
  assert.equal(formatBupaReportedMoney(463),"£463M");
  assert.equal(formatBupaReportedMoney(undefined),"—");
  assert.equal(formatBupaReportedMoney(0),"£0M");
  const group=bupaGroupSegments.find(s=>s.key==="bupa-group")!;
  assert.equal(bupaSegmentMetrics(group).find(k=>k.key==="revenue")?.current,18154);
  assert.equal(bupaSegmentMetrics(group).find(k=>k.key==="underlying-profit")?.current,1009);
});
test("the three ambition KPIs keep their real FY2025 values and 2027 target years",()=>{
  const metrics=bupaGroupSegments.find(s=>s.key==="bupa-group")!.metrics;
  assert.deepEqual(["nps","customer-dataset","customers"].map(key=>{
    const m=metrics.find(m=>m.key===key)!;return [m.current,m.target,m.targetYear];
  }),[[71.9,100,2027],[60,100,2027],[68,100,2027]]);
  assert.equal(metrics.find(k=>k.key==="cloud")?.target,undefined);
});
test("full report searches retain original PDF page locators, section scope and pagination",()=>{
  const library:BupaReportLibrary={sourceHash:"a".repeat(64),pageCount:6,sections:{Finance:5,Governance:1},
    pages:Array.from({length:6},(_,i)=>({pdfPage:i+1,printedPage:i<2?null:i-1,section:i===5?"Governance":"Finance",text:i===5?"Board review":"Insurance revenue £6,316M"}))};
  assert.equal(searchBupaReport(library,"revenue","",0).total,5);
  assert.equal(searchBupaReport(library,"revenue","",1).pages[0].pdfPage,5);
  assert.equal(searchBupaReport(library,"board","Governance",0).pages[0].pdfPage,6);
  assert.equal(searchBupaReport(library,"not found","",0).total,0);
  assert.throws(()=>searchBupaReport(library,"","Fake",0));
  assert.throws(()=>searchBupaReport(library,"x".repeat(161),"",0));
  assert.throws(()=>searchBupaReport(library,"","",-1));
});
test("reported sustainability keeps Group/UK scopes and selected Scope 3 categories separate",()=>{
  const report=buildBupaSustainability(BUPA_GROUP_ID)!;
  assert.equal(bupaEnvironmentalTable.length,15);
  assert.equal(report.metrics.length,33);
  assert.equal(buildBupaSustainability("3fcab2c4-5700-4058-a7ab-1cb1fe6b828f"),null);
  const group=report.metrics.find(m=>m.id==="bupa-group-scope3-selected")!;
  assert.equal(group.displayValue,"45.7 ktCO₂e");
  assert.ok(group.qualifiers.some(q=>q.includes("not all Scope 3")));
  assert.equal(report.metrics.find(m=>m.id==="bupa-uk-scope3-selected")!.scope,"UK operations subset");
  assert.equal(report.metrics.find(m=>m.id==="bupa-group-scope12-market")!.displayValue,"45.9 ktCO₂e");
});
