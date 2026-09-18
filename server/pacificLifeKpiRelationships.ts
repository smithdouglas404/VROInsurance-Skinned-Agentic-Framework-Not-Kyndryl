export interface PacificLifeKpiRelationship {
  projectSuffix: string;
  reason: string;
}

export const PACIFIC_LIFE_KPI_RELATIONSHIPS: Readonly<Record<string, readonly PacificLifeKpiRelationship[]>> = {
  "underwriteme": [{
    projectSuffix: "PROJ-RE-001",
    reason: "UnderwriteMe platform application throughput is related business context for the AI Engine project; it is not attributed as AI Engine volume or a project outcome.",
  }],
  "largest-reinsurance": [{
    projectSuffix: "re-japan-alm",
    reason: "The reported historical Japan reinsurance deal is business context for the Japan ALM assurance workstream; its transaction notional is not project budget.",
  }],
  "rila-sales": [{
    projectSuffix: "PROJ-CM-001",
    reason: "Reported RILA product sales are business context for RILA Product Market Expansion, not attributed project delivery.",
  }],
  "jumbo-prt": [{
    projectSuffix: "PROJ-INST-001",
    reason: "The reported jumbo pension risk transfer transaction is business context for the PRT capability project, not its budget or delivered outcome.",
  }],
  "enrollment": [{
    projectSuffix: "PROJ-WB-002",
    reason: "Reported enrollment records processed are business context for Automated Quote and Enrollment, not attributed project throughput.",
  }],
  "invested-assets": [{
    projectSuffix: "DIV-INV-segproj-1",
    reason: "Reported invested assets provide portfolio context for investment monitoring and risk controls, not a project-owned result.",
  }],
};
