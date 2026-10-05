import {
  PACIFIC_LIFE_RE_CONFIG_ID,
  PACIFIC_LIFE_RE_PROJECT_PLAN,
  PACIFIC_LIFE_RE_SOURCE_REGISTRY,
} from "./pacificLifeReWorkstreams";

// These sources were reviewed on this date, not on each HTTP request.
export const SOURCE_REVIEWED_AT = "2026-09-18T04:42:00.000Z";
const SURVEY_URL = "https://www.pacificlife.com/press-releases/stories/pacific-life-polls-industry-leaders-in-2026-underwriting-outlook-survey.html";

export function getSavedExternalContext(configId: string, projectId: string, projectName: string, companyName: string) {
  if (configId !== PACIFIC_LIFE_RE_CONFIG_ID || companyName !== "Pacific Life" || !projectId.startsWith(`${configId}-`)) return null;
  const plan = PACIFIC_LIFE_RE_PROJECT_PLAN.find(p => projectId === `${configId}-${p.suffix}`);
  const sources = PACIFIC_LIFE_RE_SOURCE_REGISTRY.filter(s => plan?.sourceIds.some(id => id === s.id));
  const forces = [{
    category: "Industry",
    headline: "Industry underwriting outlook: AI adoption and talent pressures (25 March 2026)",
    summary: "Pacific Life's survey of 103 senior underwriting executives across multiple companies identifies AI adoption, workforce succession, health data and digital customer expectations as industry themes. This is industry survey evidence, not a measurement of Pacific Life Re's workforce or systems.",
    impact: `Planning assessment for ${projectName}: consider specialist capacity, human review and data-governance requirements where relevant. The survey does not establish a current incident, delivery delay or financial impact for this project.`,
    severity: "medium" as const,
    horizon: "Historical evidence: March 2026; not a live scan",
    sources: ["Pacific Life 2026 Underwriting Outlook Survey — 25 March 2026"],
  }, ...sources.map(source => ({
    category: "Industry",
    headline: `${source.title}${source.printedPage ? ` — p. ${source.printedPage}` : ""}`,
    summary: source.exactQuote,
    impact: "Reported company context, not an external event or a verified delivery risk. Any follow-on project controls, schedule or budget are planning assumptions.",
    severity: "low" as const,
    horizon: `Source period: ${source.publicationDate}`,
    sources: [`${source.title} (${source.publicationDate})`],
  }))];
  return {
    projectId,
    generatedAt: SOURCE_REVIEWED_AT,
    cached: true,
    mode: "saved-research" as const,
    summary: "Saved official-source context from the completed research review. This is not a live current-events scan. Reported observations and proposed project implications are distinguished below; no claim is made that all current external risks have been assessed.",
    forces,
    citations: [...new Set([SURVEY_URL, ...sources.map(s => s.url)])],
  };
}

export function externalForcesCacheKey(configId: string, projectId: string) {
  return `external-forces:v3:${configId}:${projectId}`;
}