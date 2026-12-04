import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import type { ElementRef } from '@angular/core';
import { RoadmapStatus } from '../../shared/models/domain.enums';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { privateCallbackActive } from '../../core/auth/research-scope';
import { watchPlanningChanges } from '../weekly-plan/services/planning-api';
import { Notification } from '../../shared/components/notification';
import { RoadmapImportDialog } from './roadmap-import-dialog';
import type { ImportedRoadmap } from './roadmap-import-dialog';
import { Badge, Card, EmptyState, Loading, Progress } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Disclosure } from '../../shared/components/disclosure';
import { FormValidation } from '../../shared/components/form-validation';
import { InlineTitle } from '../../shared/components/inline-title';
import { GoalPicker } from '../goals/goal-picker';
import { researchTimestamp } from '../../shared/formatting/research-format';
import { ToastService } from '../../core/services/toast.service';
import { GamificationState } from '../../core/services/gamification.service';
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
  return level.checkpoints
    .filter((checkpoint) => checkpoint.mandatory)
    .every((checkpoint) => checkpoint.completed);
}

@Component({
  selector: 'pq-roadmap',
  standalone: true,
  imports: [
    Notification,
    RouterLink,
    RoadmapImportDialog,
    Badge,
    Card,
    EmptyState,
    Loading,
    Progress,
    Icon,
    Disclosure,
    FormValidation,
    InlineTitle,
    GoalPicker,
  ],
  templateUrl: './roadmap.html',
  styleUrl: './roadmap.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)', '(window:resize)': 'layoutDrawer()' },
})
export class Roadmap {
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly alive = privateCallbackActive();
  private readonly toasts = inject(ToastService);
  readonly accountGeneration = inject(AuthSession).generation();
  readonly calendar = inject(GamificationState);
  readonly timezone = computed(() => this.calendar.summary()?.timezone ?? 'UTC');
  readonly timestamp = researchTimestamp;
  private readonly chapter = viewChild.required<ElementRef<HTMLDialogElement>>('chapter');
  private readonly validation = viewChild(FormValidation);
  private readonly yearEditors = viewChildren(InlineTitle);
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
  readonly notice = signal('');
  readonly levels = signal<ResearchLevel[]>([]);
  readonly selected = signal<number | null>(null);
  readonly tab = signal<'overview' | 'checkpoints'>('overview');
  readonly expanded = signal(false);
  readonly editingOverview = signal(false);
  readonly editingYear = signal<number | null>(null);
  readonly levelTitle = signal('');
  readonly description = signal('');
  readonly confirm = signal(false);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly current = computed(() =>
    this.levels().find((level) => level.status === RoadmapStatus.Current),
  );
  readonly completed = computed(
    () => this.levels().filter((level) => level.status === RoadmapStatus.Completed).length,
  );
  readonly detail = computed(() =>
    this.levels().find((level) => level.levelNumber === this.selected()),
  );
  readonly preparation = computed(() => this.levels().find((level) => level.levelNumber === 0));
  readonly years = computed(() =>
    ['Lay the foundations', 'Follow the evidence', 'Make your contribution'].map((title, i) => ({
      number: i + 1,
      title: this.levels().find((level) => level.levelNumber === i * 4 + 1)?.yearTitle ?? title,
      levels: this.levels().filter((level) => level.year === i + 1),
    })),
  );
  readonly overviewDirty = computed(
    () =>
      !!this.detail() &&
      this.editingOverview() &&
      (this.levelTitle() !== this.detail()!.title ||
        this.description() !== this.detail()!.description),
  );
  readonly checkpointDirty = computed(
    () =>
      !!this.detail()?.checkpoints.some(
        (checkpoint) => this.evidenceDirty(checkpoint) || this.linksDirty(checkpoint),
      ),
  );
  readonly draftDirty = computed(() => this.overviewDirty() || this.checkpointDirty());
  readonly ready = chapterReady;
  constructor() {
    watchPlanningChanges(() => {
      this.load();
      if (this.detail()?.status === RoadmapStatus.Current) this.loadGoals();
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
      .get<ResearchLevel[]>('roadmap')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (levels) => {
          this.levels.set(levels);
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
    this.levels.set(result.levels);
    this.selected.set(null);
    this.goalsLoaded.set(false);
    this.notice.set(
      'Imported ' +
        result.metadata.title +
        '. Preparation Camp is current. Chapter advancement still requires explicit completion. Historical achievements are preserved.',
    );
  }
  openImport() {
    if (this.busy() || !this.canLeave()) return;
    this.closeChapter(false);
    for (const editor of this.yearEditors()) if (editor.editing()) editor.cancel(true);
    this.importOpen.set(true);
  }
  closeImport() {
    this.importOpen.set(false);
    this.load();
  }
  saveYear(year: number, title: string, editor: InlineTitle) {
    if (this.busy() || this.loading()) return;
    this.busy.set(true);
    this.api
      .change<ResearchLevel[]>('PATCH', 'roadmap/years/' + year, { title })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (levels) => {
          this.levels.set(levels);
          this.busy.set(false);
          editor.accept();
          this.toasts.show('Year title saved.', 'success');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          editor.fail(researchError(error), this.details(error));
          this.toasts.show(researchError(error), 'error');
        },
      });
  }
  open(level: ResearchLevel) {
    if (this.busy() || !this.canLeave()) return;
    for (const editor of this.yearEditors()) if (editor.editing()) editor.cancel(true);
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.selected.set(level.levelNumber);
    this.tab.set('overview');
    this.editingOverview.set(false);
    this.expanded.set(false);
    this.levelTitle.set(level.title);
    this.description.set(level.description);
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
    this.confirm.set(false);
    this.error.set('');
    queueMicrotask(() => {
      if (this.alive()) {
        this.present();
        this.chapter()
          .nativeElement.querySelector<HTMLHeadingElement>('h2')
          ?.focus({ preventScroll: true });
      }
    });
    if (level.status === RoadmapStatus.Current && !this.goalsLoaded()) this.loadGoals();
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
    if (
      level.status !== RoadmapStatus.Current ||
      !this.goalsLoaded() ||
      this.goalLoading() ||
      this.goalError()
    )
      return;
    this.save(
      'PATCH',
      'roadmap/' + level.levelNumber + '/checkpoints/' + checkpoint.id + '/goals',
      { goalIds: this.goalIds()[checkpoint.id] ?? [] },
      (saved) => {
        this.changeLinks(
          checkpoint.id,
          saved.checkpoints.find((value) => value.id === checkpoint.id)?.goalIds ?? [],
        );
      },
    );
  }
  checkpoint(level: ResearchLevel, checkpoint: Checkpoint, evidenceOnly = false) {
    if (level.status !== RoadmapStatus.Current) return;
    this.save(
      'PATCH',
      'roadmap/' + level.levelNumber + '/checkpoints/' + checkpoint.id,
      {
        completed: evidenceOnly ? checkpoint.completed : !checkpoint.completed,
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
  editOverview() {
    if (this.busy() || !this.detail()) return;
    this.levelTitle.set(this.detail()!.title);
    this.description.set(this.detail()!.description);
    this.editingOverview.set(true);
    requestAnimationFrame(() => {
      if (this.alive())
        this.chapter().nativeElement.querySelector<HTMLInputElement>('[name="title"]')?.focus();
    });
  }
  cancelOverview() {
    if (
      this.busy() ||
      (this.overviewDirty() && !window.confirm('Discard unsaved chapter details?'))
    )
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
      !this.levelTitle().trim() ? { field: 'title', message: 'Chapter title is required.' } : null,
      !this.description().trim()
        ? { field: 'description', message: 'Description is required.' }
        : null,
    ].filter(Boolean);
    if (details.length) {
      this.validation()?.serverErrors(details);
      return;
    }
    this.save(
      'PATCH',
      'roadmap/' + level.levelNumber,
      { title: this.levelTitle().trim(), description: this.description().trim() },
      () => this.editingOverview.set(false),
    );
  }
  complete(level: ResearchLevel) {
    if (
      level.status !== RoadmapStatus.Current ||
      !chapterReady(level) ||
      !this.confirm() ||
      this.draftDirty()
    )
      return;
    this.save('POST', 'roadmap/' + level.levelNumber + '/complete', { confirm: true });
  }
  private save(
    method: 'POST' | 'PATCH',
    path: string,
    body: unknown,
    accepted?: (level: ResearchLevel) => void,
  ) {
    if (this.busy() || this.loading()) return;
    this.busy.set(true);
    this.error.set('');
    this.api
      .change<ResearchLevel>(method, path, body)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.busy.set(false);
          this.levels.update((levels) =>
            levels.map((level) => (level.levelNumber === saved.levelNumber ? saved : level)),
          );
          accepted?.(saved);
          this.confirm.set(false);
          this.toasts.show('Roadmap changes saved.', 'success');
          this.load();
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
    const dirty =
      this.draftDirty() || this.confirm() || this.yearEditors().some((editor) => editor.dirty());
    return !dirty || window.confirm('Discard unsaved roadmap changes?');
  }
  closeChapter(restore = true) {
    if (restore && !this.canLeave()) return;
    this.chapter().nativeElement.close();
    this.selected.set(null);
    this.editingOverview.set(false);
    this.confirm.set(false);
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
    this.chapter()
      .nativeElement.querySelector<HTMLButtonElement>('#chapter-tab-' + this.tab())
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
      this.draftDirty() ||
      this.confirm() ||
      this.yearEditors().some((editor) => editor.dirty())
    ) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  layoutDrawer() {
    if (this.selected() !== null && this.chapter().nativeElement.open) this.present();
  }
  private present() {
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
