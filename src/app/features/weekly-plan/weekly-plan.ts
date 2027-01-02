import { ResearchApi, researchError } from '../../core/services/research-api';
import type { Goal } from '../../core/services/research-api';
import { WeeklyGoals } from '../goals/weekly-goals';
import { canonicalWeek } from '../goals/goal.models';
import { TaskStatus } from '../../shared/models/domain.enums';
import { Notification } from '../../shared/components/notification';
import { FocusApi } from '../../core/services/focus-api';
import { ToastService } from '../../core/services/toast.service';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import {
  Badge,
  Card,
  EmptyState,
  Loading,
  Progress,
  SectionHeading,
} from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { ActionMenu } from '../../shared/components/action-menu';
import { Tooltip } from '../../shared/components/tooltip';
import { WorkloadOverview } from '../../shared/components/workload-overview';
import { PlanTask } from './components/plan-task';
import { planError, WeeklyPlansApi } from './services/weekly-plans.service';
import { weekDates } from './models/weekly-plan.models';
import { GamificationState } from '../../core/services/gamification.service';
import { ImportDialog } from './components/import-dialog';
import { reviewAction } from './models/weekly-review.models';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';
import { PlanningApi, watchPlanningChanges } from './services/planning-api';
import { durationText } from './models/planning.models';
import type { PlanningContext } from './models/planning.models';
import type {
  SavedTask,
  PlanError,
  ProgressSnapshot,
  SavedWeeklyPlan,
  TaskAction,
  WeekSummary,
  WeeklyProgress,
} from './models/weekly-plan.models';
@Component({
  selector: 'pq-weekly-plan',
  standalone: true,
  imports: [
    RouterLink,
    WorkloadOverview,
    Notification,
    Badge,
    Card,
    EmptyState,
    Loading,
    Progress,
    SectionHeading,
    Icon,
    PlanTask,
    ImportDialog,
    WeeklyGoals,
    ActionMenu,
    Tooltip,
  ],
  templateUrl: './weekly-plan.html',
  styleUrl: './weekly-plan.scss',
})
export class WeeklyPlan {
  readonly reviewAction = reviewAction;
  private readonly research = inject(ResearchApi);
  private goalRequest?: Subscription;
  readonly goals = signal<Goal[]>([]);
  readonly goalsLoading = signal(false);
  readonly goalsError = signal('');
  readonly selectedPeriod = computed(
    () =>
      this.plan()?.weekId ??
      this.browsing()?.weekId ??
      canonicalWeek(this.browseDate() || this.today() || ''),
  );
  loadGoals() {
    this.goalRequest?.unsubscribe();
    this.goalsLoading.set(true);
    this.goalsError.set('');
    this.goalRequest = this.research
      .get<Goal[]>('goals')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (goals) => {
          this.goals.set(goals);
          this.goalsLoading.set(false);
        },
        error: (error: unknown) => {
          this.goalsError.set(researchError(error));
          this.goalsLoading.set(false);
        },
      });
  }
  goalsForTask(task: SavedTask) {
    const ref = this.plan()?.weekId + ':' + task.id;
    return this.goals().filter((goal) => goal.linkedTaskIds?.includes(ref));
  }

  readonly planning = inject(PlanningApi);
  private readonly route = inject(ActivatedRoute);
  readonly browsing = signal<PlanningContext | null>(null);
  readonly browseDate = signal('');
  readonly durationText = durationText;
  private browseRequest?: Subscription;
  private skipPlanningEvent = false;
  private readonly toasts = inject(ToastService);
  private readonly api = inject(WeeklyPlansApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly focusApi = inject(FocusApi);
  private focusRequest?: Subscription;
  readonly focusTimes = signal<Record<string, number> | null>(null);
  readonly focusError = signal(false);
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  readonly gamification = inject(GamificationState);
  readonly progress = signal<WeeklyProgress | null>(null);
  readonly busyTask = signal<string | null>(null);
  readonly message = signal('');
  readonly xpAwarded = signal(0);
  readonly weeks = signal<WeekSummary[]>([]);
  readonly plan = signal<SavedWeeklyPlan | null>(null);
  readonly loading = signal(true);
  readonly detailLoading = signal(false);
  readonly error = signal<PlanError | null>(null);
  readonly selectedId = signal('');
  readonly selected = signal(0);
  readonly importOpen = signal(false);
  readonly imported = signal(false);
  readonly dayNames = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  readonly dates = computed(() => (this.plan() ? weekDates(this.plan()!.startDate) : []));
  readonly today = computed(() => this.gamification.summary()?.todayActivity.date ?? null);
  readonly todayIndex = computed(() => this.dates().indexOf(this.today() ?? ''));
  readonly currentWeek = computed(() => {
    const today = this.today();
    return today
      ? this.weeks().find((week) => week.startDate <= today && today <= week.endDate)
      : undefined;
  });
  readonly todayTasks = computed(() =>
    this.todayIndex() < 0
      ? []
      : (this.plan()?.tasks.filter((task) => task.date === this.today()) ?? []),
  );
  readonly todayCompleted = computed(
    () => this.todayTasks().filter((task) => task.status === TaskStatus.Completed).length,
  );
  readonly tasks = computed(
    () => this.plan()?.tasks.filter((task) => task.date === this.dates()[this.selected()]) ?? [],
  );
  readonly dayMinutes = computed(() =>
    this.tasks().reduce((sum, task) => sum + task.estimatedMinutes, 0),
  );
  readonly dayCompleted = computed(
    () => this.tasks().filter((task) => task.status === TaskStatus.Completed).length,
  );
  readonly totalMinutes = computed(
    () => this.plan()?.tasks.reduce((sum, task) => sum + task.estimatedMinutes, 0) ?? 0,
  );
  readonly potentialXp = computed(
    () => this.plan()?.tasks.reduce((sum, task) => sum + task.xpReward, 0) ?? 0,
  );
  readonly navigationBusy = computed(
    () => this.loading() || this.detailLoading() || !!this.busyTask(),
  );
  readonly planActions = computed(() => [
    { id: 'edit-plan', label: 'Edit plan', icon: 'edit', disabled: this.navigationBusy() },
    { id: 'workload', label: 'Manage workload', icon: 'clock', disabled: this.navigationBusy() },
    {
      id: 'delete-plan',
      label: 'Delete plan',
      icon: 'trash',
      danger: true,
      disabled: this.navigationBusy(),
    },
  ]);
  readonly dayStats = computed(() =>
    this.dates().map((date) => {
      const tasks = this.plan()?.tasks.filter((task) => task.date === date) ?? [];
      const completed = tasks.filter((task) => task.status === TaskStatus.Completed).length;
      return {
        total: tasks.length,
        completed,
        percentage: tasks.length ? Math.round((100 * completed) / tasks.length) : 0,
      };
    }),
  );
  planAction(action: string) {
    if (action === 'edit-plan' || action === 'workload' || action === 'delete-plan')
      this.managePlan(action);
  }
  offsetWeek(direction: number) {
    const week = this.selectedPeriod();
    if (!week || this.navigationBusy()) return;
    const date = new Date(week + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + direction * 7);
    this.browseTo(date.toISOString().slice(0, 10));
  }
  constructor() {
    this.route.queryParamMap
      .pipe(
        map((params) => [params.get('week'), params.get('weekId'), params.get('task')].join('|')),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.loadWeeks(this.route.snapshot.queryParamMap.get('week') ?? undefined));
    watchPlanningChanges(() => {
      if (this.skipPlanningEvent) {
        this.skipPlanningEvent = false;
        return;
      }
      const saved = this.planning.lastSaved();
      this.loadWeeks(this.browsing()?.weekId === saved?.weekId ? saved?.id : this.selectedId());
    });
    this.destroyRef.onDestroy(() => this.browseRequest?.unsubscribe());
  }
  loadWeeks(preferredId?: string) {
    this.loadGoals();
    if (this.busyTask()) return;
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.listRequest = this.api
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (weeks) => {
          this.weeks.set(weeks);
          this.loading.set(false);
          const id =
            weeks.find((week) => week.weekId === this.route.snapshot.queryParamMap.get('weekId'))
              ?.id ??
            weeks.find((week) => week.id === (preferredId ?? this.selectedId()))?.id ??
            this.currentWeek()?.id ??
            weeks[0]?.id;
          if (id) this.selectWeek(id, this.plan()?.id === id);
          else {
            this.detailRequest?.unsubscribe();
            this.detailLoading.set(false);
            this.plan.set(null);
            this.progress.set(null);
            this.selectedId.set('');
          }
        },
        error: (error) => {
          this.loading.set(false);
          this.error.set(planError(error));
        },
      });
  }
  selectWeek(id: string, preserve = false, requestedDate?: string) {
    if (this.busyTask()) return;
    this.browseRequest?.unsubscribe();
    this.browsing.set(null);
    this.browseDate.set(
      requestedDate ?? this.weeks().find((week) => week.id === id)?.startDate ?? '',
    );
    this.message.set('');
    this.xpAwarded.set(0);
    this.detailRequest?.unsubscribe();
    this.selectedId.set(id);
    this.detailLoading.set(true);
    this.error.set(null);
    if (!preserve) {
      this.plan.set(null);
      this.progress.set(null);
      this.selected.set(0);
    }
    this.detailRequest = this.api
      .progress(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (snapshot) => {
          this.accept(snapshot);
          if (requestedDate)
            this.selected.set(
              Math.max(0, weekDates(snapshot.plan.startDate).indexOf(requestedDate)),
            );
          else if (!preserve) this.selected.set(Math.max(0, this.todayIndex()));
          this.detailLoading.set(false);
          const taskId = this.route.snapshot.queryParamMap.get('task');
          const task = snapshot.plan.tasks.find((item) => item.id === taskId);
          if (task) {
            this.selected.set(Math.max(0, weekDates(snapshot.plan.startDate).indexOf(task.date)));
            setTimeout(() => {
              if (this.destroyRef.destroyed) return;
              const row = document.getElementById('weekly-task-' + task.id);
              row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
              row?.focus({ preventScroll: true });
            }, 0);
          }
        },
        error: (error) => {
          this.detailLoading.set(false);
          this.error.set(planError(error));
        },
      });
  }
  selectDay(index: number) {
    if (this.busyTask() || this.detailLoading() || index < 0 || index > 6) return;
    this.selected.set(index);
    this.message.set('');
    this.xpAwarded.set(0);
  }
  jumpToToday() {
    if (this.loading() || this.detailLoading() || this.busyTask()) return;
    if (this.today()) this.browseTo(this.today()!);
  }
  changeWeek(event: Event) {
    this.selectWeek((event.target as HTMLSelectElement).value);
  }
  onImported(plan: SavedWeeklyPlan) {
    this.skipPlanningEvent = true;
    this.detailRequest?.unsubscribe();
    this.detailLoading.set(false);
    this.plan.set(plan);
    this.selectedId.set(plan.id);
    this.selected.set(Math.max(0, weekDates(plan.startDate).indexOf(this.today() ?? '')));
    this.imported.set(true);
  }
  closeImport() {
    this.importOpen.set(false);
    this.loadWeeks(this.plan()?.id);
  }
  private accept(snapshot: ProgressSnapshot) {
    this.plan.set(snapshot.plan);
    this.progress.set(snapshot.weeklyProgress);
    this.gamification.accept(snapshot.gamification);
    this.readFocus();
  }
  readFocus() {
    const plan = this.plan();
    if (!plan) return;
    this.focusRequest?.unsubscribe();
    this.focusTimes.set(null);
    this.focusError.set(false);
    this.focusRequest = this.focusApi
      .taskTimes(plan.weekId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (totals) => this.focusTimes.set(totals),
        error: () => this.focusError.set(true),
      });
  }
  updateTask(event: TaskAction) {
    const plan = this.plan();
    if (!plan || this.busyTask() || this.detailLoading()) return;
    this.busyTask.set(event.taskId);
    this.error.set(null);
    this.message.set('');
    this.xpAwarded.set(0);
    this.api
      .change(plan.id, event)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.accept(response);
          this.loadGoals();
          this.busyTask.set(null);
          this.xpAwarded.set(
            response.changed && event.action === 'complete' && response.xpAwarded > 0
              ? response.xpAwarded
              : 0,
          );
          this.message.set(
            !response.changed
              ? 'Task was already in that state. No new XP or activity was recorded.'
              : event.action === 'reopen'
                ? 'Task reopened. Earned XP and historical activity are preserved.'
                : response.xpAwarded
                  ? 'Task completed.'
                  : 'Task completed. Activity recorded; no additional XP awarded.',
          );
        },
        error: (error) => {
          this.busyTask.set(null);
          this.error.set(planError(error));
        },
      });
  }
  onDescriptionSaved(plan: SavedWeeklyPlan) {
    this.plan.set(plan);
    this.xpAwarded.set(0);
    this.message.set('');
    this.toasts.show('Task description saved.', 'success');
  }
  planningDate() {
    return this.plan() ? this.dates()[this.selected()] : this.browseDate() || this.today() || '';
  }
  newTask() {
    this.planning.open('create-task', { date: this.planningDate() });
  }
  newPlan() {
    this.planning.open('create-plan', { date: this.planningDate() });
  }
  manageTask(
    kind: 'edit-task' | 'duplicate-task' | 'move-task' | 'delete-task' | 'link-goal',
    task: SavedTask,
  ) {
    const plan = this.plan();
    if (plan)
      this.planning.open(kind === 'link-goal' ? 'edit-task' : kind, {
        plan,
        task,
        date: task.date,
        focusGoals: kind === 'link-goal',
        taskLinksOnly: kind === 'link-goal',
      });
  }
  managePlan(kind: 'edit-plan' | 'workload' | 'delete-plan') {
    const plan = this.plan();
    if (plan) this.planning.open(kind, { plan });
  }
  browseWeek(event: Event) {
    const date = (event.target as HTMLInputElement).value;
    this.browseTo(date);
  }
  browseTo(date: string) {
    if (!date || this.navigationBusy()) return;
    this.browseDate.set(date);
    this.browseRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.detailLoading.set(true);
    this.error.set(null);
    this.browseRequest = this.planning
      .context(date)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (context) => {
          if (context.plan) {
            this.browseRequest = undefined;
            this.selectWeek(context.plan.id, false, date);
          } else {
            this.detailRequest?.unsubscribe();
            this.browsing.set(context);
            this.plan.set(null);
            this.progress.set(null);
            this.selectedId.set('');
            this.detailLoading.set(false);
          }
        },
        error: (error) => {
          this.detailLoading.set(false);
          this.error.set(planError(error));
        },
      });
  }
}
