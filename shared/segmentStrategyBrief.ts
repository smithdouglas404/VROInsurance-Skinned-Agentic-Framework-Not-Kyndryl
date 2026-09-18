import type { ReStrategyBrief } from "./reStrategyBrief";

export type SegmentStrategyPriority = Omit<ReStrategyBrief["priorities"][number], "linkedProjectId"> & {
  linkedProjectId?: string;
  linkedProjectName?: string;
};

/** Reviewed segment facts and explicitly proposed actions, never inferred company commitments. */
export interface SegmentStrategyBrief extends Omit<ReStrategyBrief, "priorities"> {
  segmentName: string;
  purpose: string;
  priorities: SegmentStrategyPriority[];
}