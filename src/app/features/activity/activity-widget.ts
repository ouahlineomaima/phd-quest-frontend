import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivityData } from '../../core/services/activity.service';
import { GamificationState } from '../../core/services/gamification.service';
import { researchError } from '../../core/services/research-api';
import { Card, Loading, SectionHeading } from '../../shared/components/ui';
import { ActivityHeatmap } from '../../shared/components/activity-heatmap';
import { offsetDate } from './activity.models';
import type { ActivityMetric, ActivityRange } from './activity.models';

@Component({
  selector: 'pq-activity-widget',
  standalone: true,
  imports: [RouterLink, Card, Loading, SectionHeading, ActivityHeatmap],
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
      <p class="caption note">
        Striped: unavailable · Dotted: future. Select a day, then open Activity for details.
      </p>
    }
  </pq-card>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .widget-metrics {
        display: flex;
        gap: var(--space-4);
        margin-bottom: var(--space-12);
      }
      .widget-metrics button {
        font: inherit;
        font-size: var(--text-caption);
        background: transparent;
        border: 1px solid var(--border);
        border-radius: var(--radius-6);
        padding: var(--space-4) var(--space-12);
        color: var(--muted);
        cursor: pointer;
      }
      .widget-metrics button[aria-pressed='true'] {
        color: var(--primary-text);
        background: var(--primary-soft);
        border-color: var(--primary);
      }
      .note {
        margin-top: var(--space-8);
        line-height: 1.6;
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
