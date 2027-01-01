import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ResearchApi, researchError } from '../../core/services/research-api';
import { ActivityData } from '../../core/services/activity.service';
import type { WorkloadAnalytics } from '../../core/models/workload.models';
import { Card, SectionHeading, Loading } from '../../shared/components/ui';
import { Tooltip } from '../../shared/components/tooltip';
import { Select } from '../../shared/components/select';
import { workloadDuration } from '../../shared/formatting/workload-format';
import { researchDate } from '../../shared/formatting/research-format';
import { canonicalWeek } from '../goals/goal.models';

export function workloadChartRange(today: string, period: string) {
  const current = canonicalWeek(today),
    end = new Date(current + 'T12:00:00Z');
  end.setUTCDate(end.getUTCDate() - 7);
  const start = new Date(current + 'T12:00:00Z');
  if (period === '12m') start.setUTCFullYear(start.getUTCFullYear() - 1);
  else start.setUTCDate(start.getUTCDate() - Number(period) * 7);
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}
export function workloadChartAxis(maximum: number) {
  const unit = maximum <= 240 ? 15 : 60;
  const step = Math.max(15, Math.ceil(maximum / 4 / unit) * unit);
  return [0, step, step * 2, step * 3, step * 4];
}
export function workloadWeekLabel(weekId: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(weekId + 'T12:00:00Z'),
  );
}

@Component({
  selector: 'pq-workload-analysis',
  standalone: true,
  imports: [Card, SectionHeading, Loading, Tooltip, Select],
  templateUrl: './workload-analysis.html',
  styleUrl: './workload-analysis.scss',
})
export class WorkloadAnalysis {
  readonly today = input.required<string>();
  readonly period = signal('12');
  readonly data = signal<WorkloadAnalytics | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly duration = workloadDuration;
  readonly date = researchDate;
  readonly Math = Math;
  private readonly api = inject(ResearchApi);
  private readonly activity = inject(ActivityData);
  private readonly retry = signal(0);
  readonly periods = [
    { id: '3', label: 'Last 3 weeks' },
    { id: '6', label: 'Last 6 weeks' },
    { id: '12', label: 'Last 12 weeks' },
    { id: '12m', label: 'Last 12 months' },
  ];
  readonly periodOptions = this.periods.map((p) => ({ value: p.id, label: p.label }));
  readonly weekLabel = workloadWeekLabel;
  readonly axis = computed(() => workloadChartAxis(this.maximum()));
  readonly chartTop = computed(() => this.axis()[4]);
  readonly labelStride = computed(() => ((this.data()?.trends.length ?? 0) > 12 ? 4 : 1));
  readonly crossesYears = computed(
    () => new Set(this.data()?.trends.map((w) => w.weekId.slice(0, 4))).size > 1,
  );
  readonly maximum = computed(() =>
    Math.max(
      60,
      ...(this.data()?.trends.flatMap((w) => [w.estimatedMinutes, w.actualMinutes]) ?? []),
    ),
  );
  readonly interpretation = computed(() => {
    const deviation = this.data()?.estimation.deviationPercent;
    return deviation == null
      ? ''
      : deviation === 0
        ? 'Your completed tasks matched their estimates overall.'
        : 'Your completed tasks took ' +
          Math.abs(deviation) +
          '% ' +
          (deviation > 0 ? 'longer than' : 'less time than') +
          ' estimated overall.';
  });
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef),
      route = inject(ActivatedRoute);
    afterNextRender(() => {
      if (route.snapshot.fragment === 'workload') {
        host.nativeElement.scrollIntoView({ block: 'start' });
        host.nativeElement.querySelector<HTMLElement>('#workload')?.focus({ preventScroll: true });
      }
    });
    effect((onCleanup) => {
      const today = this.today(),
        period = this.period();
      this.activity.revision();
      this.retry();
      this.data.set(null);
      this.error.set('');
      this.loading.set(true);
      const request = untracked(() =>
        this.api.workload(workloadChartRange(today, period)),
      ).subscribe({
        next: (value) => {
          this.data.set(value);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.loading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  reload() {
    this.retry.update((n) => n + 1);
  }
  bar(minutes: number) {
    return Math.min(100, (minutes / this.chartTop()) * 100);
  }
  label(week: NonNullable<WorkloadAnalytics['trends']>[number]) {
    return (
      'Week of ' +
      this.date(week.weekId) +
      ': estimated ' +
      this.duration(week.estimatedMinutes) +
      ', actual ' +
      this.duration(week.actualMinutes)
    );
  }
}
