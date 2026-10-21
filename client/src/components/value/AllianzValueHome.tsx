import { Link } from "wouter";
import { ArrowRight, Bell, BriefcaseBusiness, Plus } from "lucide-react";
import { ValueStreamsColumn } from "@/components/ValueStreamsColumn";
import { ValueCommandCenter } from "./ValueCommandCenter";
import { VroObjectivesPanel } from "./VroObjectivesPanel";
import "./allianz-value-workspace.css";

/** Production composition: preserve the tenant-backed widgets and their actions. */
export function AllianzValueHome() {
  return <section className="allianz-value-workspace" data-testid="allianz-value-home">
    <header className="av-heading">
      <div><p className="av-eyebrow">Allianz Group · Value office</p><h1>Value streams</h1><p>See each value proposition alongside the Business Cases and projects delivering it.</p></div>
      <div className="av-actions">
        <Link href="/dashboard?tab=business-cases&view=value-pipeline" className="av-button"><BriefcaseBusiness size={16} />Create Business Case</Link>
        <Link href="/dashboard?tab=opportunities" className="av-button av-button-primary"><Plus size={16} />Create opportunity</Link>
      </div>
    </header>
    <nav className="av-journey" aria-label="Investment lifecycle">
      <Link href="/dashboard?tab=opportunities">Opportunities</Link><ArrowRight size={15} />
      <Link href="/dashboard?tab=business-cases">Business Cases</Link><ArrowRight size={15} />
      <Link href="/dashboard?tab=portfolios">Segments &amp; projects</Link><ArrowRight size={15} />
      <Link href="/value-operations">Value monitoring</Link>
      <Link href="/value-operations?tab=inbox" className="av-inbox"><Bell size={15} />Action Inbox</Link>
    </nav>
    <VroObjectivesPanel />
    <ValueStreamsColumn layout="grid" showBusinessCases />
    <ValueCommandCenter compact />
    <details className="av-analysis"><summary>Portfolio value, outcomes &amp; simulations</summary><ValueCommandCenter /></details>
  </section>;
}
