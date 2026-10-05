export interface ProjectDeliverableInputs {
  deliverablesDone?: number | string | null;
  deliverablesTotal?: number | string | null;
  featureCount?: number;
  featureDoneCount?: number;
  storyCount?: number;
  storyDoneCount?: number;
  taskCount?: number;
  taskDoneCount?: number;
  timelineTotal?: number | string | null;
  timelineElapsed?: number | string | null;
}

const count = (value: number | string | null | undefined): number => {
  const parsed = Number.parseInt(String(value ?? "0"), 10);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

/** Prefer the project's planned deliverable set; child rows are a fallback. */
export function computeProjectDeliverables(
  project: ProjectDeliverableInputs,
): { completed: number; total: number } {
  const storedTotal = count(project.deliverablesTotal);
  if (storedTotal > 0) {
    return {
      completed: Math.min(count(project.deliverablesDone), storedTotal),
      total: storedTotal,
    };
  }

  const featureTotal = count(project.featureCount);
  if (featureTotal > 0) {
    return {
      completed: Math.min(count(project.featureDoneCount), featureTotal),
      total: featureTotal,
    };
  }

  const storyTotal = count(project.storyCount);
  const taskTotal = count(project.taskCount);
  const combinedTotal = storyTotal + taskTotal;
  if (combinedTotal > 0) {
    const completed = count(project.storyDoneCount) + count(project.taskDoneCount);
    return { completed: Math.min(completed, combinedTotal), total: combinedTotal };
  }

  const timelineTotal = count(project.timelineTotal);
  if (timelineTotal > 0) {
    const timelineElapsed = count(project.timelineElapsed);
    const syntheticTotal = 10;
    const syntheticDone = Math.round((timelineElapsed / timelineTotal) * syntheticTotal);
    return { completed: Math.min(syntheticDone, syntheticTotal), total: syntheticTotal };
  }

  return { completed: 0, total: 0 };
}