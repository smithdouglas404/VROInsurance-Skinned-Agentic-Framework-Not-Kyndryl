export interface ReStrategySource {
  title: string;
  url: string;
  period: string;
  availabilityNote?: string;
}

export interface ReStrategyBrief {
  title: string;
  summary: string;
  disclosure: string;
  proofPoints: Array<{
    name: string;
    value: string;
    period: string;
    source: ReStrategySource;
  }>;
  priorities: Array<{
    id: string;
    title: string;
    reportedFact: string;
    proposedAction: string;
    discussionQuestion: string;
    linkedProjectId: string;
    sources: ReStrategySource[];
  }>;
}