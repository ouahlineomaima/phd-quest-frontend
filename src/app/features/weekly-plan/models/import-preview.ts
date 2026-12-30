import type { PlanningCommand, PlanningPreview } from './planning.models';
import type { WeeklyImportInput } from './weekly-plan.models';

/** Presentation only. Confirmation still requires a fresh authoritative proof. */
export function importGoalView(
  plan: WeeklyImportInput,
  review: PlanningPreview['goalImport'],
  choices: NonNullable<PlanningCommand['importGoalResolutions']>,
  editedRefs: Record<string, string[]>,
) {
  const goals = (plan.goals ?? []).map((source) => {
    const choice = choices.find((row) => row.sourceId === source.id);
    const resolved = review?.goals.find((row) => row.sourceId === source.id);
    const action = choice?.action ?? resolved?.action ?? 'create';
    const goalId = choice?.action === 'reuse' ? choice.goalId : resolved?.goalId;
    const saved =
      action === 'reuse' ? review?.eligibleGoals.find((row) => row.id === goalId) : undefined;
    return {
      ...source,
      action,
      goalId,
      title: saved?.title ?? source.title,
      key: action === 'reuse' ? goalId : 'draft:' + source.id,
      effective: action === 'create' || (action === 'reuse' && !!saved),
      label:
        action === 'create'
          ? 'Create new goal'
          : action === 'reuse'
            ? 'Reuse existing goal'
            : action === 'skip'
              ? 'Skip goal'
              : 'Choose an action',
    };
  });
  const warnings: { taskId: string; goalRef: string; message: string }[] = [];
  const tasks = plan.tasks.map((task) => {
    const linked = new Map(
      (review?.savedTaskGoals?.find((row) => row.taskId === task.id)?.goals ?? []).map((goal) => [
        goal.id,
        goal,
      ]),
    );
    for (const ref of editedRefs[task.id] ?? task.goalRefs ?? []) {
      const goal = goals.find((row) => row.id === ref);
      if (goal?.effective && goal.key) linked.set(goal.key, { id: goal.key, title: goal.title });
      else
        warnings.push({
          taskId: task.id,
          goalRef: ref,
          message:
            goal?.action === 'skip'
              ? 'Skipped goal; link omitted.'
              : !goal
                ? 'Unknown goal; link omitted.'
                : 'Choose a goal action before linking.',
        });
    }
    return { id: task.id, linkedGoals: [...linked.values()] };
  });
  return {
    goals,
    tasks,
    warnings,
    associationCount: tasks.reduce((sum, task) => sum + task.linkedGoals.length, 0),
  };
}
