import { Component, input, output } from '@angular/core';
import { GoalType } from '../../shared/models/domain.enums';
import type { LinkedTask } from '../../core/services/research-api';
import type { GoalDraft } from './goal.models';
import { canonicalWeek, weekLabel } from './goal.models';
import { TaskLinksPicker } from './task-links-picker';
@Component({
  selector: 'pq-goal-fields',
  standalone: true,
  imports: [TaskLinksPicker],
  template: `<div class="stack compact-form">
    <div class="form-grid">
      @if (!lockedWeek()) {
        <label
          >Goal type<select
            aria-label="Goal type"
            [value]="draft().scope"
            (change)="typeChanged($event)"
          >
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="research">Research</option>
          </select></label
        >
      }
      @if (draft().scope === types.Weekly) {
        @if (!lockedWeek()) {
          <label
            >Choose a date in the goal week<input
              type="date"
              required
              min="1900-01-01"
              max="9999-12-31"
              [value]="draft().weekId || ''"
              (input)="patch({ weekId: canonical(value($event)) })"
          /></label>
        }
        <p class="period muted small">
          Weekly Goal · Sunday–Saturday · {{ week(lockedWeek() || draft().weekId || '') }}
        </p>
      } @else if (draft().scope === types.Monthly) {
        <label
          >Goal month<input
            type="month"
            required
            min="1900-01"
            max="9999-12"
            [value]="draft().month || ''"
            (input)="patch({ month: value($event) })"
        /></label>
      }
    </div>
    <label
      >Goal title<input
        required
        maxlength="300"
        [value]="draft().title"
        (input)="patch({ title: value($event) })" /></label
    ><label
      >Description<textarea
        rows="2"
        maxlength="2000"
        [value]="draft().description || ''"
        (input)="patch({ description: value($event) })"
      ></textarea></label
    ><label
      >Expected deliverable<input
        maxlength="500"
        [value]="draft().deliverable || ''"
        (input)="patch({ deliverable: value($event) })"
    /></label>
    <details>
      <summary>Deadline and research context (optional)</summary>
      <div class="form-grid">
        <label
          >Due date (optional)<input
            type="date"
            min="1900-01-01"
            max="9999-12-31"
            [value]="draft().targetDate || ''"
            (input)="patch({ targetDate: value($event) || null })" /></label
        ><label
          >Related plan week (optional, existing plan)<input
            type="date"
            [value]="draft().relatedWeekId || ''"
            (input)="patch({ relatedWeekId: value($event) || null })" /></label
        ><label
          >Related roadmap level (optional)<input
            type="number"
            min="0"
            max="12"
            step="1"
            [value]="draft().relatedRoadmapLevel ?? ''"
            (input)="levelChanged($event)"
        /></label>
        <p class="small muted">
          A deadline is independent of goal period membership. A roadmap level reference does not
          link or validate checkpoints.
        </p>
      </div>
    </details>
    @if (showActivities()) {
      <pq-task-links-picker
        [active]="true"
        [selected]="draft().linkedTaskIds || []"
        [existing]="existingTasks()"
        [period]="draft()"
        (changed)="patch({ linkedTaskIds: $event })"
      />
      <p class="muted small">
        Out-of-period activities require an explicit eligible promotion during review. Completing
        tasks never validates a goal automatically.
      </p>
    }
  </div>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      summary {
        font-size: 12px;
        cursor: pointer;
        color: var(--primary-text);
        margin-bottom: 12px;
      }
      .period {
        padding: 8px;
        border-radius: 8px;
        background: var(--primary-soft);
      }
      .stack {
        gap: var(--space-12);
      }
      .form-grid {
        align-items: start;
      }
    `,
  ],
})
export class GoalFields {
  readonly draft = input.required<GoalDraft>();
  readonly lockedWeek = input('');
  readonly defaultDate = input('');
  readonly showActivities = input(false);
  readonly existingTasks = input<LinkedTask[]>([]);
  readonly changed = output<GoalDraft>();
  readonly types = GoalType;
  readonly canonical = canonicalWeek;
  readonly week = weekLabel;
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  patch(fields: Partial<GoalDraft>) {
    this.changed.emit({ ...this.draft(), ...fields });
  }
  typeChanged(event: Event) {
    const scope = Object.values(GoalType).find((value) => String(value) === this.value(event));
    if (scope)
      this.patch({
        scope,
        weekId:
          scope === GoalType.Weekly
            ? this.draft().weekId || canonicalWeek(this.defaultDate())
            : null,
        month:
          scope === GoalType.Monthly ? this.draft().month || this.defaultDate().slice(0, 7) : null,
      });
  }
  levelChanged(event: Event) {
    const value = this.value(event);
    this.patch({ relatedRoadmapLevel: value === '' ? null : Number(value) });
  }
}
