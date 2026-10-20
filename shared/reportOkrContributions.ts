export type ReportOkrContribution = {
  objectiveId: string;
  objective: string;
  keyResultId: string;
  keyResult: string;
  fiscalYear: string | null;
  currentValue: string | null;
  targetValue: string | null;
  unit: string | null;
  lastMeasuredDate: string | null;
  sourceUrl: string | null;
  projectId: string;
  projectName: string;
  projectStatus: string | null;
  divisionId: string | null;
  valueStream: { id: string; name: string } | null;
  contribution: string;
};

export type ReportOkrContributionReply = { configId: string; links: ReportOkrContribution[] };
