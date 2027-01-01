import { goalTypeLabel } from '../../goals/goal.models';
import { watchResearchChanges } from '../../../core/auth/research-scope';
import type { AfterViewInit, ElementRef } from '@angular/core';
import { Component, DestroyRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { importGoalView } from '../models/import-preview';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map, switchMap } from 'rxjs';
import { Badge, Loading } from '../../../shared/components/ui';
import { Icon } from '../../../shared/components/icon/icon';
import type { ImportPreview, PlanError, SavedWeeklyPlan } from '../models/weekly-plan.models';
import { MAX_PLAN_FILE_BYTES } from '../models/weekly-plan.models';
import { planError, WeeklyPlansApi } from '../services/weekly-plans.service';
import { PlanTask } from './plan-task';
import { PlanningApi } from '../services/planning-api';
import type { PlanningCommand, PlanningPreview, WorkloadDraft } from '../models/planning.models';
import { WorkloadEditor } from './workload-editor';
import { WorkloadOverview } from '../../../shared/components/workload-overview';
import { Disclosure } from '../../../shared/components/disclosure';
import { Switch } from '../../../shared/components/switch';
import { ResourceImportReview } from '../../resources/resource-import-review';
import type { ResourceResolutions } from '../../resources/resource.models';
import { Select } from '../../../shared/components/select';

@Component({
  selector: 'pq-import-dialog',
  standalone: true,
  imports: [
    WorkloadOverview,
    Select,
    Badge,
    Loading,
    Icon,
    PlanTask,
    WorkloadEditor,
    Disclosure,
    Switch,
    ResourceImportReview,
  ],
  templateUrl: './import-dialog.html',
  styleUrl: './import-dialog.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class ImportDialog implements AfterViewInit {
  constructor() {
    watchResearchChanges(() => {
      if (this.stage() === 'preview') {
        this.preview.set(null);
        this.merge.set(null);
        this.lastMerge.set(null);
        this.stage.set('conflict');
        this.error.set({ message: 'Research changed. Preview the import again.', details: [] });
      }
    });
    this.destroyRef.onDestroy(() => {
      this.sequence++;
      this.source = undefined;
      this.preview.set(null);
      this.merge.set(null);
      this.lastMerge.set(null);
      this.adjustments.set([]);
      this.resolutions.set([]);
      this.goalResolutions.set([]);
      this.resourceResolutions.set({});
      this.dirty.set(false);
    });
  }
  readonly scopeLabel = goalTypeLabel;
  readonly step = signal<1 | 2 | 3>(1);
  readonly reviewed = signal(false);
  reviewImport() {
    if (this.stage() === 'preview' && this.preview()?.canImport && this.merge()?.canConfirm)
      this.step.set(3);
  }
  private readonly planning = inject(PlanningApi);
  readonly merge = signal<PlanningPreview | null>(null);
  readonly lastMerge = signal<PlanningPreview | null>(null);
  readonly workloadPlan = computed(
    () => this.merge()?.plans.find((p) => p.weekId === this.preview()?.plan.weekId) ?? null,
  );
  readonly workloadForecast = computed(
    () =>
      this.merge()?.workloadAnalytics?.plans.find(
        (p) => p.weekId === this.preview()?.plan.weekId,
      ) ?? null,
  );
  readonly importMode = signal<'merge' | 'metadata'>('merge');
  readonly updateMetadata = signal(false);
  readonly adjustments = signal<WorkloadDraft[]>([]);
  readonly resolutions = signal<{ id: string; action: 'preserve' | 'new' }[]>([]);
  readonly goalResolutions = signal<NonNullable<PlanningCommand['goalResolutions']>>([]);
  readonly importGoals = signal<NonNullable<PlanningCommand['importGoalResolutions']>>([]);
  readonly taskRefs = signal<Record<string, string[]>>({});
  readonly goalView = computed(() => {
    const plan = this.preview()?.plan;
    return plan && this.importMode() === 'merge'
      ? importGoalView(plan, this.lastMerge()?.goalImport, this.importGoals(), this.taskRefs())
      : null;
  });
  readonly goalActions = [
    { value: '', label: 'Choose an action', disabled: true },
    { value: 'create', label: 'Create new goal' },
    { value: 'reuse', label: 'Reuse existing goal' },
    { value: 'skip', label: 'Skip goal' },
  ];
  goalRow(id: string) {
    return this.goalView()?.goals.find((goal) => goal.id === id);
  }
  taskGoals(id: string) {
    return this.goalView()?.tasks.find((task) => task.id === id)?.linkedGoals ?? [];
  }
  countLabel(count: number, singular: string, plural = singular + 's') {
    return count + ' ' + (count === 1 ? singular : plural);
  }
  incompleteReuse() {
    return (
      this.goalView()?.goals.some((goal) => goal.action === 'reuse' && !goal.effective) ?? false
    );
  }
  declaredGoal(id: string) {
    return this.preview()?.plan.goals?.some((goal) => goal.id === id) ?? false;
  }
  chooseGoalAction(id: string, value: string) {
    const choice: NonNullable<PlanningCommand['importGoalResolutions']>[number] | null =
      value === 'create' || value === 'skip'
        ? { sourceId: id, action: value }
        : value === 'reuse'
          ? {
              sourceId: id,
              action: 'reuse',
              goalId: this.goalRow(id)?.action === 'reuse' ? this.goalRow(id)?.goalId : undefined,
            }
          : null;
    this.importGoals.update((rows) => [
      ...rows.filter((row) => row.sourceId !== id),
      ...(choice ? [choice] : []),
    ]);
    this.changed();
  }
  chooseExistingGoal(id: string, goalId: string) {
    this.importGoals.update((rows) => [
      ...rows.filter((row) => row.sourceId !== id),
      { sourceId: id, action: 'reuse', ...(goalId ? { goalId } : {}) },
    ]);
    this.changed();
  }
  goalOptions() {
    return [
      { value: '', label: 'Choose an existing goal', disabled: true },
      ...(this.lastMerge()?.goalImport?.eligibleGoals ?? []).map((goal) => ({
        value: goal.id,
        label:
          goal.title +
          ' · ' +
          goal.scope +
          ' · ' +
          (goal.weekId ?? goal.month ?? 'All weeks') +
          ' · ' +
          goal.status,
      })),
    ];
  }
  refsFor(id: string) {
    return (
      this.taskRefs()[id] ??
      this.preview()?.plan.tasks.find((task) => task.id === id)?.goalRefs ??
      []
    );
  }
  toggleRef(taskId: string, goalId: string, selected: boolean) {
    const current = this.refsFor(taskId);
    this.taskRefs.update((rows) => ({
      ...rows,
      [taskId]: selected
        ? [...new Set([...current, goalId])]
        : current.filter((id) => id !== goalId),
    }));
    this.changed();
  }
  goalCount(action: string) {
    return new Set(
      (this.goalView()?.goals ?? [])
        .filter((goal) => goal.action === action && (action !== 'reuse' || goal.effective))
        .map((goal) => goal.key ?? goal.id),
    ).size;
  }
  readonly resourceResolutions = signal<ResourceResolutions>({});
  readonly dirty = signal(false);
  readonly resolutionsPending = signal(false);
  private requestId = crypto.randomUUID();
  private readonly api = inject(WeeklyPlansApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private sequence = 0;
  private source: unknown;
  readonly closed = output<void>();
  readonly saved = output<SavedWeeklyPlan>();
  readonly stage = signal<
    'idle' | 'reading' | 'validating' | 'preview' | 'saving' | 'error' | 'conflict'
  >('idle');
  readonly preview = signal<ImportPreview | null>(null);
  readonly error = signal<PlanError | null>(null);
  readonly filename = signal('');
  readonly days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  ngAfterViewInit() {
    this.dialog().nativeElement.showModal();
  }
  busy() {
    return ['reading', 'validating', 'saving'].includes(this.stage());
  }
  close() {
    if (this.stage() === 'saving') return;
    if (this.dirty() && !window.confirm('Discard unsaved import merge adjustments?')) return;
    this.sequence++;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
  cancel(event: Event) {
    event.preventDefault();
    this.close();
  }
  async choose(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || this.busy()) return;
    if (
      this.dirty() &&
      !window.confirm('Discard unsaved import merge adjustments and choose another file?')
    )
      return;
    this.requestId = crypto.randomUUID();
    this.importGoals.set([]);
    this.taskRefs.set({});
    this.reviewed.set(false);
    this.step.set(1);
    this.merge.set(null);
    this.lastMerge.set(null);
    this.adjustments.set([]);
    this.resolutions.set([]);
    this.goalResolutions.set([]);
    this.resourceResolutions.set({});
    this.dirty.set(false);
    const sequence = ++this.sequence;
    this.preview.set(null);
    this.error.set(null);
    this.source = undefined;
    this.filename.set(file.name);
    if (!file.name.toLowerCase().endsWith('.json')) return this.fail('Choose a .json file.');
    if (file.size > MAX_PLAN_FILE_BYTES)
      return this.fail('The JSON file must be at most 500 KiB. Choose a smaller plan.');
    this.stage.set('reading');
    let text: string;
    try {
      text = await file.text();
    } catch {
      if (sequence === this.sequence) this.fail('The file could not be read. Select it again.');
      return;
    }
    if (sequence !== this.sequence || this.destroyRef.destroyed) return;
    try {
      this.source = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      this.fail(
        'This file is not valid JSON. Check commas, quotes, and brackets, then select it again.',
      );
      return;
    }
    this.validate();
  }
  validate() {
    if (
      this.source === undefined ||
      this.stage() === 'saving' ||
      this.stage() === 'validating' ||
      this.incompleteReuse()
    )
      return;
    this.preview.set(null);
    this.error.set(null);
    this.stage.set('validating');
    this.reviewed.set(true);
    this.step.set(2);
    this.api
      .preview(this.source)
      .pipe(
        switchMap((preview) =>
          this.planning.preview(this.command(preview)).pipe(map((merge) => ({ preview, merge }))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ preview, merge }) => {
          this.merge.set(merge);
          this.lastMerge.set(merge);
          this.preview.set({
            ...preview,
            canImport: merge.canConfirm,
            conflicts: merge.issues.map((issue) => ({
              code: issue.code,
              field: issue.id,
              message: issue.message,
            })),
          });
          this.stage.set(merge.canConfirm ? 'preview' : 'conflict');
          this.resolutionsPending.set(false);
        },
        error: (error) => {
          this.error.set(planError(error, this.source));
          this.stage.set('error');
        },
      });
  }
  confirm() {
    const merge = this.merge();
    if (this.stage() !== 'preview' || !merge?.canConfirm) return;
    this.stage.set('saving');
    this.error.set(null);
    this.planning
      .confirm(merge)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.dialog().nativeElement.close();
          const plan = result.plans.find((plan) => plan.weekId === result.selectedWeekId)!;
          this.saved.emit(plan);
          this.planning.accept(result);
          this.closed.emit();
        },
        error: (error) => {
          this.merge.set(null);
          this.preview.update((preview) => (preview ? { ...preview, canImport: false } : null));
          this.error.set(planError(error));
          this.stage.set('error');
        },
      });
  }
  tasksFor(date: string) {
    return this.preview()?.plan.tasks.filter((task) => task.date === date) ?? [];
  }
  canValidate() {
    return this.source !== undefined;
  }
  private command(preview: ImportPreview): PlanningCommand {
    return {
      requestId: this.requestId,
      kind: 'import',
      importedPlan: {
        ...preview.plan,
        tasks: preview.plan.tasks.map((task) => ({
          ...task,
          ...(preview.plan.schemaVersion === 2
            ? { goalRefs: this.taskRefs()[task.id] ?? task.goalRefs ?? [] }
            : {}),
        })),
      },
      ...(preview.plan.schemaVersion === 2 && this.importMode() !== 'metadata'
        ? { importGoalResolutions: this.importGoals() }
        : {}),
      importMode: this.importMode(),
      updateMetadata: this.updateMetadata(),
      resolutions: this.resolutions(),
      workload: this.importMode() === 'merge' ? this.adjustments() : [],
      goalResolutions: this.goalResolutions(),
      ...(preview.plan.resourceImport ? { resourceResolutions: this.resourceResolutions() } : {}),
    };
  }
  changed() {
    this.step.set(2);
    this.dirty.set(true);
    this.resolutionsPending.set(true);
    this.merge.set(null);
    this.preview.update((preview) => (preview ? { ...preview, canImport: false } : null));
    this.stage.set('conflict');
  }
  planningIssues() {
    return (
      this.lastMerge()?.issues.filter(
        (issue) => !issue.code.startsWith('RESOURCE_') && !issue.code.startsWith('IMPORT_GOAL_'),
      ) ?? []
    );
  }
  modeChanged(mode: string) {
    if (mode === 'merge' || mode === 'metadata') {
      this.importMode.set(mode);
      this.changed();
    }
  }
  resolution(id: string, action: string) {
    const resolution: { id: string; action: 'preserve' | 'new' } | null =
      action === 'preserve' || action === 'new' ? { id, action } : null;
    this.resolutions.update((items) => [
      ...items.filter((item) => item.id !== id),
      ...(resolution ? [resolution] : []),
    ]);
    this.changed();
  }
  resolutionValue(id: string) {
    return this.resolutions().find((item) => item.id === id)?.action ?? '';
  }
  adjustment(weekId: string) {
    return this.adjustments().find((item) => item.weekId === weekId);
  }
  adjusted(draft: WorkloadDraft) {
    this.adjustments.update((items) => [
      ...items.filter((item) => item.weekId !== draft.weekId),
      draft,
    ]);
    this.changed();
  }
  resolveGoal(goalId: string, scope: string) {
    const choice = this.lastMerge()
      ?.issues.find((issue) => issue.goalId === goalId)
      ?.promotions?.find((option) => String(option.scope) === scope);
    this.goalResolutions.update((items) => [
      ...items.filter((item) => item.goalId !== goalId),
      ...(choice ? [{ goalId, action: 'promote' as const, ...choice }] : []),
    ]);
    this.changed();
  }
  goalResolutionValue(goalId: string) {
    return this.goalResolutions().find((item) => item.goalId === goalId)?.scope ?? '';
  }
  issueTitle(id: string) {
    if (id.startsWith('goal:')) return 'Goal period conflict';
    const plan = this.preview()?.plan;
    return (
      plan?.tasks.find((task) => task.id === id || id.endsWith(':' + task.id))?.title ??
      (id.startsWith('objective:') ? plan?.objectives?.[Number(id.split(':')[1])] : null) ??
      id
    );
  }
  issueValues(id: string) {
    const plan = this.preview()?.plan;
    if (id.startsWith('objective:'))
      return {
        existing:
          this.lastMerge()
            ?.plans.find((row) => row.weekId === plan?.weekId)
            ?.objectives.join(' · ') || 'Saved Weekly Goals retained',
        imported: plan?.objectives?.[Number(id.split(':')[1])] ?? 'Unavailable objective',
      };
    const incoming = plan?.tasks.find((task) => task.id === id || id.endsWith(':' + task.id));
    const saved = this.lastMerge()
      ?.plans.find((row) => row.weekId === plan?.weekId)
      ?.tasks.find((task) => task.id === incoming?.id);
    return incoming && saved
      ? {
          existing:
            saved.title +
            ' · ' +
            saved.date +
            ' · ' +
            saved.estimatedMinutes +
            ' min · ' +
            saved.xpReward +
            ' XP · ' +
            saved.status,
          imported:
            incoming.title +
            ' · ' +
            incoming.date +
            ' · ' +
            incoming.estimatedMinutes +
            ' min · ' +
            incoming.xpReward +
            ' XP',
        }
      : null;
  }
  identityOptions(id: string) {
    return [
      { value: '', label: 'Choose an explicit resolution' },
      { value: 'preserve', label: 'Preserve saved records / skip imported update' },
      ...(id.startsWith('objective:') ? [{ value: 'new', label: 'Add as a new Weekly Goal' }] : []),
    ];
  }
  promotionOptions(id: string) {
    return [
      { value: '', label: 'Choose an explicit promotion' },
      ...(this.lastMerge()?.issues.find((issue) => issue.goalId === id)?.promotions ?? []).map(
        (option) => ({
          value: String(option.scope),
          label: 'Promote to ' + this.scopeLabel(option.scope) + ' Goal ' + (option.month || ''),
        }),
      ),
    ];
  }
  workloadConflict() {
    return !!this.planningIssues().some((issue) => issue.code === 'WORKLOAD_EXCEEDED');
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.dirty() || this.stage() === 'saving') {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  private fail(message: string) {
    this.error.set({ message, details: [] });
    this.stage.set('error');
  }
}
