import { TaskStatus } from '../../../shared/models/domain.enums';
import type { WorkloadProjection } from '../../../core/models/workload.models';
import type { ResourceImportPreview, ResourceResolutions } from '../../resources/resource.models';
import type { Goal } from '../../../core/services/research-api';
import type { GoalDraft } from '../../goals/goal.models';
import type { GoalType } from '../../../shared/models/domain.enums';
import type {
  PlanTaskInput,
  SavedTask,
  SavedWeeklyPlan,
  WeeklyImportInput,
} from './weekly-plan.models';

export type PlanningKind =
  | 'create-plan'
  | 'edit-plan'
  | 'create-task'
  | 'edit-task'
  | 'duplicate-task'
  | 'move-task'
  | 'delete-task'
  | 'upsert-objective'
  | 'validate-objective'
  | 'reopen-objective'
  | 'delete-objective'
  | 'delete-plan'
  | 'workload'
  | 'import';
export type GoalPlanningKind = 'create-goal' | 'edit-goal' | 'goal-action';
export interface TaskDraft extends Omit<PlanTaskInput, 'id'> {
  id?: string;
  objectiveId?: string | null;
  goalIds?: string[];
}
export interface ObjectiveDraft {
  id?: string;
  title: string;
  description?: string;
  deliverable?: string;
  goalMode?: 'independent' | 'existing' | 'create';
  goalId?: string;
  newGoal?: { title: string; description?: string; type: Goal['type']; targetDate?: string | null };
  goalTaskIds?: string[];
}
export interface PlanDraft {
  goals?: GoalDraft[];
  title?: string;
  phase?: string;
  theme?: string;
  notes?: string;
  capacityMinutes?: number;
  objectives?: ObjectiveDraft[];
  tasks?: TaskDraft[];
}
export interface WorkloadDraft {
  weekId: string;
  editVersion?: string;
  capacityMinutes?: number;
  estimates?: { taskId: string; estimatedMinutes: number }[];
}
export interface PlanningCommand {
  goalCheckpointLinks?: { levelId: string; checkpointIdentity: string }[];
  importGoalResolutions?: {
    sourceId: string;
    action: 'create' | 'reuse' | 'skip';
    goalId?: string;
  }[];
  resourceResolutions?: ResourceResolutions;
  requestId: string;
  kind: PlanningKind | GoalPlanningKind;
  goal?: GoalDraft | Pick<GoalDraft, 'title' | 'linkedTaskIds'>;
  goalId?: string;
  goalVersion?: string;
  goalAction?: 'complete' | 'reopen' | 'archive';
  goalResolutions?: {
    goalId: string;
    action: 'promote' | 'unlink';
    scope?: GoalType;
    month?: string;
  }[];
  planId?: string;
  editVersion?: string;
  taskId?: string;
  objectiveId?: string;
  date?: string;
  plan?: PlanDraft;
  task?: Partial<TaskDraft>;
  objective?: ObjectiveDraft;
  workload?: WorkloadDraft[];
  importedPlan?: WeeklyImportInput;
  importMode?: 'merge' | 'metadata';
  updateMetadata?: boolean;
  resolutions?: { id: string; action: 'preserve' | 'new' }[];
  confirmation?: string;
}
export interface PlanningPreview {
  workloadAnalytics?: WorkloadProjection | null;
  goalImport?: {
    savedTaskGoals?: { taskId: string; goals: { id: string; title: string }[] }[];
    goals: {
      sourceId: string;
      title: string;
      action: 'create' | 'reuse' | 'skip' | 'decision';
      goalId?: string;
    }[];
    eligibleGoals: {
      id: string;
      title: string;
      scope: string;
      weekId: string | null;
      month: string | null;
      status: string;
    }[];
    warnings: { taskId: string; goalRef: string; message: string }[];
    associationCount: number;
  } | null;
  resourceImport?: ResourceImportPreview | null;
  command: PlanningCommand;
  revision: number;
  digest: string;
  canConfirm: boolean;
  plans: SavedWeeklyPlan[];
  changes: string[];
  issues: {
    code: string;
    id: string;
    message: string;
    goalId?: string;
    promotions?: { scope: GoalType; month?: string }[];
  }[];
  selectedWeekId: string;
  versions: Record<string, string>;
}
export interface PlanningResult {
  plans: SavedWeeklyPlan[];
  deletedPlanIds: string[];
  selectedWeekId: string;
  changes: string[];
}
/** Preview plans describe ordinary task/plan edits too; only additional consequences need a decision. */
export function planningPreviewDecision(
  preview: PlanningPreview,
  original: Goal | null,
): string | null {
  if (!preview.canConfirm || preview.issues.length) return 'Resolve the blockers before saving.';
  const command = preview.command;
  if (
    preview.resourceImport ||
    (command.workload?.length && command.kind !== 'workload') ||
    command.goalResolutions?.length
  )
    return 'Review the consequential changes before confirming.';
  if (['create-goal', 'edit-goal', 'goal-action'].includes(command.kind) && preview.plans.length)
    return 'Review the affected weekly plans before confirming.';
  if (original && command.kind === 'edit-goal' && command.goal) {
    const goal = command.goal;
    if (
      ('scope' in goal &&
        (goal.scope ?? original.scope ?? original.type) !== (original.scope ?? original.type)) ||
      ('weekId' in goal && (goal.weekId ?? null) !== (original.weekId ?? null)) ||
      ('month' in goal && (goal.month ?? null) !== (original.month ?? null))
    )
      return 'Review the goal scope or period change before confirming.';
  }
  return null;
}

export function planningSuccess(request: EditorRequest): string {
  if (request.linksOnly || request.taskLinksOnly) return 'Goal links saved successfully.';
  if (request.kind === 'goal-action')
    return request.goalAction === 'complete'
      ? 'Goal validated successfully.'
      : request.goalAction === 'reopen'
        ? 'Goal reopened successfully.'
        : 'Goal archived successfully.';
  const messages: Partial<Record<EditorRequest['kind'], string>> = {
    'create-goal': 'Goal created successfully.',
    'edit-goal': 'Goal updated successfully.',
    'create-task': 'Task created successfully.',
    'edit-task': 'Task updated successfully.',
    'duplicate-task': 'Task duplicated successfully.',
    'move-task': 'Task rescheduled successfully.',
    'delete-task': 'Task deleted successfully.',
    'create-plan': 'Weekly plan created successfully.',
    'edit-plan': 'Weekly plan updated successfully.',
    'delete-plan': 'Weekly plan deleted successfully.',
    workload: 'Workload updated successfully.',
    'upsert-objective': 'Objective saved successfully.',
    'delete-objective': 'Objective deleted successfully.',
    'validate-objective': 'Objective validated successfully.',
    'reopen-objective': 'Objective reopened successfully.',
  };
  return messages[request.kind] ?? 'Changes saved successfully.';
}
export function objectiveCommand(draft: ObjectiveDraft): ObjectiveDraft {
  const { id, title, description, deliverable, goalMode } = draft;
  return {
    id,
    title,
    description,
    deliverable,
    goalMode: goalMode ?? 'independent',
    ...(goalMode === 'create'
      ? { newGoal: draft.newGoal, goalTaskIds: draft.goalTaskIds ?? [] }
      : goalMode === 'existing'
        ? { goalId: draft.goalId, goalTaskIds: draft.goalTaskIds ?? [] }
        : {}),
  };
}
export interface PlanningContext {
  goals?: Goal[];
  weekId: string;
  startDate: string;
  endDate: string;
  defaultCapacityMinutes: number;
  plan: SavedWeeklyPlan | null;
}
export interface EditorRequest {
  taskLinksOnly?: boolean;
  linksOnly?: boolean;
  kind: Exclude<PlanningKind, 'import'> | GoalPlanningKind;
  goal?: Goal;
  goalAction?: 'complete' | 'reopen' | 'archive';
  focusGoals?: boolean;
  goalScope?: GoalType;
  plan?: SavedWeeklyPlan;
  task?: SavedTask;
  objectiveId?: string;
  date?: string;
  requestId: string;
}
export function planningLabels(
  request: Pick<EditorRequest, 'kind' | 'linksOnly' | 'taskLinksOnly' | 'goalAction'>,
): { intent: string; confirm: string } {
  let intent: string;
  if (request.linksOnly || request.taskLinksOnly) intent = 'Save links';
  else if (request.kind === 'goal-action')
    intent =
      request.goalAction === 'archive'
        ? 'Archive goal'
        : request.goalAction === 'reopen'
          ? 'Reopen goal'
          : 'Validate goal';
  else {
    const labels: Partial<Record<EditorRequest['kind'], string>> = {
      'create-goal': 'Create goal',
      'edit-goal': 'Save changes',
      'create-task': 'Create task',
      'edit-task': 'Save changes',
      'duplicate-task': 'Duplicate task',
      'move-task': 'Reschedule task',
      'create-plan': 'Create plan',
      'edit-plan': 'Save changes',
      workload: 'Save workload',
      'delete-task': 'Delete task',
      'delete-plan': 'Delete plan',
      'upsert-objective': 'Save objective',
      'delete-objective': 'Delete objective',
      'validate-objective': 'Validate objective',
      'reopen-objective': 'Reopen objective',
    };
    intent = labels[request.kind] ?? 'Save changes';
  }
  const confirmations: Record<string, string> = {
    'Create goal': 'Confirm goal creation',
    'Create task': 'Confirm task creation',
    'Create plan': 'Confirm plan creation',
    'Save changes': 'Confirm changes',
    'Save links': 'Confirm links',
    'Validate goal': 'Confirm validation',
    'Archive goal': 'Confirm archive',
    'Reopen goal': 'Confirm reopening',
    'Reschedule task': 'Confirm reschedule',
  };
  return { intent, confirm: confirmations[intent] ?? 'Confirm ' + intent.toLowerCase() };
}

export function rebaseTaskDraft(
  original: SavedTask,
  latest: SavedTask,
  draft: TaskDraft,
): TaskDraft {
  let result = { ...draft };
  for (const field of [
    'title',
    'date',
    'description',
    'estimatedMinutes',
    'xpReward',
    'priority',
    'isOptional',
    'deliverable',
    'objectiveId',
  ] as const) {
    const initial =
      field === 'description'
        ? (original[field] ?? '')
        : field === 'objectiveId'
          ? (original[field] ?? null)
          : original[field];
    if (draft[field] === initial)
      result = {
        ...result,
        [field]:
          latest[field] ??
          (field === 'description' ? '' : field === 'objectiveId' ? null : latest[field]),
      };
  }
  if (latest.status !== TaskStatus.Pending) result.estimatedMinutes = latest.estimatedMinutes;
  if (latest.status !== TaskStatus.Pending || latest.firstCompletedAt)
    result.xpReward = latest.xpReward;
  return result;
}
export function suggestedXp(minutes: number): number {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return 0;
  return minutes <= 15
    ? 2
    : minutes <= 30
      ? 5
      : minutes <= 45
        ? 8
        : minutes <= 60
          ? 10
          : minutes <= 90
            ? 15
            : 20 + 5 * Math.ceil(Math.max(0, minutes - 120) / 30);
}
export function durationText(minutes: number): string {
  if (!Number.isFinite(minutes)) return '—';
  const sign = minutes < 0 ? '−' : '',
    value = Math.abs(minutes);
  return sign + (Math.floor(value / 60) ? Math.floor(value / 60) + 'h ' : '') + (value % 60) + 'm';
}
