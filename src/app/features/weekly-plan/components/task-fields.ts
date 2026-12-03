import { TaskStatus } from '../../../shared/models/domain.enums';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { DurationInput } from './duration-input';
import type { GoalChoice } from '../../goals/goal.models';
import { GoalPicker } from '../../goals/goal-picker';
import type { SavedTask } from '../models/weekly-plan.models';
import type { TaskDraft } from '../models/planning.models';
import { suggestedXp } from '../models/planning.models';
@Component({
  selector: 'pq-task-fields',
  standalone: true,
  imports: [DurationInput, GoalPicker],
  template: `<div class="stack compact-form">
    <label
      >Task title<input
        required
        maxlength="160"
        [value]="draft().title"
        (input)="patch({ title: value($event) })"
    /></label>
    <div class="form-grid">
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
      <pq-duration-input
        [value]="draft().estimatedMinutes"
        [disabled]="protectedEstimate()"
        (changed)="estimate($event)"
      />
    </div>
    @if (dateReadonly()) {
      <p class="muted small">Use Reschedule Task to change its date safely.</p>
    }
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
        rows="2"
        maxlength="2000"
        [value]="draft().description || ''"
        (input)="patch({ description: value($event) })"
      ></textarea>
    </label>
    <pq-goal-picker
      [scrollable]="false"
      [goals]="goals()"
      [selected]="draft().goalIds"
      [date]="draft().date"
      (changed)="patch({ goalIds: $event })"
    />
    <details>
      <summary>Additional task details</summary>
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
      .stack {
        gap: var(--space-12);
      }
      .form-grid {
        align-items: start;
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
  readonly goals = input<GoalChoice[]>([]);
  readonly dateReadonly = input(false);
  readonly minDate = input('');
  readonly maxDate = input('');
  readonly changed = output<TaskDraft>();
  private readonly follow = signal(true);
  readonly suggestion = computed(() => suggestedXp(this.draft().estimatedMinutes));
  readonly protectedEstimate = computed(
    () => !!this.existing() && this.existing()!.status !== TaskStatus.Pending,
  );
  readonly protectedXp = computed(
    () => this.protectedEstimate() || !!this.existing()?.firstCompletedAt,
  );
  constructor() {
    effect(() => {
      this.key();
      this.follow.set(!this.initiallyCustom());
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
}
