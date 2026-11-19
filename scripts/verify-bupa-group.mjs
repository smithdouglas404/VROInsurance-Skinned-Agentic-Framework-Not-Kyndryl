// Read-only browser checks: blocks all writes and all AI-generation POST requests.
import assert from "node:assert/strict";
import WebSocket from "ws";
const company = "25ceec90-c1a0-49ad-9a7c-8e141695a0ac";
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const target = await (await fetch("http://127.0.0.1:9222/json/new?about:blank", {method:"PUT"})).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{socket.once("open",resolve);socket.once("error",reject)});
let counter=0;
const pending=new Map(),errors=[];
function send(method,params={}) {
  const id=++counter;
  return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))});
}
socket.on("message",message=>{
  const d=JSON.parse(String(message));
  if(d.method==="Fetch.requestPaused") {
    const {request,requestId}=d.params;
    void send(["GET","HEAD"].includes(request.method)?"Fetch.continueRequest":"Fetch.failRequest",
      ["GET","HEAD"].includes(request.method)?{requestId}:{requestId,errorReason:"BlockedByClient"});
  }
  if(d.method==="Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.text);
  const p=pending.get(d.id);if(p){pending.delete(d.id);d.error?p.reject(Error(JSON.stringify(d.error))):p.resolve(d.result)}
});
async function evaluate(expression) {
  const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
}
async function wait(expression) {
  const end=Date.now()+45000;
  do {if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,150))}while(Date.now()<end);
  throw Error(`Timed out: ${expression}`);
}
async function click(selector) {
  const box=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return{x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  await send("Input.dispatchMouseEvent",{type:"mousePressed",...box,button:"left",clickCount:1});
  await send("Input.dispatchMouseEvent",{type:"mouseReleased",...box,button:"left",clickCount:1});
}
async function navigate(path) {
  await send("Page.navigate",{url:`${base}${path}${path.includes("?")?"&":"?"}tenant=${company}`});
}
try {
  await send("Page.enable");await send("Runtime.enable");
  await send("Fetch.enable",{patterns:[{urlPattern:"*",requestStage:"Request"}]});
  await navigate("/dashboard?tab=segments");
  await wait(`document.querySelector('[data-testid="bupa-reported-segments"]')?.textContent.includes('£6.316B')`);
  await wait(`document.querySelector('[data-testid="reported-revenue-bupa-group"]')?.textContent.includes('£18.154B')`);
  await click('[data-testid="bupa-business-unit-revenue"] summary');
  assert.ok(await evaluate(`document.querySelector('[data-testid="bupa-business-unit-revenue"]').textContent.includes('£1.134B')`));
  await click('[data-testid="bupa-geographic-revenue"] summary');
  assert.ok(await evaluate(`document.querySelector('[data-testid="bupa-geographic-revenue"]').textContent.includes('Australia')`));
  await click('[data-testid="bupa-report-library"] summary');
  await wait(`document.querySelector('[data-testid="bupa-report-result-count"]')?.textContent.includes('162 matching pages')`);
  await click('[data-testid="bupa-report-search"]');
  await send("Input.insertText",{text:"Net Promoter Score"});
  await click('[data-testid="bupa-report-search-submit"]');
  await wait(`!!document.querySelector('[data-testid="bupa-report-page-10"]')`);
  await click('[data-testid="bupa-report-page-10"] summary');
  assert.ok(await evaluate(`document.querySelector('[data-testid="bupa-report-page-10"]').textContent.includes('71.9')`));
  assert.ok(await evaluate(`document.querySelector('[data-testid="bupa-report-page-10"] a').href.endsWith('#page=10')`));
  console.log("PASS reported revenue, business-unit/geographic breakdowns and complete-report search with original-page links");
  await wait(`document.querySelector('[data-testid="segment-project-count-${company}-bupa-group"]')?.textContent.includes('6 linked projects')`);
  await click('[data-testid="bupa-financial-reconciliation"] summary');
  assert.ok(await evaluate(`document.querySelector('[data-testid="bupa-financial-reconciliation"]').open`));
  const apacSelector=`[data-testid="bupa-reported-segments"] a[href*="${company}-bupa-apac"]`;
  await click(apacSelector);
  await wait(`document.querySelector('[data-testid="text-profit"]')?.textContent.includes('463') && document.querySelector('[data-testid="tab-projects"]')?.textContent.includes('(1)')`);
  assert.ok(await evaluate(`document.querySelector('[data-testid="reported-revenue-bupa-apac"]').textContent.includes('£6.316B')`));
  await wait(`!document.querySelector('[data-testid="risk-assessment-gap"]') && document.body.textContent.includes('Service delivery · Connected Care network integration')`);
  await click('[data-testid="tab-projects"]');
  await wait(`document.body.textContent.includes('Connected Care network integration')`);
  console.log("PASS Group hierarchy, financial reconciliation and APAC nested project");
  await navigate(`/segment/${company}-bupa-group`);
  await wait(`document.querySelector('[data-testid="tab-projects"]')?.textContent.includes('(6)')`);
  console.log("PASS parent includes all six projects, including grandchild business units");
  await navigate(`/segment/${company}-lux-med`);
  await wait(`document.querySelector('[data-testid="reported-revenue-lux-med"]')?.textContent.includes('£1.134B')`);
  assert.ok(await evaluate(`document.querySelector('[data-testid="reported-revenue-lux-med"]').textContent.includes('Non-insurance revenue')`));
  console.log("PASS business-unit header distinguishes partial revenue from total revenue");
  await navigate("/dashboard/governance");
  await wait(`document.querySelector('[data-testid="bupa-report-governance"]')?.textContent.includes('PricewaterhouseCoopers')`);
  await wait(`document.querySelectorAll('[data-testid^="sop-row-${company}"]').length===7`);
  assert.ok(await evaluate(`document.querySelector('[data-testid="bupa-report-governance"]').textContent.includes('planned for H1 2026')`));
  console.log("PASS board, temporal committee status, seven controls and SOP library");
  await navigate("/dashboard/risk");
  await wait(`document.querySelectorAll('[data-testid^="bupa-principal-risk-"]').length===11`);
  await click('[data-testid="bupa-principal-risk-cyber"] summary');
  assert.ok(await evaluate(`document.querySelector('[data-testid="bupa-principal-risk-cyber"]').textContent.includes('NIST')`));
  console.log("PASS eleven principal risks and actionable mitigation disclosures");
  await navigate("/dashboard?tab=business-cases");
  await wait(`document.querySelectorAll('[data-testid^="card-business-case-"]').length===6`);
  const firstCard=await evaluate(`document.querySelector('[data-testid^="card-business-case-"]').getAttribute('data-testid')`);
  await click(`[data-testid="${firstCard}"]`);
  await wait(`!!document.querySelector('[data-testid="tab-schedule"]')`);
  await click('[data-testid="tab-schedule"]');
  await wait(`!!document.querySelector('[data-testid="business-case-linked-project"]')`);
  const projectName=await evaluate(`document.querySelector('[data-testid="business-case-linked-project"]').textContent`);
  await click('[data-testid="business-case-linked-project"]');
  await wait(`document.querySelector('[data-testid="text-project-name"]')?.textContent.includes(${JSON.stringify(projectName)})`);
  assert.ok(await evaluate(`sessionStorage.getItem('tenantOverride')==='${company}'`));
  console.log("PASS six business cases and clickable case-to-project link retain Bupa Group scope");
  const scoped = await evaluate(`(async()=>{
    const headers={'x-config-id':'${company}'};
    const metrics=await (await fetch('/api/portfolio/metrics',{headers})).json();
    const benchmarks=await (await fetch('/api/benchmarks',{headers})).json();
    return {count:metrics.summary.totalProjects,benchmarks:benchmarks.every(b=>b.configId==='${company}')};
  })()`);
  assert.deepEqual(scoped,{count:6,benchmarks:true});
  console.log("PASS portfolio totals and benchmarks use the selected company rather than the global default");
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await navigate(`/segment/${company}-lux-med`);
  await wait(`document.querySelector('[data-testid="reported-revenue-lux-med"]')?.textContent.includes('£1.134B')`);
  assert.ok(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),"Mobile segment horizontal overflow");
  await navigate("/sustainability");
  await wait(`!!document.querySelector('[data-testid="reported-metric-bupa-group-scope3-selected"]')`);
  assert.ok(await evaluate(`document.querySelector('[data-testid="reported-metric-bupa-group-scope3-selected"]').textContent.includes('45.7')`));
  assert.ok(await evaluate(`!!document.querySelector('[data-testid="reported-metric-bupa-uk-scope3-selected"]')`));
  console.log("PASS mobile business-unit revenue and reported Group/UK sustainability scopes");
  await navigate("/dashboard?tab=segments");
  await wait(`!!document.querySelector('[data-testid="bupa-reported-segments"]')`);
  assert.ok(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),"Mobile horizontal overflow");
  assert.deepEqual(errors,[]);
  console.log("PASS mobile layout and no unhandled browser exceptions");
} finally {socket.close();await fetch(`http://127.0.0.1:9222/json/close/${target.id}`)}
