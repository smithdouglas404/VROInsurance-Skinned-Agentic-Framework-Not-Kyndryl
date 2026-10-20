import { ArrowRight, ChartNoAxesColumnIncreasing, CircleDollarSign, Goal, MoveRight } from "lucide-react";
import "./_portfolio-value-overview.css";

export type PortfolioValueMeasure = { id: string; name: string; baseline: number; current: number; target: number };
export type PortfolioValueProject = {
  id: string; name: string; delivery: string; predictability: number | null;
  businessCaseId: string | null;
  businessCaseRisk: string | null; approvedInvestment: number | null;
  annualBenefitPlan: number | null; caseRoi: number | null; measures: PortfolioValueMeasure[];
};
const money = (value: number) => new Intl.NumberFormat("en", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(value);
const roiStyle = (status: string) => status === "Critical" || status === "At Risk" ? "risk" : status === "On Track" || status === "Measure & extend" ? "good" : "plan";
const riskLevels = ["Low", "Medium", "High", "Critical"];
const sameRisk = (risk: string | null) => riskLevels.find(level => level.toLowerCase() === (risk ?? "").toLowerCase());
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function RiskDeliveryMap({ projects, openProject }: { projects: PortfolioValueProject[]; openProject: (id: string) => void }) {
  const items = projects.filter(p => p.predictability !== null && sameRisk(p.businessCaseRisk));
  const width = 740, height = 330, left = 124, right = 698, top = 33, bottom = 254;
  const x = (value: number) => left + clamp(value, 0, 100) / 100 * (right - left);
  const y = (risk: string) => bottom - riskLevels.indexOf(sameRisk(risk) ?? "Medium") / (riskLevels.length - 1) * (bottom - top);
  const maxInvestment = Math.max(1, ...items.map(p => p.approvedInvestment ?? 0));
  const missingRisk = projects.filter(p => !sameRisk(p.businessCaseRisk)).length;
  const riskGroupCounts = riskLevels.map(level => items.filter(p => sameRisk(p.businessCaseRisk) === level).length);
  const riskGroupSeen = new Map<string, number>();
  const markY = (risk: string) => {
    const count = riskGroupCounts[riskLevels.indexOf(sameRisk(risk) ?? "Medium")] ?? 1;
    const index = riskGroupSeen.get(risk) ?? 0;
    riskGroupSeen.set(risk, index + 1);
    return y(risk) + (index - (count - 1) / 2) * Math.min(6, 26 / Math.max(1, count - 1));
  };
  return <section className="pvo-chart-card" aria-labelledby="pvo-chart-title">
    <header className="pvo-chart-heading">
      <div><span className="pvo-eyebrow">Portfolio delivery outlook</span><h3 id="pvo-chart-title">Risk &amp; delivery predictability</h3><p>Explore actual project records against their linked Business Case.</p></div>
      <span className="pvo-plot-count">{items.length} mapped projects</span>
    </header>
    {items.length ? <div className="pvo-chart-scroll">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Project plot. Horizontal axis is delivery predictability, vertical categories are risk from linked Business Cases. Select a project mark to inspect the project.">
        {[0, 25, 50, 75, 100].map(tick => <g key={`x-${tick}`}>
          <line x1={x(tick)} y1={top} x2={x(tick)} y2={bottom} className="pvo-grid" />
          <text x={x(tick)} y={bottom + 22} textAnchor="middle" className="pvo-axis-tick">{tick}%</text>
        </g>)}
        {riskLevels.map(level => <g key={level}>
          <line x1={left} y1={y(level)} x2={right} y2={y(level)} className="pvo-grid" />
          <text x={left - 13} y={y(level) + 4} textAnchor="end" className="pvo-risk-tick">{level}</text>
        </g>)}
        <line x1={left} y1={top} x2={left} y2={bottom} className="pvo-axis" />
        <line x1={left} y1={bottom} x2={right} y2={bottom} className="pvo-axis" />
        <text x={(left + right) / 2} y={height - 8} textAnchor="middle" className="pvo-axis-label">Delivery predictability · higher to the right</text>
        <text transform={`translate(19 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle" className="pvo-axis-label">Business Case risk</text>
        {items.map((item, i) => {
          const px = x(item.predictability!);
          const py = markY(item.businessCaseRisk!);
          const radius = 8 + ((item.approvedInvestment ?? 0) / maxInvestment) * 7;
          const status = roiStyle(item.delivery);
          return <g key={item.id} className={`pvo-point pvo-point-${status}`} role="button" tabIndex={0}
            aria-label={`Open ${item.name}; risk ${item.businessCaseRisk}; delivery predictability ${item.predictability} percent; approved investment ${item.approvedInvestment === null ? "not supplied" : money(item.approvedInvestment)}`}
            onClick={() => openProject(item.id)}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openProject(item.id); } }}>
            <title>{item.name} · {item.businessCaseRisk} risk · {item.predictability}% predictability · {item.approvedInvestment === null ? "Investment not supplied" : money(item.approvedInvestment)}</title>
            <circle cx={px} cy={py} r={radius + 4} className="pvo-hit-area" />
            <circle cx={px} cy={py} r={radius} className="pvo-mark" />
            <text x={px} y={py + 4} textAnchor="middle" className="pvo-mark-number">{i + 1}</text>
          </g>;
        })}
      </svg>
    </div> : <div className="pvo-chart-empty">Linked projects with both risk and delivery measures will appear here.</div>}
    <footer className="pvo-chart-legend">
      <span><i className="pvo-legend-dot pvo-legend-good" />On Track</span>
      <span><i className="pvo-legend-dot pvo-legend-risk" />At Risk / Critical</span>
      <span><i className="pvo-legend-dot pvo-legend-plan" />Other delivery stage</span>
      <span><b className="pvo-legend-number">1–{items.length}</b>Marker number matches project link below</span>
      <span><CircleDollarSign size={15} />Larger mark = higher approved investment</span>
      {missingRisk > 0 && <span className="pvo-coverage-note">{missingRisk} project{missingRisk === 1 ? "" : "s"} without linked case risk not plotted</span>}
    </footer>
    <div className="pvo-project-key" aria-label="Project links for chart markers">
      {items.map((item, index) => <button type="button" key={item.id} onClick={() => openProject(item.id)}>
        <b className={`pvo-key-mark pvo-key-${roiStyle(item.delivery)}`}>{index + 1}</b>
        <span><strong>{item.name}</strong><small>{sameRisk(item.businessCaseRisk)} risk · {item.predictability}% predictability</small></span>
        <ArrowRight size={14} />
      </button>)}
    </div>
  </section>;
}

export function PortfolioValueOverview({ projects, openProject, openBusinessCase, openKpis }: {
  projects: PortfolioValueProject[]; openProject: (id: string) => void;
  openBusinessCase: (id: string) => void; openKpis: () => void;
}) {
  const modeled = projects.filter(p => p.annualBenefitPlan !== null);
  const annual = modeled.reduce((sum, p) => sum + (p.annualBenefitPlan ?? 0), 0);
  const roiCases = projects.filter(p => p.caseRoi !== null);
  const roiInvestment = roiCases.reduce((sum, p) => sum + (p.approvedInvestment ?? 0), 0);
  const weightedRoi = roiInvestment ? roiCases.reduce((sum, p) => sum + (p.caseRoi ?? 0) * (p.approvedInvestment ?? 0), 0) / roiInvestment : null;
  const outcomeMeasures = projects.flatMap(p => p.measures.filter(m => m.target !== m.baseline && m.target !== null)
    .map(m => ({ ...m, projectId: p.id })));
  const targetProgress = outcomeMeasures.length
    ? outcomeMeasures.reduce((sum, m) => sum + ((m.current - m.baseline) / (m.target - m.baseline)) * 100, 0) / outcomeMeasures.length
    : null;
  const outcomeProjectCount = new Set(outcomeMeasures.map(m => m.projectId)).size;
  const firstBenefitProject = modeled.find(p => p.annualBenefitPlan !== null);
  const firstRoiProject = roiCases.find(p => p.caseRoi !== null);
  return <section className="pvo-section" aria-labelledby="pvo-heading">
    <div className="pvo-section-heading">
      <div><span className="pvo-eyebrow">Value realization · linked-project view</span><h2 id="pvo-heading">Outcome progress &amp; return outlook</h2><p>Portfolio measures and delivery risk, derived from Business Cases, project KPIs and current project records.</p></div>
      <button type="button" className="pvo-text-link" onClick={openKpis}><Goal size={15} />View KPI register <ArrowRight size={14} /></button>
    </div>
    <div className="pvo-metric-grid">
      <button type="button" className="pvo-metric pvo-metric-benefit" disabled={!firstBenefitProject?.businessCaseId} onClick={() => firstBenefitProject?.businessCaseId && openBusinessCase(firstBenefitProject.businessCaseId)}>
        <span className="pvo-metric-label"><CircleDollarSign size={16} />Annual benefit plan</span>
        <strong>{modeled.length ? money(annual) : "—"}</strong>
        <small>{modeled.length ? `${modeled.length} funded, linked case${modeled.length === 1 ? "" : "s"}` : "No linked benefit plans"}</small>
      </button>
      <button type="button" className="pvo-metric pvo-metric-return" disabled={!firstRoiProject?.businessCaseId} onClick={() => firstRoiProject?.businessCaseId && openBusinessCase(firstRoiProject.businessCaseId)}>
        <span className="pvo-metric-label"><MoveRight size={16} />Weighted case ROI</span>
        <strong>{weightedRoi === null ? "—" : `${weightedRoi.toFixed(1)}%`}</strong>
        <small>{roiCases.length ? `Investment-weighted · ${roiCases.length} approved case${roiCases.length === 1 ? "" : "s"}` : "No linked ROI plans"}</small>
      </button>
      <button type="button" className="pvo-metric pvo-metric-outcome" onClick={openKpis}>
        <span className="pvo-metric-label"><ChartNoAxesColumnIncreasing size={16} />Outcome target progress</span>
        <strong>{targetProgress === null ? "—" : `${targetProgress.toFixed(1)}%`}</strong>
        <small>{outcomeMeasures.length ? `${outcomeMeasures.length} project outcome measure${outcomeMeasures.length === 1 ? "" : "s"} · ${outcomeProjectCount} project${outcomeProjectCount === 1 ? "" : "s"}` : "Project KPIs to establish the baseline"}</small>
      </button>
    </div>
     <details className="pvo-risk-disclosure">
       <summary><span>Project risk &amp; delivery analysis</span><small>Open the linked predictability map and project list</small></summary>
       <RiskDeliveryMap projects={projects} openProject={openProject} />
     </details>
  </section>;
}
