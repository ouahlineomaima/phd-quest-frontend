import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivityData } from '../../core/services/activity.service';
import { GamificationState } from '../../core/services/gamification.service';
import { researchError } from '../../core/services/research-api';
import { Card, Loading, SectionHeading } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { ActivityHeatmap } from '../../shared/components/activity-heatmap';
import { offsetDate } from './activity.models';
import type { ActivityMetric, ActivityRange } from './activity.models';

@Component({
  selector: 'pq-activity-widget',
  standalone: true,
  imports: [RouterLink, Card, Loading, SectionHeading, ActivityHeatmap, Icon],
  template: `<pq-card density="compact">
    <pq-section-heading
      title="Research consistency"
      subtitle="Last 12 weeks · retained records"
      density="compact"
    >
      <a
        class="text-link"
        routerLink="/app/activity"
        [queryParams]="selected() ? { date: selected() } : {}"
        >View activity →</a
      >
    </pq-section-heading>
    @if (streak(); as s) {
      <section class="streak-snapshot" aria-label="Research streak summary">
        <div class="streak-summary">
          <strong
            ><pq-icon name="flame" />{{
              s.streakMode === 'weekly' ? 'Weekly streak' : 'Daily streak'
            }}: {{ s.currentStreak }}
            {{
              s.streakMode === 'weekly'
                ? s.currentStreak === 1
                  ? 'week'
                  : 'weeks'
                : s.currentStreak === 1
                  ? 'day'
                  : 'days'
            }}</strong
          ><span
            >Longest {{ s.longestStreak }}
            {{
              s.streakMode === 'weekly'
                ? s.longestStreak === 1
                  ? 'week'
                  : 'weeks'
                : s.longestStreak === 1
                  ? 'day'
                  : 'days'
            }}</span
          >
        </div>
        @if (s.freezeReconciliationPending) {
          <p role="status">Updating streak history...</p>
        }
        @if (s.streakMode === 'weekly' && s.currentWeek; as week) {
          <div
            class="week-progress"
            [attr.aria-label]="
              week.activeDays + ' of ' + week.requiredDays + ' active days this week'
            "
          >
            @for (i of marks.slice(0, week.requiredDays); track i) {
              <span [class.filled]="i < week.activeDays" aria-hidden="true"></span>
            }
            <span>{{ week.activeDays }} / {{ week.requiredDays }} active days</span>
          </div>
        }
        <div class="snapshot-rest">
          <span aria-hidden="true">
            @for (i of marks.slice(0, s.restDays ?? 0); track i) {
              <pq-icon name="coffee" [class.used]="i >= (s.remainingRestDays ?? 0)" />
            }</span
          ><span
            >{{ s.remainingRestDays ?? 0 }} of {{ s.restDays ?? 0 }} rest days remaining this
            week</span
          >
        </div>
      </section>
    }
    <div class="widget-metrics" role="group" aria-label="Dashboard activity metric">
      @for (tab of tabs; track tab.value) {
        <button
          type="button"
          [attr.aria-pressed]="metric() === tab.value"
          (click)="metric.set(tab.value)"
        >
          {{ tab.label }}
        </button>
      }
    </div>
    @if (loading()) {
      <pq-loading label="Loading recent activity" />
    }
    @if (error()) {
      <p class="caption" role="alert">
        {{ error() }}
        <button class="text-link" type="button" (click)="api.invalidate()">Retry</button>
      </p>
    }
    @if (data(); as range) {
      <pq-activity-heatmap
        [days]="range.days"
        [metric]="metric()"
        [today]="range.meta.today"
        [selected]="selected()"
        [compact]="true"
        label="Last 12 weeks of research activity"
        (dateSelected)="selected.set($event)"
      />
    }
  </pq-card>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .streak-snapshot {
        margin-block: var(--space-12);
        font-size: var(--text-caption);
      }
      .streak-summary,
      .snapshot-rest,
      .week-progress {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        flex-wrap: wrap;
        margin-block: var(--space-8);
      }
      .streak-summary {
        justify-content: space-between;
      }
      .streak-summary strong,
      .snapshot-rest > span {
        display: flex;
        gap: var(--space-4);
        align-items: center;
      }
      .streak-summary > span,
      .snapshot-rest {
        color: var(--muted);
      }
      pq-icon {
        width: var(--icon-sm);
        height: var(--icon-sm);
      }
      .snapshot-rest pq-icon {
        color: var(--primary-text);
      }
      .snapshot-rest .used {
        opacity: 0.35;
        color: var(--muted);
      }
      .week-progress > span:empty {
        width: 12px;
        height: 12px;
        border: 1px solid var(--border);
        border-radius: 50%;
      }
      .week-progress .filled {
        background: var(--success);
        border-color: var(--success);
      }
      .widget-metrics {
        display: flex;
        justify-content: flex-end;
        gap: 2px;
        margin-bottom: var(--space-12);
      }
      .widget-metrics button {
        font: inherit;
        font-size: 10.5px;
        background: transparent;
        border: 1px solid var(--border);
        border-radius: var(--radius-6);
        padding: var(--space-4) var(--space-8);
        min-height: 28px;
        color: var(--muted);
        cursor: pointer;
      }
      .widget-metrics button[aria-pressed='true'] {
        color: var(--primary-text);
        background: var(--primary-soft);
        border-color: var(--primary);
      }
      .text-link {
        font-size: var(--text-caption);
      }
    `,
  ],
})
export class ActivityWidget {
  readonly api = inject(ActivityData);
  private readonly player = inject(GamificationState);
  readonly streak = computed(() => this.player.summary());
  readonly marks = [0, 1, 2, 3, 4, 5, 6];
  private readonly today = computed(() => this.player.summary()?.todayActivity.date);
  readonly data = signal<ActivityRange | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly selected = signal('');
  readonly metric = signal<ActivityMetric>('xp');
  readonly tabs: { value: ActivityMetric; label: string }[] = [
    { value: 'xp', label: 'XP' },
    { value: 'tasks', label: 'Tasks' },
    { value: 'focus', label: 'Focus' },
  ];
  constructor() {
    effect((onCleanup) => {
      this.api.revision();
      const today = this.today();
      if (!today) return;
      const request = untracked(() => {
        this.data.set(null);
        this.loading.set(true);
        this.error.set('');
        return this.api.daily(offsetDate(today, -83), today).subscribe({
          next: (range) => {
            this.data.set(range);
            this.loading.set(false);
          },
          error: (error: unknown) => {
            this.error.set(researchError(error));
            this.loading.set(false);
          },
        });
      });
      onCleanup(() => request.unsubscribe());
    });
  }
}
