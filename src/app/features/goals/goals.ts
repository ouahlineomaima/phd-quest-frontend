import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import type { Subscription } from 'rxjs';
import { GoalType } from '../../shared/models/domain.enums';
import { Notification } from '../../shared/components/notification';
import { Loading, EmptyState } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { ResearchApi, researchError } from '../../core/services/research-api';
import type { Goal } from '../../core/services/research-api';
import { PlanningApi, watchPlanningChanges } from '../weekly-plan/services/planning-api';
import { GoalCard } from './goal-card';
import { scopeOf, canonicalWeek } from './goal.models';
@Component({
  selector: 'pq-goals',
  standalone: true,
  imports: [Notification, Loading, EmptyState, Icon, GoalCard],
  templateUrl: './goals.html',
  styleUrl: './goals.scss',
})
export class Goals {
  readonly planning = inject(PlanningApi);
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private request?: Subscription;
  private openedGoal = '';
  readonly goals = signal<Goal[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly type = signal('');
  readonly status = signal('active');
  readonly periodWeek = signal('');
  readonly periodMonth = signal('');
  readonly search = signal('');
  readonly types = [
    { value: '', label: 'All' },
    { value: GoalType.Weekly, label: 'Weekly' },
    { value: GoalType.Monthly, label: 'Monthly' },
    { value: GoalType.Research, label: 'Research' },
  ];
  readonly statuses = [
    { value: '', label: 'All statuses' },
    { value: 'active', label: 'Active' },
    { value: 'completed', label: 'Validated' },
    { value: 'archived', label: 'Archived' },
  ];
  readonly filtered = computed(() =>
    this.goals().filter(
      (goal) =>
        (!this.type() || String(scopeOf(goal)) === this.type()) &&
        (!this.status() || String(goal.status) === this.status()) &&
        (!this.search() || goal.title.toLowerCase().includes(this.search().toLowerCase())) &&
        (this.type() !== 'weekly' || !this.periodWeek() || goal.weekId === this.periodWeek()) &&
        (this.type() !== 'monthly' || !this.periodMonth() || goal.month === this.periodMonth()),
    ),
  );
  constructor() {
    watchPlanningChanges(() => this.load());
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      const scope = params.get('scope');
      if (scope && this.types.some((type) => type.value === scope)) this.type.set(scope);
      if (params.has('status')) this.status.set(params.get('status') ?? '');
      this.periodWeek.set(params.get('weekId') ?? '');
      this.periodMonth.set(params.get('month') ?? '');
      this.openRequestedGoal();
    });
    this.load();
    this.destroy.onDestroy(() => this.request?.unsubscribe());
  }
  load() {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.request = this.api
      .get<Goal[]>('goals')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (goals) => {
          this.goals.set(goals);
          this.loading.set(false);
          this.openRequestedGoal();
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.loading.set(false);
        },
      });
  }
  private openRequestedGoal() {
    const id = this.route.snapshot.queryParamMap.get('goal');
    const goal = this.goals().find((row) => row.id === id);
    if (goal && id !== this.openedGoal) {
      this.openedGoal = id!;
      this.planning.showGoal(goal);
    }
  }
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  weekChanged(event: Event) {
    this.periodWeek.set(canonicalWeek(this.value(event)));
  }
}
