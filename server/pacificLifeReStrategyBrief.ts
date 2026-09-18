import type { ReStrategyBrief, ReStrategySource } from "@shared/reStrategyBrief";
import { PACIFIC_LIFE_2025_CANONICAL_METRICS, isPacificLifeReportTarget } from "./pacificLifeReportReconciliation";
import { PACIFIC_LIFE_RE_SOURCE_REGISTRY } from "./pacificLifeReWorkstreams";

function metric(key: string) {
  const value = PACIFIC_LIFE_2025_CANONICAL_METRICS.find(m => m.key === key);
  if (!value) throw new Error(`Missing reviewed Re strategy metric: ${key}`);
  return value;
}

function source(id: string): ReStrategySource {
  const record = PACIFIC_LIFE_RE_SOURCE_REGISTRY.find(s => s.id === id);
  if (!record) throw new Error(`Missing reviewed Re strategy source: ${id}`);
  return {
    title: `${record.title}${record.printedPage ? ` — p. ${record.printedPage}` : ""}`,
    url: record.url,
    period: record.publicationDate,
    availabilityNote: record.availabilityNote,
  };
}

/** Source-backed strategy discussion, not generated revenue forecasts or company commitments. */
export function buildReStrategyBrief(configId: string, companyName: string): ReStrategyBrief | null {
  if (!isPacificLifeReportTarget(configId, companyName)) return null;
  return {
    title: "Pacific Life Re | Business strategy",
    summary: "Focus the strategy discussion on where to grow, which partnerships to deepen, and how underwriting technology can strengthen the client proposition.",
    disclosure: "Reported facts come from the 2025 Annual Report and dated 2026 Pacific Life Re announcements. Actions and discussion questions are proposals, not announced company plans or forecasts. Related workstreams contain modeled delivery assumptions.",
    proofPoints: [
      ["re-life-in-force", "Life insurance in force"],
      ["lives", "Lives reinsured"],
      ["treaties", "Reinsurance treaties"],
      ["countries", "Countries"],
    ].map(([key, name]) => {
      const fact = metric(key);
      return { name, value: fact.rawValue, period: `FY${fact.year}`, source: source("AR2025-P12") };
    }),
    priorities: [
      {
        id: "japan-partnerships",
        title: "Deepen Japan reinsurance partnerships",
        reportedFact: `The 2025 report records a ${metric("largest-reinsurance").rawValue} funded reinsurance deal in Japan. Pacific Life Re subsequently announced a third Anshin Life block deal in June 2026 and completion of its third asset-intensive flow transaction in Japan in August 2026.`,
        proposedAction: "Assess which partner and product opportunities are repeatable, with capital allocation, asset-liability management and counterparty concentration as explicit decision criteria.",
        discussionQuestion: "Where should the next increment of growth capital and partnership capacity go—and what evidence should determine that choice?",
        linkedProjectId: `${configId}-re-japan-alm`,
        sources: [source("AR2025-P12-JAPAN"), source("PLRE-2026-06-09-BLOCK"), source("PLRE-2026-08-19-FLOW")],
      },
      {
        id: "underwriting-differentiation",
        title: "Turn underwriting technology into client differentiation",
        reportedFact: `UnderwriteMe processed ${metric("underwriteme").rawValue} applications in 2025. Separately, the Annual Report says its AI Engine secured a first client, with further pilots in progress; the platform-wide application total is not an AI Engine volume claim.`,
        proposedAction: "Define commercial scale-up criteria around client demand, underwriting quality, human oversight and service economics before extending pilot capabilities.",
        discussionQuestion: "Which client journeys offer the strongest differentiated proposition, and what must be proven before scaling?",
        linkedProjectId: `${configId}-PROJ-RE-001`,
        sources: [source("AR2025-P12")],
      },
      {
        id: "protection-longevity-growth",
        title: "Prioritise protection and longevity growth",
        reportedFact: "Pacific Life reported first protection treaties with three of India's top five insurers and several longevity transactions in the Netherlands in 2025.",
        proposedAction: "Compare market attractiveness, partner access, local execution capability and portfolio diversification before prioritising expansion.",
        discussionQuestion: "How should Re balance deeper positions in established markets against entry into new protection and longevity opportunities?",
        linkedProjectId: `${configId}-PROJ-RE-002`,
        sources: [source("AR2025-P12-INDIA"), source("AR2025-P3-NETHERLANDS")],
      },
    ],
  };
}