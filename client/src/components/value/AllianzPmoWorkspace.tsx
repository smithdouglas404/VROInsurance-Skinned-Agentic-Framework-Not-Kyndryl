import { useState } from "react";
import { Link } from "wouter";
import { UnifiedMetricsSection } from "@/components/UnifiedMetricsSection";
import { PMOCoPilotWorkspace } from "@/components/PMOCoPilotWorkspace";
import { InfrastructureOptimizationCard, ProactiveAdjustmentsCard } from "@/components/aiops/AiopsCrossPageCards";
import { PortfolioDoraSummary } from "@/components/value/PortfolioDoraSummary";
import { AllianzProgramProjects } from "@/components/value/AllianzProgramProjects";
import { AsanaDeliveryPanel } from "@/components/value/AsanaDeliveryPanel";
import "./allianz-value-workspace.css";

export function AllianzPmoWorkspace({ onDrillDown }: { onDrillDown: (type: string, id: string) => void }) {
  const [tab, setTab] = useState<"projects" | "delivery" | "planning" | "aiops" | "work">("projects");
  return <section className="allianz-value-workspace" data-testid="allianz-pmo-workspace">
    <header className="av-heading"><div><p className="av-eyebrow">Allianz Group · Delivery office</p><h1>PMO Agent</h1><p>Delivery execution, project statistics and operational dependencies across the portfolio.</p></div></header>
    <div role="tablist" aria-label="PMO views" className="av-pmo-tabs">
      {(["projects", "delivery", "planning", "aiops", "work"] as const).map(id => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{id === "projects" ? "Projects" : id === "delivery" ? "Delivery & DORA" : id === "planning" ? "Project planning" : id === "aiops" ? "AIOps" : "Asana work"}</button>)}
    </div>
    <div role="tabpanel">
      {tab === "projects" && <AllianzProgramProjects />}
      {tab === "delivery" && <div className="space-y-5"><PortfolioDoraSummary /><UnifiedMetricsSection deliveryOnly onDrillDown={onDrillDown} /></div>}
      {tab === "planning" && <PMOCoPilotWorkspace onDrillDown={onDrillDown} />}
      {tab === "aiops" && <div className="space-y-5"><div className="av-journey"><div><h2 className="font-semibold">AIOps &amp; operational dependencies</h2><p>Inspect service health, deployment gates, incidents and the projects affected by them.</p></div><Link className="av-button av-button-primary" href="/aiops-observability">Open AIOps workspace</Link><Link className="av-button" href="/operational-health">Operational health</Link></div><div className="grid gap-5 lg:grid-cols-2"><InfrastructureOptimizationCard /><ProactiveAdjustmentsCard /></div></div>}
      {tab === "work" && <AsanaDeliveryPanel />}
    </div>
  </section>;
}
