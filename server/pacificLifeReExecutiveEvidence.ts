import type { ExecutiveEvidenceSource, ExecutiveInsight } from "./executiveInsights";
import type { ReStrategyBrief, ReStrategySource } from "@shared/reStrategyBrief";

export function toExecutiveEvidenceSource(source: ReStrategySource): ExecutiveEvidenceSource {
  const annual = /^(FY)?\d{4}$/i.test(source.period);
  const period = annual ? `FY${source.period.replace(/^FY/i, "")}` : source.period;
  return {
    label: `${source.title} · ${period}`,
    title: source.title,
    url: source.url,
    period: source.period,
    freshness: annual ? `Historical disclosure · reviewed ${period}` : `Dated company announcement · ${period}`,
    provenance: annual ? "reviewed annual report" : "company announcement",
  };
}

export function buildReExecutiveCards(brief: ReStrategyBrief | null | undefined, projectIds: Set<string>) {
  const keyRisks: ExecutiveInsight["keyRisks"] = [];
  const opportunities: ExecutiveInsight["opportunities"] = [];
  const recommendations: ExecutiveInsight["recommendations"] = [];
  if (!brief) return { keyRisks, opportunities, recommendations };
  const japan = brief.priorities.find(p => p.id === "japan-partnerships");
  if (japan) {
    const linkedProjectId = projectIds.has(japan.linkedProjectId) ? japan.linkedProjectId : undefined;
    keyRisks.push({
      evidenceId: "reviewed-re-japan-capital-capacity",
      classification: "proposed risk",
      title: "Proposed risk: Pacific Life Re growth and capital capacity",
      impact: japan.reportedFact,
      mitigation: "Review capital allocation, asset-liability management, counterparty concentration and execution capacity before further expansion. This is a proposed assessment, not evidence of a current capital shortfall or incident.",
      severity: "medium",
      linkedEntity: "Pacific Life Re",
      linkedProjectId,
      sources: japan.sources.map(toExecutiveEvidenceSource),
    });
    recommendations.push({
      evidenceId: "reviewed-re-growth-review",
      action: "Review Pacific Life Re partnership growth and underwriting scale-up.",
      rationale: `${japan.proposedAction} Review underwriting quality and human oversight before expanding AI pilots. This is a proposed leadership review, not an announced company commitment.`,
      priority: "high",
      ...(linkedProjectId ? { actionRef: `OPEN_PROJECT:${linkedProjectId}` } : {}),
      sources: japan.sources.map(toExecutiveEvidenceSource),
    });
  }
  for (const priority of brief.priorities.filter(p =>
    p.id === "underwriting-differentiation" || p.id === "protection-longevity-growth")) {
    opportunities.push({
      evidenceId: `reviewed-re-${priority.id}`,
      classification: "proposed opportunity",
      title: priority.id === "underwriting-differentiation"
        ? "Proposed opportunity: Pacific Life Re underwriting differentiation"
        : "Proposed opportunity: Pacific Life Re protection and longevity growth",
      potentialValue: priority.reportedFact,
      action: `${priority.proposedAction} This is a proposed assessment, not a forecast or announced commitment.`,
      linkedEntity: "Pacific Life Re",
      linkedProjectId: projectIds.has(priority.linkedProjectId) ? priority.linkedProjectId : undefined,
      sources: priority.sources.map(toExecutiveEvidenceSource),
    });
  }
  return { keyRisks, opportunities, recommendations };
}