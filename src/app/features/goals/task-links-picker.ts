import { Notification } from '../../shared/components/notification';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { Loading } from '../../shared/components/ui';
import { ResearchApi, researchError } from '../../core/services/research-api';
import type { LinkedTask } from '../../core/services/research-api';
import type { SavedWeeklyPlan, WeekSummary } from '../weekly-plan/models/weekly-plan.models';
import { weekDates } from '../weekly-plan/models/weekly-plan.models';
import { goalFitsDate } from './goal.models';
import { Disclosure } from '../../shared/components/disclosure';
import type { GoalDraft } from './goal.models';
import { researchDate } from '../../shared/formatting/research-format';
@Component({
  selector: 'pq-task-links-picker',
  standalone: true,
  imports: [Notification, Loading, Disclosure],
  templateUrl: './task-links-picker.html',
  styleUrl: './task-links-picker.scss',
})
export class TaskLinksPicker {
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private listRequest?: Subscription;
  private detailRequest?: Subscription;
  readonly active = input(false);
  readonly disabled = input(false);
  readonly selected = input<string[]>([]);
  readonly existing = input<LinkedTask[]>([]);
  readonly changed = output<string[]>();
  readonly context = input<'goal' | 'action' | 'skill' | 'focus'>('goal');
  readonly single = input(false);
  readonly period = input<Pick<GoalDraft, 'scope' | 'weekId' | 'month'> | null>(null);
  readonly selectedOnly = signal(false);
  readonly status = signal('');
  readonly statuses = [
    { value: '', label: 'All' },
    { value: 'completed', label: 'Completed' },
    { value: 'pending', label: 'Pending' },
  ];
  readonly dateLabel = researchDate;
  readonly weeks = signal<WeekSummary[]>([]);
  readonly plan = signal<SavedWeeklyPlan | null>(null);
  readonly selectedWeek = signal('');
  readonly loaded = signal<LinkedTask[]>([]);
  readonly search = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly eligibleWeeks = computed(() =>
    this.weeks().filter((week) =>
      weekDates(week.startDate).some(
        (date) => !this.period() || goalFitsDate(this.period()!, date),
      ),
    ),
  );
  readonly picked = computed(() =>
    this.selected().map(
      (source) =>
        this.loaded().find((task) => task.sourceId === source) ??
        this.existing().find((task) => task.sourceId === source) ?? {
          sourceId: source,
          title: this.context() !== 'goal' ? 'Unavailable task' : source,
          weekId: source.split(':')[0],
          date: '',
        },
    ),
  );
  readonly groups = computed(() => {
    const plan = this.plan();
    if (!plan) return [];
    const query = this.search().trim().toLowerCase();
    const tasks = plan.tasks.filter(
      (task) =>
        (!this.period() || goalFitsDate(this.period()!, task.date)) &&
        (!this.selectedOnly() || this.selected().includes(this.source(task.id))) &&
        (!this.status() || String(task.status) === this.status()) &&
        (task.title + ' ' + task.date).toLowerCase().includes(query),
    );
    return [...new Set(tasks.map((task) => task.date))]
      .sort()
      .map((date) => ({ date, tasks: tasks.filter((task) => task.date === date) }));
  });
  constructor() {
    effect(() => {
      const weeks = this.eligibleWeeks(),
        current = this.selectedWeek();
      if (this.active() && weeks.length && !weeks.some((week) => week.id === current))
        untracked(() => this.chooseWeek(weeks[0].id));
    });
    effect(() => {
      if (this.active()) untracked(() => this.load());
      else {
        this.listRequest?.unsubscribe();
        this.detailRequest?.unsubscribe();
      }
    });
  }
  load() {
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.loaded.set([]);
    this.search.set('');
    this.plan.set(null);
    this.listRequest = this.api
      .get<WeekSummary[]>('weekly-plans')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (weeks) => {
          this.weeks.set(weeks);
          const wanted = this.selected()[0]?.split(':')[0],
            week =
              this.eligibleWeeks().find((week) => week.weekId === wanted) ??
              this.eligibleWeeks()[0];
          if (week) this.chooseWeek(week.id);
          else this.loading.set(false);
        },
        error: (e) => {
          this.loading.set(false);
          this.error.set(researchError(e));
        },
      });
  }
  chooseWeek(id: string) {
    if (!this.eligibleWeeks().some((week) => week.id === id)) return;
    this.detailRequest?.unsubscribe();
    this.selectedWeek.set(id);
    this.loading.set(true);
    this.error.set('');
    this.plan.set(null);
    this.detailRequest = this.api
      .get<SavedWeeklyPlan>('weekly-plans/' + encodeURIComponent(id))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (plan) => {
          this.plan.set(plan);
          const tasks = plan.tasks.map((task) => ({
            sourceId: plan.weekId + ':' + task.id,
            weekId: plan.weekId,
            taskId: task.id,
            title: task.title,
            date: task.date,
            status: task.status,
          }));
          this.loaded.update((previous) => [
            ...previous.filter((old) => !tasks.some((task) => task.sourceId === old.sourceId)),
            ...tasks,
          ]);
          this.loading.set(false);
        },
        error: (e) => {
          this.loading.set(false);
          this.error.set(researchError(e));
        },
      });
  }
  source(taskId: string) {
    return this.plan()!.weekId + ':' + taskId;
  }
  toggle(source: string, checked: boolean) {
    if (this.disabled()) return;
    const ids = new Set(this.selected());
    if (checked) {
      if (this.single()) ids.clear();
      if (ids.size >= 200) {
        this.error.set('Select at most 200 linked tasks.');
        return;
      }
      ids.add(source);
    } else ids.delete(source);
    this.changed.emit([...ids]);
  }
}
