import {
  Component,
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { Badge } from '../../../shared/components/ui';
import { Icon } from '../../../shared/components/icon/icon';
import { ActionMenu } from '../../../shared/components/action-menu';
import { ActivityResources } from '../../resources/activity-resources';
import { Disclosure } from '../../../shared/components/disclosure';
import type { MenuAction } from '../../../shared/components/action-menu';
import { FocusTimer } from '../../../core/services/focus-timer.service';
import { PlanningApi } from '../services/planning-api';
import { EntityNavigation } from '../../../core/navigation/entity-navigation';
import type { Goal } from '../../../core/services/research-api';
import { TaskStatus } from '../../../shared/models/domain.enums';
import type { PlanTaskInput, SavedTask, TaskAction } from '../models/weekly-plan.models';
@Injectable({ providedIn: 'root' })
export class TaskCardDetailsState {
  constructor() {
    inject(DestroyRef).onDestroy(() => this.values.set(new Map()));
  }
  readonly values = signal(new Map<string, boolean>());
  set(key: string, value: boolean) {
    this.values.update((values) => new Map(values).set(key, value));
  }
}
@Component({
  selector: 'pq-plan-task',
  standalone: true,
  imports: [Badge, Icon, ActionMenu, ActivityResources, Disclosure],
  templateUrl: './plan-task.html',
  styleUrl: './plan-task.scss',
})
export class PlanTask {
  readonly navigation = inject(EntityNavigation);
  readonly compact = input(false);
  readonly task = input.required<PlanTaskInput | SavedTask>();
  readonly focusedMinutes = input(0);
  readonly weekId = input('');
  readonly planId = input('');
  readonly linkedGoals = input<Pick<Goal, 'id' | 'title'>[]>([]);
  readonly previewOnly = input(false);
  readonly interactive = input(false);
  readonly busy = input(false);
  readonly saving = input(false);
  readonly timezone = input('Africa/Casablanca');
  readonly requested = output<TaskAction>();
  readonly managed = output<
    'edit-task' | 'duplicate-task' | 'move-task' | 'delete-task' | 'link-goal'
  >();
  readonly timer = inject(FocusTimer);
  private readonly router = inject(Router);
  readonly planning = inject(PlanningApi);
  private readonly details = inject(TaskCardDetailsState);
  readonly draft = signal('');
  readonly resourcesOpen = signal(false);
  resourcesToggled(event: Event) {
    if ((event.currentTarget as HTMLDetailsElement).open) this.resourcesOpen.set(true);
  }
  readonly inputError = signal('');
  readonly saved = computed(() => {
    const task = this.task();
    return 'status' in task ? task : null;
  });
  readonly completed = computed(() => this.saved()?.status === TaskStatus.Completed);
  readonly status = computed(() =>
    this.saved() ? (this.completed() ? 'Completed' : 'Pending') : 'Pending on import',
  );
  readonly unstarted = computed(
    () =>
      this.saved()?.status === TaskStatus.Pending &&
      !this.saved()?.firstCompletedAt &&
      !this.saved()?.completedAt &&
      !this.saved()?.actualMinutes &&
      !this.saved()?.hasFocusHistory &&
      this.timer.snapshot()?.taskRef !== this.identity(),
  );
  readonly identity = computed(() => this.weekId() + ':' + this.task().id);
  readonly expanded = computed(() => this.details.values().get(this.identity()) ?? true);
  private readonly taskState = computed(() => this.identity() + ':' + this.status());
  constructor() {
    effect(() => {
      this.taskState();
      this.draft.set('');
      this.inputError.set('');
    });
  }
  readonly actions = computed<MenuAction[]>(() => [
    { id: 'edit-task', label: 'Edit task', icon: 'edit', disabled: this.busy() },
    { id: 'duplicate-task', label: 'Duplicate task', icon: 'copy', disabled: this.busy() },
    {
      id: 'move-task',
      label: 'Reschedule task',
      icon: 'calendar',
      disabled: this.busy() || !this.unstarted(),
      reason: !this.unstarted() ? 'Timer or completion history is protected.' : undefined,
    },
    { id: 'link-goal', label: 'Link to goal', icon: 'target', disabled: this.busy() },
    {
      id: 'delete-task',
      label: 'Delete task',
      icon: 'trash',
      disabled: this.busy() || !this.unstarted(),
      danger: true,
      reason: !this.unstarted() ? 'Timer or completion history is protected.' : undefined,
    },
  ]);
  action(action: string) {
    if (
      action === 'edit-task' ||
      action === 'duplicate-task' ||
      action === 'move-task' ||
      action === 'delete-task' ||
      action === 'link-goal'
    )
      this.managed.emit(action);
  }
  toggleDetails() {
    this.details.set(this.identity(), !this.expanded());
  }
  edit(event: Event) {
    this.draft.set((event.target as HTMLInputElement).value);
    this.inputError.set('');
  }
  async openTimer() {
    if (!this.timer.snapshot() && this.timer.ready())
      await this.timer.start('stopwatch', 25, this.weekId() + ':' + this.task().id);
    else if (this.timer.snapshot()?.taskRef !== this.weekId() + ':' + this.task().id)
      this.timer.error.set(
        'A running or paused session already exists. Resume it or explicitly stop it before starting another task.',
      );
    void this.router.navigate(['/app/focus']);
  }

  complete(event: Event) {
    event.preventDefault();
    if (!this.interactive() || this.busy() || this.completed()) return;
    const text = this.draft();
    const minutes = text === '' ? undefined : Number(text);
    if (
      minutes !== undefined &&
      (!/^\d+$/.test(text) || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440)
    ) {
      this.inputError.set('Use whole minutes from 0 to 1,440, or leave blank.');
      return;
    }
    this.requested.emit({ taskId: this.task().id, action: 'complete', actualMinutes: minutes });
  }
  reopen() {
    if (this.interactive() && !this.busy() && this.completed())
      this.requested.emit({ taskId: this.task().id, action: 'reopen' });
  }
  completedTime(value: string) {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: this.timezone(),
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }
}
