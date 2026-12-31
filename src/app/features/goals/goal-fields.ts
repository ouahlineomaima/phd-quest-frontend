import { Component, input, output } from '@angular/core';
import { GoalType } from '../../shared/models/domain.enums';
import type { LinkedTask, ResearchLevel } from '../../core/services/research-api';
import { researchDate } from '../../shared/formatting/research-format';
import type { GoalDraft } from './goal.models';
import { canonicalWeek, weekLabel } from './goal.models';
import { TaskLinksPicker } from './task-links-picker';
import { Disclosure } from '../../shared/components/disclosure';
import { CheckpointPicker } from '../../shared/components/checkpoint-picker';
@Component({
  selector: 'pq-goal-fields',
  standalone: true,
  imports: [TaskLinksPicker, Disclosure, CheckpointPicker],
  template: `<div class="stack compact-form">
    <div class="form-grid">
      @if (!lockedWeek()) {
        <label
          >Goal type<select
            [name]="prefix() + '.scope'"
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
              [name]="prefix() + '.weekId'"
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
            [name]="prefix() + '.month'"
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
        [name]="prefix() + '.title'"
        required
        maxlength="300"
        [value]="draft().title"
        (input)="patch({ title: value($event) })" /></label
    ><label
      >Description<textarea
        [name]="prefix() + '.description'"
        rows="2"
        maxlength="2000"
        [value]="draft().description || ''"
        (input)="patch({ description: value($event) })"
      ></textarea></label
    ><label
      >Expected deliverable<input
        [name]="prefix() + '.deliverable'"
        maxlength="500"
        [value]="draft().deliverable || ''"
        (input)="patch({ deliverable: value($event) })"
    /></label>
    <details pqDisclosure>
      <summary>Deadline and research context (optional)</summary>
      <div class="form-grid pq-disclosure-body">
        <label
          >Due date (optional)<input
            [name]="prefix() + '.targetDate'"
            type="date"
            min="1900-01-01"
            max="9999-12-31"
            [value]="draft().targetDate || ''"
            (input)="patch({ targetDate: value($event) || null })" /></label
        ><label
          >Related plan week (optional, existing plan)<input
            [name]="prefix() + '.relatedWeekId'"
            type="date"
            [value]="draft().relatedWeekId || ''"
            (input)="patch({ relatedWeekId: value($event) || null })" /></label
        ><label
          >Related roadmap level (optional)<select
            aria-label="Related roadmap level (optional)"
            [name]="prefix() + '.relatedRoadmapLevel'"
            [value]="draft().relatedRoadmapLevel ?? ''"
            (change)="levelChanged($event)"
          >
            <option value="">No related level</option>
            @if (
              draft().relatedRoadmapLevel !== null &&
              draft().relatedRoadmapLevel !== undefined &&
              !levelExists(draft().relatedRoadmapLevel!)
            ) {
              <option [value]="draft().relatedRoadmapLevel">
                Current level {{ draft().relatedRoadmapLevel }} (unavailable)
              </option>
            }
            @for (level of levels(); track level.id) {
              <option [value]="level.levelNumber">
                {{ level.levelNumber === 0 ? 'Preparation Camp' : 'Level ' + level.displayNumber }}
                ·
                {{ level.title }}
              </option>
            }
          </select></label
        >
        <p class="small muted">
          A deadline is independent of goal period membership. A roadmap level reference does not
          link or validate checkpoints.
        </p>
      </div>
    </details>
    @if (showCheckpoints()) {
      <details pqDisclosure>
        <summary>Linked checkpoints · {{ checkpointSelection().length }}</summary>
        <div class="pq-disclosure-body stack">
          @if (checkpointEditingReady()) {
            <pq-checkpoint-picker
              [levels]="levels()"
              [selected]="checkpointSelection()"
              [blocked]="unavailableCheckpoints()"
              (changed)="checkpointsChanged.emit($event)"
            />
          } @else {
            <p class="muted small">Load the roadmap to edit checkpoint links.</p>
          }
        </div>
      </details>
    }
    @if (showActivities()) {
      <details pqDisclosure>
        <summary>
          Linked tasks
          <span class="disclosure-count">{{ draft().linkedTaskIds?.length || 0 }} selected</span>
        </summary>
        <div class="pq-disclosure-body">
          <pq-task-links-picker
            [active]="true"
            [selected]="draft().linkedTaskIds || []"
            [existing]="existingTasks()"
            [period]="draft()"
            (changed)="patch({ linkedTaskIds: $event })"
          />
          <p class="muted small">
            Out-of-period activities require an explicit eligible promotion during review.
            Completing tasks never validates a goal automatically.
          </p>
        </div>
      </details>
    }
  </div>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .period {
        grid-column: 1/-1;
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
      .form-grid > label:only-child {
        grid-column: 1/-1;
      }
    `,
  ],
})
export class GoalFields {
  readonly draft = input.required<GoalDraft>();
  readonly prefix = input('goal');
  readonly lockedWeek = input('');
  readonly defaultDate = input('');
  readonly showActivities = input(false);
  readonly showCheckpoints = input(false);
  readonly checkpointEditingReady = input(false);
  readonly checkpointSelection = input<string[]>([]);
  readonly checkpointsChanged = output<string[]>();
  unavailableCheckpoints() {
    return this.levels().flatMap((level) =>
      level.checkpoints
        .filter((cp) => !cp.checkpointIdentity)
        .map((cp) => level.levelNumber + ':' + cp.id),
    );
  }
  readonly existingTasks = input<LinkedTask[]>([]);
  readonly levels = input<ResearchLevel[]>([]);
  readonly dateLabel = researchDate;
  levelExists(number: number) {
    return this.levels().some((level) => level.levelNumber === number);
  }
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
    const level = this.levels().find((level) => level.levelNumber === Number(value));
    this.patch({
      relatedRoadmapLevel: value === '' ? null : Number(value),
      relatedRoadmapLevelId: value === '' ? null : level?.id,
    });
  }
}
