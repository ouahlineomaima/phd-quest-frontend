import { GoalType } from '../../shared/models/domain.enums';
import { weekDates } from '../weekly-plan/models/weekly-plan.models';
import type { Goal } from '../../core/services/research-api';
export interface GoalDraft {
  draftId?: string;
  title: string;
  description?: string;
  deliverable?: string;
  scope: GoalType;
  weekId?: string | null;
  month?: string | null;
  targetDate?: string | null;
  relatedWeekId?: string | null;
  relatedRoadmapLevel?: number | null;
  relatedRoadmapLevelId?: string | null;
  linkedTaskIds?: string[];
}
export type GoalChoice = Pick<Goal, 'id' | 'title'> & Partial<Goal>;
export function scopeOf(goal: Pick<GoalChoice, 'scope'>): GoalType {
  return goal.scope ?? GoalType.Research;
}
export function canonicalWeek(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const value = new Date(date + 'T12:00:00Z');
  if (!Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== date) return '';
  value.setUTCDate(value.getUTCDate() - value.getUTCDay());
  return value.toISOString().slice(0, 10);
}
export function goalTypeLabel(scope: GoalType): string {
  return scope === GoalType.Weekly ? 'Weekly' : scope === GoalType.Monthly ? 'Monthly' : 'Research';
}
export function weekLabel(start: string): string {
  if (!start) return 'Choose a week';
  const end = weekDates(start)[6];
  const left = new Date(start + 'T12:00:00Z'),
    right = new Date(end + 'T12:00:00Z');
  const monthDay = (date: Date) =>
    new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
  if (
    left.getUTCFullYear() === right.getUTCFullYear() &&
    left.getUTCMonth() === right.getUTCMonth()
  )
    return monthDay(left) + '–' + right.getUTCDate() + ', ' + right.getUTCFullYear();
  return (
    monthDay(left) +
    (left.getUTCFullYear() === right.getUTCFullYear() ? '' : ' ,' + left.getUTCFullYear()) +
    ' – ' +
    monthDay(right) +
    ', ' +
    right.getUTCFullYear()
  );
}
export function goalPeriod(goal: GoalChoice): string {
  const scope = scopeOf(goal);
  if (scope === GoalType.Weekly) return goal.weekId ? weekLabel(goal.weekId) : 'Weekly Goal';
  if (scope === GoalType.Monthly)
    return goal.month
      ? new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
          new Date(goal.month + '-01T12:00:00Z'),
        )
      : 'Monthly Goal';
  return goal.targetDate ? 'Research Goal · Due ' + goal.targetDate : 'Research Goal';
}
export function goalFitsDate(
  goal: Pick<GoalChoice, 'scope' | 'weekId' | 'month'>,
  date: string,
): boolean {
  const scope = scopeOf(goal);
  return (
    scope === GoalType.Research ||
    (scope === GoalType.Weekly && goal.weekId === canonicalWeek(date)) ||
    (scope === GoalType.Monthly && goal.month === date.slice(0, 7))
  );
}
export function goalDraft(goal: Goal): GoalDraft {
  return {
    title: goal.title,
    description: goal.description,
    deliverable: goal.deliverable ?? '',
    scope: scopeOf(goal),
    weekId: goal.weekId ?? null,
    month: goal.month ?? null,
    targetDate: goal.targetDate,
    relatedWeekId: goal.relatedWeekId,
    relatedRoadmapLevel: goal.relatedRoadmapLevel,
    relatedRoadmapLevelId: goal.relatedRoadmapLevelId,
    linkedTaskIds: [...(goal.linkedTaskIds ?? [])],
  };
}
// The planning DTO requires title but accepts omitted metadata on edit. Retain the saved
// title and version; omit all unrelated fields, including API-normalized null period fields.
export function linkedGoalDraft(
  goal: Goal,
  linkedTaskIds: string[],
): Pick<GoalDraft, 'title' | 'linkedTaskIds'> {
  return {
    title: goal.title,
    linkedTaskIds: [...new Set(linkedTaskIds)],
  };
}
