import { Component, computed, inject, input } from '@angular/core';
import type { Goal } from '../../core/services/research-api';
import { GoalStatus, GoalType } from '../../shared/models/domain.enums';
import { ActionMenu } from '../../shared/components/action-menu';
import type { MenuAction } from '../../shared/components/action-menu';
import { Icon } from '../../shared/components/icon/icon';
import { Progress } from '../../shared/components/ui';
import { PlanningApi } from '../weekly-plan/services/planning-api';
import { scopeOf, goalPeriod, goalTypeLabel } from './goal.models';
import { researchDate } from '../../shared/formatting/research-format';
@Component({
  selector: 'pq-goal-card',
  standalone: true,
  imports: [ActionMenu, Icon, Progress],
  template: `<article
    class="goal-card"
    [class.compact]="compact()"
    [class.monthly]="scope() === types.Monthly"
    [class.research]="scope() === types.Research"
  >
    <header>
      <pq-icon
        [name]="compact() ? 'target' : scope() === types.Research ? 'graduation' : 'calendar'"
      />
      <div>
        <h3>{{ goal().title }}</h3>
        <div class="goal-context">
          <span class="scope-label">{{ scopeLabel(scope()) }}</span>
          @if (contextLabel()) {
            <span>{{ contextLabel() }}</span>
          }
        </div>
      </div>
      <pq-action-menu label="Goal actions" [actions]="actions()" (chosen)="action($event)" />
    </header>
    @if (goal().progress?.mode === 'linked') {
      <p class="task-summary">
        {{ goal().progress!.completed }}/{{ goal().progress!.total }} linked tasks completed
      </p>
      <div class="progress-row">
        <pq-progress
          [value]="goal().progress!.percentage ?? 0"
          tone="success"
          label="Linked task completion"
        /><strong>{{ goal().progress!.percentage }}%</strong>
      </div>
    } @else {
      <p class="task-summary">Manual goal · no contributing tasks yet</p>
    }
    <footer>
      <span [class.validated]="goal().status !== statuses.Archived && !!goal().completedAt">{{
        goal().status === statuses.Archived
          ? 'Archived'
          : goal().completedAt
            ? 'Goal validated'
            : goal().progress?.percentage === 100
              ? 'Ready for validation'
              : 'Goal not yet validated'
      }}</span><button type="button" class="text-link" (click)="planning.showGoal(goal())">
        View details<pq-icon name="chevron" />
      </button>
    </footer>
  </article>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .goal-card {
        border: 1px solid var(--border);
        border-radius: 12px;
        background: var(--surface);
        padding: 16px;
      }
      .goal-card header {
        display: flex;
        align-items: start;
        gap: 10px;
      }
      .goal-card header > pq-icon {
        color: var(--primary-text);
        width: 19px;
        height: 19px;
        margin-top: 2px;
      }
      .goal-card header > div {
        flex: 1;
        min-width: 0;
      }
      .goal-card h3 {
        font-size: var(--text-body);
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .goal-context {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-8);
        font-size: var(--text-caption);
        color: var(--muted);
        margin-top: 4px;
        overflow-wrap: anywhere;
      }
      .goal-card .task-summary {
        font-size: 11px;
        color: var(--muted);
        margin: 10px 0;
      }
      .progress-row {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .progress-row pq-progress {
        flex: 1;
        min-width: 0;
      }
      .progress-row strong {
        font-size: 11px;
        color: var(--success);
      }
      .scope-label {
        display: inline-block;
        font-size: var(--text-caption);
        color: var(--primary-text);
        background: var(--primary-soft);
        border-radius: var(--radius-6);
        padding: 0 var(--space-8);
      }
      .monthly .scope-label {
        color: var(--accent);
        background: var(--accent-soft);
      }
      .research .scope-label {
        color: var(--xp-gold);
        background: var(--gold-soft);
      }
      footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: 12px;
        font-size: 10px;
        color: var(--muted);
      }
      footer .text-link {
        border: 0;
        background: transparent;
        padding: 0;
        color: var(--primary-text);
        font-family: inherit;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 10px;
        white-space: nowrap;
      }
      footer pq-icon {
        width: 12px;
        height: 12px;
      }
      .validated {
        color: var(--success);
      }
      .monthly header > pq-icon {
        color: var(--accent);
      }
      .research header > pq-icon {
        color: var(--xp-gold);
      }
      .compact {
        padding: 10px;
        background: var(--background);
      }
      .compact .task-summary {
        margin: 6px 0;
      }
      .compact footer {
        margin-top: 8px;
      }
    `,
  ],
})
export class GoalCard {
  readonly goal = input.required<Goal>();
  readonly compact = input(false);
  readonly planning = inject(PlanningApi);
  readonly types = GoalType;
  readonly statuses = GoalStatus;
  readonly period = goalPeriod;
  readonly scopeLabel = goalTypeLabel;
  readonly scope = computed(() => scopeOf(this.goal()));
  readonly contextLabel = computed(() =>
    this.scope() === GoalType.Research
      ? this.goal().targetDate
        ? 'Due ' + researchDate(this.goal().targetDate!)
        : ''
      : goalPeriod(this.goal()),
  );
  readonly actions = computed<MenuAction[]>(() => [
    { id: 'details', label: 'View details', icon: 'info' },
    ...(this.goal().status === GoalStatus.Archived
      ? []
      : [
          { id: 'edit', label: 'Edit goal', icon: 'edit' },
          { id: 'links', label: 'Link activities', icon: 'target' },
          {
            id: this.goal().completedAt ? 'reopen' : 'complete',
            label: this.goal().completedAt ? 'Reopen goal' : 'Validate goal',
            icon: 'check',
          },
          { id: 'archive', label: 'Archive goal', icon: 'archive', danger: true },
        ]),
  ]);
  action(action: string) {
    if (action === 'details') this.planning.showGoal(this.goal());
    else if (action === 'edit' || action === 'links')
      this.planning.open('edit-goal', { goal: this.goal(), linksOnly: action === 'links' });
    else if (action === 'complete' || action === 'reopen' || action === 'archive')
      this.planning.open('goal-action', { goal: this.goal(), goalAction: action });
  }
}
