import { watchPlanningChanges } from '../weekly-plan/services/planning-api';
import { Notification } from '../../shared/components/notification';
import { ActivityWidget } from '../activity/activity-widget';
import { ChallengeWidget } from '../challenges/challenge-widget';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';
import type { Subscription } from 'rxjs';
import {
  Badge,
  Card,
  EmptyState,
  Loading,
  Progress,
  Ring,
  SectionHeading,
  Stat,
} from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { WorkloadOverview } from '../../shared/components/workload-overview';
import { GamificationState } from '../../core/services/gamification.service';
import { ResearchApi, researchError } from '../../core/services/research-api';
import type { Goal } from '../../core/services/research-api';
import type { MetricPreview, Tone } from '../../shared/models/preview.models';
import { WeeklyPlansApi } from '../weekly-plan/services/weekly-plans.service';
import type { SavedTask, SavedWeeklyPlan } from '../weekly-plan/models/weekly-plan.models';
import { GoalType } from '../../shared/models/domain.enums';
import { goalTypeLabel, scopeOf } from '../goals/goal.models';
import {
  researchDate,
  researchTimestamp,
  researchNumber,
} from '../../shared/formatting/research-format';
import { skillDistribution, workloadMaximum } from './dashboard.models';
import type { DashboardData, WorkloadDay } from './dashboard.models';
export type { DashboardData } from './dashboard.models';
@Component({
  selector: 'pq-dashboard',
  standalone: true,
  imports: [
    WorkloadOverview,
    ActivityWidget,
    ChallengeWidget,
    Notification,
    RouterLink,
    Badge,
    Card,
    EmptyState,
    Loading,
    Progress,
    Ring,
    SectionHeading,
    Stat,
    Icon,
    Tooltip,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly api = inject(ResearchApi);
  private readonly plans = inject(WeeklyPlansApi);
  private readonly destroy = inject(DestroyRef);
  private readonly gamification = inject(GamificationState);
  private request?: Subscription;
  private references?: Subscription;
  readonly data = signal<DashboardData | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly planReferences = signal<Record<string, SavedWeeklyPlan | null>>({});
  readonly referencesLoading = signal(false);
  readonly referencesFailed = signal(false);
  readonly date = researchDate;
  readonly number = researchNumber;
  readonly goalType = goalTypeLabel;
  readonly scope = scopeOf;
  readonly metrics = computed<MetricPreview[]>(() => {
    const d = this.data();
    if (!d) return [];
    return [
      {
        label: 'Weekly progress',
        value: d.week.progress ? this.number(d.week.progress.completionPercent) + '%' : 'No plan',
        note: d.week.progress
          ? `${this.number(d.week.progress.completedTasks)} of ${this.number(d.week.progress.totalTasks)} tasks completed`
          : 'Plan your next research steps',
        icon: 'target',
        tone: 'success',
      },
      {
        label: 'Weekly workload',
        value: this.hours(d.week.progress?.actualRecordedMinutes ?? 0) + ' h',
        note: `${this.hours(d.week.baselineMinutes)} h baseline · ${this.hours(d.week.plannedMinutes)} h planned`,
        icon: 'clock',
        tone: 'accent',
      },
      {
        label: 'Active goals',
        value: this.number(d.goals.activeCount),
        note: 'Weekly, monthly and research outcomes',
        icon: 'target',
        tone: 'primary',
      },
    ];
  });
  readonly chartMax = computed(() => workloadMaximum(this.data()?.week.days ?? []));
  readonly chartHasWork = computed(
    () => this.data()?.week.days.some((d) => d.plannedMinutes > 0 || d.actualMinutes > 0) ?? false,
  );
  readonly skills = computed(() => {
    const summary = this.data()?.skills;
    return summary ? skillDistribution(summary) : [];
  });
  readonly skillDescription = computed(() =>
    this.skills()
      .map((s) => `${s.count} ${s.label.toLowerCase()}`)
      .join(', '),
  );
  readonly recent = computed(() => this.data()?.recentActivity.slice(0, 5) ?? []);
  readonly weeklyGoals = computed(() => {
    const d = this.data();
    return (
      d?.goals.items
        .filter((g) => scopeOf(g) === GoalType.Weekly && g.weekId === d.week.weekId)
        .slice(0, 2) ?? []
    );
  });
  constructor() {
    watchPlanningChanges(() => this.load());
    this.load();
  }
  load() {
    this.request?.unsubscribe();
    this.references?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.request = this.api
      .get<DashboardData>('dashboard')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          this.data.set(data);
          this.gamification.accept(data.gamification);
          this.loading.set(false);
          this.loadReferences();
        },
        error: (error) => {
          this.error.set(researchError(error));
          this.loading.set(false);
          this.referencesLoading.set(false);
        },
      });
  }
  loadReferences() {
    this.references?.unsubscribe();
    const d = this.data();
    if (!d) return;
    const ids = [
      ...new Set(
        [d.week.planId, ...this.recent().map((event) => event.planId)].filter(
          (id): id is string => !!id,
        ),
      ),
    ];
    this.planReferences.set({});
    this.referencesFailed.set(false);
    this.referencesLoading.set(ids.length > 0);
    if (!ids.length) return;
    this.references = forkJoin(
      ids.map((id) => this.plans.detail(id).pipe(catchError(() => of(null)))),
    )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((rows) => {
        this.planReferences.set(Object.fromEntries(ids.map((id, index) => [id, rows[index]])));
        this.referencesFailed.set(rows.some((row) => row === null));
        this.referencesLoading.set(false);
      });
  }
  activityTitle(planId: string, taskId: string) {
    return this.planReferences()[planId]?.tasks.find((task) => task.id === taskId)?.title ?? null;
  }
  taskContext(task: SavedTask) {
    const d = this.data(),
      plan = d?.week.planId ? this.planReferences()[d.week.planId] : null;
    const outcome = plan?.objectiveDetails.find((item) => item.id === task.objectiveId);
    return outcome ? `${outcome.goalId ? 'Goal' : 'Outcome'}: ${outcome.title}` : '';
  }
  goalTone(goal: Goal): Tone {
    const scope = scopeOf(goal);
    return scope === GoalType.Monthly ? 'accent' : scope === GoalType.Research ? 'gold' : 'primary';
  }
  hours(minutes: number) {
    return this.number(minutes / 60, 1);
  }
  time(value: string) {
    return researchTimestamp(value, this.data()?.timezone ?? 'UTC');
  }
  dayName(date: string) {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(date + 'T12:00:00Z'),
    );
  }
  chartLabel(day: WorkloadDay) {
    return `${this.dayName(day.date)}, ${this.date(day.date)}: ${day.plannedMinutes} minutes planned; ${day.actualMinutes} minutes recorded${day.date === this.data()?.today ? '; today' : ''}`;
  }
  ratio(part: number, total: number) {
    return total > 0 ? (part / total) * 100 : 0;
  }
}
