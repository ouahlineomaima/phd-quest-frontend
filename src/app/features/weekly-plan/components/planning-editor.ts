import type { ElementRef } from '@angular/core';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { PlanningApi } from '../services/planning-api';
import type {
  EditorRequest,
  ObjectiveDraft,
  PlanDraft,
  PlanningCommand,
  PlanningContext,
  PlanningPreview,
  TaskDraft,
  WorkloadDraft,
} from '../models/planning.models';
import type { SavedWeeklyPlan, WeeklyObjective } from '../models/weekly-plan.models';
import { durationText, objectiveCommand, rebaseTaskDraft } from '../models/planning.models';
import { WeeklyPlansApi } from '../services/weekly-plans.service';
import { researchError } from '../../../core/services/research-api';
import { GamificationState } from '../../../core/services/gamification.service';
import { ToastService } from '../../../core/services/toast.service';
import { ResearchReferences } from '../../../shared/state/research-references';
import { ReferenceStatusNotice } from '../../../shared/components/reference-status';
import { Loading } from '../../../shared/components/ui';
import { DurationInput } from './duration-input';
import { TaskFields } from './task-fields';
import { ObjectiveFields } from './objective-fields';
import { WorkloadEditor } from './workload-editor';

@Component({
  selector: 'pq-planning-editor',
  standalone: true,
  providers: [ResearchReferences],
  imports: [
    Loading,
    DurationInput,
    TaskFields,
    ObjectiveFields,
    WorkloadEditor,
    ReferenceStatusNotice,
  ],
  templateUrl: './planning-editor.html',
  styleUrl: './planning-editor.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class PlanningEditor {
  readonly api = inject(PlanningApi);
  readonly references = inject(ResearchReferences);
  private readonly plans = inject(WeeklyPlansApi);
  private readonly router = inject(Router);
  private readonly calendar = inject(GamificationState);
  private readonly toasts = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly request = this.api.request;
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly dirty = signal(false);
  readonly source = signal<SavedWeeklyPlan | null>(null);
  readonly latest = signal<SavedWeeklyPlan | null>(null);
  readonly context = signal<PlanningContext | null>(null);
  readonly error = signal('');
  readonly stale = signal(false);
  readonly date = signal('');
  readonly plan = signal<PlanDraft>({});
  readonly task = signal<TaskDraft>(this.emptyTask(''));
  readonly objective = signal<ObjectiveDraft>({ title: '' });
  readonly adjustments = signal<WorkloadDraft[]>([]);
  readonly preview = signal<PlanningPreview | null>(null);
  readonly lastProjection = signal<PlanningPreview | null>(null);
  readonly deletionConfirmed = signal(false);
  readonly text = durationText;
  private opener: HTMLElement | null = null;
  private contextRequest?: Subscription;
  private commandRequest?: Subscription;
  private goalsFor = '';
  private capacityEdited = false;
  readonly isTask = computed(() =>
    ['create-task', 'edit-task', 'duplicate-task'].includes(this.request()?.kind ?? ''),
  );
  readonly existingTask = computed(
    () =>
      this.source()?.tasks.find((task) => task.id === this.request()?.task?.id) ??
      this.request()?.task ??
      null,
  );
  readonly isPlan = computed(() =>
    ['create-plan', 'edit-plan'].includes(this.request()?.kind ?? ''),
  );
  readonly isDeletion = computed(() => this.request()?.kind.startsWith('delete-') ?? false);
  readonly title = computed(
    () =>
      ({
        'create-plan': 'New Weekly Plan',
        'edit-plan': 'Edit Weekly Plan',
        'create-task': 'New Research Task',
        'edit-task': 'Edit Task',
        'duplicate-task': 'Duplicate Task',
        'move-task': 'Reschedule Task',
        workload: 'Manage Workload',
        'upsert-objective': this.request()?.objectiveId
          ? 'Edit Weekly Objective'
          : 'New Weekly Objective',
        'delete-task': 'Delete Task',
        'delete-objective': 'Delete Weekly Objective',
        'delete-plan': 'Delete Weekly Plan',
        'validate-objective': 'Validate Weekly Objective',
        'reopen-objective': 'Reopen Weekly Objective',
      })[this.request()?.kind ?? 'create-task'],
  );
  readonly objectives = computed<WeeklyObjective[]>(() =>
    this.request()?.kind === 'create-plan'
      ? (this.plan().objectives ?? []).map((item) => ({
          id: item.id!,
          title: item.title,
          description: item.description ?? '',
          deliverable: item.deliverable ?? '',
          goalId: item.goalMode === 'existing' ? (item.goalId ?? null) : null,
          validatedAt: null,
          firstValidatedAt: null,
        }))
      : (this.context()?.plan?.objectiveDetails ?? this.source()?.objectiveDetails ?? []),
  );
  readonly workloadPlans = computed(
    () =>
      this.lastProjection()?.plans ??
      (this.source() ? [this.source()!] : this.context()?.plan ? [this.context()!.plan!] : []),
  );

  constructor() {
    effect(() => {
      const request = this.request();
      untracked(() => {
        if (request) this.begin(request);
      });
    });
    effect(() => {
      const request = this.request(),
        ready = this.references.goals.ready(),
        goals = this.references.goals.data();
      if (
        request?.kind === 'edit-task' &&
        request.task &&
        ready &&
        this.goalsFor !== request.requestId
      ) {
        this.goalsFor = request.requestId;
        const ref = request.plan!.weekId + ':' + request.task.id;
        if (untracked(() => this.task().goalIds) === undefined)
          untracked(() =>
            this.task.update((draft) => ({
              ...draft,
              goalIds: goals
                .filter((goal) => goal.linkedTaskIds?.includes(ref))
                .map((goal) => goal.id),
            })),
          );
      }
    });
    this.destroy.onDestroy(() => {
      this.contextRequest?.unsubscribe();
      this.commandRequest?.unsubscribe();
    });
  }
  private emptyTask(date: string): TaskDraft {
    return {
      title: '',
      date,
      description: '',
      estimatedMinutes: 30,
      xpReward: 5,
      priority: 'medium',
      isOptional: false,
      deliverable: '',
      objectiveId: null,
      goalIds: [],
    };
  }
  private begin(request: EditorRequest) {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.source.set(request.plan ?? null);
    this.latest.set(null);
    this.context.set(null);
    this.error.set('');
    this.stale.set(false);
    this.capacityEdited = false;
    this.preview.set(null);
    this.lastProjection.set(null);
    this.adjustments.set([]);
    this.deletionConfirmed.set(false);
    this.dirty.set(false);
    this.goalsFor = '';
    const date =
      request.date ??
      request.task?.date ??
      request.plan?.startDate ??
      this.calendar.summary()?.todayActivity.date ??
      '';
    this.date.set(date);
    const task = request.task;
    this.task.set(
      task
        ? {
            title: task.title,
            date,
            description: task.description ?? '',
            estimatedMinutes: task.estimatedMinutes,
            xpReward: task.xpReward,
            priority: task.priority,
            isOptional: task.isOptional,
            deliverable: task.deliverable,
            objectiveId: request.kind === 'duplicate-task' ? null : (task.objectiveId ?? null),
            ...(request.kind === 'edit-task' ? {} : { goalIds: [] }),
          }
        : this.emptyTask(date),
    );
    this.plan.set(
      request.kind === 'edit-plan' && request.plan
        ? {
            title: request.plan.title,
            phase: request.plan.phase,
            theme: request.plan.theme,
            notes: request.plan.notes ?? '',
            capacityMinutes: request.plan.capacityMinutes,
          }
        : {
            title: '',
            phase: '',
            theme: '',
            notes: '',
            capacityMinutes: 360,
            objectives: [],
            tasks: [],
          },
    );
    const objective = request.plan?.objectiveDetails.find(
      (item) => item.id === request.objectiveId,
    );
    this.objective.set(
      objective
        ? {
            id: objective.id,
            title: objective.title,
            description: objective.description,
            deliverable: objective.deliverable,
            goalMode: objective.goalId ? 'existing' : 'independent',
            ...(objective.goalId ? { goalId: objective.goalId } : {}),
            goalTaskIds: [],
          }
        : {
            id: 'o-' + crypto.randomUUID().replaceAll('-', ''),
            title: '',
            description: '',
            deliverable: '',
            goalMode: 'independent',
            goalTaskIds: [],
          },
    );
    this.references.goals.load();
    this.loadContext(date);
    queueMicrotask(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
  }
  loadContext(date = this.date(), acceptWorkloadVersions = false) {
    this.contextRequest?.unsubscribe();
    this.context.set(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.contextRequest = this.api
      .context(date)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (context) => {
          this.context.set(context);
          this.loading.set(false);
          if (acceptWorkloadVersions)
            this.adjustments.update((drafts) =>
              drafts.map((draft) =>
                draft.weekId === context.weekId
                  ? { ...draft, editVersion: context.plan?.editVersion }
                  : draft,
              ),
            );
          if (!this.capacityEdited && this.request()?.kind !== 'edit-plan')
            this.plan.update((draft) => ({
              ...draft,
              capacityMinutes: context.defaultCapacityMinutes,
            }));
          if (!this.plan().title && this.request()?.kind === 'create-plan')
            this.plan.update((draft) => ({
              ...draft,
              title: 'Research week of ' + context.weekId,
            }));
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.fail(error);
        },
      });
  }
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  changed() {
    this.dirty.set(true);
    this.preview.set(null);
    this.error.set('');
  }
  dateChanged(event: Event) {
    const date = this.value(event);
    this.date.set(date);
    this.task.update((task) => ({ ...task, date }));
    this.changed();
    this.loadContext(date);
  }
  taskChanged(task: TaskDraft) {
    const changedDate = task.date !== this.date();
    this.task.set(task);
    this.date.set(task.date);
    this.changed();
    if (changedDate) this.loadContext(task.date);
  }
  planChanged(fields: Partial<PlanDraft>) {
    if (Object.hasOwn(fields, 'capacityMinutes')) this.capacityEdited = true;
    this.plan.update((draft) => ({ ...draft, ...fields }));
    this.changed();
  }
  objectiveChanged(objective: ObjectiveDraft) {
    this.objective.set(objective);
    this.changed();
  }
  moveObjectiveChanged(event: Event) {
    this.task.update((task) => ({ ...task, objectiveId: this.value(event) || null }));
    this.changed();
  }
  addObjective() {
    this.planChanged({
      objectives: [
        ...(this.plan().objectives ?? []),
        {
          id: 'o-' + crypto.randomUUID().replaceAll('-', ''),
          title: '',
          goalMode: 'independent',
          goalTaskIds: [],
        },
      ],
    });
  }
  initialObjectiveChanged(index: number, objective: ObjectiveDraft) {
    this.planChanged({
      objectives: this.plan().objectives!.map((item, i) => (i === index ? objective : item)),
    });
  }
  removeInitialObjective(index: number) {
    const id = this.plan().objectives![index].id;
    if (
      this.plan().tasks?.some((task) => task.objectiveId === id) &&
      !window.confirm(
        'Remove this draft objective and clear its associations from unsaved draft tasks?',
      )
    )
      return;
    this.planChanged({
      objectives: this.plan().objectives!.filter((_item, i) => i !== index),
      tasks: this.plan().tasks?.map((task) =>
        task.objectiveId === id ? { ...task, objectiveId: null } : task,
      ),
    });
  }
  addTask() {
    this.planChanged({
      tasks: [
        ...(this.plan().tasks ?? []),
        { ...this.emptyTask(this.date()), id: 't-' + crypto.randomUUID().replaceAll('-', '') },
      ],
    });
  }
  initialTaskChanged(index: number, task: TaskDraft) {
    this.planChanged({
      tasks: this.plan().tasks!.map((item, i) => (i === index ? task : item)),
      objectives: this.plan().objectives?.map((objective) => ({
        ...objective,
        goalTaskIds:
          objective.id === task.objectiveId
            ? objective.goalTaskIds
            : objective.goalTaskIds?.filter((id) => id !== task.id),
      })),
    });
  }
  removeInitialTask(index: number) {
    const id = this.plan().tasks![index].id;
    this.planChanged({
      tasks: this.plan().tasks!.filter((_item, i) => i !== index),
      objectives: this.plan().objectives?.map((objective) => ({
        ...objective,
        goalTaskIds: objective.goalTaskIds?.filter((taskId) => taskId !== id),
      })),
    });
  }
  adjustmentChanged(draft: WorkloadDraft) {
    this.adjustments.update((drafts) => [
      ...drafts.filter((item) => item.weekId !== draft.weekId),
      draft,
    ]);
    this.changed();
  }
  adjustment(weekId: string) {
    return this.adjustments().find((item) => item.weekId === weekId);
  }
  version(weekId: string) {
    return (
      this.lastProjection()?.versions[weekId] ??
      (this.source()?.weekId === weekId
        ? this.source()?.editVersion
        : this.context()?.plan?.editVersion)
    );
  }
  cleanTask(task: TaskDraft): TaskDraft {
    return {
      ...task,
      title: task.title.trim(),
      deliverable: task.deliverable.trim() || task.title.trim(),
    };
  }
  private command(): PlanningCommand {
    const request = this.request()!,
      source = this.source();
    const command: PlanningCommand = {
      requestId: request.requestId,
      kind: request.kind,
      ...(!['create-plan', 'create-task'].includes(request.kind) && source
        ? { planId: source.id, editVersion: source.editVersion }
        : {}),
      ...(request.task ? { taskId: request.task.id } : {}),
      ...(request.objectiveId ? { objectiveId: request.objectiveId } : {}),
      date: this.date(),
      workload: this.adjustments(),
    };
    if (this.isPlan())
      command.plan = {
        ...this.plan(),
        ...(request.kind === 'create-plan'
          ? {
              tasks: this.plan().tasks?.map((task) => this.cleanTask(task)),
              objectives: this.plan().objectives?.map(objectiveCommand),
            }
          : {}),
      };
    if (this.isTask()) {
      command.task = this.cleanTask(this.task());
      if (request.kind !== 'edit-task')
        command.plan = { capacityMinutes: this.plan().capacityMinutes };
    }
    if (request.kind === 'move-task') {
      command.task = { objectiveId: this.task().objectiveId ?? null };
      command.plan = { capacityMinutes: this.plan().capacityMinutes };
    }
    if (request.kind === 'upsert-objective') command.objective = objectiveCommand(this.objective());
    if (this.isDeletion() && this.deletionConfirmed())
      command.confirmation =
        request.kind === 'delete-plan'
          ? 'DELETE PLAN'
          : request.kind === 'delete-task'
            ? 'DELETE TASK'
            : 'DELETE OBJECTIVE';
    return command;
  }
  review(event?: Event) {
    event?.preventDefault();
    if (this.busy() || this.loading()) return;
    this.busy.set(true);
    this.error.set('');
    this.commandRequest = this.api
      .preview(this.command())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (preview) => {
          this.preview.set(preview);
          this.lastProjection.set(preview);
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error);
        },
      });
  }
  confirm() {
    const preview = this.preview();
    if (!preview?.canConfirm || this.busy()) return;
    this.busy.set(true);
    this.commandRequest = this.api
      .confirm(preview)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.api.accept(result);
          this.toasts.show(
            'Planning changes saved. Earned XP and task history were preserved.',
            'success',
          );
          this.close();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.preview.set(null);
          this.fail(error);
        },
      });
  }
  inspectLatest() {
    const source = this.source();
    if (!source || this.busy()) return;
    this.busy.set(true);
    this.plans
      .detail(source.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (plan) => {
          this.latest.set(plan);
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error);
        },
      });
  }
  rebase() {
    const latest = this.latest(),
      request = this.request(),
      original = this.source();
    if (!latest || !request) return;
    if (request.task) {
      const current = latest.tasks.find((task) => task.id === request.task!.id);
      if (!current) {
        this.toasts.show(
          'The task was moved or removed. Its original identity cannot be edited here; your draft is still retained.',
          'error',
        );
        return;
      }
      if (request.kind === 'edit-task') {
        this.task.set(
          rebaseTaskDraft(
            original?.tasks.find((task) => task.id === request.task!.id) ?? request.task,
            current,
            this.task(),
          ),
        );
        this.date.set(this.task().date);
      }
    }
    if (request.kind === 'edit-plan' && original) {
      let draft = { ...this.plan() };
      for (const field of ['title', 'phase', 'theme', 'notes', 'capacityMinutes'] as const)
        if ((draft[field] ?? '') === (original[field] ?? ''))
          draft = { ...draft, [field]: latest[field] };
      this.plan.set(draft);
    }
    if (request.objectiveId && original) {
      const before = original.objectiveDetails.find((item) => item.id === request.objectiveId),
        current = latest.objectiveDetails.find((item) => item.id === request.objectiveId);
      if (!current || !before) {
        this.toasts.show(
          'This objective is no longer available. Your draft is retained; choose the current objective explicitly.',
          'error',
        );
        return;
      }
      let draft = { ...this.objective() };
      for (const field of ['title', 'description', 'deliverable'] as const)
        if ((draft[field] ?? '') === before[field]) draft = { ...draft, [field]: current[field] };
      if (
        (draft.goalId ?? null) === before.goalId &&
        draft.goalMode !== 'create' &&
        draft.goalMode === (before.goalId ? 'existing' : 'independent')
      )
        draft = {
          ...draft,
          goalMode: current.goalId ? 'existing' : 'independent',
          goalId: current.goalId ?? undefined,
        };
      this.objective.set(draft);
    }
    this.source.set(latest);
    this.latest.set(null);
    this.stale.set(false);
    this.lastProjection.set(null);
    this.adjustments.update((drafts) =>
      drafts.map((draft) =>
        draft.weekId === latest.weekId ? { ...draft, editVersion: latest.editVersion } : draft,
      ),
    );
    this.preview.set(null);
    this.loadContext(this.date(), true);
    this.toasts.show(
      'Untouched fields now use the latest saved values. Your edits and workload drafts are retained; protected task values remain authoritative. Review again before saving.',
      'info',
    );
  }
  discardWorkload() {
    if (
      this.adjustments().length &&
      window.confirm(
        'Discard the unsaved workload adjustments? Other draft fields will be retained.',
      )
    ) {
      this.adjustments.set([]);
      this.changed();
    }
  }
  cancel(event?: Event) {
    event?.preventDefault();
    if (this.busy()) return;
    if (this.dirty() && !window.confirm('Discard unsaved planning changes?')) return;
    this.close();
  }
  private close() {
    this.contextRequest?.unsubscribe();
    this.dialog().nativeElement.close();
    this.api.request.set(null);
    this.dirty.set(false);
    const opener = this.opener;
    requestAnimationFrame(() =>
      (opener?.isConnected && opener.getClientRects().length && !opener.matches(':disabled')
        ? opener
        : document.getElementById('quick-create')
      )?.focus({ preventScroll: true }),
    );
  }
  openWeek(plan: SavedWeeklyPlan) {
    if (
      this.dirty() &&
      !window.confirm('Discard unsaved planning changes and open the saved week?')
    )
      return;
    this.close();
    void this.router.navigate(['/weekly-plan'], { queryParams: { week: plan.id } });
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.request() && (this.dirty() || this.busy())) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  private fail(error: unknown) {
    this.error.set(researchError(error));
    this.toasts.show(this.error(), 'error');
    const code = (error as { error?: { code?: string } })?.error?.code;
    this.stale.set(code === 'STALE_RECORD' || code === 'STALE_PREVIEW');
  }
}
