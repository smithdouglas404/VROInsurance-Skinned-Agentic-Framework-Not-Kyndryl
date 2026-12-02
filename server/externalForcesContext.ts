import {
  PACIFIC_LIFE_RE_CONFIG_ID,
  PACIFIC_LIFE_RE_PROJECT_PLAN,
  PACIFIC_LIFE_RE_SOURCE_REGISTRY,
} from "./pacificLifeReWorkstreams";
import { METLIFE_COMPANY_NAME, METLIFE_CONFIG_ID, METLIFE_NEWS, METLIFE_PROJECTS, METLIFE_REVIEWED_AT } from "../shared/metlifeProfile";

/** Saved, dated MetLife news linked to a project (and its segment); not a live scan. */
function getMetlifeSavedContext(projectId: string) {
  const project = METLIFE_PROJECTS.find(p => projectId === `${METLIFE_CONFIG_ID}-${p.slug}`);
  if (!project) return null;
  const linked = METLIFE_NEWS.filter(n => n.projects.includes(project.slug));
  const segment = METLIFE_NEWS.filter(n => !linked.includes(n) && (n.segment === project.segment || n.key === "3q26"));
  const items = [...linked, ...segment].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  if (!items.length) return null;
  return {
    projectId,
    generatedAt: `${METLIFE_REVIEWED_AT}T12:00:00.000Z`,
    cached: true,
    mode: "saved-research" as const,
    summary: `Saved, dated MetLife news reviewed on ${METLIFE_REVIEWED_AT}. This is not a live current-events scan. Items are company or press reports; the project implication is a planning assessment.`,
    forces: items.map(n => ({
      category: n.kind === "results" ? "Economic" : n.kind === "leadership" ? "Industry" : "Competitive",
      headline: `${n.title} (${n.date})`,
      summary: n.summary,
      impact: linked.includes(n)
        ? `Directly related to ${project.name}. Delivery effects are modeled planning assessments, not reported outcomes.`
        : `Segment context for ${project.name}; no direct delivery effect is established.`,
      severity: linked.includes(n) ? "medium" as const : "low" as const,
      horizon: `Published ${n.date}; saved context`,
      sources: [n.url],
    })),
    citations: items.map(n => n.url),
  };
}

// These sources were reviewed on this date, not on each HTTP request.
export const SOURCE_REVIEWED_AT = "2026-09-18T04:42:00.000Z";
const SURVEY_URL = "https://www.pacificlife.com/press-releases/stories/pacific-life-polls-industry-leaders-in-2026-underwriting-outlook-survey.html";

export function getSavedExternalContext(configId: string, projectId: string, projectName: string, companyName: string) {
  if (configId === METLIFE_CONFIG_ID && companyName === METLIFE_COMPANY_NAME) return getMetlifeSavedContext(projectId);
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
  return `external-forces:v4:${configId}:${projectId}`;
}