import { GoalStatus, TaskStatus } from '../../../shared/models/domain.enums';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { DurationInput } from './duration-input';
import type { Goal } from '../../../core/services/research-api';
import type { SavedTask, WeeklyObjective } from '../models/weekly-plan.models';
import type { TaskDraft } from '../models/planning.models';
import { suggestedXp } from '../models/planning.models';
@Component({
  selector: 'pq-task-fields',
  standalone: true,
  imports: [DurationInput],
  template: `<div class="stack">
    <label
      >Task title<input
        required
        maxlength="160"
        [value]="draft().title"
        (input)="patch({ title: value($event) })"
    /></label>
    <label
      >Scheduled date<input
        type="date"
        required
        [value]="draft().date"
        [readOnly]="dateReadonly()"
        [min]="minDate()"
        [max]="maxDate()"
        (input)="patch({ date: value($event) })"
    /></label>
    @if (dateReadonly()) {
      <p class="muted small">Use Reschedule Task to change its date safely.</p>
    }
    <pq-duration-input
      [value]="draft().estimatedMinutes"
      [disabled]="protectedEstimate()"
      (changed)="estimate($event)"
    />
    @if (protectedEstimate()) {
      <p class="muted small">The task is no longer pending; its estimated duration is protected.</p>
    }
    <div class="reward-row">
      <label
        >XP reward<input
          type="number"
          required
          min="0"
          max="1000"
          step="1"
          [readOnly]="protectedXp()"
          [value]="draft().xpReward"
          (input)="reward($event)"
      /></label>
      <div>
        <p class="muted small">Suggested reward: {{ suggestion() }} XP</p>
        <button type="button" class="button" [disabled]="protectedXp()" (click)="useSuggestion()">
          Use suggested XP
        </button>
      </div>
    </div>
    @if (protectedXp()) {
      <p class="muted small">
        Non-pending tasks and previously completed tasks keep their historical XP reward.
      </p>
    }
    <label
      >Description (optional)<textarea
        rows="3"
        maxlength="2000"
        [value]="draft().description || ''"
        (input)="patch({ description: value($event) })"
      ></textarea>
    </label>
    <details>
      <summary>Additional task details and research links</summary>
      <div class="stack additional">
        <label
          >Priority<select
            aria-label="Priority"
            [value]="draft().priority"
            (change)="priority($event)"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select></label
        >
        <label class="check-option"
          ><input
            type="checkbox"
            [checked]="draft().isOptional"
            (change)="patch({ isOptional: checked($event) })"
          />Optional task</label
        >
        <label
          >Expected deliverable<input
            maxlength="500"
            [value]="draft().deliverable"
            (input)="patch({ deliverable: value($event) })"
            placeholder="Defaults to the task title"
        /></label>
        <label
          >Weekly objective (optional)<select
            aria-label="Weekly objective (optional)"
            [value]="draft().objectiveId || ''"
            (change)="patch({ objectiveId: value($event) || null })"
          >
            <option value="">Independent task</option>
            @for (objective of objectives(); track objective.id) {
              <option [value]="objective.id">{{ objective.title }}</option>
            }
          </select></label
        >
        @if (suggestedGoal()) {
          <p class="muted small">
            This objective has a Research Goal. Select it below if this task should contribute; no
            link is added automatically.
          </p>
        }
        <label
          >Search Research Goals<input
            type="search"
            [value]="search()"
            (input)="search.set(value($event))"
        /></label>
        <div class="goal-options">
          @for (goal of filteredGoals(); track goal.id) {
            <label class="check-option"
              ><input
                type="checkbox"
                [checked]="draft().goalIds?.includes(goal.id)"
                [disabled]="goal.status === 'archived'"
                (change)="goalChanged(goal.id, checked($event))"
              /><span
                >{{ goal.title
                }}<small
                  >{{ goal.status
                  }}{{
                    goal.id === suggestedGoal() ? ' / proposed by selected objective' : ''
                  }}</small
                ></span
              ></label
            >
          } @empty {
            <p class="muted small">No matching Research Goals. Goal links are optional.</p>
          }
        </div>
      </div>
    </details>
  </div>`,
  styles: [
    `
      .reward-row {
        display: flex;
        gap: 16px;
        align-items: end;
        flex-wrap: wrap;
      }
      .reward-row > label {
        flex: 1;
        min-width: 120px;
      }
      .additional {
        padding-top: 14px;
      }
      .goal-options {
        max-height: 220px;
        overflow: auto;
      }
      .check-option {
        display: flex;
        gap: 9px;
        align-items: start;
        padding: 7px 0;
      }
      .check-option input {
        width: auto;
        margin-top: 4px;
      }
      .check-option small {
        display: block;
        color: var(--muted);
        font-size: 10px;
      }
      summary {
        cursor: pointer;
        color: var(--primary-text);
        font-size: 12px;
      }
    `,
  ],
})
export class TaskFields {
  readonly draft = input.required<TaskDraft>();
  readonly key = input.required<string>();
  readonly existing = input<SavedTask | null>(null);
  readonly initiallyCustom = input(false);
  readonly objectives = input<WeeklyObjective[]>([]);
  readonly goals = input<Goal[]>([]);
  readonly dateReadonly = input(false);
  readonly minDate = input('');
  readonly maxDate = input('');
  readonly changed = output<TaskDraft>();
  readonly search = signal('');
  private readonly follow = signal(true);
  readonly suggestion = computed(() => suggestedXp(this.draft().estimatedMinutes));
  readonly protectedEstimate = computed(
    () => !!this.existing() && this.existing()!.status !== TaskStatus.Pending,
  );
  readonly protectedXp = computed(
    () => this.protectedEstimate() || !!this.existing()?.firstCompletedAt,
  );
  readonly suggestedGoal = computed(
    () => this.objectives().find((item) => item.id === this.draft().objectiveId)?.goalId,
  );
  readonly filteredGoals = computed(() =>
    this.goals().filter(
      (goal) =>
        (goal.status !== GoalStatus.Archived || this.draft().goalIds?.includes(goal.id)) &&
        goal.title.toLowerCase().includes(this.search().toLowerCase()),
    ),
  );
  constructor() {
    effect(() => {
      this.key();
      this.follow.set(!this.initiallyCustom());
      this.search.set('');
    });
  }
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  checked(event: Event) {
    return (event.target as HTMLInputElement).checked;
  }
  patch(fields: Partial<TaskDraft>) {
    this.changed.emit({ ...this.draft(), ...fields });
  }
  estimate(minutes: number) {
    this.patch({
      estimatedMinutes: minutes,
      ...(this.follow() && !this.protectedXp() ? { xpReward: suggestedXp(minutes) } : {}),
    });
  }
  reward(event: Event) {
    this.follow.set(false);
    this.patch({ xpReward: Number(this.value(event)) });
  }
  useSuggestion() {
    if (!this.protectedXp()) {
      this.follow.set(true);
      this.patch({ xpReward: this.suggestion() });
    }
  }
  priority(event: Event) {
    const priority = this.value(event);
    if (priority === 'low' || priority === 'medium' || priority === 'high')
      this.patch({ priority });
  }
  goalChanged(id: string, checked: boolean) {
    this.patch({
      goalIds: checked
        ? [...new Set([...(this.draft().goalIds ?? []), id])]
        : (this.draft().goalIds ?? []).filter((value) => value !== id),
    });
  }
}
