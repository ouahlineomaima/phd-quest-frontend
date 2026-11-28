import { GoalStatus } from '../../../shared/models/domain.enums';
import { Component, computed, input, output, signal } from '@angular/core';
import type { Goal } from '../../../core/services/research-api';
import type { ObjectiveDraft, TaskDraft } from '../models/planning.models';
import { GoalType } from '../../../shared/models/domain.enums';
@Component({
  selector: 'pq-objective-fields',
  standalone: true,
  template: `<div class="stack">
    <label
      >Objective title<input
        required
        maxlength="300"
        [value]="draft().title"
        (input)="title($event)"
    /></label>
    <label
      >Objective description<textarea
        rows="2"
        maxlength="2000"
        [value]="draft().description || ''"
        (input)="patch({ description: value($event) })"
      ></textarea>
    </label>
    <label
      >Objective deliverable<input
        maxlength="500"
        [value]="draft().deliverable || ''"
        (input)="patch({ deliverable: value($event) })"
    /></label>
    <label
      >Research Goal integration<select
        aria-label="Research Goal integration"
        [value]="draft().goalMode || 'independent'"
        (change)="mode($event)"
      >
        <option value="independent">Keep as an independent objective</option>
        <option value="create">Create a corresponding Research Goal</option>
        <option value="existing">Link to an existing Research Goal</option>
      </select></label
    >
    @if (draft().goalMode === 'create') {
      <div class="proposal stack">
        <h4>Review proposed Research Goal</h4>
        <label
          >Research Goal title<input
            required
            maxlength="160"
            [value]="draft().newGoal?.title || ''"
            (input)="goalTitle($event)"
        /></label>
        <label
          >Research Goal description<textarea
            rows="2"
            maxlength="2000"
            [value]="draft().newGoal?.description || ''"
            (input)="goalDescription($event)"
          ></textarea>
        </label>
        <label
          >Research Goal type<select
            aria-label="Research Goal type"
            [value]="draft().newGoal?.type || 'weekly'"
            (change)="goalType($event)"
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="research">Research</option>
          </select></label
        >
        <label
          >Research Goal target date<input
            type="date"
            [value]="draft().newGoal?.targetDate || ''"
            (input)="goalDate($event)"
        /></label>
      </div>
    } @else if (draft().goalMode === 'existing') {
      <label
        >Search existing goals<input
          type="search"
          [value]="search()"
          (input)="search.set(value($event))"
      /></label>
      <label
        >Existing Research Goal<select
          aria-label="Existing Research Goal"
          required
          [value]="draft().goalId || ''"
          (change)="patch({ goalId: value($event) })"
        >
          <option value="">Choose a Research Goal</option>
          @if (draft().goalId && !hasSelectedGoal()) {
            <option [value]="draft().goalId">
              Current linked Research Goal (details unavailable)
            </option>
          }
          @for (goal of availableGoals(); track goal.id) {
            <option [value]="goal.id">{{ goal.title }} / {{ goal.status }}</option>
          }
        </select></label
      >
    }
    @if (draft().goalMode === 'existing' || draft().goalMode === 'create') {
      <h4>Contributing tasks — select explicitly</h4>
      @for (task of contributing(); track task.id) {
        <label class="contribution"
          ><input
            type="checkbox"
            [checked]="alreadyLinked(task.id!) || draft().goalTaskIds?.includes(task.id!)"
            [disabled]="alreadyLinked(task.id!)"
            (change)="taskChanged(task.id!, $event)"
          /><span
            >{{ task.title }}{{ alreadyLinked(task.id!) ? ' / already linked' : '' }}</span
          ></label
        >
      } @empty {
        <p class="muted small">
          No tasks contribute to this objective yet. You can link future tasks later.
        </p>
      }
    }
    <p class="muted small">
      Objectives and Research Goals are confirmed independently. Changing or removing this goal
      association preserves existing task-to-goal links; review those in Research Goals or the task
      editor.
    </p>
  </div>`,
  styles: [
    `
      .proposal {
        padding: 14px;
        border: 1px solid var(--border);
        border-radius: 10px;
      }
      .contribution {
        display: flex;
        gap: 9px;
        align-items: start;
        font-size: 12px;
      }
      .contribution input {
        width: auto;
        margin-top: 4px;
      }
    `,
  ],
})
export class ObjectiveFields {
  readonly draft = input.required<ObjectiveDraft>();
  readonly tasks = input<TaskDraft[]>([]);
  readonly goals = input<Goal[]>([]);
  readonly weekId = input('');
  readonly endDate = input('');
  readonly changed = output<ObjectiveDraft>();
  readonly search = signal('');
  readonly contributing = computed(() =>
    this.tasks().filter((task) => task.objectiveId === this.draft().id),
  );
  readonly availableGoals = computed(() =>
    this.goals().filter(
      (goal) =>
        (goal.status !== GoalStatus.Archived || goal.id === this.draft().goalId) &&
        (goal.id === this.draft().goalId ||
          goal.title.toLowerCase().includes(this.search().toLowerCase())),
    ),
  );
  readonly hasSelectedGoal = computed(() =>
    this.availableGoals().some((goal) => goal.id === this.draft().goalId),
  );
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  patch(fields: Partial<ObjectiveDraft>) {
    this.changed.emit({ ...this.draft(), ...fields });
  }
  title(event: Event) {
    const title = this.value(event),
      old = this.draft();
    this.patch({
      title,
      ...(old.newGoal && old.newGoal.title === old.title.slice(0, 160)
        ? { newGoal: { ...old.newGoal, title: title.slice(0, 160) } }
        : {}),
    });
  }
  mode(event: Event) {
    const mode = this.value(event);
    if (mode !== 'independent' && mode !== 'existing' && mode !== 'create') return;
    this.patch({
      goalMode: mode,
      ...(mode === 'create' && !this.draft().newGoal
        ? {
            newGoal: {
              title: this.draft().title.slice(0, 160),
              description: this.draft().description ?? '',
              type: GoalType.Weekly,
              targetDate: this.endDate() || null,
            },
          }
        : {}),
    });
  }
  goalTitle(event: Event) {
    this.patch({ newGoal: { ...this.draft().newGoal!, title: this.value(event) } });
  }
  goalDescription(event: Event) {
    this.patch({ newGoal: { ...this.draft().newGoal!, description: this.value(event) } });
  }
  goalDate(event: Event) {
    this.patch({ newGoal: { ...this.draft().newGoal!, targetDate: this.value(event) || null } });
  }
  goalType(event: Event) {
    const type = Object.values(GoalType).find((value) => String(value) === this.value(event));
    if (type) this.patch({ newGoal: { ...this.draft().newGoal!, type } });
  }
  alreadyLinked(id: string) {
    return (
      this.goals()
        .find((goal) => goal.id === this.draft().goalId)
        ?.linkedTaskIds?.includes(this.weekId() + ':' + id) ?? false
    );
  }
  taskChanged(id: string, event: Event) {
    this.patch({
      goalTaskIds: (event.target as HTMLInputElement).checked
        ? [...new Set([...(this.draft().goalTaskIds ?? []), id])]
        : (this.draft().goalTaskIds ?? []).filter((value) => value !== id),
    });
  }
}
