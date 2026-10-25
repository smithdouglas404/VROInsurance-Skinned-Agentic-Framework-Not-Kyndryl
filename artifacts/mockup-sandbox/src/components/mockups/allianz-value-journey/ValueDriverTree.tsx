import { ArrowRight, GitBranch, ShieldCheck } from "lucide-react";
import "./value-driver-tree.css";

type TreeProject = {
  id: string;
  name: string;
  measures: Array<{ id: string; kpi: string; objective: string; current: number; target: number; unit: string }>;
};
type TreeDriver = { label: string; match: RegExp };
type TreeBranch = { id: string; label: string; context: string; drivers: TreeDriver[] };

const branches: TreeBranch[] = [
  {
    id: "claims",
    label: "Claims & underwriting",
    context: "Service quality and underwriting result",
    drivers: [
      { label: "Automation rate", match: /automat|straight.through|ai process/i },
      { label: "Claims processing speed · SLA", match: /claim.*(speed|settle|turnaround)|sla/i },
      { label: "Claims costs", match: /claim.*(cost|expense)|loss ratio/i },
    ],
  },
  {
    id: "capacity",
    label: "People & operating cost",
    context: "Capacity, unit cost and OpEx",
    drivers: [
      { label: "Unit cost / FTE", match: /cost.*fte|fte.*cost|unit cost/i },
      { label: "FTE capacity required", match: /fte|required capacity|headcount/i },
      { label: "OpEx per policy", match: /opex.*policy|operating expense.*policy|cost per policy/i },
    ],
  },
  {
    id: "technology",
    label: "Technology & providers",
    context: "Vendor compliance and technology run cost",
    drivers: [
      { label: "Vendor contract compliance", match: /vendor|supplier|contract.*rate/i },
      { label: "Third-party spend", match: /third.party|external spend|provider fee/i },
      { label: "Technology amortization", match: /amorti[sz]|technology run|cloud cost|ai cost/i },
    ],
  },
];

export function ValueDriverTree({ projects, openKpis, openProject }: {
  projects: TreeProject[];
  openKpis: () => void;
  openProject: (id: string) => void;
}) {
  const measures = projects.flatMap(project =>
    project.measures.map(measure => ({ ...measure, projectId: project.id, projectName: project.name })),
  );
  const linkedCount = branches.flatMap(branch => branch.drivers)
    .filter(driver => measures.some(measure => driver.match.test(`${measure.kpi} ${measure.objective}`))).length;

  return <section className="aj-vdt" aria-labelledby="aj-vdt-heading">
    <header className="aj-vdt-head">
      <div>
        <p className="aj-label">Value model · framework and linked measures</p>
        <h2 id="aj-vdt-heading">Value driver tree</h2>
        <p>Follow operational inputs to Allianz’s financial outcomes. Only linked project KPIs count as evidence.</p>
      </div>
      <button type="button" className="aj-link" onClick={openKpis}>Open KPI register <ArrowRight size={14} /></button>
    </header>

    <div className="aj-vdt-root" aria-label="Group-level outcomes">
      <div className="aj-vdt-root-label"><span>Group outcomes</span><strong>Growth · Margin expansion · Capital efficiency</strong></div>
      <div className="aj-vdt-outcomes">
        <span>Group operating profit</span><span>Combined ratio</span><span>Return on equity · RoE</span>
      </div>
    </div>

    <div className="aj-vdt-equation">
      <span className="aj-vdt-equation-label">Net underwriting result</span>
      <strong>Earned premiums − claims costs − operating expenses</strong>
      <span>Realized value = (Δ FTE efficiency × cost / FTE) + third-party spend reduction − technology amortization</span>
    </div>

    <div className="aj-vdt-branches">
      {branches.map(branch => {
        const linked = branch.drivers.flatMap(driver => {
          const matches = measures.filter(measure => driver.match.test(`${measure.kpi} ${measure.objective}`));
          return matches.map(measure => ({ driver: driver.label, measure }));
        });
        const count = new Set(linked.map(row => row.measure.projectId)).size;
        return <article className="aj-vdt-branch" key={branch.id}>
          <header><GitBranch size={15} /><div><h3>{branch.label}</h3><p>{branch.context}</p></div></header>
          <ul>{branch.drivers.map(driver => {
            const matches = measures.filter(measure => driver.match.test(`${measure.kpi} ${measure.objective}`));
            return <li key={driver.label}>
              <span>{driver.label}</span>
              <span className={matches.length ? "aj-vdt-link-state is-linked" : "aj-vdt-link-state"}>
                {matches.length ? `${matches.length} linked KPI${matches.length === 1 ? "" : "s"}` : "No KPI linked"}
              </span>
            </li>;
          })}</ul>
          {linked.length > 0 && <div className="aj-vdt-projects">
            {linked.map(({ driver, measure }) => <button type="button" key={`${measure.id}:${driver}`} onClick={() => openProject(measure.projectId)}>
              <ShieldCheck size={13} /><span>{measure.projectName}<small>{measure.kpi} · latest {measure.current}{measure.unit} / target {measure.target}{measure.unit}</small></span><ArrowRight size={13} />
            </button>)}
          </div>}
          <footer>{count ? `${count} project${count === 1 ? "" : "s"} contribute linked KPI evidence` : "Framework driver · no linked project KPI yet"}</footer>
        </article>;
      })}
    </div>
    <div className="aj-vdt-integrity">
      <ShieldCheck size={15} />
      <span><strong>{linkedCount} of 9 drivers linked.</strong> Unmapped financial, tax, capitalization or provider costs are not estimated or rolled into value.</span>
      <button type="button" className="aj-link" onClick={openKpis}>Map a project KPI <ArrowRight size={12} /></button>
    </div>
  </section>;
}
