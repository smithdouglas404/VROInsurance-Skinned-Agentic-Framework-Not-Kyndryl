export const validDocumentResearch = {
  companyName: "Queue Test Co", industry: "Insurance", headquarters: "",
  ceo: "", cfo: "", revenue: "", currency: "USD", locale: "en-US", fiscalYear: "",
  employees: 0, brandColors: { primary: "", secondary: "", accent: "" },
  dataSources: [], confidence: 0, questions: [],
  strategicPlan: { name: "", period: "", pillars: [], financialTargets: {} },
  sustainabilityData: {}, divisions: [], projects: [],
};

export const nonemptyDocumentResearch = {
  ...validDocumentResearch,
  divisions: [{
    id: "insurance", name: "Insurance", head: "", revenue: "",
    description: "Insurance operations", color: "#123456", kpis: [], okrs: [], risks: [],
  }],
  projects: [{
    id: "claims", name: "Claims improvement", divisionId: "insurance",
    description: "Proposed planning assumption, not a company-reported initiative",
    status: "planning", priority: "medium", budgetTotal: "1", budgetUnit: "USD million",
    startDate: "2027-01-01", endDate: "2027-12-31", dependsOn: [],
    source: "Proposed planning assumption, not a company-reported initiative",
    features: [{
      name: "Claims intake", description: "Intake", storyPoints: "3",
      stories: [{ name: "Submit claim", description: "Submission", storyPoints: "3" }],
    }],
  }],
};