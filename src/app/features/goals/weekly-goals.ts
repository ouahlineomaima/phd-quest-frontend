import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Goal } from '../../core/services/research-api';
import { GoalType } from '../../shared/models/domain.enums';
import { Card, Loading } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Notification } from '../../shared/components/notification';
import { GoalCard } from './goal-card';
import { scopeOf, weekLabel } from './goal.models';
import { PlanningApi } from '../weekly-plan/services/planning-api';
@Component({
  selector: 'pq-weekly-goals',
  standalone: true,
  imports: [Card, GoalCard, Icon, RouterLink, Notification, Loading],
  template: `<pq-card density="compact"
    ><header class="goals-heading">
      <div>
        <h2>Weekly goals</h2>
        <p>
          {{ week(weekId()) }} · {{ weekly().length }} goal{{ weekly().length === 1 ? '' : 's' }}
        </p>
      </div>
      <button
        type="button"
        class="button small create-outline"
        [disabled]="!weekId()"
        (click)="add()"
      >
        <pq-icon name="plus" />Add goal
      </button>
    </header>
    @if (error()) {
      <pq-notification [message]="error()" /><button
        type="button"
        class="text-link"
        (click)="retry.emit()"
      >
        Retry goals
      </button>
    }
    @if (loading()) {
      <pq-loading label="Refreshing goals" />
    }
    <div class="goal-list">
      @for (goal of weekly(); track goal.id) {
        <pq-goal-card [goal]="goal" [compact]="true" />
      } @empty {
        @if (!loading()) {
          <p class="muted small empty-goals">
            No Weekly Goals for this period yet. Add an outcome now; tasks can follow later.
          </p>
        }
      }
    </div>
    @if (broader().length) {
      <details class="broader-goals">
        <summary>
          Broader contributing goals
          <span>{{ broader().length }} goal{{ broader().length === 1 ? '' : 's' }}</span>
        </summary>
        <p class="muted small">
          Overall goal progress. Tasks scheduled in this week contribute to these broader outcomes.
        </p>
        <div class="goal-list">
          @for (goal of broader(); track goal.id) {
            <pq-goal-card [goal]="goal" />
          }
        </div>
      </details>
    }
    <a
      class="text-link all-goals"
      routerLink="/app/goals"
      [queryParams]="{ scope: 'weekly', weekId: weekId(), status: '' }"
      >View all goals <pq-icon name="arrow" /></a
  ></pq-card>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .goals-heading {
        display: flex;
        align-items: start;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .goals-heading > div {
        min-width: 0;
      }
      .goals-heading h2 {
        font-size: 15px;
      }
      .goals-heading p {
        font-size: 10px;
        color: var(--muted);
        line-height: 1.7;
        margin-top: 5px;
      }
      .goals-heading .button {
        flex-shrink: 0;
        min-height: 32px;
        padding: 6px 10px;
        font-size: 10px;
      }
      .goals-heading .button pq-icon {
        width: 13px;
        height: 13px;
      }
      .goal-list {
        display: grid;
        gap: 10px;
      }
      .empty-goals {
        padding: 10px 0;
        line-height: 1.8;
      }
      .broader-goals {
        margin-top: 12px;
        border-top: 1px solid var(--border);
        padding-top: 15px;
      }
      .broader-goals summary {
        cursor: pointer;
        font-size: 11px;
        font-weight: 600;
      }
      .broader-goals summary span {
        float: right;
        font-weight: 400;
        color: var(--muted);
      }
      .broader-goals p {
        margin: 12px 0;
        line-height: 1.7;
      }
      .all-goals {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        font-size: 11px;
        margin-top: 12px;
        padding-top: 8px;
        border-top: 1px solid var(--border);
      }
      .all-goals pq-icon {
        width: 14px;
        height: 14px;
      }
    `,
  ],
})
export class WeeklyGoals {
  readonly weekId = input.required<string>();
  readonly goals = input<Goal[]>([]);
  readonly loading = input(false);
  readonly error = input('');
  readonly retry = output<void>();
  readonly week = weekLabel;
  private readonly planning = inject(PlanningApi);
  readonly weekly = computed(() =>
    this.goals().filter(
      (goal) => scopeOf(goal) === GoalType.Weekly && goal.weekId === this.weekId(),
    ),
  );
  readonly broader = computed(() =>
    this.goals().filter(
      (goal) =>
        scopeOf(goal) !== GoalType.Weekly &&
        (goal.linkedTasks ?? []).some((task) => task.weekId === this.weekId()),
    ),
  );
  add() {
    this.planning.open('create-goal', { date: this.weekId(), goalScope: GoalType.Weekly });
  }
}
