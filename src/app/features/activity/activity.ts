import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import type { Observable } from 'rxjs';
import { ActivityData } from '../../core/services/activity.service';
import { GamificationState } from '../../core/services/gamification.service';
import { calendarDate } from '../../core/services/gamification-calendar';
import { researchError } from '../../core/services/research-api';
import { Card, EmptyState, Loading, SectionHeading, Stat } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { Pagination } from '../../shared/components/pagination';
import { StreakHistory } from './streak-history';
import { WorkloadAnalysis } from './workload-analysis';
import { ActivityHeatmap } from '../../shared/components/activity-heatmap';
import { researchDate, researchTimestamp } from '../../shared/formatting/research-format';
import {
  MONTHS,
  WEEKDAYS,
  dateWeekday,
  dayStatus,
  focusDuration,
  monthRange,
  moveMonth,
  yearChoices,
  yearRange,
} from './activity.models';
import type {
  ActivityDay,
  ActivityDetail,
  ActivityEvents,
  ActivityEventType,
  ActivityMetric,
  ActivityRange,
  ActivitySummary,
} from './activity.models';

function state<T>() {
  return { value: signal<T | null>(null), loading: signal(false), error: signal('') };
}
function validDate(value: string | null): value is string {
  return (
    !!value &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number(value.slice(0, 4)) >= 1900 &&
    Number(value.slice(0, 4)) <= 9998 &&
    Number.isFinite(Date.parse(value + 'T12:00Z')) &&
    new Date(value + 'T12:00Z').toISOString().slice(0, 10) === value
  );
}
@Component({
  selector: 'pq-activity',
  standalone: true,
  imports: [
    WorkloadAnalysis,
    Card,
    EmptyState,
    Loading,
    SectionHeading,
    Stat,
    Icon,
    Tooltip,
    Pagination,
    ActivityHeatmap,
    StreakHistory,
  ],
  templateUrl: './activity.html',
  styleUrl: './activity.scss',
})
export class Activity {
  readonly api = inject(ActivityData);
  private readonly player = inject(GamificationState);
  private readonly route = inject(ActivatedRoute);
  readonly today = signal(
    this.player.summary()?.todayActivity.date ?? calendarDate(Date.now(), 'Africa/Casablanca'),
  );
  readonly heatmapYear = signal(Number(this.today().slice(0, 4)));
  readonly calendarYear = signal(this.heatmapYear());
  readonly calendarMonth = signal(Number(this.today().slice(5, 7)) - 1);
  readonly selectedDate = signal(
    validDate(this.route.snapshot.queryParamMap.get('date'))
      ? this.route.snapshot.queryParamMap.get('date')!
      : this.today(),
  );
  readonly metric = signal<ActivityMetric>('xp');
  readonly eventType = signal<ActivityEventType>('all');
  readonly page = signal(1);
  readonly pageSize = signal(5);
  readonly year = state<{ summary: ActivitySummary; range: ActivityRange }>();
  readonly calendar = state<ActivityRange>();
  readonly week = state<ActivityRange>();
  readonly detail = state<ActivityDetail>();
  readonly events = state<ActivityEvents>();
  private readonly weekBounds = signal('');
  readonly months = MONTHS;
  readonly weekdays = WEEKDAYS;
  readonly eventTypes: { value: ActivityEventType; label: string }[] = [
    { value: 'all', label: 'All events' },
    { value: 'xp', label: 'XP earnings' },
    { value: 'task', label: 'First task completions' },
    { value: 'focus', label: 'Completed Focus' },
    { value: 'goal', label: 'Goal validations' },
    { value: 'checkpoint', label: 'Checkpoint validations' },
  ];
  readonly metrics: { value: ActivityMetric; label: string }[] = [
    { value: 'xp', label: 'XP earned' },
    { value: 'tasks', label: 'Tasks' },
    { value: 'focus', label: 'Focus' },
  ];
  readonly date = researchDate;
  readonly duration = focusDuration;
  readonly status = dayStatus;
  readonly heatmapYears = computed(() => yearChoices(this.today()));
  readonly calendarYears = this.heatmapYears;
  readonly minYear = computed(() => this.heatmapYears()[0]);
  readonly maxYear = computed(() => this.heatmapYears()[40]);
  readonly calendarPadding = computed(() =>
    Array.from(
      { length: dateWeekday(monthRange(this.calendarYear(), this.calendarMonth()).from) },
      (_, i) => i,
    ),
  );
  readonly stats = computed(() => {
    const summary = this.year.value()?.summary;
    return [
      {
        label: 'Current streak',
        value: summary ? String(summary.streak.currentStreak) : '—',
        note: summary?.streak.mode === 'weekly' ? 'Weekly streak' : 'Daily streak',
        icon: 'flame',
        tone: 'gold' as const,
      },
      {
        label: 'Longest streak',
        value: summary ? String(summary.streak.longestStreak) : '—',
        note:
          summary?.streak.mode === 'weekly'
            ? 'Best in current weekly segment'
            : 'Best in current daily segment',
        icon: 'trophy',
        tone: 'primary' as const,
      },
      {
        label: 'Active days',
        value: summary ? String(summary.consistency.activeDays) : '—',
        note: `Streak-eligible days in ${this.heatmapYear()}`,
        icon: 'calendar',
        tone: 'success' as const,
      },
      {
        label: 'Consistency',
        value: summary?.consistency.percentage == null ? '—' : summary.consistency.percentage + '%',
        note: summary
          ? `${summary.consistency.activeDays} of ${summary.consistency.eligibleDays} eligible days in ${this.heatmapYear()}`
          : 'Selected-year consistency',
        icon: 'target',
        tone: 'accent' as const,
      },
    ];
  });
  constructor() {
    effect((onCleanup) => {
      this.api.revision();
      const year = this.heatmapYear(),
        range = yearRange(year);
      const request = untracked(() =>
        this.load(
          this.year,
          forkJoin({
            summary: this.api.summary(year),
            range: this.api.daily(range.from, range.to),
          }),
          (value) => {
            this.today.set(value.summary.meta.today);
            // Keep both independent selections within the authoritative year's fixed window.
            const clamp = (year: number) =>
              Math.max(this.minYear(), Math.min(this.maxYear(), year));
            this.heatmapYear.update(clamp);
            this.calendarYear.update(clamp);
            this.weekBounds.set(
              value.summary.currentWeek.startDate + ':' + value.summary.currentWeek.endDate,
            );
          },
        ),
      );
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      this.api.revision();
      const bounds = monthRange(this.calendarYear(), this.calendarMonth());
      const request = untracked(() =>
        this.load(this.calendar, this.api.daily(bounds.from, bounds.to)),
      );
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      this.api.revision();
      const bounds = this.weekBounds();
      if (!bounds) return;
      const [from, to] = bounds.split(':');
      const request = untracked(() => this.load(this.week, this.api.daily(from, to)));
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      this.api.revision();
      const date = this.selectedDate();
      const request = untracked(() => this.load(this.detail, this.api.detail(date)));
      onCleanup(() => request.unsubscribe());
    });
    effect((onCleanup) => {
      this.api.revision();
      const date = this.selectedDate(),
        type = this.eventType(),
        page = this.page(),
        size = this.pageSize();
      const request = untracked(() =>
        this.load(this.events, this.api.events(date, type, page, size), (value) => {
          const last = Math.max(1, value.pagination.totalPages);
          if (page > last) this.page.set(last);
        }),
      );
      onCleanup(() => request.unsubscribe());
    });
  }
  private load<T>(
    target: ReturnType<typeof state<T>>,
    source: Observable<T>,
    accepted?: (value: T) => void,
  ) {
    target.value.set(null);
    target.loading.set(true);
    target.error.set('');
    return source.subscribe({
      next: (value) => {
        target.value.set(value);
        target.loading.set(false);
        accepted?.(value);
      },
      error: (error: unknown) => {
        target.loading.set(false);
        target.error.set(researchError(error));
      },
    });
  }
  selectDate(date: string) {
    this.page.set(1);
    this.selectedDate.set(date);
  }
  filterEvents(value: string) {
    this.page.set(1);
    this.eventType.set(value as ActivityEventType);
  }
  resizeEvents(size: number) {
    this.page.set(1);
    this.pageSize.set(size);
  }
  changeHeatmapYear(delta: number) {
    this.heatmapYear.update((year) =>
      Math.max(this.minYear(), Math.min(this.maxYear(), year + delta)),
    );
  }
  changeCalendar(delta: number) {
    const next = moveMonth(this.calendarYear(), this.calendarMonth(), delta);
    if (next.year >= this.minYear() && next.year <= this.maxYear()) {
      this.calendarYear.set(next.year);
      this.calendarMonth.set(next.month);
    }
  }
  backToToday() {
    this.calendarYear.set(Number(this.today().slice(0, 4)));
    this.calendarMonth.set(Number(this.today().slice(5, 7)) - 1);
    this.selectDate(this.today());
  }
  dayLabel(day: ActivityDay) {
    return `${researchDate(day.date, true)}: ${dayStatus(day)}`;
  }
  eventIcon(type: ActivityEventType) {
    return {
      all: 'calendar',
      xp: 'bolt',
      task: 'check',
      focus: 'clock',
      goal: 'target',
      checkpoint: 'roadmap',
    }[type];
  }
  eventTime(value: string) {
    return researchTimestamp(value, this.events.value()?.meta.timezone ?? 'Africa/Casablanca');
  }
}
