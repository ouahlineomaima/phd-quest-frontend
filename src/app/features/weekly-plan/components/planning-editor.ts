import { privateCallbackActive } from '../../../core/auth/research-scope';
import type { ElementRef } from '@angular/core';
import { watchResearchChanges } from '../../../core/auth/research-scope';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
  afterNextRender,
} from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { PlanningApi, watchPlanningChanges } from '../services/planning-api';
import type {
  EditorRequest,
  PlanDraft,
  PlanningCommand,
  PlanningContext,
  PlanningPreview,
  TaskDraft,
  WorkloadDraft,
} from '../models/planning.models';
import type { SavedWeeklyPlan } from '../models/weekly-plan.models';
import {
  durationText,
  rebaseTaskDraft,
  planningLabels,
  planningPreviewDecision,
  planningSuccess,
} from '../models/planning.models';
import { WeeklyPlansApi } from '../services/weekly-plans.service';
import { ResearchApi, researchError } from '../../../core/services/research-api';
import { GamificationState } from '../../../core/services/gamification.service';
import { ToastService } from '../../../core/services/toast.service';
import { ResearchReferences } from '../../../shared/state/research-references';
import { ReferenceStatusNotice } from '../../../shared/components/reference-status';
import { Loading } from '../../../shared/components/ui';
import { DurationInput } from './duration-input';
import { TaskFields } from './task-fields';
import { GoalFields } from '../../goals/goal-fields';
import {
  goalDraft,
  linkedGoalDraft,
  goalPeriod,
  canonicalWeek,
  goalTypeLabel,
} from '../../goals/goal.models';
import { TaskLinksPicker } from '../../goals/task-links-picker';
import { Icon } from '../../../shared/components/icon/icon';
import { FormValidation } from '../../../shared/components/form-validation';
import { GoalDetails } from '../../goals/goal-details';
import type { GoalTab } from '../../goals/goal-details';
import { GoalPicker } from '../../goals/goal-picker';
import { researchDate } from '../../../shared/formatting/research-format';
import { Disclosure } from '../../../shared/components/disclosure';
import type { GoalDraft, GoalChoice } from '../../goals/goal.models';
import type { Goal } from '../../../core/services/research-api';
import { GoalType, GoalStatus } from '../../../shared/models/domain.enums';
import { WorkloadEditor } from './workload-editor';

@Component({
  selector: 'pq-planning-editor',
  standalone: true,
  providers: [ResearchReferences],
  imports: [
    Loading,
    DurationInput,
    TaskFields,
    GoalFields,
    WorkloadEditor,
    ReferenceStatusNotice,
    TaskLinksPicker,
    Icon,
    FormValidation,
    GoalDetails,
    GoalPicker,
    Disclosure,
  ],
  templateUrl: './planning-editor.html',
  styleUrl: './planning-editor.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)', '(window:resize)': 'layoutDrawer()' },
})
export class PlanningEditor {
  private readonly accountAlive = privateCallbackActive();
  readonly api = inject(PlanningApi);
  readonly references = inject(ResearchReferences);
  private readonly plans = inject(WeeklyPlansApi);
  private readonly router = inject(Router);
  private readonly calendar = inject(GamificationState);
  private readonly toasts = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly request = this.api.request;
  private readonly validation = viewChild(FormValidation);
  readonly viewGoal = computed(() => (!this.request() ? this.api.details() : null));
  readonly drawer = computed(() => !!this.viewGoal() || this.isGoal());
  readonly expanded = signal(false);
  readonly goalTab = signal<GoalTab>('overview');
  readonly activityStatus = signal('');
  private readonly goalScroll = new Map<string, number>();
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  readonly dateLabel = researchDate;
  readonly calendarTimezone = computed(() => this.calendar.summary()?.timezone ?? 'UTC');
  private drawerOpener: HTMLElement | null = null;
  private viewedGoalId = '';
  private detailRequest?: Subscription;
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly checkingProof = signal(false);
  readonly dirty = signal(false);
  readonly source = signal<SavedWeeklyPlan | null>(null);
  readonly latest = signal<SavedWeeklyPlan | null>(null);
  readonly context = signal<PlanningContext | null>(null);
  readonly error = signal('');
  readonly stale = signal(false);
  readonly date = signal('');
  readonly plan = signal<PlanDraft>({});
  readonly task = signal<TaskDraft>(this.emptyTask(''));
  readonly goal = signal<GoalDraft>({ title: '', scope: GoalType.Research });
  readonly checkpointDraft = signal<string[] | null>(null);
  private readonly checkpointLinkDraft = signal<PlanningCommand['goalCheckpointLinks']>(undefined);
  readonly goalCheckpointSelections = computed(
    () =>
      this.checkpointDraft() ??
      this.references.roadmap
        .data()
        .flatMap((level) =>
          level.checkpoints
            .filter((cp) => cp.goalIds?.includes(this.sourceGoal()?.id ?? ''))
            .map((cp) => level.levelNumber + ':' + cp.id),
        ),
  );
  checkpointsChanged(selected: string[]) {
    const links = selected.map((key) => {
      const level = this.references.roadmap
        .data()
        .find((level) => level.checkpoints.some((cp) => level.levelNumber + ':' + cp.id === key));
      const checkpoint = level?.checkpoints.find((cp) => level.levelNumber + ':' + cp.id === key);
      return level && checkpoint?.checkpointIdentity
        ? { levelId: level.id, checkpointIdentity: checkpoint.checkpointIdentity }
        : null;
    });
    if (links.some((link) => !link)) {
      this.error.set('A checkpoint changed. Refresh the roadmap choices before saving.');
      return;
    }
    this.checkpointDraft.set(selected);
    this.checkpointLinkDraft.set(links.filter((link) => link !== null));
    this.changed();
  }
  readonly sourceGoal = signal<Goal | null>(null);
  readonly latestGoal = signal<Goal | null>(null);
  readonly goalResolutions = signal<NonNullable<PlanningCommand['goalResolutions']>>([]);
  private readonly research = inject(ResearchApi);
  readonly adjustments = signal<WorkloadDraft[]>([]);
  /** Visible decisions only. Ordinary internal proofs must never enter template state. */
  readonly preview = signal<PlanningPreview | null>(null);
  readonly lastProjection = signal<PlanningPreview | null>(null);
  readonly deletionConfirmed = signal(false);
  readonly text = durationText;
  readonly scopeLabel = goalTypeLabel;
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
  readonly isGoal = computed(() =>
    ['create-goal', 'edit-goal'].includes(this.request()?.kind ?? ''),
  );
  readonly isGoalAction = computed(() => this.request()?.kind === 'goal-action');
  readonly compactGoalAction = computed(
    () => this.isGoalAction() && ['complete', 'reopen'].includes(this.request()?.goalAction ?? ''),
  );
  readonly internalProtocol = computed(
    () =>
      this.compactGoalAction() ||
      [
        'create-goal',
        'edit-goal',
        'create-task',
        'edit-task',
        'move-task',
        'create-plan',
        'edit-plan',
        'workload',
      ].includes(this.request()?.kind ?? ''),
  );
  readonly workingLabel = computed(() =>
    this.compactGoalAction()
      ? this.request()?.goalAction === 'complete'
        ? 'Validating...'
        : 'Reopening...'
      : 'Saving...',
  );
  readonly mutationUncertain = signal(false);
  readonly linksOnly = computed(
    () => this.request()?.kind === 'edit-goal' && !!this.request()?.linksOnly,
  );
  readonly taskLinksOnly = computed(
    () => this.request()?.kind === 'edit-task' && !!this.request()?.taskLinksOnly,
  );
  readonly intentLabel = computed(
    () => planningLabels(this.request() ?? { kind: 'create-task' }).intent,
  );
  readonly confirmLabel = computed(
    () => planningLabels(this.request() ?? { kind: 'create-task' }).confirm,
  );
  readonly period = goalPeriod;
  readonly isDeletion = computed(() => this.request()?.kind.startsWith('delete-') ?? false);
  readonly title = computed(
    () =>
      ({
        'create-goal': 'New goal',
        'edit-goal': this.linksOnly() ? this.sourceGoal()?.title || 'Goal activities' : 'Edit goal',
        'goal-action':
          this.request()?.goalAction === 'complete'
            ? 'Validate goal'
            : this.request()?.goalAction === 'reopen'
              ? 'Reopen goal'
              : 'Archive goal',
        'create-plan': 'New Weekly Plan',
        'edit-plan': 'Edit Weekly Plan',
        'create-task': 'New Research Task',
        'edit-task': this.taskLinksOnly() ? 'Link to goals' : 'Edit task',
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
  readonly goalChoices = computed<GoalChoice[]>(() => [
    ...this.references.goals.data(),
    ...(this.plan().goals ?? []).map((goal) => ({
      ...goal,
      id: goal.draftId!,
      weekId: this.context()?.weekId,
      scope: GoalType.Weekly,
      status: GoalStatus.Active,
    })),
  ]);
  readonly workloadPlans = computed(
    () =>
      this.lastProjection()?.plans ??
      (this.source() ? [this.source()!] : this.context()?.plan ? [this.context()!.plan!] : []),
  );

  constructor() {
    this.api.dismissCurrent = () => {
      if (!this.canDiscard()) return false;
      this.close(false);
      return true;
    };
    const resize = new ResizeObserver(() => this.layoutDrawer());
    afterNextRender(() => {
      for (const target of document.querySelectorAll('.topbar,.sidebar')) resize.observe(target);
    });
    this.destroy.onDestroy(() => {
      resize.disconnect();
      this.detailRequest?.unsubscribe();
      this.api.dismissCurrent = null;
    });
    effect(() => {
      const goal = this.viewGoal();
      untracked(() => {
        if (goal) {
          if (this.viewedGoalId !== goal.id) {
            this.viewedGoalId = goal.id;
            this.activityStatus.set('');
            this.goalTab.set('overview');
            this.detailError.set('');
          }
          if (!this.dialog().nativeElement.open)
            this.drawerOpener =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          if (!this.references.roadmap.ready() && !this.references.roadmap.loading())
            this.references.roadmap.load();
          queueMicrotask(() => {
            if (this.accountAlive()) this.present();
          });
        }
      });
    });
    watchPlanningChanges(() => {
      if (this.api.details()) this.refreshDetails();
    });
    this.destroy.onDestroy(() => {
      this.source.set(null);
      this.latest.set(null);
      this.context.set(null);
      this.sourceGoal.set(null);
      this.latestGoal.set(null);
      this.preview.set(null);
      this.lastProjection.set(null);
      this.plan.set({});
      this.task.set(this.emptyTask(''));
      this.goal.set({ title: '', scope: GoalType.Research });
      this.goalResolutions.set([]);
      this.adjustments.set([]);
      this.error.set('');
      this.opener = null;
    });
    watchResearchChanges(() => {
      if (!this.busy()) {
        if (this.isGoal() && this.request()) this.references.roadmap.load();
        if (this.internalProtocol() && this.request()) {
          this.commandRequest?.unsubscribe();
          this.loading.set(false);
          this.checkingProof.set(false);
          this.stale.set(true);
          this.error.set('Research changed. Inspect the latest saved state before saving again.');
        }
        this.preview.set(null);
        this.lastProjection.set(null);
        if (this.viewGoal()) this.refreshDetails();
      }
    });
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
      goalIds: [],
    };
  }
  private begin(request: EditorRequest) {
    this.commandRequest?.unsubscribe();
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.validation()?.reset();
    this.source.set(request.plan ?? null);
    this.latest.set(null);
    this.context.set(null);
    this.error.set('');
    this.stale.set(false);
    this.checkingProof.set(false);
    this.mutationUncertain.set(false);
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
            goals: [],
            tasks: [],
          },
    );
    this.sourceGoal.set(request.goal ?? null);
    if (this.isGoal() && request.goal) {
      if (!this.drawerOpener) this.drawerOpener = this.opener;
      if (this.viewedGoalId !== request.goal.id) {
        this.viewedGoalId = request.goal.id;
        this.activityStatus.set('');
        this.goalTab.set('overview');
      }
      this.api.details.set(request.goal);
      if (this.linksOnly()) this.goalTab.set('activities');
    }
    this.latestGoal.set(null);
    this.checkpointDraft.set(null);
    this.checkpointLinkDraft.set(undefined);
    this.goalResolutions.set([]);
    const scope = request.goalScope ?? GoalType.Research;
    this.goal.set(
      request.goal
        ? goalDraft(request.goal)
        : {
            title: '',
            description: '',
            deliverable: '',
            scope,
            weekId: scope === GoalType.Weekly ? canonicalWeek(date) : null,
            month: scope === GoalType.Monthly ? date.slice(0, 7) : null,
            linkedTaskIds: [],
          },
    );
    if (!this.compactGoalAction()) this.references.goals.load();
    if (this.isGoal() || this.isPlan()) this.references.roadmap.load();
    if (this.isGoal() || this.isGoalAction()) this.loading.set(false);
    else this.loadContext(date);
    queueMicrotask(() => {
      if (!this.accountAlive() || this.request()?.requestId !== request.requestId) return;
      this.present();
      const dialog = this.dialog().nativeElement;
      if (this.linksOnly())
        dialog
          .querySelector<HTMLButtonElement>('#goal-tab-activities')
          ?.focus({ preventScroll: true });
      if (this.isGoal() && !this.linksOnly())
        dialog
          .querySelector<HTMLInputElement>('[name="goal.title"]')
          ?.focus({ preventScroll: true });
      if (request.focusGoals)
        requestAnimationFrame(() => {
          if (!this.accountAlive()) return;
          const field = dialog.querySelector<HTMLElement>(
            'pq-goal-picker input, pq-task-links-picker input, pq-task-links-picker select',
          );
          field?.scrollIntoView({ block: 'center' });
          field?.focus();
        });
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
  taskChangedLinks(goalIds: string[]) {
    this.task.update((task) => ({ ...task, goalIds }));
    this.changed();
  }
  planChanged(fields: Partial<PlanDraft>) {
    if (Object.hasOwn(fields, 'capacityMinutes')) this.capacityEdited = true;
    this.plan.update((draft) => ({ ...draft, ...fields }));
    this.changed();
  }
  goalChanged(goal: GoalDraft) {
    this.goal.set(goal);
    this.changed();
  }
  linksChanged(linkedTaskIds: string[]) {
    this.goalChanged({ ...this.goal(), linkedTaskIds });
  }
  addGoal() {
    this.planChanged({
      goals: [
        ...(this.plan().goals ?? []),
        {
          draftId: 'g-' + crypto.randomUUID().replaceAll('-', ''),
          title: '',
          scope: GoalType.Weekly,
          weekId: this.context()?.weekId ?? canonicalWeek(this.date()),
          month: null,
        },
      ],
    });
  }
  initialGoalChanged(index: number, goal: GoalDraft) {
    this.planChanged({ goals: this.plan().goals!.map((item, i) => (i === index ? goal : item)) });
  }
  removeInitialGoal(index: number) {
    const id = this.plan().goals![index].draftId;
    if (
      this.plan().tasks?.some((task) => task.goalIds?.includes(id!)) &&
      !window.confirm('Remove this unsaved goal and its draft task associations?')
    )
      return;
    this.planChanged({
      goals: this.plan().goals!.filter((_item, i) => i !== index),
      tasks: this.plan().tasks?.map((task) => ({
        ...task,
        goalIds: task.goalIds?.filter((goalId) => goalId !== id),
      })),
    });
  }
  resolveGoal(goalId: string, event: Event) {
    const value = this.value(event);
    const issue = this.lastProjection()?.issues.find((issue) => issue.goalId === goalId);
    const choice =
      value === 'unlink'
        ? { goalId, action: 'unlink' as const }
        : issue?.promotions?.find((option) => String(option.scope) === value);
    this.goalResolutions.update((items) => [
      ...items.filter((item) => item.goalId !== goalId),
      ...(choice
        ? ['action' in choice ? choice : { goalId, action: 'promote' as const, ...choice }]
        : []),
    ]);
    this.changed();
  }
  goalResolutionValue(goalId: string) {
    const choice = this.goalResolutions().find((item) => item.goalId === goalId);
    return choice?.action === 'unlink' ? 'unlink' : (choice?.scope ?? '');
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
    this.planChanged({ tasks: this.plan().tasks!.map((item, i) => (i === index ? task : item)) });
  }
  removeInitialTask(index: number) {
    this.planChanged({ tasks: this.plan().tasks!.filter((_item, i) => i !== index) });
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
      ...(this.date() ? { date: this.date() } : {}),
      workload: this.adjustments(),
      goalResolutions: this.goalResolutions(),
    };
    if (this.isPlan())
      command.plan = {
        ...this.plan(),
        ...(request.kind === 'create-plan'
          ? {
              tasks: this.plan().tasks?.map((task) => this.cleanTask(task)),
              goals: this.plan().goals?.map((goal) => ({
                ...goal,
                weekId: this.context()?.weekId,
              })),
            }
          : {}),
      };
    if (this.isTask()) {
      command.task = this.taskLinksOnly()
        ? { goalIds: this.task().goalIds ?? [] }
        : this.cleanTask(this.task());
      if (request.kind !== 'edit-task')
        command.plan = { capacityMinutes: this.plan().capacityMinutes };
    }
    if (request.kind === 'move-task') {
      command.plan = { capacityMinutes: this.plan().capacityMinutes };
    }
    if (this.isGoal()) {
      if (!this.linksOnly() && this.checkpointLinkDraft() !== undefined)
        command.goalCheckpointLinks = this.checkpointLinkDraft();
      command.goal =
        this.linksOnly() && this.sourceGoal()
          ? linkedGoalDraft(this.sourceGoal()!, this.goal().linkedTaskIds ?? [])
          : this.goal();
      if (this.sourceGoal()) {
        command.goalId = this.sourceGoal()!.id;
        command.goalVersion = this.sourceGoal()!.editVersion;
      }
    }
    if (this.isGoalAction()) {
      command.goalId = this.sourceGoal()!.id;
      command.goalVersion = this.sourceGoal()!.editVersion;
      command.goalAction = request.goalAction;
    }
    if (this.isDeletion() && this.deletionConfirmed())
      command.confirmation =
        request.kind === 'delete-plan'
          ? 'DELETE PLAN'
          : request.kind === 'delete-task'
            ? 'DELETE TASK'
            : 'DELETE OBJECTIVE';
    return command;
  }
  submit() {
    if (
      !this.internalProtocol() ||
      this.busy() ||
      this.loading() ||
      (this.stale() && (this.sourceGoal() || this.source())) ||
      this.mutationUncertain()
    )
      return;
    const requestId = this.request()!.requestId;
    const command = this.command(),
      draft = JSON.stringify(command);
    this.commandRequest?.unsubscribe();
    this.preview.set(null);
    this.lastProjection.set(null);
    this.error.set('');
    this.stale.set(false);
    this.loading.set(true);
    this.checkingProof.set(true);
    this.commandRequest = this.api
      .preview(command)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (preview) => {
          if (!this.accountAlive() || this.request()?.requestId !== requestId) return;
          this.loading.set(false);
          this.checkingProof.set(false);
          if (draft !== JSON.stringify(this.command())) {
            this.error.set('Your draft changed. Save again to check the current values.');
            return;
          }
          if (preview.command.requestId !== requestId || preview.command.kind !== command.kind) {
            this.error.set('The preview does not match this action. Nothing was saved.');
            return;
          }
          const decision = planningPreviewDecision(preview, this.sourceGoal());
          if (decision) {
            this.preview.set(preview);
            this.lastProjection.set(preview);
            this.error.set(decision);
          } else this.commitProof(preview);
        },
        error: (error: unknown) => {
          if (!this.accountAlive() || this.request()?.requestId !== requestId) return;
          this.loading.set(false);
          this.checkingProof.set(false);
          this.fail(error);
        },
      });
  }
  review(event?: Event) {
    event?.preventDefault();
    if (this.busy() || this.loading()) return;
    if (!this.compactGoalAction() && !this.validation()?.validate()) return;
    if (
      this.taskLinksOnly() &&
      (!this.references.goals.ready() || this.task().goalIds === undefined)
    ) {
      this.error.set('Load the existing goal relationships before reviewing links.');
      return;
    }
    if (this.internalProtocol()) {
      this.submit();
      return;
    }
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
    if (preview) this.commitProof(preview);
  }
  private commitProof(preview: PlanningPreview) {
    if (
      !preview?.canConfirm ||
      preview.issues.length ||
      this.busy() ||
      this.loading() ||
      this.stale() ||
      this.mutationUncertain() ||
      !this.accountAlive() ||
      preview.command.requestId !== this.request()?.requestId ||
      preview.command.kind !== this.request()?.kind
    )
      return;
    this.busy.set(true);
    this.commandRequest = this.api
      .confirm(preview)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.api.accept(result);
          this.toasts.show(planningSuccess(this.request()!), 'success');
          if (this.request()?.kind === 'create-goal') this.close();
          else if (this.api.details()) {
            this.returnToView();
            this.refreshDetails();
          } else this.close();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.preview.set(null);
          this.fail(error);
          const status = (error as { status?: number })?.status;
          if (status === 0 || status === undefined || status >= 500) {
            this.mutationUncertain.set(true);
            this.error.set(
              'The save outcome could not be confirmed. Check the latest saved state before attempting another action. This request has not been retried.',
            );
          }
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
        this.error.set(
          'The task was moved or removed. Your draft is retained; inspect the latest plan.',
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
  inspectLatestGoal() {
    const goal = this.sourceGoal();
    if (!goal || this.busy()) return;
    this.busy.set(true);
    this.research
      .get<Goal[]>('goals')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => {
          const latest = items.find((item) => item.id === goal.id);
          this.latestGoal.set(latest ?? null);
          this.busy.set(false);
          if (!latest) this.error.set('The goal no longer exists. Your draft is retained.');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.fail(error);
        },
      });
  }
  rebaseGoal() {
    const current = this.latestGoal(),
      old = this.sourceGoal();
    if (!current || !old) return;
    const before = goalDraft(old),
      after = goalDraft(current);
    let draft = { ...this.goal() };
    for (const field of [
      'title',
      'description',
      'deliverable',
      'scope',
      'weekId',
      'month',
      'targetDate',
      'relatedWeekId',
      'relatedRoadmapLevel',
      'linkedTaskIds',
    ] as const)
      if (JSON.stringify(draft[field] ?? null) === JSON.stringify(before[field] ?? null))
        draft = { ...draft, [field]: after[field] };
    this.goal.set(draft);
    this.sourceGoal.set(current);
    this.latestGoal.set(null);
    this.stale.set(false);
    this.preview.set(null);
    this.lastProjection.set(null);
    this.goalResolutions.set([]);
    this.toasts.show(
      'Untouched goal fields now use the latest values. Review your retained edits again.',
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
    if (!this.canDiscard()) return;
    this.close();
  }
  private canDiscard() {
    return !this.busy() && (!this.dirty() || window.confirm('Discard unsaved planning changes?'));
  }
  cancelEditor() {
    if (!this.canDiscard()) return;
    if (this.api.details()) this.returnToView();
    else this.close();
  }
  private returnToView() {
    if (this.linksOnly()) this.goalTab.set('activities');
    this.contextRequest?.unsubscribe();
    this.commandRequest?.unsubscribe();
    this.loading.set(false);
    this.checkingProof.set(false);
    this.validation()?.reset();
    this.api.request.set(null);
    this.dirty.set(false);
    this.preview.set(null);
    this.lastProjection.set(null);
    queueMicrotask(() => {
      if (this.accountAlive()) {
        this.present();
        this.dialog()
          .nativeElement.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')
          ?.focus({ preventScroll: true });
      }
    });
  }
  private close(restore = true) {
    this.contextRequest?.unsubscribe();
    this.commandRequest?.unsubscribe();
    this.loading.set(false);
    this.checkingProof.set(false);
    this.dialog().nativeElement.close();
    this.api.request.set(null);
    this.api.details.set(null);
    this.dirty.set(false);
    const opener = this.drawerOpener ?? this.opener;
    this.drawerOpener = null;
    this.viewedGoalId = '';
    this.goalScroll.clear();
    if (!restore) return;
    requestAnimationFrame(() =>
      this.accountAlive()
        ? (opener?.isConnected && opener.getClientRects().length && !opener.matches(':disabled')
            ? opener
            : document.getElementById('quick-create')
          )?.focus({ preventScroll: true })
        : undefined,
    );
  }
  openWeek(plan: SavedWeeklyPlan) {
    if (
      this.dirty() &&
      !window.confirm('Discard unsaved planning changes and open the saved week?')
    )
      return;
    this.close();
    void this.router.navigate(['/app/weekly-plan'], { queryParams: { week: plan.id } });
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.request() && (this.dirty() || this.busy())) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  private fail(error: unknown) {
    this.error.set(researchError(error));
    const code = (error as { error?: { code?: string } })?.error?.code;
    this.stale.set(code === 'STALE_RECORD' || code === 'STALE_PREVIEW');
    const requestId = this.request()?.requestId;
    requestAnimationFrame(() => {
      if (this.accountAlive() && this.request()?.requestId === requestId)
        this.validation()?.serverErrors(
          (error as { error?: { details?: unknown } })?.error?.details,
        );
    });
  }
  editDetail() {
    const goal = this.viewGoal();
    if (goal) this.api.open('edit-goal', { goal });
  }
  linkDetail() {
    const goal = this.viewGoal();
    if (goal) this.api.open('edit-goal', { goal, linksOnly: true });
  }
  actionDetail(goalAction: 'complete' | 'reopen' | 'archive') {
    const goal = this.viewGoal();
    if (goal) this.api.open('goal-action', { goal, goalAction });
  }
  refreshDetails() {
    const goal = this.api.details();
    if (!goal) return;
    this.detailRequest?.unsubscribe();
    this.detailLoading.set(true);
    this.detailError.set('');
    this.detailRequest = this.research
      .get<Goal[]>('goals')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (goals) => {
          this.detailLoading.set(false);
          const current = goals.find((item) => item.id === goal.id);
          if (this.api.details()?.id !== goal.id) return;
          if (current) this.api.details.set(current);
          else
            this.detailError.set(
              'This goal is no longer available. Close the drawer and refresh the page.',
            );
        },
        error: () => {
          this.detailLoading.set(false);
          this.detailError.set(
            'Goal details could not refresh. The last confirmed details are retained.',
          );
        },
      });
  }
  layoutDrawer() {
    if (this.drawer() && this.dialog().nativeElement.open) this.present();
  }
  private present() {
    const dialog = this.dialog().nativeElement;
    const drawer = this.drawer();
    dialog.classList.toggle('pq-drawer', drawer);
    const modal = !drawer || window.innerWidth <= 760;
    const focused = dialog.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
    const changing = dialog.open && dialog.matches(':modal') !== modal;
    if (changing) dialog.close();
    if (drawer) {
      const header = document.querySelector('.topbar')?.getBoundingClientRect();
      const sidebar = document.querySelector('.sidebar')?.getBoundingClientRect();
      dialog.style.setProperty('--drawer-top', (header?.bottom ?? 56) + 'px');
      dialog.style.setProperty(
        '--drawer-left',
        (window.innerWidth <= 760 ? 0 : (sidebar?.right ?? 224)) + 'px',
      );
    }
    if (!dialog.open) {
      if (modal) dialog.showModal();
      else dialog.show();
    }
    if (changing) focused?.focus({ preventScroll: true });
    if (this.viewGoal()) this.restoreGoalScroll();
  }
  rememberGoalScroll() {
    const goal = this.viewGoal();
    if (goal)
      this.goalScroll.set(
        goal.id + ':' + this.goalTab(),
        this.dialog().nativeElement.querySelector('.pq-modal-body')?.scrollTop ?? 0,
      );
  }
  restoreGoalScroll() {
    const goal = this.viewGoal(),
      body = this.dialog().nativeElement.querySelector('.pq-modal-body');
    if (goal && body) body.scrollTop = this.goalScroll.get(goal.id + ':' + this.goalTab()) ?? 0;
  }
  chooseGoalTab(tab: GoalTab) {
    this.rememberGoalScroll();
    this.goalTab.set(tab);
    requestAnimationFrame(() => {
      if (this.accountAlive()) this.restoreGoalScroll();
    });
  }
  escape(event: Event) {
    if (this.drawer()) {
      event.preventDefault();
      event.stopPropagation();
      this.cancel();
    }
  }
}
