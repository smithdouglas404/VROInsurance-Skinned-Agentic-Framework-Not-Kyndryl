import { useEffect, useMemo, useRef } from "react";
import suppliedWorkspaceHtml from "../../../../../../attached_assets/value_realization_workspace_1792937556883.html?raw";
import "./SuppliedValueRealizationWorkspace.css";

export type WorkspaceRecord = {
  id: string;
  name: string;
  segment: string;
  status: string;
  summary: string;
  valueStream?: string;
  budget?: number;
  measureCount?: number;
  measures?: { name: string; baseline: number; current: number; target: number; unit: string }[];
  investment?: number;
  businessCaseId?: string;
  businessCaseName?: string;
  projectId?: string;
  projectName?: string;
  opportunityId?: string;
  opportunityName?: string;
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

function replaceBetween(source: string, opening: string, closing: string, replacement: string, label: string) {
  const start = source.indexOf(opening);
  const end = start < 0 ? -1 : source.indexOf(closing, start + opening.length);
  if (start < 0 || end < 0 || source.indexOf(opening, start + opening.length) >= 0) {
    throw new Error(`Supplied design source mismatch: expected one ${label}.`);
  }
  return `${source.slice(0, start)}${replacement}${source.slice(end)}`;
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

const STREAM_PROPOSITIONS: Record<string, string> = {
  "Climate & Resilience Risk Platform": "Reduce climate-related exposure and improve customer resilience through prevention, risk insight and connected servicing.",
  "Property-Casualty Claims-to-Settlement": "Move eligible claims from first notice to settlement with less avoidable effort while preserving handling quality and decision controls.",
  "Policy servicing": "Resolve policy servicing needs with less customer and handler effort, converting measurable operating improvements into accountable value.",
  "Digital distribution": "Improve broker and partner journeys so distribution capacity translates into better onboarding and customer access.",
  "Resilient underwriting": "Improve risk selection and resilience while maintaining accountable underwriting decisions.",
  "Technology foundations": "Provide reliable, reusable technology capacity that enables business outcomes across the investment portfolio.",
};

function formatPortfolioMoney(value: number) {
  return new Intl.NumberFormat("en", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(value);
}

function connectedStreamWorkspace(opportunities: WorkspaceRecord[], cases: WorkspaceRecord[], projects: WorkspaceRecord[]) {
  const names = new Set([...opportunities, ...cases, ...projects].map(record => record.valueStream?.trim() || "Unassigned value stream"));
  const streams = [...names].sort((left, right) => left.localeCompare(right));
  const cards = streams.map((name, index) => {
    const streamProjects = projects.filter(record => (record.valueStream?.trim() || "Unassigned value stream") === name);
    const streamCases = cases.filter(record => (record.valueStream?.trim() || "Unassigned value stream") === name);
    const streamOpportunities = opportunities.filter(record => (record.valueStream?.trim() || "Unassigned value stream") === name);
    const budgetRows = streamProjects.filter(record => typeof record.budget === "number" && Number.isFinite(record.budget));
    const budgetTotal = budgetRows.reduce((sum, record) => sum + record.budget!, 0);
    const linkedMeasures = streamProjects.reduce((sum, record) => sum + (record.measureCount ?? 0), 0);
    const segments = [...new Set([...streamProjects, ...streamCases, ...streamOpportunities].map(record => record.segment).filter(Boolean))];
    const statuses = [...new Set(streamProjects.map(record => record.status).filter(Boolean))];
    const rows = streamProjects.map(record => `<article class="connected-stream-project">
      <div><b>${html(record.name)}</b><small>${html(record.segment)} · ${html(record.status)} · ${record.measureCount ?? 0} project KPI${record.measureCount === 1 ? "" : "s"}</small></div>
      <div class="connected-record-actions">
        <button type="button" data-connected-record-kind="project" data-connected-record-id="${html(record.id)}">Open project</button>
        ${record.businessCaseId ? `<button type="button" data-connected-record-kind="business-case" data-connected-record-id="${html(record.businessCaseId)}">Business Case${record.businessCaseName ? ` · ${html(record.businessCaseName)}` : ""}</button>` : `<span>No linked Business Case</span>`}
        ${record.opportunityId ? `<button type="button" data-connected-record-kind="opportunity" data-connected-record-id="${html(record.opportunityId)}">Originating opportunity</button>` : ""}
      </div>
      ${record.measures?.length ? `<div class="connected-project-kpis">${record.measures.map(measure => `<div><strong>${html(measure.name)}</strong><span>Baseline ${html(String(measure.baseline))}${html(measure.unit)} → Current ${html(String(measure.current))}${html(measure.unit)} → Target ${html(String(measure.target))}${html(measure.unit)}</span><small>Project measure · source and measurement date not supplied in this snapshot</small></div>`).join("")}</div>` : ""}
    </article>`).join("");
    const caseRows = streamCases.map(record => `<article class="connected-stream-secondary">
      <div><b>${html(record.name)}</b><small>${html(record.segment)} · ${html(record.status)} · ${record.investment === undefined ? "investment not stated" : `${formatPortfolioMoney(record.investment)} requested`}</small></div>
      <div class="connected-record-actions"><button type="button" data-connected-record-kind="business-case" data-connected-record-id="${html(record.id)}">Open Business Case</button>
      ${record.opportunityId ? `<button type="button" data-connected-record-kind="opportunity" data-connected-record-id="${html(record.opportunityId)}">Originating opportunity</button>` : ""}
      ${record.projectId ? `<button type="button" data-connected-record-kind="project" data-connected-record-id="${html(record.projectId)}">Open project · ${html(record.projectName ?? "")}</button>` : ""}</div>
    </article>`).join("");
    const opportunityRows = streamOpportunities.map(record => `<article class="connected-stream-secondary">
      <div><b>${html(record.name)}</b><small>${html(record.segment)} · ${html(record.status)}</small></div>
      <div class="connected-record-actions"><button type="button" data-connected-record-kind="opportunity" data-connected-record-id="${html(record.id)}">Open opportunity</button>
      ${record.businessCaseId ? `<button type="button" data-connected-record-kind="business-case" data-connected-record-id="${html(record.businessCaseId)}">Business Case created from this opportunity</button>` : ""}</div>
    </article>`).join("");
    return `<details class="connected-value-stream-card" data-connected-segments="${html(segments.join("|"))}" ${index === 0 ? "open" : ""}>
      <summary>
        <span class="connected-stream-heading"><i aria-hidden="true"></i><span><b>${html(name)}</b><small>${segments.length ? `Business segments: ${html(segments.join(" · "))}` : "Business segment not supplied"}</small></span></span>
        <span class="connected-stream-metrics">
          <span><b>${streamProjects.length}</b><small>projects</small></span>
          <span><b>${budgetRows.length ? formatPortfolioMoney(budgetTotal) : "—"}</b><small>${budgetRows.length}/${streamProjects.length} budgets recorded</small></span>
          <span><b>${linkedMeasures}</b><small>project KPIs</small></span>
        </span>
        <span class="connected-stream-chevron" aria-hidden="true">⌄</span>
      </summary>
      <div class="connected-stream-body">
        <p>${html(STREAM_PROPOSITIONS[name] ?? (name === "Unassigned value stream" ? "Projects and cases without a confirmed value-stream mapping. Assign a stream before rolling their value into a stream proposition." : "Approved value proposition not yet recorded for this stream."))}</p>
        <div class="connected-stream-flags"><span>${streamCases.length} Business Cases</span><span>${streamOpportunities.length} originating opportunities</span><span>${statuses.length ? statuses.map(html).join(" · ") : "No project status recorded"}</span></div>
        ${rows ? `<div class="connected-stream-list">${rows}</div>` : `<p class="connected-stream-empty">No projects are assigned to this stream yet. Cases and opportunities remain visible above and are not counted as projects.</p>`}
        ${caseRows ? `<details class="connected-related-records"><summary>Business Cases in this stream · ${streamCases.length}</summary>${caseRows}</details>` : ""}
        ${opportunityRows ? `<details class="connected-related-records"><summary>Opportunities in this stream · ${streamOpportunities.length}</summary>${opportunityRows}</details>` : ""}
      </div>
    </details>`;
  }).join("");

  return `<section id="connected-value-stream-workspace" aria-labelledby="connected-value-stream-heading">
    <header><div><p>VALUE STREAMS · PROJECTS · KPI LINKS</p><h2 id="connected-value-stream-heading">Allianz value stream portfolio</h2>
    <span>Each value stream keeps its proposition and linked opportunity → Business Case → project records together.</span></div>
    <nav aria-label="Portfolio detail shortcuts"><button type="button" onclick="openConnectedView('pmo')">PMO Agent</button><button type="button" onclick="openConnectedView('kpis')">KPI register</button><button type="button" onclick="openConnectedView('action-inbox')">Action Inbox</button></nav></header>
    <p class="connected-stream-disclosure">Portfolio counts and project budgets below are derived from this local sample record set. A project budget is not realized benefit; no Finance-validated cash or external live source is represented.</p>
    <div class="connected-value-stream-grid">${cards || `<div class="connected-stream-empty">No opportunity, Business Case or project records are available.</div>`}</div>
  </section>`;
}

function connectedExplorer(opportunities: WorkspaceRecord[], cases: WorkspaceRecord[], projects: WorkspaceRecord[]) {
  const names = [...new Set([...opportunities, ...cases, ...projects].map(record => record.valueStream?.trim() || "Unassigned value stream"))].sort((a, b) => a.localeCompare(b));
  const nodes = names.map((name, index) => {
    const id = `local-stream-${index}`;
    const streamProjects = projects.filter(record => (record.valueStream?.trim() || "Unassigned value stream") === name);
    const budgetRows = streamProjects.filter(record => typeof record.budget === "number" && Number.isFinite(record.budget));
    const budget = budgetRows.reduce((sum, record) => sum + record.budget!, 0);
    const projectsHtml = streamProjects.map(record => `<button type="button" data-connected-record-kind="project" data-connected-record-id="${html(record.id)}"><span>${html(record.name)}</span><small>${html(record.status)} · ${record.measureCount ?? 0} KPIs</small></button>`).join("");
    const segments = [...new Set([...streamProjects, ...cases, ...opportunities].filter(record => (record.valueStream?.trim() || "Unassigned value stream") === name).map(record => record.segment).filter(Boolean))];
    return `<div class="connected-explorer-stream" data-connected-segments="${html(segments.join("|"))}">
      <button type="button" class="connected-explorer-toggle" onclick="toggleTreeNode('${id}')"><span>${html(name)}</span><small>${streamProjects.length} projects · ${budgetRows.length ? formatPortfolioMoney(budget) : "budget not stated"}</small><b id="arrow-${id}">⌄</b></button>
      <div id="children-${id}" class="${index === 0 ? "" : "hidden"} connected-explorer-projects">
        ${projectsHtml || `<span>No projects yet · ${cases.filter(record => (record.valueStream?.trim() || "Unassigned value stream") === name).length} Business Cases · ${opportunities.filter(record => (record.valueStream?.trim() || "Unassigned value stream") === name).length} opportunities</span>`}
      </div>
    </div>`;
  }).join("");
  return `<div class="connected-explorer-tree" aria-label="Value streams from current local records">${nodes || `<p>No linked value streams yet.</p>`}</div>`;
}

function connectedStageSummary(opportunities: WorkspaceRecord[], cases: WorkspaceRecord[], projects: WorkspaceRecord[]) {
  const groups = [
    { title: "Project Opportunities", view: "opportunities", records: opportunities },
    { title: "Business Cases", view: "business-cases", records: cases },
    { title: "Projects", view: "projects", records: projects },
  ];
  return `<section id="connected-lifecycle-summary" aria-label="Portfolio status counts">
    <header><span>Current record status</span><small>Counts across all business segments</small></header>
    ${groups.map(group => {
      const counts = new Map<string, number>();
      group.records.forEach(record => counts.set(record.status, (counts.get(record.status) ?? 0) + 1));
      const statusTags = [...counts].map(([status, count]) => `<span>${html(status)} <b>${count}</b></span>`).join("");
      return `<div class="connected-stage-row"><button type="button" onclick="openConnectedView('${group.view}')"><b>${group.records.length}</b><span>${group.title}</span></button>
        <div>${statusTags || `<small>No local records</small>`}</div></div>`;
    }).join("")}
  </section>`;
}

function connectedSnapshotSummary(opportunities: WorkspaceRecord[], cases: WorkspaceRecord[], projects: WorkspaceRecord[]) {
  const rows = [
    { label: "Project Opportunities", count: opportunities.length, view: "opportunities" },
    { label: "Business Cases", count: cases.length, view: "business-cases" },
    { label: "Projects with linked Business Cases", count: projects.filter(record => Boolean(record.businessCaseId)).length, view: "projects" },
    { label: "All projects", count: projects.length, view: "projects" },
  ];
  return `<div id="connected-portfolio-snapshot" aria-label="Current portfolio record counts">
    <p>ALLIANZ WORKSPACE</p><div>${rows.map(row => `<button type="button" onclick="openConnectedView('${row.view}')"><span>${row.label}</span><b>${row.count}</b></button>`).join("")}</div>
    <nav aria-label="Portfolio workspace navigation">
      <button type="button" onclick="openConnectedView('pmo')">PMO Agent</button><button type="button" onclick="openConnectedView('kpis')">KPIs</button>
      <button type="button" onclick="openConnectedView('skills')">Skills</button><button type="button" onclick="openConnectedView('action-inbox')">Action Inbox</button>
    </nav>
  </div>`;
}

function makeSuppliedDocument(opportunities: WorkspaceRecord[], cases: WorkspaceRecord[], projects: WorkspaceRecord[]) {
  let document = suppliedWorkspaceHtml;
  const segments = [...new Set([...opportunities, ...cases, ...projects].map(record => record.segment).filter(Boolean))].sort((left, right) => left.localeCompare(right));
  const segmentOptions = `<div class="flex items-center space-x-1.5 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800">
        <i data-lucide="filter" class="w-3.5 h-3.5 text-slate-400"></i>
        <span class="text-slate-400">Business segment:</span>
        <select id="segment-select" onchange="filterData()" class="bg-transparent text-slate-200 font-semibold focus:outline-none cursor-pointer">
          <option value="all">All Allianz segments</option>
          ${segments.map(segment => `<option value="${html(segment)}">${html(segment)}</option>`).join("")}
        </select>
      </div>`;
  document = replaceBetween(document, "      <!-- Segment Filter -->", "      <!-- Time Horizon -->", segmentOptions, "segment selector");
  document = replaceExactlyOnce(document, "ValuMatrix <span class=\"text-xs font-normal text-cyan-400 border border-cyan-500/30 px-1.5 py-0.5 rounded ml-1 bg-cyan-950/50\">VRO OS</span>", "Allianz <span class=\"text-xs font-normal text-cyan-400 border border-cyan-500/30 px-1.5 py-0.5 rounded ml-1 bg-cyan-950/50\">VRO</span>", "workspace brand");
  document = replaceExactlyOnce(document, "Enterprise Realization Engine", "Value Realization Office", "workspace subtitle");
  document = replaceExactlyOnce(document, "Target vs Realized Capability Profile", "Illustrative Value Alignment Profile", "illustrative radar title");
  document = replaceExactlyOnce(document, "6-Dimensional Value Alignment Radar", "Synthetic target and realization assumptions", "illustrative radar subtitle");
  document = replaceExactlyOnce(document, "Value Realization Curve (Quarterly)", "Illustrative Value Trend (Quarterly)", "illustrative trend title");
  document = replaceExactlyOnce(document, "Initial Business Case Trajectory vs Actual Realized Dollars", "Synthetic planning curve · not observed delivery data", "illustrative trend subtitle");
  document = replaceExactlyOnce(document, "Traceability Lineage & Value Roll-Up Engine", "Illustrative value calculation · separate from portfolio records", "example lineage heading");
  document = replaceExactlyOnce(document, "Interactive calculation roll-up from raw operational drivers to macro financial value streams", "A calculation example to show the audit path; actual local projects and stream assignments are shown below.", "example lineage explanation");
  document = replaceExactlyOnce(document, "14 Active VRO Skills validating baseline integrity & risk metrics.", "Skill coverage and record reviews are available through the linked Skills Library and Action Inbox.", "unverified skill count");
  document = replaceExactlyOnce(document, "3 Active</span>", `${new Set([...opportunities, ...cases, ...projects].map(record => record.valueStream?.trim() || "Unassigned value stream")).size} in records</span>`, "stream count");
  document = replaceBetween(
    document,
    "        <!-- Hierarchical Tree View -->",
    "        <!-- Stage Filter Checklist -->",
    connectedExplorer(opportunities, cases, projects),
    "value stream explorer",
  );
  document = replaceBetween(
    document,
    "        <!-- Stage Filter Checklist -->",
    "      <!-- Bottom VRO Governance & Skills Quick Panel -->",
    connectedStageSummary(opportunities, cases, projects),
    "portfolio status panel",
  );
  document = replaceBetween(document, "      <!-- Bottom VRO Governance & Skills Quick Panel -->", "    </aside>", connectedSnapshotSummary(opportunities, cases, projects), "portfolio snapshot panel");
  document = replaceExactlyOnce(
    document,
    "      </div>\n\n\n      <!-- VIEW 2: LIFECYCLE FLOW CANVAS (SWIMLANES) -->",
    `      </div>\n\n      ${connectedStreamWorkspace(opportunities, cases, projects)}\n\n      <!-- VIEW 2: LIFECYCLE FLOW CANVAS (SWIMLANES) -->`,
    "value stream detail placement",
  );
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
    #connected-value-stream-workspace{display:grid;gap:10px;margin-top:2px;padding:12px;border:1px solid rgba(34,211,238,.2);border-radius:10px;background:rgba(15,23,42,.82)}
    #connected-value-stream-workspace>header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
    #connected-value-stream-workspace>header>div{min-width:0}
    #connected-value-stream-workspace>header>div>p{margin:0 0 4px;color:#67e8f9;font-size:9px;font-weight:700;letter-spacing:.09em}
    #connected-value-stream-workspace h2{margin:0;color:#f8fafc;font-size:16px;font-weight:700;letter-spacing:-.02em}
    #connected-value-stream-workspace>header>div>span{display:block;margin-top:4px;color:#94a3b8;font-size:10px;line-height:1.45}
    #connected-value-stream-workspace nav{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;max-width:270px}
    #connected-value-stream-workspace button{font:inherit;color:#a5f3fc;background:#0f172a;border:1px solid #334155;border-radius:6px;padding:5px 7px;cursor:pointer}
    #connected-value-stream-workspace button:hover,#connected-portfolio-snapshot button:hover{border-color:#22d3ee;background:#102235}
    .connected-stream-disclosure{margin:0;color:#94a3b8;font-size:9px;line-height:1.45}
    .connected-value-stream-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:8px;align-items:start}
    .connected-value-stream-card{min-width:0;overflow:hidden;border:1px solid #334155;border-radius:8px;background:rgba(2,6,23,.62)}
    .connected-value-stream-card[open]{border-color:rgba(34,211,238,.4)}
    .connected-value-stream-card>summary{display:grid;grid-template-columns:minmax(0,1fr) auto 12px;align-items:center;gap:8px;padding:10px;cursor:pointer;list-style:none}
    .connected-value-stream-card>summary::-webkit-details-marker,.connected-related-records>summary::-webkit-details-marker{display:none}
    .connected-stream-heading{display:flex;min-width:0;align-items:flex-start;gap:7px}
    .connected-stream-heading>i{width:8px;height:8px;margin-top:4px;flex:none;border-radius:50%;background:#34d399}
    .connected-stream-heading>span{display:grid;gap:4px;min-width:0}
    .connected-stream-heading b{color:#e2e8f0;font-size:11px;line-height:1.35}
    .connected-stream-heading small{color:#94a3b8;font-size:9px;line-height:1.35}
    .connected-stream-metrics{display:flex;gap:8px}
    .connected-stream-metrics>span{display:grid;min-width:54px;gap:2px;text-align:right}
    .connected-stream-metrics b{color:#67e8f9;font:600 11px/1.2 ui-monospace,monospace}
    .connected-stream-metrics small{color:#94a3b8;font-size:8px}
    .connected-stream-chevron{color:#94a3b8}
    .connected-value-stream-card[open] .connected-stream-chevron{transform:rotate(180deg)}
    .connected-stream-body{display:grid;gap:8px;padding:0 10px 10px;border-top:1px solid #1e293b}
    .connected-stream-body>p{margin:8px 0 0;color:#cbd5e1;font-size:10px;line-height:1.5}
    .connected-stream-flags{display:flex;flex-wrap:wrap;gap:5px}
    .connected-stream-flags>span{padding:3px 6px;border:1px solid #334155;border-radius:999px;color:#cbd5e1;font-size:8px}
    .connected-stream-list,.connected-stream-secondary{display:grid;gap:6px}
    .connected-stream-project,.connected-stream-secondary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 10px;padding:8px;border:1px solid #263445;border-radius:6px;background:#0b1220}
    .connected-stream-project>div:first-child,.connected-stream-secondary>div:first-child{display:grid;gap:3px;min-width:0}
    .connected-stream-project>div:first-child>b,.connected-stream-secondary>div:first-child>b{color:#e2e8f0;font-size:10px;line-height:1.4}
    .connected-stream-project>div:first-child>small,.connected-stream-secondary>div:first-child>small{color:#94a3b8;font-size:8px;line-height:1.35}
    .connected-record-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;align-content:start;gap:4px;max-width:240px}
    .connected-record-actions>button{font-size:8px!important;padding:4px 6px!important}
    .connected-record-actions>span{color:#94a3b8;font-size:8px}
    .connected-project-kpis{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:5px}
    .connected-project-kpis>div{display:grid;gap:3px;padding:7px;border-left:2px solid #22d3ee;border-radius:4px;background:#111c2d}
    .connected-project-kpis strong{color:#e2e8f0;font-size:9px}
    .connected-project-kpis span{color:#67e8f9;font:9px/1.5 ui-monospace,monospace}
    .connected-project-kpis small{color:#94a3b8;font-size:8px;line-height:1.35}
    .connected-related-records{padding-top:6px;border-top:1px solid #263445}
    .connected-related-records>summary{padding:5px 2px;color:#67e8f9;font-size:9px;font-weight:650;cursor:pointer;list-style:none}
    .connected-related-records[open]{display:grid;gap:6px}
    .connected-stream-empty{margin:0;padding:8px;border:1px dashed #475569;border-radius:6px;color:#94a3b8;font-size:9px}
    .connected-explorer-tree{display:grid;gap:5px}
    .connected-explorer-stream{overflow:hidden;border:1px solid rgba(51,65,85,.8);border-radius:7px;background:rgba(2,6,23,.5)}
    .connected-explorer-toggle{display:grid;width:100%;grid-template-columns:minmax(0,1fr) auto 14px;align-items:center;gap:6px;padding:8px;text-align:left;color:#e2e8f0;background:transparent;border:0;cursor:pointer}
    .connected-explorer-toggle>span{font-size:10px;font-weight:650;line-height:1.35}
    .connected-explorer-toggle>small{color:#67e8f9;font:8px/1.35 ui-monospace,monospace}
    .connected-explorer-toggle>b{color:#94a3b8}
    .connected-explorer-projects{display:grid;gap:2px;padding:5px;border-top:1px solid #1e293b}
    .connected-explorer-projects>button{display:flex;justify-content:space-between;gap:6px;padding:5px;border:0;text-align:left;background:transparent;cursor:pointer}
    .connected-explorer-projects>button>span{min-width:0;overflow:hidden;color:#cbd5e1;font-size:9px;text-overflow:ellipsis;white-space:nowrap}
    .connected-explorer-projects>button>small,.connected-explorer-projects>span{color:#94a3b8;font-size:8px}
    #connected-lifecycle-summary{display:grid;gap:8px;padding:9px 2px 3px;border-top:1px solid #1e293b}
    #connected-lifecycle-summary>header{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
    #connected-lifecycle-summary>header>span{color:#e2e8f0;font-size:10px;font-weight:700}
    #connected-lifecycle-summary>header>small{color:#94a3b8;font-size:8px}
    .connected-stage-row{display:grid;gap:4px}
    .connected-stage-row>button{display:flex;align-items:center;gap:6px;padding:0;border:0;color:#cbd5e1;background:transparent;text-align:left;cursor:pointer}
    .connected-stage-row>button>b{color:#67e8f9;font:600 10px ui-monospace,monospace}
    .connected-stage-row>button>span{font-size:9px}
    .connected-stage-row>div{display:flex;flex-wrap:wrap;gap:4px}
    .connected-stage-row>div>span,.connected-stage-row>div>small{padding:3px 5px;border:1px solid #334155;border-radius:5px;color:#94a3b8;font-size:8px}
    .connected-stage-row>div>span>b{margin-left:4px;color:#e2e8f0;font:600 8px ui-monospace,monospace}
    #connected-portfolio-snapshot{display:grid;gap:7px;padding:11px;background:rgba(2,6,23,.9);border-top:1px solid #1e293b}
    #connected-portfolio-snapshot>p{margin:0;color:#67e8f9;font-size:9px;font-weight:700;letter-spacing:.08em}
    #connected-portfolio-snapshot>div{display:grid;gap:5px}
    #connected-portfolio-snapshot button{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px 8px;text-align:left;color:#cbd5e1;font-size:9px}
    #connected-portfolio-snapshot button b{color:#34d399;font:600 11px ui-monospace,monospace}
    #connected-portfolio-snapshot>span{color:#94a3b8;font-size:8px}
    #connected-portfolio-snapshot nav{display:flex;flex-wrap:wrap;gap:5px}
    #connected-portfolio-snapshot nav button{flex:1 1 auto;justify-content:center;color:#67e8f9;font-size:9px}
    #view-traceability>.glass-panel{flex:none!important;min-height:0!important}
    #view-traceability>.glass-panel .grid.grid-cols-4{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch;flex:none!important;margin:8px 0 0!important}
    .connected-stream-heading b{font-size:12px}
    .connected-stream-heading small{font-size:9px}
    .connected-stream-metrics b{font-size:12px}
    .connected-stream-metrics small{font-size:9px}
    .connected-stream-project>div:first-child>small,.connected-stream-secondary>div:first-child>small{font-size:9px}
    .connected-project-kpis strong{font-size:10px}
    .connected-project-kpis span{font-size:10px}
    .connected-project-kpis small{font-size:9px}
    .connected-stream-flags>span{font-size:9px}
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
      #view-traceability>.glass-panel{flex:none!important;min-height:0!important}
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
      .connected-value-stream-grid{grid-template-columns:minmax(0,1fr)}
      #view-traceability>.glass-panel .grid.grid-cols-4{grid-template-columns:minmax(0,1fr)}
      #connected-value-stream-workspace>header{flex-direction:column}
      #connected-value-stream-workspace nav{justify-content:flex-start;max-width:none}
    }
    @media(max-width:560px){
      body>header>.flex.items-center.space-x-3>div.pl-3{padding-left:0;border-left:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}
      body>header>.flex.items-center.space-x-3>div.pl-3>button{min-width:0}
      body>header>.flex.items-center.space-x-3>div.pl-3{grid-template-columns:minmax(0,1fr)}
      body>header>.flex.items-center.space-x-3>div.pl-3>button{width:100%}
      #allianz-illustrative-disclosure{padding:8px 10px}
      #allianz-illustrative-disclosure button{width:100%}
      .source-detail-row{align-items:flex-start;flex-direction:column}
      .connected-value-stream-card>summary{grid-template-columns:minmax(0,1fr) auto;align-items:start}
      .connected-stream-metrics{grid-column:1/-1;grid-row:2;justify-content:space-between}
      .connected-stream-metrics>span{text-align:left}
      .connected-stream-chevron{grid-column:2;grid-row:1}
      .connected-stream-project,.connected-stream-secondary{grid-template-columns:minmax(0,1fr)}
      .connected-record-actions{justify-content:flex-start;max-width:none}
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
      document.addEventListener("click", (event) => {
        const button = event.target instanceof Element ? event.target.closest("[data-connected-record-kind]") : null;
        if (!button) return;
        const kind = button.getAttribute("data-connected-record-kind");
        const id = button.getAttribute("data-connected-record-id");
        if (kind && id) window.openConnectedRecord(kind, id);
      });
      const filterConnectedPortfolio = () => {
        const selectedSegment = document.getElementById("segment-select")?.value || "all";
        const query = (document.getElementById("stream-search")?.value || "").trim().toLocaleLowerCase();
        document.querySelectorAll(".connected-value-stream-card, .connected-explorer-stream").forEach((node) => {
          const item = node;
          const segments = (item.getAttribute("data-connected-segments") || "").split("|").filter(Boolean);
          const matchesSegment = selectedSegment === "all" || segments.includes(selectedSegment);
          const matchesSearch = !query || item.textContent.toLocaleLowerCase().includes(query);
          item.classList.toggle("hidden", !matchesSegment || !matchesSearch);
        });
      };
      const originalFilterData = window.filterData;
      window.filterData = () => {
        originalFilterData();
        filterConnectedPortfolio();
      };
      document.getElementById("stream-search")?.addEventListener("input", filterConnectedPortfolio);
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
