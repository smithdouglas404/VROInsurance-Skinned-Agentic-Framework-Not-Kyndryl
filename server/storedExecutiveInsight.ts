import type { ExecutiveInsight } from "./executiveInsights";

type Card = Record<string, unknown>;
function object(value: unknown): Card {
  return value !== null && typeof value === "object" ? value as Card : {};
}
function text(...values: unknown[]): string {
  return values.find(value => typeof value === "string" && value.trim()) as string || "";
}
function entries(serialized: string): unknown[] {
  const value: unknown = JSON.parse(serialized);
  if (!Array.isArray(value)) throw new Error("Stored executive insight section must be an array.");
  return value;
}

/** Read historical saved shapes without replacing their copy or writing them back. */
export function readStoredExecutiveSections(record: {
  keyRisks: string;
  opportunities: string;
  recommendations: string;
  kpiHighlights: string;
}): Pick<ExecutiveInsight, "keyRisks" | "opportunities" | "recommendations" | "kpiHighlights"> {
  return {
    keyRisks: entries(record.keyRisks).map(value => {
      const card = object(value);
      return {
        ...card,
        title: text(card.title, card.risk, value),
        impact: text(card.impact, card.note),
        mitigation: text(card.mitigation, card.note),
        severity: (["high", "medium", "low"].includes(String(card.severity)) ? card.severity : "medium") as "high" | "medium" | "low",
        linkedProjectId: text(card.linkedProjectId, card.projectId) || undefined,
      };
    }),
    opportunities: entries(record.opportunities).map(value => {
      const card = object(value);
      return {
        ...card,
        title: text(card.title, value),
        potentialValue: text(card.potentialValue, card.note),
        action: text(card.action, value),
      };
    }),
    recommendations: entries(record.recommendations).map(value => {
      const card = object(value);
      return {
        ...card,
        action: text(card.action, value),
        rationale: text(card.rationale, card.note),
        priority: (["urgent", "high", "medium"].includes(String(card.priority)) ? card.priority : "medium") as "urgent" | "high" | "medium",
      };
    }),
    kpiHighlights: entries(record.kpiHighlights).map(value => {
      const card = object(value);
      const recordedValue = typeof card.value === "number" || typeof card.value === "string"
        ? String(card.value) : "";
      return {
        ...card,
        name: text(card.name, card.label),
        delta: text(card.delta, [recordedValue, text(card.source)].filter(Boolean).join(" · ")),
        status: (["on-track", "at-risk", "off-track", "reported"].includes(String(card.status)) ? card.status : "at-risk") as "on-track" | "at-risk" | "off-track" | "reported",
      };
    }),
  };
}
