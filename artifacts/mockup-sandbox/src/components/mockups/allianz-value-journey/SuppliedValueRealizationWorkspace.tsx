import { useEffect, useMemo, useRef } from "react";
import suppliedWorkspaceHtml from "../../../../../../attached_assets/value_realization_workspace_1792937556883.html?raw";
import "./SuppliedValueRealizationWorkspace.css";

export type WorkspaceRecord = {
  id: string;
  name: string;
  segment: string;
  status: string;
  summary: string;
};

export type WorkspaceIntegrationAction =
  | { type: "create-opportunity" }
  | { type: "open-view"; view: "opportunities" | "business-cases" | "projects" | "pmo" | "kpis" | "skills" | "action-inbox" }
  | { type: "open-record"; kind: "opportunity" | "business-case" | "project"; id: string }
  | { type: "review-business-case"; id: string };

const workspaceViews = new Set(["opportunities", "business-cases", "projects", "pmo", "kpis", "skills", "action-inbox"]);
function isWorkspaceAction(value: unknown): value is WorkspaceIntegrationAction {
  if (!value || typeof value !== "object") return false;
  const action = value as Record<string, unknown>;
  if (action.type === "create-opportunity") return true;
  if (action.type === "open-view") return typeof action.view === "string" && workspaceViews.has(action.view);
  if (action.type === "open-record") {
    return typeof action.id === "string" && action.id.length > 0 &&
      ["opportunity", "business-case", "project"].includes(String(action.kind));
  }
  return action.type === "review-business-case" && typeof action.id === "string" && action.id.length > 0;
}

type Props = {
  opportunities: WorkspaceRecord[];
  cases: WorkspaceRecord[];
  projects: WorkspaceRecord[];
  onAction: (action: WorkspaceIntegrationAction) => void;
};

const demo = {
  grossBenefits: [1_890_000, 2_390_000],
  actualCosts: [335_000, 2_998_333],
  baselineInvestment: 3_500_000,
  netTarget: 1_050_000,
  businessCase: { grossAnnualBenefit: 2_142_000, investment: 1_875_000, years: 3 },
  project: { annualBenefit: 450_000, actualSpend: 180_000, baselineSpend: 175_000 },
  stream: { plan: 2_450_000, realized: 1_890_000 },
  driver: { hoursSavedPerMonth: 4_200, costPerHour: 42.5 },
};

const grossBenefit = demo.grossBenefits.reduce((sum, amount) => sum + amount, 0);
const actualCost = demo.actualCosts.reduce((sum, amount) => sum + amount, 0);
const netValue = grossBenefit - actualCost;
const portfolioRoi = ((grossBenefit - actualCost) / demo.baselineInvestment) * 100;
const spendVariance = ((actualCost - demo.baselineInvestment) / demo.baselineInvestment) * 100;
const targetAttainment = (netValue / demo.netTarget) * 100;
const caseInvestment = demo.businessCase.investment;
const caseRoi = ((demo.businessCase.grossAnnualBenefit * demo.businessCase.years - caseInvestment) / caseInvestment) * 100;
const casePayback = caseInvestment / demo.businessCase.grossAnnualBenefit * 12;
const projectRoi = (demo.project.annualBenefit - demo.project.actualSpend) / demo.project.actualSpend * 100;
const projectPayback = demo.project.actualSpend / demo.project.annualBenefit * 12;
const projectVariance = (demo.project.actualSpend - demo.project.baselineSpend) / demo.project.baselineSpend * 100;
const streamAttainment = demo.stream.realized / demo.stream.plan * 100;
const monthlyCapacityValue = demo.driver.hoursSavedPerMonth * demo.driver.costPerHour;

const money = (value: number, decimals = 0) => new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: decimals,
}).format(value);
const percent = (value: number) => `${value.toFixed(1)}%`;
const html = (value: string) => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

function replaceExactlyOnce(source: string, original: string, replacement: string, label: string) {
  const position = source.indexOf(original);
  if (position < 0 || source.indexOf(original, position + original.length) >= 0) {
    throw new Error(`Supplied design source mismatch: expected one ${label}.`);
  }
  return `${source.slice(0, position)}${replacement}${source.slice(position + original.length)}`;
}

function first(records: WorkspaceRecord[]) {
  return records[0] ?? {
    id: "", name: "No local record supplied", segment: "Unassigned",
    status: "Not available", summary: "No matching record exists in this local prototype.",
  };
}

function connectedRecordPanel(opportunities: WorkspaceRecord[], cases: WorkspaceRecord[], projects: WorkspaceRecord[]) {
  const groups = [
    { title: "Project Opportunity", type: "opportunity", view: "opportunities", record: first(opportunities) },
    { title: "Business Case", type: "business-case", view: "business-cases", record: first(cases) },
    { title: "Project", type: "project", view: "projects", record: first(projects) },
  ] as const;
  const links = groups.map(({ title, type, view, record }) => `<div class="source-detail-row">
    <span><b>${title}</b><small>${html(record.name)} · ${html(record.segment)} · ${html(record.status)}</small></span>
    <button type="button" onclick="${record.id ? `openConnectedRecord('${type}','${html(record.id)}')` : `openConnectedView('${view}')`}">${record.id ? "Open detail ↗" : `Browse ${view.replace("-", " ")} →`}</button>
  </div>`).join("");
  return `<section id="connected-local-records" aria-label="Existing local record detail links">
    <h4>Connected prototype records · sample data</h4>
    <p>Open the existing detail view for investment, go/no-go, stakeholder, KPI and project evidence. The imported workspace does not approve or change a record.</p>
    ${links}
    <nav aria-label="Additional connected detail">
      <button type="button" onclick="openConnectedView('pmo')">Program Management</button>
      <button type="button" onclick="openConnectedView('kpis')">KPIs</button>
      <button type="button" onclick="openConnectedView('action-inbox')">Action Inbox</button>
      <button type="button" onclick="openConnectedView('skills')">Skills</button>
    </nav>
  </section>`;
}

function makeSuppliedDocument(opportunities: WorkspaceRecord[], cases: WorkspaceRecord[], projects: WorkspaceRecord[]) {
  let document = suppliedWorkspaceHtml;

  // These figures are the uploaded source's invented scenario. Keep the source
  // HTML intact and correct only its displayed calculation outputs:
  // (4.28M gross − 3.333333M costs) / 3.5M baseline = 27.0476% ROI;
  // net value = $946,667; spend variance = −4.7619%.
  document = replaceExactlyOnce(document, "<span>REALIZED ROI</span>", "<span>PORTFOLIO ROI · EXAMPLE</span>", "ROI label");
  document = replaceExactlyOnce(document, "<span>NET REALIZED VALUE</span>", "<span>NET VALUE AFTER COST · EXAMPLE</span>", "net value label");
  document = replaceExactlyOnce(document, '<span id="metric-roi">28.4%</span>', `<span id="metric-roi">${percent(portfolioRoi)}</span>`, "portfolio ROI");
  document = replaceExactlyOnce(document, '<span id="metric-net-value">$4.28M</span>', `<span id="metric-net-value">${money(netValue)}</span>`, "net value");
  document = replaceExactlyOnce(document, '<span class="text-[10px] font-normal text-emerald-400">▲ +3.2%</span>', '<span class="text-[10px] font-normal text-slate-400">from example inputs</span>', "unsubstantiated ROI change");
  document = replaceExactlyOnce(document, '<span id="metric-variance">-4.8%</span>', `<span id="metric-variance">${percent(spendVariance)}</span>`, "spend variance");
  document = replaceExactlyOnce(document, '<span class="text-[10px] font-normal text-amber-400/80">Cost Slipped</span>', '<span class="text-[10px] font-normal text-amber-400/80">Below baseline spend</span>', "variance direction");
  document = replaceExactlyOnce(document, '<span class="text-[10px] font-normal text-slate-400">/ $5.1M Target</span>', `<span class="text-[10px] font-normal text-slate-400">/ ${money(demo.netTarget)} planning target · ${percent(targetAttainment)}</span>`, "net value target");
  document = replaceExactlyOnce(document, "ROI % = [ (Net Realized Benefits - Project Costs) / Baseline Investment ] × 100", "Portfolio ROI = (Gross benefits − actual costs) ÷ baseline investment × 100", "portfolio ROI formula");
  document = replaceExactlyOnce(document, `<span>Net Realized Benefits:</span> <span class="font-mono text-emerald-400">$4,280,000</span>`, `<span>Gross benefits:</span> <span class="font-mono text-emerald-400">${money(grossBenefit)}</span>`, "portfolio gross benefit");
  document = replaceExactlyOnce(
    document,
    `<div class="flex justify-between"><span>Total Actual Costs:</span> <span class="font-mono text-slate-300">$3,333,333</span></div>`,
    `<div class="flex justify-between"><span>Actual costs:</span> <span class="font-mono text-rose-400">−${money(actualCost)}</span></div>
          <div class="flex justify-between"><span>Baseline investment:</span> <span class="font-mono text-slate-300">${money(demo.baselineInvestment)}</span></div>
          <div class="flex justify-between"><span>Net value after cost:</span> <span class="font-mono text-emerald-400">${money(netValue)}</span></div>
          <p class="text-[9px] text-slate-500">(${money(grossBenefit)} − ${money(actualCost)}) ÷ ${money(demo.baselineInvestment)} = ${percent(portfolioRoi)}. Illustrative calculation only; not Finance-validated.</p>`,
    "portfolio calculation evidence",
  );
  document = replaceExactlyOnce(document, `<span>Calculated Realized ROI:</span> <span class="font-mono text-cyan-400">28.4%</span>`, `<span>Net value · calculated ROI:</span> <span class="font-mono text-cyan-400">${money(netValue)} · ${percent(portfolioRoi)}</span>`, "portfolio ROI result");

  // Keep the existing row and add the missing portfolio cost line; these two
  // costs now reconcile exactly to the total used in the source's ROI.
  const costRow = `<span class="text-rose-400">-$335,000</span>
          </div>`;
  const addedCost = `<div class="p-2 bg-slate-950 rounded border border-slate-800 flex items-center justify-between">
            <div><div class="text-slate-200 font-sans font-medium">Other direct portfolio project costs</div><div class="text-[9px] text-slate-500">Illustrative planning input · not a ledger row</div></div>
            <span class="text-rose-400">−${money(demo.actualCosts[1]!)}</span>
          </div>`;
  document = replaceExactlyOnce(document, costRow, `${costRow}\n${addedCost}`, "portfolio cost breakdown");

  document = replaceExactlyOnce(document, "Source: Jira Cost Center #4402", "Illustrative portfolio cost input · not a connected Jira record", "unverified cost provenance");
  document = replaceExactlyOnce(document, "<span>VRO Approved</span>", "<span>Approval not recorded</span>", "unverified case approval");
  document = replaceExactlyOnce(document, ">Agent Active</span>", ">Illustrative agent example</span>", "unverified agent status");
  document = replaceExactlyOnce(document, ">PASSED</span>", ">EXAMPLE</span>", "unverified skill score");
  document = replaceExactlyOnce(document, "Approve Business Case</button>", "Review Business Case</button>", "approval button");
  document = replaceExactlyOnce(document, "Apply AI Recommended Business Case", "Review recommendation", "agent-change button");
  document = replaceExactlyOnce(document, "Formula validated by VRO Financial Skill Engine", "Formula example shown · independent validation not recorded", "unverified validation");
  document = replaceExactlyOnce(document, "Last audited: Today at 09:42 AM by Automated Agent", "Illustrative source data · no audit event supplied", "unverified audit event");
  document = replaceExactlyOnce(document, "Export Math Report</button>", "Preview only · no export</button>", "report export label");
  document = replaceExactlyOnce(document, "$2.14M / 3yr", `${money(demo.businessCase.grossAnnualBenefit)} annual run-rate`, "case gross-benefit horizon");
  document = replaceExactlyOnce(document, "7.2 Months", `${casePayback.toFixed(1)} Months`, "case payback");
  document = replaceExactlyOnce(document, ">242%</span>", `>${percent(caseRoi)}</span>`, "case ROI example");

  // Responsive fixes are scoped additive overrides so the supplied visual
  // system remains unchanged on desktop and the three panes stack on phones.
  const responsiveStyle = `<style id="allianz-source-additions">
    #allianz-illustrative-disclosure{display:flex;align-items:center;justify-content:space-between;gap:8px 14px;flex-wrap:wrap;padding:6px 12px;background:#1f2937;border-bottom:1px solid rgba(245,158,11,.5);color:#cbd5e1;font:11px/1.4 ui-sans-serif,system-ui,sans-serif}
    #allianz-illustrative-disclosure strong{color:#fbbf24;letter-spacing:.08em;font-size:10px}
    #allianz-illustrative-disclosure button,#connected-local-records button{font:inherit;color:#a5f3fc;background:#0f172a;border:1px solid #334155;border-radius:6px;padding:5px 8px;cursor:pointer}
    #connected-local-records{margin-top:12px;padding-top:12px;border-top:1px solid #1e293b}
    #connected-local-records h4{margin:0 0 8px;color:#fbbf24;font-size:10px;letter-spacing:.06em;text-transform:uppercase}
    .source-detail-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid rgba(51,65,85,.6)}
    .source-detail-row>span{min-width:0}.source-detail-row b{display:block;color:#e2e8f0;font-size:10px}
    .source-detail-row small{display:block;overflow-wrap:anywhere;color:#94a3b8;font-size:9px;margin-top:2px}
    #connected-local-records nav{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
    .source-example-audit{margin:8px 0;padding:9px;border:1px solid rgba(245,158,11,.28);border-radius:9px;background:rgba(120,53,15,.12);font-size:10px;line-height:1.5;color:#cbd5e1}
    .source-example-audit h4{margin:0 0 6px;color:#fbbf24;font-size:10px;letter-spacing:.05em;text-transform:uppercase}
    .source-example-audit p{margin:5px 0}
    #audit-drawer{width:min(420px,100vw)}
    @media(min-width:1041px) and (max-width:1550px){
      body>header{height:auto!important;min-height:64px;flex-wrap:wrap;justify-content:flex-start;gap:8px}
      body>header>.flex.items-center.space-x-6{flex:1 1 100%;justify-content:space-between}
      body>header>.flex.items-center.space-x-3{width:100%;justify-content:space-between;flex-wrap:wrap}
    }
    @media(max-width:1040px){
      html,body{width:100%;max-width:100%;overflow-x:hidden!important;box-sizing:border-box}
      body{height:auto!important;min-height:100%;overflow-y:auto!important;overflow-x:hidden!important}
      body>header{height:auto!important;min-height:64px;padding:12px!important;align-items:stretch;gap:12px;flex-direction:column}
      body>header>.flex.items-center.space-x-6{display:contents!important}
      body>header>.flex.items-center.space-x-6>div:first-child{width:100%;min-width:0;margin-left:0!important;transform:none}
      body>header>.flex.items-center.space-x-6>nav{max-width:100%;overflow-x:auto}
      body>header>.flex.items-center.space-x-6>nav{width:100%;margin-left:0!important;box-sizing:border-box}
      body>header>.flex.items-center.space-x-6>nav button{white-space:nowrap}
      body>header>.flex.items-center.space-x-3{align-items:stretch;flex-wrap:wrap;gap:8px}
      body>header>.flex.items-center.space-x-3>div{flex-wrap:wrap}
      body>div.flex-1.flex.overflow-hidden{display:flex;flex-direction:column;overflow:visible;min-height:0}
      body>div.flex-1.flex.overflow-hidden>aside{width:100%!important;min-width:0!important;max-width:none!important;flex:none;max-height:none}
      body>div.flex-1.flex.overflow-hidden>main{width:100%;min-height:500px;overflow:visible;flex:none;padding:12px}
      body>div.flex-1.flex.overflow-hidden>aside:last-child{max-height:440px;overflow:auto;border-left:0;border-top:1px solid #1e293b}
      #view-traceability>.grid{grid-template-columns:minmax(0,1fr)!important}
      #view-lifecycle>.grid{grid-template-columns:minmax(0,1fr)!important}
    }
    @media(max-width:560px){
      body>header>.flex.items-center.space-x-3>div.pl-3{padding-left:0;border-left:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}
      body>header>.flex.items-center.space-x-3>div.pl-3>button{min-width:0}
      #allianz-illustrative-disclosure{padding:8px 10px}
      #allianz-illustrative-disclosure button{width:100%}
      .source-detail-row{align-items:flex-start;flex-direction:column}
    }
  </style>`;
  document = replaceExactlyOnce(document, "</head>", `${responsiveStyle}\n</head>`, "responsive style extension");

  const disclosure = `<div id="allianz-illustrative-disclosure" role="note">
    <div><strong>ILLUSTRATIVE WORKSPACE</strong> · All source figures and status examples are synthetic. No production feed, actual approval or Finance-validated benefit is represented.</div>
    <span>Local prototype records: ${opportunities.length} opportunities · ${cases.length} Business Cases · ${projects.length} projects</span>
    <button type="button" onclick="openAuditDrawer('overall-roi')">Audit calculation &amp; open linked records</button>
  </div>`;
  document = replaceExactlyOnce(document, '<div class="flex-1 flex overflow-hidden">', `${disclosure}\n  <div class="flex-1 flex overflow-hidden">`, "illustrative data disclosure");

  document = replaceExactlyOnce(
    document,
    `      <!-- Governance Audit Trail -->`,
    `<section id="source-audit-example-context" class="source-example-audit" aria-live="polite">
        <h4>Additional source calculations · separate scopes</h4><div id="source-audit-example-result"></div>
        ${connectedRecordPanel(opportunities, cases, projects)}
      </section>
      <!-- Governance Audit Trail -->`,
    "audit inspector extension point",
  );

  const selected = { opportunity: first(opportunities), businessCase: first(cases), project: first(projects) };
  const safeSelected = JSON.stringify(selected).replaceAll("<", "\\u003c");
  const integrationScript = `<script>
    // Additive bridge to this workspace's existing local records. It opens
    // existing review/detail screens; this imported preview never writes a decision.
    (() => {
      const selected = ${safeSelected};
      const send = (detail) => window.parent.postMessage({ channel: "allianz-supplied-workspace", ...detail }, "*");
      window.openConnectedView = (view) => send({ type: "open-view", view });
      window.openConnectedRecord = (kind, id) => send({ type: "open-record", kind, id });
      window.createNewOpportunity = () => send({ type: "create-opportunity" });
      window.approveHITL = () => {
        if (selected.businessCase.id) send({ type: "review-business-case", id: selected.businessCase.id });
        else send({ type: "open-view", view: "business-cases" });
        showToast("Opening existing review. No approval was recorded.");
      };
      window.applyAIRecommendation = () => {
        if (selected.opportunity.id) send({ type: "open-record", kind: "opportunity", id: selected.opportunity.id });
        else send({ type: "open-view", view: "opportunities" });
        showToast("Opening the existing opportunity. No agent change was applied.");
      };
      window.triggerGateCheck = () => showToast("Illustrative skill check only. No record or score changed.");
      window.triggerSkillGate = () => showToast("Illustrative questionnaire only. No project data changed.");
      window.exportAuditReport = () => {
        showToast("This mockup does not export a verified financial report.");
        closeAuditDrawer();
      };
      const annual = '${money(demo.businessCase.grossAnnualBenefit)}';
      const caseTotal = '${money(demo.businessCase.grossAnnualBenefit * demo.businessCase.years)}';
      const caseCost = '${money(caseInvestment)}';
      const projectBenefit = '${money(demo.project.annualBenefit)}';
      const projectCost = '${money(demo.project.actualSpend)}';
      const auditPanel = document.getElementById("source-audit-example-result");
      const auditExamples = {
        "biz-case-rollup": '<b>Business Case · planning example</b><p>' + annual + ' annual gross benefit × ${demo.businessCase.years} years = ' + caseTotal + '. Illustrative investment assumption: ' + caseCost + '. Three-year ROI = ' + '${percent(caseRoi)}' + '; simple payback = ' + '${casePayback.toFixed(1)} months' + '. Assumptions only; no case approval is recorded.</p>',
        "project-201": '<b>Project · annual illustration, separate from portfolio total</b><p>' + projectBenefit + ' annual benefit − ' + projectCost + ' actual spend = ' + '${money(demo.project.annualBenefit - demo.project.actualSpend)}' + ' net annual value. ROI = ' + '${percent(projectRoi)}' + '; simple payback = ' + '${projectPayback.toFixed(1)} months' + '. Spend variance = ' + '${percent(projectVariance)}' + ' over the ' + '${money(demo.project.baselineSpend)}' + ' baseline.</p>',
        "project-rollup": '<b>Project · annual illustration, separate from portfolio total</b><p>' + projectBenefit + ' annual benefit − ' + projectCost + ' spend = ' + '${money(demo.project.annualBenefit - demo.project.actualSpend)}' + ' net annual value; ROI = ' + '${percent(projectRoi)}' + '; payback = ' + '${projectPayback.toFixed(1)} months' + '.</p>',
        "value-stream-rollup": '<b>Value stream · subset roll-up</b><p>' + '${money(demo.stream.realized)}' + ' realized-example value ÷ ' + '${money(demo.stream.plan)}' + ' planned-example value = ' + '${percent(streamAttainment)}' + '. The project is a subset, not an extra amount added again.</p>',
        "raw-driver": '<b>Operational driver · annualized capacity example</b><p>${demo.driver.hoursSavedPerMonth.toLocaleString("en-US")} hours/month × ${money(demo.driver.costPerHour, 2)} per hour = ${money(monthlyCapacityValue)} per month. × 12 = ${money(monthlyCapacityValue * 12)} annual capacity value, not validated cash savings.</p>',
      };
      const showAuditEvidence = (key) => {
        if (!auditPanel) return;
        auditPanel.innerHTML = auditExamples[key] || '<b>Portfolio · reconciled illustrative inputs</b><p>${money(grossBenefit)} gross benefit − ${money(actualCost)} actual costs = ${money(netValue)} net value. (${money(grossBenefit)} − ${money(actualCost)}) ÷ ${money(demo.baselineInvestment)} baseline investment = ${percent(portfolioRoi)}. Not Finance-validated.</p>';
        const auditTitle = document.getElementById("audit-target-title");
        const titles = {
          "overall-roi": "Portfolio example ROI · ${percent(portfolioRoi)}",
          "net-value": "Portfolio example net value · ${money(netValue)}",
          "baseline-variance": "Portfolio example spend variance · ${percent(spendVariance)}",
        };
        if (auditTitle && titles[key]) auditTitle.innerText = titles[key];
      };
      const originalAuditDrawer = window.openAuditDrawer;
      window.openAuditDrawer = (key) => {
        originalAuditDrawer(key);
        showAuditEvidence(key);
      };
      setTimeout(() => showAuditEvidence("overall-roi"), 0);
    })();
  </script>`;
  return replaceExactlyOnce(document, "</body>", `${integrationScript}\n</body>`, "safe local integration");
}

export function SuppliedValueRealizationWorkspace({ opportunities, cases, projects, onAction }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const action = useRef(onAction);
  action.current = onAction;
  const srcDoc = useMemo(() => makeSuppliedDocument(opportunities, cases, projects), [opportunities, cases, projects]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const data = event.data;
      if (!data || data.channel !== "allianz-supplied-workspace" || !isWorkspaceAction(data)) return;
      action.current(data);
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return <div className="aj-supplied-workspace">
    <iframe
      ref={frame}
      title="Supplied Enterprise Value Realization Workspace"
      className="aj-supplied-workspace-frame"
      sandbox="allow-scripts allow-forms allow-modals"
      srcDoc={srcDoc}
    />
  </div>;
}
