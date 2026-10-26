export type ValueOfficeContext = { name: string; focus: string; questions: string[] };
const contexts: Record<string, ValueOfficeContext> = {
  overview: {
    name: "Portfolio",
    focus: "Executive briefing, target attainment and material value signals.",
    questions: ["Which investments are falling behind their approved value targets?", "What portfolio risks need a human decision?", "Which value streams explain the largest change in returns?"],
  },
  opportunities: {
    name: "Opportunities",
    focus: "Intake completeness, planning questions and assessment readiness.",
    questions: ["What information is missing from the opportunities awaiting review?", "Which assumptions need supporting evidence before assessment?", "Which opportunities are ready for sponsor review?"],
  },
  "business-cases": {
    name: "Investment Cases",
    focus: "Benefit-case quality, assumptions, evidence and approval readiness.",
    questions: ["Which investment cases have unsupported benefit assumptions?", "What evidence is missing before funding approval?", "Which cases need their baseline or KPI mapping reviewed?"],
  },
  "kpi-tracking": {
    name: "KPIs & Outcomes",
    focus: "Baseline variance, linked projects and limits of causal attribution.",
    questions: ["Which KPIs are furthest from their targets?", "Which projects contribute to these KPIs?", "What evidence supports attribution rather than just correlation?"],
  },
  portfolios: {
    name: "Business Segments",
    focus: "Investment concentration, project dependencies and segment outcomes.",
    questions: ["Which segments have the greatest value at risk?", "Where do projects share dependencies or benefit claims?", "Which segment outcomes are off target?"],
  },
  pmo: {
    name: "PMO",
    focus: "Delivery health, resource constraints, project statistics and service risk.",
    questions: ["Which projects are driving delivery risk?", "Which capacity constraints require intervention?", "Where is service health affecting the portfolio?"],
  },
  inbox: {
    name: "Human Decisions",
    focus: "Pending approvals, accountable reviewers and supporting evidence.",
    questions: ["Which pending reviews need attention first?", "What evidence is missing for these decisions?", "Which actions require a sponsor or funding approver?"],
  },
  monitoring: {
    name: "Agent Oversight",
    focus: "Agent activity, permissions, proposed changes and auditability.",
    questions: ["Which agent proposals are awaiting human review?", "Which analyses failed or need refreshed evidence?", "What changes have been proposed but not applied?"],
  },
  skills: {
    name: "Skills",
    focus: "Skill coverage, evaluations, phase applicability and governance.",
    questions: ["Which skills apply to opportunity assessment?", "Which skill revisions need evaluation or approval?", "Where are skills linked to investment cases?"],
  },
  attribution: {
    name: "Benefits",
    focus: "Attributed value, overlapping claims and validation evidence.",
    questions: ["Which benefits risk double counting?", "What distinguishes forecast from Finance-validated value?", "Which benefit claims lack attribution evidence?"],
  },
  reviews: {
    name: "Evidence",
    focus: "Missing evidence, stale sources and conflicting source records.",
    questions: ["Which cases lack reviewable source evidence?", "Which source conflicts need an owner decision?", "Which baselines or observations need validation?"],
  },
  simulation: {
    name: "Scenarios",
    focus: "Scenario comparisons, assumptions and proposed decisions.",
    questions: ["Which assumptions most affect the scenario?", "What evidence is needed before adopting this scenario?", "What are the trade-offs between the available options?"],
  },
  projects: {
    name: "Projects",
    focus: "Project readiness, segment assignment, KPI links and human approval.",
    questions: ["Which draft projects are ready for approval?", "Which projects are missing segment or KPI links?", "What prerequisites are still outstanding before activation?"],
  },
};

export function valueOfficeContext(pathname: string, search = ""): ValueOfficeContext {
  const tab = new URLSearchParams(search).get("tab");
  if (pathname === "/value-office" || pathname === "/value-office/classic") {
    const cockpitTabs: Record<string, string> = {
      portfolio: "portfolios", investments: "business-cases", outcomes: "kpi-tracking",
      benefits: "attribution", evidence: "reviews", decisions: "inbox", governance: "monitoring",
    };
    return contexts[cockpitTabs[tab || "portfolio"] || "portfolios"];
  }
  if (pathname === "/product-management" || pathname.startsWith("/project/")) return contexts.projects;
  if (pathname === "/dashboard/pmo") return contexts.pmo;
  if (pathname === "/value-operations") return contexts[tab || "monitoring"] ?? contexts.monitoring;
  if (pathname === "/dashboard") return contexts[tab || "overview"] ?? contexts.overview;
  if (pathname.includes("governance") || pathname === "/command-center") return contexts.monitoring;
  if (pathname.includes("risk") || pathname.includes("aiops")) return contexts.pmo;
  if (pathname.startsWith("/segment/") || pathname.startsWith("/division/")) return contexts.portfolios;
  return contexts.overview;
}
