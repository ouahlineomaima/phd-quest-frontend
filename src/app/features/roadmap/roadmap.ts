import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { ElementRef } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IslandPreview, islandStyle } from './island-style-picker';
import { AdventureMap } from './adventure-map';
import type { IslandGroup } from './adventure-layout';
import { RoadmapStatus } from '../../shared/models/domain.enums';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { privateCallbackActive, watchResearchChanges } from '../../core/auth/research-scope';
import { RoadmapImportDialog } from './roadmap-import-dialog';
import type { ImportedRoadmap } from './roadmap-import-dialog';
import { Badge, Card, EmptyState, Loading, Progress } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { Disclosure } from '../../shared/components/disclosure';
import { FormValidation } from '../../shared/components/form-validation';
import { RoadmapEditor } from './roadmap-editor';
import { Switch } from '../../shared/components/switch';
import type { RoadmapCommand, RoadmapStructure, RoadmapYear } from './roadmap-management.models';
import { GoalPicker } from '../goals/goal-picker';
import { researchTimestamp, researchDate } from '../../shared/formatting/research-format';
import { ToastService } from '../../core/services/toast.service';
import { GamificationState } from '../../core/services/gamification.service';
import { calendarDate } from '../../core/services/gamification-calendar';
import { ResearchApi, researchError } from '../../core/services/research-api';
import type { Checkpoint, Goal, ResearchLevel } from '../../core/services/research-api';

export function sameGoalIds(left: string[] = [], right: string[] = []): boolean {
  const orderedRight = [...right].sort();
  return (
    left.length === right.length &&
    [...left].sort().every((id, index) => id === orderedRight[index])
  );
}
export function chapterReady(level: ResearchLevel): boolean {
  return (
    level.checkpoints.some((checkpoint) => checkpoint.mandatory) &&
    level.checkpoints
      .filter((checkpoint) => checkpoint.mandatory)
      .every((checkpoint) => checkpoint.completed)
  );
}
export function moved<T>(values: T[], index: number, offset: number): T[] {
  const target = index + offset;
  if (target < 0 || target >= values.length) return values;
  const next = [...values];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
interface CheckpointDraft extends Checkpoint {
  draftKey: string;
}

@Component({
  selector: 'pq-roadmap',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    IslandPreview,
    AdventureMap,
    RoadmapImportDialog,
    Badge,
    Card,
    EmptyState,
    Loading,
    Progress,
    Icon,
    Tooltip,
    Disclosure,
    FormValidation,
    GoalPicker,
    RoadmapEditor,
    Switch,
  ],
  templateUrl: './roadmap.html',
  styleUrl: './roadmap.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)', '(window:resize)': 'layoutDrawer()' },
})
export class Roadmap {
  readonly date = researchDate;
  readonly today = computed(
    () => this.calendar.summary()?.todayActivity.date ?? calendarDate(Date.now(), this.timezone()),
  );
  readonly dueDate = signal('');
  readonly defenseDraft = signal<string | null>(null);
  readonly deadlineStates = computed(() =>
    Object.fromEntries(
      this.levels().map((level) => [
        level.id,
        level.targetDate &&
        level.targetDate < this.today() &&
        level.status !== RoadmapStatus.Completed
          ? ('overdue' as const)
          : ('none' as const),
      ]),
    ),
  );
  defenseRemaining() {
    const target = this.structure()?.defenseTargetDate;
    if (!target) return '';
    const days = Math.round((Date.parse(target) - Date.parse(this.today())) / 86400000);
    return days === 0
      ? 'Target date is today'
      : Math.abs(days) +
          ' ' +
          (Math.abs(days) === 1 ? 'day' : 'days') +
          (days > 0 ? ' remaining' : ' past target');
  }
  saveDefenseDate(event: Event) {
    event.preventDefault();
    if (this.defenseDraft() === null || this.busy()) return;
    this.save({ type: 'set-defense-target', targetDate: this.defenseDraft() || null });
  }
  changeDefenseDate(value: string) {
    if (this.defenseDraft() === null) this.draftRevision = this.structure()?.revision ?? 0;
    this.defenseDraft.set(value);
  }
  readonly mapAppearance = signal<'fantasy-game' | 'anime-adventure' | 'normal'>('fantasy-game');
  readonly appearanceLoading = signal(true);
  readonly appearanceSaving = signal(false);
  readonly appearanceError = signal('');
  private appearanceVersion = 0;
  loadMapAppearance() {
    this.appearanceLoading.set(true);
    this.appearanceError.set('');
    this.api
      .get<{ appearance: 'fantasy-game' | 'anime-adventure' | 'normal'; version: number }>(
        'notifications/preferences/map-appearance',
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          if (!this.alive()) return;
          this.mapAppearance.set(value.appearance);
          this.appearanceVersion = value.version;
          this.appearanceLoading.set(false);
        },
        error: (e) => {
          if (this.alive()) {
            this.appearanceError.set(researchError(e));
            this.appearanceLoading.set(false);
          }
        },
      });
  }
  saveMapAppearance(value: string) {
    if (
      this.appearanceSaving() ||
      this.appearanceLoading() ||
      this.appearanceError() ||
      (value !== 'fantasy-game' && value !== 'anime-adventure' && value !== 'normal') ||
      value === this.mapAppearance()
    )
      return;
    this.appearanceSaving.set(true);
    this.api
      .change<{ appearance: 'fantasy-game' | 'anime-adventure' | 'normal'; version: number }>(
        'POST',
        'notifications/preferences/map-appearance',
        { appearance: value, version: this.appearanceVersion },
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          if (!this.alive()) return;
          this.mapAppearance.set(saved.appearance);
          this.appearanceVersion = saved.version;
          this.appearanceSaving.set(false);
          this.toasts.show('Roadmap view saved.', 'success');
        },
        error: (e) => {
          if (this.alive()) {
            this.appearanceSaving.set(false);
            this.appearanceError.set(researchError(e));
          }
        },
      });
  }
  readonly managementPage = inject(ActivatedRoute).snapshot.data['management'] === true;
  private readonly router = inject(Router);
  private readonly inlineChapter = viewChild<ElementRef<HTMLElement>>('inlineChapter');
  private editorElement() {
    return this.inlineChapter()?.nativeElement ?? this.chapter().nativeElement;
  }
  readonly yearStyle = (year: RoadmapYear) => year.islandStyle ?? islandStyle(year.id);
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly alive = privateCallbackActive();
  private readonly toasts = inject(ToastService);
  readonly accountGeneration = inject(AuthSession).generation();
  readonly calendar = inject(GamificationState);
  readonly timezone = computed(() => this.calendar.summary()?.timezone ?? 'UTC');
  readonly timestamp = researchTimestamp;
  private readonly chapter = viewChild.required<ElementRef<HTMLDialogElement>>('chapter');
  private readonly completionDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('completionDialog');
  readonly completion = signal<{
    levelId: string;
    title: string;
    label: string;
    type: 'complete-level' | 'revalidate-level' | 'validate-checkpoint';
    checkpointIdentity?: string;
    completed?: boolean;
    evidence?: string;
    consequence?: string;
    revision: number;
  } | null>(null);
  readonly completionError = signal('');
  readonly completionBlocked = signal(false);
  private completionOpener: HTMLElement | null = null;
  private readonly validation = viewChild(FormValidation);
  private readonly checkpointValidation = viewChild<FormValidation>('checkpointValidation');
  private loadRequest?: Subscription;
  private goalsRequest?: Subscription;
  private opener: HTMLElement | null = null;
  readonly goalOptions = signal<Goal[]>([]);
  readonly goalLoading = signal(false);
  readonly goalError = signal('');
  readonly goalsLoaded = signal(false);
  readonly goalIds = signal<Record<string, string[]>>({});
  readonly evidence = signal<Record<string, string>>({});
  readonly importOpen = signal(false);
  readonly levels = signal<ResearchLevel[]>([]);
  readonly selected = signal<string | null>(null);
  readonly structure = signal<RoadmapStructure | null>(null);
  readonly managing = computed(() => this.managementPage);
  readonly editor = signal<{
    command: RoadmapCommand;
    context: string;
    activation?: boolean;
    upgrade?: boolean;
    revision: number;
  } | null>(null);
  private draftRevision = 0;
  readonly tab = signal<'overview' | 'checkpoints'>('overview');
  readonly expanded = signal(false);
  readonly editingOverview = signal(false);
  readonly editingCheckpoints = signal(false);
  readonly outcomes = signal<string[]>([]);
  readonly checkpointDrafts = signal<CheckpointDraft[]>([]);
  readonly visibleCheckpoints = computed<Checkpoint[]>(() =>
    this.editingCheckpoints() ? this.checkpointDrafts() : (this.detail()?.checkpoints ?? []),
  );
  readonly checkpointDropTarget = signal<string | null>(null);
  private draggingCheckpoint: { levelId: string; id: string } | null = null;
  private checkpointOriginal = '';
  readonly definitionsDirty = computed(
    () =>
      this.editingCheckpoints() &&
      JSON.stringify(this.checkpointDrafts()) !== this.checkpointOriginal,
  );
  readonly levelTitle = signal('');
  readonly description = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly current = computed(() =>
    this.levels().find((level) => level.status === RoadmapStatus.Current),
  );
  readonly completed = computed(
    () => this.levels().filter((level) => level.status === RoadmapStatus.Completed).length,
  );
  readonly detail = computed(() => this.levels().find((level) => level.id === this.selected()));
  readonly preparation = computed(() => this.levels().find((level) => level.levelNumber === 0));
  readonly years = computed(() =>
    (this.structure()?.years ?? []).map((year, i) => ({
      ...year,
      number: i + 1,
      levels: this.levels().filter((level) =>
        this.structure()?.modelVersion === 2 ? level.yearId === year.id : level.year === i + 1,
      ),
    })),
  );
  readonly islandGroups = computed<IslandGroup[]>(() => [
    ...(this.preparation()
      ? [
          {
            id: this.preparation()!.id,
            title: this.preparation()!.title,
            number: null,
            style: 'preparation' as const,
            levels: [this.preparation()!],
          },
        ]
      : []),
    ...this.years().map((year) => ({
      id: year.id,
      title: year.title,
      number: year.number,
      style: this.yearStyle(year),
      levels: year.levels,
    })),
  ]);
  readonly overviewDirty = computed(
    () =>
      !!this.detail() &&
      this.editingOverview() &&
      (this.levelTitle() !== this.detail()!.title ||
        this.description() !== this.detail()!.description ||
        this.dueDate() !== (this.detail()!.targetDate ?? '') ||
        JSON.stringify(this.outcomes()) !== JSON.stringify(this.detail()!.objectives)),
  );
  readonly checkpointDirty = computed(
    () =>
      !!this.detail()?.checkpoints.some(
        (checkpoint) => this.evidenceDirty(checkpoint) || this.linksDirty(checkpoint),
      ),
  );
  readonly draftDirty = computed(
    () =>
      this.overviewDirty() ||
      this.checkpointDirty() ||
      this.definitionsDirty() ||
      this.defenseDraft() !== null,
  );
  readonly ready = chapterReady;
  readonly requiredCheckpoint = (checkpoint: Checkpoint) => checkpoint.mandatory;
  acceptStructure(value: RoadmapStructure) {
    this.structure.set(value);
    this.levels.set(value.levels);
  }
  toggleManagement() {
    void this.router.navigate(['/app/roadmap/manage']);
  }
  toggleLevel(event: Event, level: ResearchLevel) {
    if (event.defaultPrevented || (event.target as Element).closest('button,select')) return;
    event.preventDefault();
    if (this.selected() === level.id) this.closeChapter();
    else this.open(level);
  }
  editYear(year: RoadmapYear) {
    this.openEditor(
      {
        type: 'rename-year',
        yearId: year.id,
        title: year.title,
        islandStyle: this.yearStyle(year),
      },
      year.title,
    );
  }
  reorderYear(index: number, offset: number) {
    if (!this.canLeave()) return;
    this.closeChapter(false);
    this.draftRevision = this.structure()?.revision ?? 0;
    this.save({
      type: 'reorder-years',
      yearIds: moved(this.years(), index, offset).map((year) => year.id),
    });
  }
  reorderLevel(year: RoadmapYear, id: string, offset: number) {
    const levels = this.levels().filter((level) => level.yearId === year.id),
      index = levels.findIndex((level) => level.id === id);
    if (!this.canLeave()) return;
    this.closeChapter(false);
    this.draftRevision = this.structure()?.revision ?? 0;
    this.save({
      type: 'reorder-levels',
      yearId: year.id,
      levelIds: moved(levels, index, offset).map((level) => level.id),
    });
  }
  moveLevel(level: ResearchLevel, event: Event) {
    const select = event.target as HTMLSelectElement,
      yearId = select.value;
    select.value = level.yearId ?? '';
    if (!yearId || yearId === level.yearId || !this.canLeave()) return;
    this.closeChapter(false);
    this.draftRevision = this.structure()?.revision ?? 0;
    this.save({ type: 'move-level', levelId: level.id, yearId });
  }
  exportRoadmap() {
    const years = this.years();
    const file = {
      schemaVersion: 2,
      roadmapId: 'research-roadmap',
      title: 'Research roadmap',
      durationYears: years.length,
      ...(this.structure()?.defenseTargetDate
        ? { defenseTargetDate: this.structure()!.defenseTargetDate }
        : {}),
      years: years.map((year) => ({
        id: 'year-' + year.id,
        title: year.title,
        islandStyle: this.yearStyle(year),
      })),
      levels: this.levels().map((level) => ({
        phase: level.levelNumber === 0 ? 'preparation' : 'research',
        yearId: level.levelNumber === 0 ? null : 'year-' + level.yearId,
        title: level.title,
        description: level.description,
        ...(level.targetDate ? { targetDate: level.targetDate } : {}),
        objectives: level.objectives,
        checkpoints: level.checkpoints.map((cp, i) => ({
          id: 'checkpoint-' + (i + 1),
          title: cp.title,
          description: cp.description ?? '',
          required: cp.mandatory,
        })),
      })),
    };
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
      ),
      anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'roadmap.v2.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }
  openEditor(command: RoadmapCommand, context: string, activation = false, upgrade = false) {
    if (this.busy() || !this.canLeave()) return;
    const detail = this.detail();
    if (detail) {
      this.editingOverview.set(false);
      this.editingCheckpoints.set(false);
      this.evidence.set(Object.fromEntries(detail.checkpoints.map((cp) => [cp.id, cp.evidence])));
      this.goalIds.set(
        Object.fromEntries(detail.checkpoints.map((cp) => [cp.id, [...(cp.goalIds ?? [])]])),
      );
    }
    this.editor.set({
      command,
      context,
      activation,
      upgrade,
      revision: this.structure()?.revision ?? 0,
    });
  }
  editorSaved(value: RoadmapStructure) {
    this.acceptStructure(value);
    this.draftRevision = value.revision;
    if (this.selected() && !value.levels.some((level) => level.id === this.selected()))
      this.closeChapter(false);
    const detail = this.detail();
    if (detail) {
      this.evidence.set(Object.fromEntries(detail.checkpoints.map((cp) => [cp.id, cp.evidence])));
      this.goalIds.set(
        Object.fromEntries(detail.checkpoints.map((cp) => [cp.id, [...(cp.goalIds ?? [])]])),
      );
    }
    this.toasts.show('Roadmap changes saved.', 'success');
  }
  appendEligible(year: RoadmapYear) {
    return !this.levels().some(
      (level) =>
        level.phase === 'research' &&
        (this.structure()?.years.find((value) => value.id === level.yearId)?.order ?? 0) >
          year.order &&
        level.status !== RoadmapStatus.Locked,
    );
  }
  addLevel(year: RoadmapYear) {
    this.openEditor(
      { type: 'add-level', yearId: year.id },
      year.title,
      this.levels().every((level) => level.status === RoadmapStatus.Completed),
    );
  }
  editCheckpoint(level: ResearchLevel, checkpoint: Checkpoint) {
    if (level.id !== this.detail()?.id || !this.editCheckpoints()) return;
    this.focusCheckpoint(checkpoint.id);
  }
  private focusCheckpoint(id: string) {
    requestAnimationFrame(() => {
      if (!this.alive()) return;
      const card = Array.from(
        this.editorElement().querySelectorAll<HTMLDetailsElement>('[data-checkpoint-id]'),
      ).find((element) => element.dataset['checkpointId'] === id);
      if (card) {
        card.open = true;
        card.querySelector<HTMLInputElement>('input')?.focus();
      }
    });
  }
  definitionProtected(checkpoint: Checkpoint) {
    return checkpoint.completed;
  }
  changeOutcome(index: number, value: string) {
    this.outcomes.update((values) => values.map((item, i) => (i === index ? value : item)));
  }
  moveOutcome(index: number, offset: number) {
    this.outcomes.update((values) => moved(values, index, offset));
  }
  removeOutcome(index: number) {
    this.outcomes.update((values) => values.filter((_, i) => i !== index));
  }
  addOutcome() {
    if (this.outcomes().length < 20) this.outcomes.update((values) => [...values, '']);
  }
  editCheckpoints() {
    if (this.busy() || !this.detail() || this.structure()?.modelVersion !== 2) return false;
    if (this.editingCheckpoints()) return true;
    if (!this.canLeave()) return false;
    this.editingOverview.set(false);
    this.editingCheckpoints.set(false);
    const level = this.detail()!;
    this.evidence.set(Object.fromEntries(level.checkpoints.map((cp) => [cp.id, cp.evidence])));
    this.goalIds.set(
      Object.fromEntries(level.checkpoints.map((cp) => [cp.id, [...(cp.goalIds ?? [])]])),
    );
    this.checkpointDrafts.set(
      level.checkpoints.map((cp) => ({ ...cp, draftKey: cp.checkpointIdentity ?? cp.id })),
    );
    this.checkpointOriginal = JSON.stringify(this.checkpointDrafts());
    this.draftRevision = this.structure()?.revision ?? 0;
    this.editingCheckpoints.set(true);
    return true;
  }
  changeDefinition(index: number, fields: Partial<CheckpointDraft>) {
    this.checkpointDrafts.update((values) =>
      values.map((value, i) => (i === index ? { ...value, ...fields } : value)),
    );
  }
  moveCheckpoint(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= this.visibleCheckpoints().length || !this.editCheckpoints()) return;
    this.checkpointDrafts.update((values) => moved(values, index, offset));
  }
  startCheckpointDrag(event: DragEvent, checkpoint: Checkpoint) {
    if (this.busy() || !this.detail() || !event.dataTransfer) {
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    this.draggingCheckpoint = { levelId: this.detail()!.id, id: checkpoint.id };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', checkpoint.id);
  }
  overCheckpoint(event: DragEvent, checkpoint: Checkpoint) {
    if (
      this.busy() ||
      this.draggingCheckpoint?.levelId !== this.detail()?.id ||
      this.draggingCheckpoint?.id === checkpoint.id
    )
      return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    this.checkpointDropTarget.set(checkpoint.id);
  }
  dropCheckpoint(event: DragEvent, checkpoint: Checkpoint) {
    event.preventDefault();
    event.stopPropagation();
    const source = this.draggingCheckpoint;
    this.endCheckpointDrag();
    if (!source || source.levelId !== this.detail()?.id || this.busy()) return;
    const values = this.visibleCheckpoints(),
      from = values.findIndex((value) => value.id === source.id),
      to = values.findIndex((value) => value.id === checkpoint.id);
    if (from < 0 || to < 0 || from === to || !this.editCheckpoints()) return;
    this.checkpointDrafts.update((drafts) => {
      const next = [...drafts];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  }
  endCheckpointDrag() {
    this.draggingCheckpoint = null;
    this.checkpointDropTarget.set(null);
  }
  addCheckpointDraft() {
    if (this.visibleCheckpoints().length >= 100 || !this.editCheckpoints()) return;
    const key = crypto.randomUUID();
    this.checkpointDrafts.update((values) => [
      ...values,
      {
        draftKey: key,
        id: 'draft-' + key,
        title: '',
        description: '',
        mandatory: true,
        completed: false,
        validatedAt: null,
        firstValidatedAt: null,
        evidence: '',
        goalIds: [],
      },
    ]);
    this.focusCheckpoint('draft-' + key);
  }
  removeCheckpointDraft(index: number) {
    if (index < 0 || this.busy() || this.checkpointDrafts()[index]?.completed) return;
    this.checkpointDrafts.update((values) => values.filter((_, i) => i !== index));
  }
  startCheckpointDelete(checkpoint: Checkpoint) {
    if (checkpoint.completed || !this.editCheckpoints()) return;
    this.removeCheckpointDraft(this.checkpointDrafts().findIndex((cp) => cp.id === checkpoint.id));
  }
  cancelCheckpoints() {
    if (
      this.busy() ||
      (this.definitionsDirty() && !window.confirm('Discard unsaved checkpoint changes?'))
    )
      return;
    this.editingCheckpoints.set(false);
    this.endCheckpointDrag();
  }
  saveCheckpoints(event: Event) {
    event.preventDefault();
    if (
      !this.editingCheckpoints() ||
      this.busy() ||
      !this.checkpointValidation()?.validate() ||
      !this.detail()
    )
      return;
    const level = this.detail()!,
      kept = new Set(this.checkpointDrafts().map((cp) => cp.checkpointIdentity));
    const deleted = level.checkpoints.filter((cp) => !kept.has(cp.checkpointIdentity));
    const command: RoadmapCommand = {
      type: 'edit-checkpoints',
      levelId: level.id,
      deleteCheckpointIds: deleted.map((cp) => cp.checkpointIdentity!),
      checkpoints: this.checkpointDrafts().map((cp) => ({
        ...(cp.checkpointIdentity ? { checkpointIdentity: cp.checkpointIdentity } : {}),
        title: cp.title.trim(),
        description: (cp.description ?? '').trim(),
        mandatory: cp.mandatory,
      })),
    };
    const accepted = () => this.editingCheckpoints.set(false);
    if (!deleted.length) {
      this.save(command, accepted);
      return;
    }
    this.busy.set(true);
    this.api
      .change<{ canConfirm: boolean; blockers: string[]; digest: string }>(
        'POST',
        'roadmap/commands/preview',
        { revision: this.draftRevision, command },
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (preview) => {
          this.busy.set(false);
          if (!preview.canConfirm) {
            this.error.set(preview.blockers.join(' '));
            this.toasts.show(this.error(), 'error');
            return;
          }
          const links = deleted.reduce((sum, cp) => sum + (cp.goalIds?.length ?? 0), 0);
          if (
            !window.confirm(
              `Delete ${deleted.length} checkpoint(s) and remove ${links} checkpoint-to-goal association(s)? Goals and tasks will be preserved. Other pending checkpoint edits will be saved together.`,
            )
          )
            return;
          this.save(command, accepted, { digest: preview.digest, confirmation: 'DELETE' });
        },
        error: (error) => {
          this.busy.set(false);
          this.report(error);
        },
      });
  }
  refreshDraft() {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .get<RoadmapStructure>('roadmap/structure')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (value) => {
          this.acceptStructure(value);
          this.draftRevision = value.revision;
          this.busy.set(false);
          this.error.set('Latest research loaded. Review your retained changes before saving.');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.report(error);
        },
      });
  }
  constructor() {
    this.loadMapAppearance();
    watchResearchChanges(() => {
      if (this.busy() || this.editor()) return;
      this.load();
      if (this.detail()) this.loadGoals();
    });
    this.load();
    const resize = new ResizeObserver(() => this.layoutDrawer());
    afterNextRender(() => {
      for (const target of document.querySelectorAll('.topbar,.sidebar')) resize.observe(target);
    });
    this.destroy.onDestroy(() => {
      resize.disconnect();
      this.loadRequest?.unsubscribe();
      this.goalsRequest?.unsubscribe();
    });
  }
  load() {
    this.loadRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.loadRequest = this.api
      .get<RoadmapStructure>('roadmap/structure')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (structure) => {
          const retainedDraft =
            this.editingOverview() || this.editingCheckpoints() || this.checkpointDirty();
          this.acceptStructure(structure);
          const level = this.detail();
          if (level && !retainedDraft) {
            this.draftRevision = structure.revision;
            this.goalIds.set(
              Object.fromEntries(level.checkpoints.map((cp) => [cp.id, [...(cp.goalIds ?? [])]])),
            );
            this.evidence.set(
              Object.fromEntries(level.checkpoints.map((cp) => [cp.id, cp.evidence])),
            );
          }
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.report(error);
        },
      });
  }
  validated(level: ResearchLevel) {
    return level.checkpoints.filter((checkpoint) => checkpoint.completed).length;
  }
  progress(level: ResearchLevel) {
    return level.checkpoints.length
      ? Math.round((this.validated(level) / level.checkpoints.length) * 100)
      : 0;
  }
  onImported(result: ImportedRoadmap) {
    this.selected.set(null);
    this.goalsLoaded.set(false);
    this.toasts.show('Imported ' + result.metadata.title + '.', 'success');
  }
  openImport() {
    if (this.busy() || !this.canLeave()) return;
    this.closeChapter(false);
    this.importOpen.set(true);
  }
  closeImport() {
    this.importOpen.set(false);
    this.load();
  }
  open(level: ResearchLevel) {
    if (this.busy() || !this.canLeave()) return;
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.selected.set(level.id);
    this.draftRevision = this.structure()?.revision ?? 0;
    this.tab.set('overview');
    this.editingOverview.set(false);
    this.editingCheckpoints.set(false);
    this.expanded.set(false);
    this.levelTitle.set(level.title);
    this.description.set(level.description);
    this.dueDate.set(level.targetDate ?? '');
    this.evidence.set(
      Object.fromEntries(
        level.checkpoints.map((checkpoint) => [checkpoint.id, checkpoint.evidence]),
      ),
    );
    this.goalIds.set(
      Object.fromEntries(
        level.checkpoints.map((checkpoint) => [checkpoint.id, [...(checkpoint.goalIds ?? [])]]),
      ),
    );
    this.error.set('');
    queueMicrotask(() => {
      if (this.alive()) {
        this.present();
        this.editorElement()
          .querySelector<HTMLHeadingElement>('h2')
          ?.focus({ preventScroll: true });
      }
    });
    if (!this.goalsLoaded()) this.loadGoals();
  }
  loadGoals() {
    this.goalsRequest?.unsubscribe();
    this.goalLoading.set(true);
    this.goalError.set('');
    this.goalsRequest = this.api
      .get<Goal[]>('goals')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (goals) => {
          this.goalOptions.set(goals);
          this.goalsLoaded.set(true);
          this.goalLoading.set(false);
        },
        error: (error: unknown) => {
          this.goalLoading.set(false);
          this.goalError.set(researchError(error));
          this.toasts.show(researchError(error), 'error');
        },
      });
  }
  changeLinks(id: string, ids: string[]) {
    this.goalIds.update((values) => ({ ...values, [id]: ids }));
  }
  changeEvidence(id: string, value: string) {
    this.evidence.update((values) => ({ ...values, [id]: value }));
  }
  cancelGoalLinks(checkpoint: Checkpoint) {
    if (this.busy()) return;
    this.changeLinks(checkpoint.id, [...(checkpoint.goalIds ?? [])]);
  }
  guardDisclosure(event: Event) {
    const details = (event.currentTarget as HTMLElement).closest('details');
    if (details?.open && this.busy()) event.preventDefault();
  }
  linksDirty(checkpoint: Checkpoint) {
    return !sameGoalIds(this.goalIds()[checkpoint.id] ?? checkpoint.goalIds, checkpoint.goalIds);
  }
  evidenceDirty(checkpoint: Checkpoint) {
    return (this.evidence()[checkpoint.id] ?? checkpoint.evidence) !== checkpoint.evidence;
  }
  discardCheckpoint(checkpoint: Checkpoint) {
    if (this.busy()) return;
    if (
      (this.linksDirty(checkpoint) || this.evidenceDirty(checkpoint)) &&
      !window.confirm('Discard unsaved changes for this checkpoint?')
    )
      return;
    this.changeLinks(checkpoint.id, [...(checkpoint.goalIds ?? [])]);
    this.changeEvidence(checkpoint.id, checkpoint.evidence);
  }
  saveGoalLinks(level: ResearchLevel, checkpoint: Checkpoint) {
    if (!this.goalsLoaded() || this.goalLoading() || this.goalError()) return;
    this.save(
      {
        type: 'link-goals',
        levelId: level.id,
        checkpointIdentity: checkpoint.checkpointIdentity,
        goalIds: this.goalIds()[checkpoint.id] ?? [],
      },
      (saved) => {
        this.changeLinks(
          checkpoint.id,
          saved.checkpoints.find((value) => value.id === checkpoint.id)?.goalIds ?? [],
        );
      },
    );
  }
  saveEvidence(level: ResearchLevel, checkpoint: Checkpoint) {
    if (this.editingCheckpoints() || this.structure()?.modelVersion !== 2) return;
    this.save(
      {
        type: 'save-evidence',
        levelId: level.id,
        checkpointIdentity: checkpoint.checkpointIdentity,
        evidence: this.evidence()[checkpoint.id] ?? checkpoint.evidence,
      },
      (saved) => {
        this.changeEvidence(
          checkpoint.id,
          saved.checkpoints.find((value) => value.id === checkpoint.id)!.evidence,
        );
      },
    );
  }
  checkpoint(level: ResearchLevel, checkpoint: Checkpoint) {
    if (
      this.busy() ||
      this.loading() ||
      this.completion() ||
      level.status === RoadmapStatus.Locked ||
      this.editingCheckpoints() ||
      !checkpoint.checkpointIdentity
    )
      return;
    this.completionOpener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.completionError.set('');
    this.completionBlocked.set(false);
    this.completion.set({
      levelId: level.id,
      title: checkpoint.title,
      label: checkpoint.completed ? 'Undo checkpoint validation' : 'Validate checkpoint',
      type: 'validate-checkpoint',
      checkpointIdentity: checkpoint.checkpointIdentity,
      completed: !checkpoint.completed,
      evidence: this.evidence()[checkpoint.id] ?? checkpoint.evidence,
      revision: this.draftRevision,
      consequence:
        level.status === RoadmapStatus.Completed && checkpoint.mandatory && checkpoint.completed
          ? 'This completed level will need revalidation.'
          : undefined,
    });
    queueMicrotask(() => {
      if (this.alive() && this.completion()) this.completionDialog().nativeElement.showModal();
    });
  }
  editOverview() {
    if (this.busy() || !this.detail()) return;
    if (this.editingCheckpoints() && !this.canLeave()) return;
    this.editingCheckpoints.set(false);
    this.levelTitle.set(this.detail()!.title);
    this.description.set(this.detail()!.description);
    this.dueDate.set(this.detail()!.targetDate ?? '');
    this.outcomes.set([...this.detail()!.objectives]);
    this.editingOverview.set(true);
    this.draftRevision = this.structure()?.revision ?? 0;
    requestAnimationFrame(() => {
      if (this.alive())
        this.editorElement().querySelector<HTMLInputElement>('[name="title"]')?.focus();
    });
  }
  cancelOverview() {
    if (this.busy() || (this.overviewDirty() && !window.confirm('Discard unsaved level details?')))
      return;
    this.editingOverview.set(false);
  }
  saveDetails(event: Event) {
    event.preventDefault();
    if (this.tab() !== 'overview') {
      this.tab.set('overview');
      requestAnimationFrame(() => {
        if (this.alive()) this.saveDetails(event);
      });
      return;
    }
    const level = this.detail();
    if (!level || !this.validation()?.validate()) return;
    const details = [
      !this.levelTitle().trim() ? { field: 'title', message: 'Level title is required.' } : null,
    ].filter(Boolean);
    if (details.length) {
      this.validation()?.serverErrors(details);
      return;
    }
    this.save(
      {
        type: 'edit-level',
        levelId: level.id,
        title: this.levelTitle().trim(),
        description: this.description().trim(),
        targetDate: this.dueDate() || null,
        objectives: this.outcomes().map((value) => value.trim()),
      },
      () => this.editingOverview.set(false),
    );
  }
  complete(level: ResearchLevel) {
    if (level.status !== RoadmapStatus.Current) return;
    this.requestCompletion(level, 'complete-level');
  }
  revalidate(level: ResearchLevel) {
    if (!level.needsRevalidation) return;
    this.requestCompletion(level, 'revalidate-level');
  }
  private requestCompletion(level: ResearchLevel, type: 'complete-level' | 'revalidate-level') {
    if (
      this.busy() ||
      this.loading() ||
      this.completion() ||
      !chapterReady(level) ||
      this.draftDirty()
    )
      return;
    this.completionOpener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.completionError.set('');
    this.completionBlocked.set(false);
    this.completion.set({
      levelId: level.id,
      title: level.title,
      type,
      revision: this.draftRevision,
      label:
        type === 'revalidate-level'
          ? 'Revalidate level'
          : level.levelNumber === 0
            ? 'Complete Preparation Camp'
            : 'Complete level ' + level.displayNumber,
    });
    queueMicrotask(() => {
      if (this.alive() && this.completion()) this.completionDialog().nativeElement.showModal();
    });
  }
  cancelCompletion(event?: Event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.busy()) return;
    this.finishCompletion();
  }
  private finishCompletion() {
    this.completionDialog().nativeElement.close();
    this.completion.set(null);
    this.layoutDrawer();
    requestAnimationFrame(() => {
      if (this.alive())
        (this.completionOpener?.isConnected
          ? this.completionOpener
          : this.editorElement().querySelector<HTMLElement>('h2')
        )?.focus({ preventScroll: true });
    });
  }
  confirmCompletion() {
    const action = this.completion(),
      level = this.detail();
    if (!action || this.busy() || this.loading() || this.completionBlocked()) return;
    const checkpoint = level?.checkpoints.find(
      (cp) => cp.checkpointIdentity === action.checkpointIdentity,
    );
    const eligible =
      action.type === 'validate-checkpoint'
        ? !!checkpoint &&
          level?.status !== RoadmapStatus.Locked &&
          checkpoint.completed !== action.completed &&
          !this.editingCheckpoints() &&
          (this.evidence()[checkpoint.id] ?? checkpoint.evidence) === action.evidence
        : !!level &&
          chapterReady(level) &&
          !this.draftDirty() &&
          (action.type === 'complete-level'
            ? level.status === RoadmapStatus.Current
            : !!level.needsRevalidation);
    if (
      !level ||
      level.id !== action.levelId ||
      this.structure()?.revision !== action.revision ||
      !eligible
    ) {
      this.completionBlocked.set(true);
      this.completionError.set(
        'This level changed. Cancel and refresh its details before trying again.',
      );
      return;
    }
    this.busy.set(true);
    this.completionError.set('');
    this.api
      .change<RoadmapStructure>('POST', 'roadmap/commands', {
        revision: action.revision,
        command:
          action.type === 'validate-checkpoint'
            ? {
                type: action.type,
                levelId: action.levelId,
                checkpointIdentity: action.checkpointIdentity,
                completed: action.completed,
                evidence: action.evidence,
              }
            : { type: action.type, levelId: action.levelId, confirm: true },
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (structure) => {
          this.acceptStructure(structure);
          this.draftRevision = structure.revision;
          if (action.type === 'validate-checkpoint' && checkpoint)
            this.changeEvidence(
              checkpoint.id,
              structure.levels
                .find((row) => row.id === action.levelId)!
                .checkpoints.find((cp) => cp.checkpointIdentity === action.checkpointIdentity)!
                .evidence,
            );
          this.busy.set(false);
          this.finishCompletion();
          this.toasts.show(
            action.type === 'validate-checkpoint'
              ? action.completed
                ? 'Checkpoint validated.'
                : 'Checkpoint validation undone.'
              : action.type === 'revalidate-level'
                ? 'Level revalidated.'
                : level.levelNumber === 0
                  ? 'Preparation Camp completed.'
                  : 'Level ' + level.displayNumber + ' completed.',
            'success',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.completionBlocked.set(true);
          this.completionError.set(researchError(error));
          this.error.set(researchError(error));
        },
      });
  }
  private save(
    command: RoadmapCommand,
    accepted?: (level: ResearchLevel) => void,
    confirmation?: { digest: string; confirmation: 'DELETE' },
  ) {
    if (this.busy() || this.loading()) return;
    this.busy.set(true);
    this.error.set('');
    this.api
      .change<RoadmapStructure>(
        'POST',
        confirmation ? 'roadmap/commands/confirm' : 'roadmap/commands',
        {
          revision: this.draftRevision,
          command,
          ...confirmation,
        },
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (structure) => {
          this.busy.set(false);
          this.acceptStructure(structure);
          this.draftRevision = structure.revision;
          const saved = structure.levels.find((level) => level.id === command.levelId);
          if (saved) accepted?.(saved);
          if (command.type === 'set-defense-target') this.defenseDraft.set(null);
          this.toasts.show(
            command.type === 'save-evidence' ? 'Evidence saved.' : 'Roadmap changes saved.',
            'success',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.report(error);
          requestAnimationFrame(() => {
            if (this.alive()) this.validation()?.serverErrors(this.details(error));
          });
        },
      });
  }
  private details(error: unknown) {
    return (error as { error?: { details?: unknown } })?.error?.details;
  }
  private report(error: unknown) {
    this.error.set(researchError(error));
    this.toasts.show(this.error(), 'error');
  }
  canLeave(): boolean {
    if (this.busy()) return false;
    const dirty = this.draftDirty() || !!this.completion() || !!this.editor() || this.importOpen();
    return !dirty || window.confirm('Discard unsaved roadmap changes?');
  }
  closeChapter(restore = true) {
    if (restore && !this.canLeave()) return;
    this.chapter().nativeElement.close();
    this.selected.set(null);
    this.editingOverview.set(false);
    this.editingCheckpoints.set(false);
    if (restore)
      requestAnimationFrame(() => {
        if (this.alive() && this.opener?.isConnected) this.opener.focus({ preventScroll: true });
      });
  }
  chooseTab(tab: 'overview' | 'checkpoints') {
    this.tab.set(tab);
  }
  tabKey(event: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    this.tab.set(
      event.key === 'Home'
        ? 'overview'
        : event.key === 'End'
          ? 'checkpoints'
          : this.tab() === 'overview'
            ? 'checkpoints'
            : 'overview',
    );
    this.editorElement()
      .querySelector<HTMLButtonElement>('#chapter-tab-' + this.tab())
      ?.focus();
  }
  escape(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.closeChapter();
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (
      this.busy() ||
      this.editor() ||
      this.draftDirty() ||
      !!this.completion() ||
      this.importOpen()
    ) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  layoutDrawer() {
    if (this.managementPage) return;
    if (this.editor() || this.completion()) return;
    if (this.selected() !== null && this.chapter().nativeElement.open) this.present();
  }
  closeEditor() {
    this.editor.set(null);
    this.layoutDrawer();
  }
  private present() {
    if (this.managementPage) return;
    const dialog = this.chapter().nativeElement,
      modal = window.innerWidth <= 760;
    const focused = dialog.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
    const changing = dialog.open && dialog.matches(':modal') !== modal;
    if (changing) dialog.close();
    dialog.style.setProperty(
      '--drawer-top',
      (document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 56) + 'px',
    );
    dialog.style.setProperty(
      '--drawer-left',
      (modal ? 0 : (document.querySelector('.sidebar')?.getBoundingClientRect().right ?? 224)) +
        'px',
    );
    if (!dialog.open) {
      if (modal) dialog.showModal();
      else dialog.show();
    }
    if (changing) focused?.focus({ preventScroll: true });
  }
}
