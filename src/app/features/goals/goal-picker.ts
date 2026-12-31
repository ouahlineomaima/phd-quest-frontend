import { Component, computed, input, output, signal } from '@angular/core';
import { GoalStatus } from '../../shared/models/domain.enums';
import { Icon } from '../../shared/components/icon/icon';
import { goalFitsDate, goalPeriod, scopeOf, goalTypeLabel } from './goal.models';
import type { GoalChoice } from './goal.models';
@Component({
  selector: 'pq-goal-picker',
  standalone: true,
  imports: [Icon],
  template: `<section
    class="stack goal-picker"
    [class.embedded]="embedded()"
    [attr.aria-label]="
      context() === 'resource'
        ? 'Resource goal mapping'
        : context() === 'meeting'
          ? 'Meeting goals'
          : context() === 'skill'
            ? 'Skill goals'
            : context() === 'checkpoint'
              ? 'Checkpoint goals'
              : 'Contributing goals'
    "
  >
    @if (!embedded()) {
      <div>
        <h3>Contributing goals</h3>
        <p class="muted small">Select the goals this task helps achieve. Links are optional.</p>
      </div>
    }
    <label
      >Search goals<input
        type="search"
        [disabled]="disabled()"
        [value]="search()"
        (input)="search.set(value($event))"
        (keydown.enter)="$event.preventDefault()"
    /></label>
    <div class="filter-chips" role="group" aria-label="Contributing goal type filters">
      @for (option of types; track option.value) {
        <button
          type="button"
          [disabled]="disabled()"
          [attr.aria-pressed]="type() === option.value"
          (click)="type.set(option.value)"
        >
          {{ option.label }}
        </button>
      }
    </div>
    <div
      class="goal-options"
      [style.max-height]="scrollable() ? '240px' : 'none'"
      [style.overflow]="scrollable() ? 'auto' : 'visible'"
    >
      @for (goal of filtered(); track goal.id) {
        <label class="goal-option"
          ><input
            [type]="single() ? 'radio' : 'checkbox'"
            [attr.name]="single() ? radioName() : null"
            [attr.data-goal-id]="goal.id"
            [checked]="selected()?.includes(goal.id)"
            [disabled]="disabled() || (goal.status === archived && context() === 'task')"
            (change)="toggle(goal.id, $event)"
          /><pq-icon name="target" /><span
            ><strong>{{ goal.title }}</strong
            ><small
              >{{ scope(goal) }} Goal · {{ period(goal)
              }}{{ goal.status ? ' · ' + goal.status : '' }}</small
            >
            @if (context() !== 'task') {
              <small>{{
                goal.progress?.mode === 'linked'
                  ? goal.progress!.percentage + '% task completion'
                  : goal.completedAt
                    ? context() === 'checkpoint'
                      ? 'Validated goal'
                      : 'Manually validated goal'
                    : context() === 'checkpoint'
                      ? 'Goal not validated'
                      : 'Manual goal · not validated'
              }}</small>
            }
            @if (date() && !fits(goal, date())) {
              <small class="promotion-note"
                >Outside this period — review explicit promotion before saving</small
              >
            }
          </span></label
        >
      } @empty {
        <p class="muted small">
          {{
            context() === 'resource'
              ? 'No existing goals match. Resource linking cannot create goals.'
              : 'No matching goals. You can create one from Quick create.'
          }}
        </p>
      }
    </div>
    <p class="muted small">
      {{ selected()?.length || 0 }}
      {{ context() !== 'task' ? 'linked' : 'contributing' }} goal{{
        selected()?.length === 1 ? '' : 's'
      }}
      selected
    </p>
  </section>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .goal-picker {
        padding: 16px;
        border: 1px solid var(--border);
        border-radius: 12px;
      }
      .goal-picker.embedded {
        padding: 0;
        border: 0;
        gap: var(--space-12);
      }
      .goal-picker h3 {
        font-size: 13px;
      }
      .goal-options {
        display: grid;
        gap: 6px;
        max-height: 240px;
        overflow: auto;
      }
      .goal-option {
        display: flex;
        align-items: start;
        gap: 10px;
        padding: 10px;
        border-radius: 8px;
        background: var(--surface-raised);
      }
      .goal-option input {
        width: auto;
        margin-top: 3px;
      }
      .goal-option pq-icon {
        color: var(--primary-text);
        width: 16px;
        height: 16px;
        margin-top: 2px;
      }
      .goal-option span {
        min-width: 0;
      }
      .goal-option strong {
        font-size: 12px;
        overflow-wrap: anywhere;
      }
      .goal-option small {
        display: block;
        font-size: 10px;
        color: var(--muted);
        margin-top: 3px;
      }
      .goal-option .promotion-note {
        color: var(--warning);
      }
    `,
  ],
})
export class GoalPicker {
  readonly context = input<'task' | 'checkpoint' | 'skill' | 'meeting' | 'resource'>('task');
  readonly single = input(false);
  readonly radioName = input('resource-goal-choice');
  readonly embedded = input(false);
  readonly disabled = input(false);
  readonly scrollable = input(true);
  readonly goals = input<GoalChoice[]>([]);
  readonly selected = input<string[] | undefined>([]);
  readonly date = input('');
  readonly changed = output<string[]>();
  readonly search = signal('');
  readonly type = signal('');
  readonly types = [
    { value: '', label: 'All' },
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' },
    { value: 'research', label: 'Research' },
  ];
  readonly archived = GoalStatus.Archived;
  readonly period = goalPeriod;
  readonly scope = (goal: GoalChoice) => goalTypeLabel(scopeOf(goal));
  readonly fits = goalFitsDate;
  readonly filtered = computed(() =>
    this.goals()
      .filter(
        (goal) =>
          (this.context() !== 'task' ||
            goal.status !== GoalStatus.Archived ||
            this.selected()?.includes(goal.id)) &&
          (!this.type() || String(scopeOf(goal)) === this.type()) &&
          goal.title.toLowerCase().includes(this.search().trim().toLowerCase()),
      )
      .sort((a, b) => Number(goalFitsDate(b, this.date())) - Number(goalFitsDate(a, this.date()))),
  );
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  toggle(id: string, event: Event) {
    if (this.disabled()) return;
    this.changed.emit(
      (event.target as HTMLInputElement).checked
        ? this.single()
          ? [id]
          : [...new Set([...(this.selected() ?? []), id])]
        : (this.selected() ?? []).filter((value) => value !== id),
    );
  }
}
