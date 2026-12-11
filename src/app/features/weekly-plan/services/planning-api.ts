import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';
import type {
  EditorRequest,
  PlanningCommand,
  PlanningContext,
  PlanningKind,
  PlanningPreview,
  PlanningResult,
} from '../models/planning.models';
import type { SavedTask, SavedWeeklyPlan } from '../models/weekly-plan.models';
import type { Goal } from '../../../core/services/research-api';
import type { GoalPlanningKind } from '../models/planning.models';
import type { GoalType } from '../../../shared/models/domain.enums';

@Injectable({ providedIn: 'root' })
export class PlanningEvents {
  readonly revision = signal(0);
  changed() {
    this.revision.update((value) => value + 1);
  }
}
export function watchPlanningChanges(work: () => void): void {
  const events = inject(PlanningEvents);
  let seen = events.revision();
  effect(() => {
    const value = events.revision();
    if (value !== seen) {
      seen = value;
      untracked(work);
    }
  });
}
@Injectable({ providedIn: 'root' })
export class PlanningApi {
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.request.set(null);
      this.details.set(null);
      this.lastSaved.set(null);
    });
  }
  private readonly http = inject(HttpClient);
  private readonly events = inject(PlanningEvents);
  readonly request = signal<EditorRequest | null>(null);
  readonly details = signal<Goal | null>(null);
  dismissCurrent: (() => boolean) | null = null;
  private canOpen() {
    const modal = document.querySelector('dialog:modal');
    if (modal && !modal.classList.contains('pq-drawer')) return false;
    return !this.request() || !!this.dismissCurrent?.();
  }
  showGoal(goal: Goal) {
    if (this.canOpen()) this.details.set(goal);
  }
  readonly lastSaved = signal<{ id: string; weekId: string } | null>(null);
  open(
    kind: Exclude<PlanningKind, 'import'> | GoalPlanningKind,
    options: {
      plan?: SavedWeeklyPlan;
      task?: SavedTask;
      objectiveId?: string;
      date?: string;
      goal?: Goal;
      goalAction?: 'complete' | 'reopen' | 'archive';
      focusGoals?: boolean;
      linksOnly?: boolean;
      taskLinksOnly?: boolean;
      goalScope?: GoalType;
    } = {},
  ) {
    if (!this.canOpen()) return;
    if (!['create-goal', 'edit-goal', 'goal-action'].includes(kind)) this.details.set(null);
    if (options.goal && this.details()) this.details.set(options.goal);
    this.request.set({ ...options, kind, requestId: crypto.randomUUID() });
  }
  context(date: string) {
    return this.http
      .get<PlanningContext>('/api/weekly-plans/planning/context', { params: { date } })
      .pipe(timeout(15000));
  }
  preview(command: PlanningCommand) {
    return this.http
      .post<PlanningPreview>('/api/weekly-plans/planning/preview', command)
      .pipe(timeout(30000));
  }
  confirm(preview: PlanningPreview) {
    return this.http
      .post<PlanningResult>('/api/weekly-plans/planning/confirm', {
        command: preview.command,
        digest: preview.digest,
        revision: preview.revision,
      })
      .pipe(timeout(30000));
  }
  accept(result: PlanningResult) {
    if (this.lastSaved() && result.deletedPlanIds.includes(this.lastSaved()!.id))
      this.lastSaved.set(null);
    const plan =
      result.plans.find((item) => item.weekId === result.selectedWeekId) ?? result.plans[0];
    if (plan) this.lastSaved.set({ id: plan.id, weekId: plan.weekId });
    this.events.changed();
  }
}
