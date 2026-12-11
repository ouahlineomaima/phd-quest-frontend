import { TaskStatus } from '../../../shared/models/domain.enums';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { DurationInput } from './duration-input';
import type { GoalChoice } from '../../goals/goal.models';
import { GoalPicker } from '../../goals/goal-picker';
import { Disclosure } from '../../../shared/components/disclosure';
import { Switch } from '../../../shared/components/switch';
import type { SavedTask } from '../models/weekly-plan.models';
import type { TaskDraft } from '../models/planning.models';
import { suggestedXp } from '../models/planning.models';
@Component({
  selector: 'pq-task-fields',
  standalone: true,
  imports: [DurationInput, GoalPicker, Disclosure, Switch],
  template: `<div class="stack compact-form">
    <label
      >Task title<input
        [name]="prefix() + '.title'"
        required
        maxlength="160"
        [value]="draft().title"
        (input)="patch({ title: value($event) })"
    /></label>
    <div class="form-grid">
      <div class="scheduled-field">
        <label
          >Scheduled date<input
            [name]="prefix() + '.date'"
            type="date"
            required
            [value]="draft().date"
            [readOnly]="dateReadonly()"
            [min]="minDate()"
            [max]="maxDate()"
            [attr.aria-describedby]="'task-date-help-' + key()"
            (input)="patch({ date: value($event) })"
        /></label>
        <p class="date-help" [id]="'task-date-help-' + key()">
          {{
            dateReadonly()
              ? 'Use Reschedule Task to change its date safely.'
              : 'Choose the day for this task.'
          }}
        </p>
      </div>
      <pq-duration-input
        [compact]="true"
        [fieldName]="prefix() + '.estimatedMinutes'"
        [value]="draft().estimatedMinutes"
        [disabled]="protectedEstimate()"
        (changed)="estimate($event)"
      />
    </div>
    @if (protectedEstimate()) {
      <p class="muted small">The task is no longer pending; its estimated duration is protected.</p>
    }
    <div class="reward-row">
      <label
        >XP reward<input
          [name]="prefix() + '.xpReward'"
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
        [name]="prefix() + '.description'"
        rows="2"
        maxlength="2000"
        [value]="draft().description || ''"
        (input)="patch({ description: value($event) })"
      ></textarea>
    </label>
    <details pqDisclosure>
      <summary>
        Contributing goals
        <span class="disclosure-count">{{ draft().goalIds?.length || 0 }} selected</span>
      </summary>
      <div class="pq-disclosure-body">
        <pq-goal-picker
          [embedded]="true"
          [scrollable]="false"
          [goals]="goals()"
          [disabled]="draft().goalIds === undefined"
          [selected]="draft().goalIds"
          [date]="draft().date"
          (changed)="patch({ goalIds: $event })"
        />
      </div>
    </details>
    <details pqDisclosure>
      <summary>Additional task details</summary>
      <div class="stack pq-disclosure-body">
        <label
          >Priority<select
            [name]="prefix() + '.priority'"
            aria-label="Priority"
            [value]="draft().priority"
            (change)="priority($event)"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select></label
        >
        <pq-switch
          label="Optional task"
          [checked]="draft().isOptional"
          (changed)="patch({ isOptional: $event })"
        />
        <label
          >Expected deliverable<input
            [name]="prefix() + '.deliverable'"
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
      .date-help {
        margin-top: 6px;
        color: var(--muted);
        font-size: var(--text-caption);
        font-weight: 400;
        line-height: 1.5;
      }
      .scheduled-field {
        padding-top: calc(var(--text-caption) * 1.6 + 6px);
      }
      .scheduled-field input {
        height: max(var(--control-md), calc(1.6em + 18px));
      }
      @media (max-width: 600px) {
        .scheduled-field input {
          height: max(var(--control-touch), calc(1.6em + 18px));
        }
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
    `,
  ],
})
export class TaskFields {
  readonly draft = input.required<TaskDraft>();
  readonly prefix = input('task');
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
