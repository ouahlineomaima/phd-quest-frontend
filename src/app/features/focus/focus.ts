import { privateCallbackActive } from '../../core/auth/research-scope';
import { watchPlanningChanges } from '../weekly-plan/services/planning-api';
import { Notification } from '../../shared/components/notification';
import type { ElementRef } from '@angular/core';
import { Component, DestroyRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { forkJoin, switchMap, throwError } from 'rxjs';
import { Badge, Card, EmptyState, Loading, PageHeader } from '../../shared/components/ui';
import { FocusTimer } from '../../core/services/focus-timer.service';
import type {
  ApplicationPreview,
  FocusHistory,
  FocusSession,
  FocusSummary,
} from '../../core/services/focus-api';
import { FocusApi } from '../../core/services/focus-api';
import { timerText } from '../../core/services/focus-timer-engine';
import { researchError } from '../../core/services/research-api';
import type { SavedWeeklyPlan } from '../weekly-plan/models/weekly-plan.models';
import { WeeklyPlansApi } from '../weekly-plan/services/weekly-plans.service';
import { GamificationState } from '../../core/services/gamification.service';
import { TaskStatus, FocusMode } from '../../shared/models/domain.enums';
import { Icon } from '../../shared/components/icon/icon';
import { ActionMenu } from '../../shared/components/action-menu';
import { Pagination } from '../../shared/components/pagination';
import { StatusChips } from '../../shared/components/status-chips';
import { TimerDial } from '../../shared/components/timer-dial';
import { Disclosure } from '../../shared/components/disclosure';
import { FormValidation } from '../../shared/components/form-validation';
import { DurationInput } from '../weekly-plan/components/duration-input';
import { TaskLinksPicker } from '../goals/task-links-picker';
import { ToastService } from '../../core/services/toast.service';
import { researchDuration, researchTimestamp } from '../../shared/formatting/research-format';
import { AuthSession } from '../../core/auth/auth-session';
import { Tooltip } from '../../shared/components/tooltip';
@Component({
  selector: 'pq-focus',
  standalone: true,
  imports: [
    Notification,
    Badge,
    Card,
    EmptyState,
    Loading,
    PageHeader,
    Icon,
    ActionMenu,
    Pagination,
    StatusChips,
    TimerDial,
    Tooltip,
    Disclosure,
    FormValidation,
    DurationInput,
    TaskLinksPicker,
  ],
  templateUrl: './focus.html',
  styleUrl: './focus.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class Focus {
  private readonly accountAlive = privateCallbackActive();
  readonly accountGeneration = inject(AuthSession).generation();
  readonly timer = inject(FocusTimer);
  private readonly api = inject(FocusApi);
  private readonly destroy = inject(DestroyRef);
  private readonly weeklyPlans = inject(WeeklyPlansApi);
  private readonly gamification = inject(GamificationState);
  private readonly toasts = inject(ToastService);
  readonly history = signal<FocusHistory | null>(null);
  readonly summary = signal<FocusSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly plan = signal<SavedWeeklyPlan | null>(null);
  readonly applying = signal(false);
  readonly preview = signal<ApplicationPreview | null>(null);
  readonly applyError = signal('');
  readonly message = signal('');
  readonly completionSuggestion = signal<{ taskRef: string; title: string } | null>(null);
  readonly completing = signal(false);
  readonly completionError = signal('');
  readonly completeTaskButton = viewChild<ElementRef<HTMLButtonElement>>('completeTaskButton');
  readonly applicationDialog = viewChild<ElementRef<HTMLDialogElement>>('applicationDialog');
  readonly taskPicker = viewChild(TaskLinksPicker);
  readonly pickerOpen = signal(false);
  readonly reviewLoading = signal(false);
  readonly conflict = signal(false);
  readonly reviewSession = signal<FocusSession | null>(null);
  reviewIntent: 'review' | 'correction' = 'review';
  private initialMinutes = '';
  private reviewRequest?: Subscription;
  private refreshTimer?: ReturnType<typeof setTimeout>;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private confirmedAt = 0;
  private opener: HTMLElement | null = null;
  preset: number | 'custom' = 25;
  search = '';
  status = 'all';
  source = 'all';
  size = 10;
  readonly statuses = [
    { value: 'all', label: 'All' },
    { value: 'saved', label: 'Saved' },
    { value: 'applied', label: 'Applied' },
    { value: 'discarded', label: 'Discarded' },
  ];
  readonly duration = researchDuration;
  readonly timerMenu = computed(() => [
    {
      id: 'discard',
      label: 'Discard timer',
      icon: 'trash',
      danger: true,
      disabled:
        this.timer.busy() || (this.timer.onBreak() && this.timer.snapshot()?.kind === 'focus'),
      reason:
        this.timer.onBreak() && this.timer.snapshot()?.kind === 'focus'
          ? 'End the break before discarding Focus.'
          : undefined,
    },
  ]);
  effectiveMinutes = '';
  private presentedSession = '';
  mode: 'countdown' | 'stopwatch' = 'countdown';
  minutes = 25;
  taskRef = '';
  page = 1;
  private historyRequest?: Subscription;
  readonly time = timerText;
  constructor() {
    watchPlanningChanges(() => {
      this.scheduleLoad();
      if (this.pickerOpen()) this.taskPicker()?.load();
    });
    this.load();
    const returned = () => {
      if (document.visibilityState === 'visible' && Date.now() - this.confirmedAt > 1000)
        this.scheduleLoad();
    };
    window.addEventListener('focus', returned);
    window.addEventListener('online', returned);
    document.addEventListener('visibilitychange', returned);
    this.destroy.onDestroy(() => {
      clearTimeout(this.refreshTimer);
      clearTimeout(this.searchTimer);
      window.removeEventListener('focus', returned);
      window.removeEventListener('online', returned);
      document.removeEventListener('visibilitychange', returned);
    });
    effect(() => {
      const message = this.message();
      if (message) this.toasts.show(message, 'success');
    });
    let previousActive: string | null = null;
    effect(() => {
      const current = this.timer.snapshot();
      if (previousActive && !current) this.scheduleLoad();
      previousActive = current?.kind === 'focus' ? current.sessionId : null;
    });
    effect(() => {
      if (this.completionSuggestion()) this.completeTaskButton()?.nativeElement.focus();
    });
    effect(() => {
      const saved = this.timer.lastSaved();
      if (saved) {
        this.page = 1;
        this.scheduleLoad();
        const dialog = this.applicationDialog()?.nativeElement;
        if (dialog && !dialog.open && saved.sessionId !== this.presentedSession) {
          this.presentedSession = saved.sessionId;
          queueMicrotask(() => {
            if (!this.accountAlive()) return;
            if (!this.destroy.destroyed) this.openApplication(saved, dialog);
          });
        }
      }
    });
  }
  load() {
    clearTimeout(this.refreshTimer);
    this.historyRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.historyRequest = forkJoin({
      history: this.api.history(this.page, this.size, {
        search: this.search.trim(),
        status: this.status,
        source: this.source,
      }),
      summary: this.api.summary(),
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => {
          this.history.set(data.history);
          this.page = data.history.page;
          this.summary.set(data.summary);
          this.loading.set(false);
          this.confirmedAt = Date.now();
        },
        error: (error) => {
          this.loading.set(false);
          this.error.set(researchError(error));
        },
      });
  }
  scheduleLoad() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      if (!this.destroy.destroyed) this.load();
    }, 100);
  }
  filtersChanged(search = false) {
    this.page = 1;
    clearTimeout(this.searchTimer);
    if (search) this.searchTimer = setTimeout(() => this.load(), 200);
    else this.load();
  }
  pageSizeChanged(size: number) {
    this.size = size;
    this.page = 1;
    this.load();
  }
  choosePreset(value: number | 'custom') {
    this.preset = value;
    if (typeof value === 'number') this.minutes = value;
  }
  dialProgress() {
    const active = this.timer.foreground();
    return active?.mode === FocusMode.Countdown
      ? Math.min(100, Math.max(0, (this.timer.foregroundSeconds() / active.targetSeconds!) * 100))
      : null;
  }
  idleTime() {
    return this.time(
      this.mode === 'countdown' && Number.isFinite(this.minutes)
        ? Math.max(0, this.minutes * 60)
        : 0,
    );
  }
  selectedTask() {
    return this.taskRef
      ? (this.taskPicker()?.picked()[0]?.title ?? 'Linked task')
      : 'Independent research';
  }
  start() {
    void this.timer.start(this.mode, this.minutes, this.taskRef || null);
  }
  break(minutes: number) {
    void this.timer.startBreak(minutes);
  }
  suspendedRemaining() {
    const row = this.timer.snapshot();
    return row?.mode === FocusMode.Countdown
      ? this.time(Math.max(0, row.targetSeconds! - this.timer.seconds())) + ' remaining'
      : '';
  }
  next(page: number) {
    this.page = page;
    this.load();
  }
  openApplication(
    session: FocusSession,
    dialog: HTMLDialogElement,
    keepDraft = false,
    intent: 'review' | 'correction' = 'review',
  ) {
    this.reviewRequest?.unsubscribe();
    if (!keepDraft) {
      this.opener = document.activeElement as HTMLElement;
      this.reviewIntent = intent;
      this.conflict.set(false);
    }
    this.reviewSession.set(session);
    this.preview.set(null);
    this.applyError.set('');
    this.reviewLoading.set(true);
    if (!dialog.open) dialog.showModal();
    this.reviewRequest = this.api
      .preview(session.sessionId)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (preview) => {
          this.preview.set(preview);
          if (!keepDraft)
            this.initialMinutes = this.effectiveMinutes = String(preview.proposedMinutes);
          this.reviewLoading.set(false);
          this.conflict.set(false);
        },
        error: (error) => {
          this.applyError.set(researchError(error));
          this.reviewLoading.set(false);
        },
      });
  }
  apply(dialog: HTMLDialogElement) {
    const preview = this.preview();
    if (
      !preview ||
      this.applying() ||
      this.reviewLoading() ||
      this.conflict() ||
      !this.validCorrection()
    )
      return;
    this.message.set('');
    this.applying.set(true);
    this.applyError.set('');
    this.api
      .apply(
        preview.session.sessionId,
        Number(this.effectiveMinutes),
        preview.session.editVersion,
        preview.task?.manualActualMinutes,
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.timer.lastSaved.set(null);
          this.applying.set(false);
          this.closeReview(dialog);
          this.message.set(
            'Effective minutes added to task actual time exactly once. Completion, XP and streaks are unchanged.',
          );
          this.completionError.set('');
          this.completionSuggestion.set(
            saved.taskRef && preview.task?.status !== TaskStatus.Completed
              ? {
                  taskRef: saved.taskRef,
                  title: saved.taskTitle ?? preview.task?.title ?? 'Linked task',
                }
              : null,
          );
          this.load();
        },
        error: (error) => {
          this.applying.set(false);
          this.conflict.set(this.needsInspection(error));
          this.applyError.set(
            researchError(error) +
              (this.conflict()
                ? ' Your correction is retained. Inspect the latest record before applying again.'
                : ' Your correction is retained. A session is applied at most once.'),
          );
        },
      });
  }
  completeAppliedTask() {
    const target = this.completionSuggestion();
    if (!target || this.completing()) return;
    this.message.set('');
    this.completing.set(true);
    this.completionError.set('');
    const [weekId, taskId] = target.taskRef.split(':');
    this.weeklyPlans
      .list()
      .pipe(
        switchMap((weeks) => {
          const week = weeks.find((item) => item.weekId === weekId);
          if (!week || !taskId)
            return throwError(
              () =>
                new Error(
                  'The linked task’s week is no longer available. Its Focus time remains saved.',
                ),
            );
          // Omitting actualMinutes preserves the time already applied, including any later edits.
          return this.weeklyPlans.change(week.id, { taskId, action: 'complete' });
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (result) => {
          this.gamification.accept(result.gamification);
          if (this.plan()?.weekId === result.plan.weekId) this.plan.set(result.plan);
          if (this.completionSuggestion()?.taskRef === target.taskRef)
            this.completionSuggestion.set(null);
          this.completing.set(false);
          this.message.set(
            !result.changed
              ? 'Task was already completed. No additional XP was awarded.'
              : result.xpAwarded > 0
                ? `Task completed. +${result.xpAwarded} XP.`
                : 'Task completed. No additional XP awarded.',
          );
        },
        error: (error: unknown) => {
          this.completing.set(false);
          this.completionError.set(
            (error instanceof Error && !('status' in error)
              ? error.message
              : researchError(error)) +
              ' Time is already saved; retrying completion does not apply it again.',
          );
        },
      });
  }
  keepTaskOpen() {
    if (this.completing()) return;
    this.completionSuggestion.set(null);
    this.completionError.set('');
  }
  validCorrection() {
    if (!/^\d+$/.test(this.effectiveMinutes) || Number(this.effectiveMinutes) > 1440) {
      this.applyError.set('Use whole effective minutes from 0 to 1,440.');
      return false;
    }
    return true;
  }
  saveWithoutApplying(dialog: HTMLDialogElement) {
    const preview = this.preview();
    if (
      !preview ||
      this.applying() ||
      this.reviewLoading() ||
      this.conflict() ||
      !this.validCorrection()
    )
      return;
    this.message.set('');
    this.applying.set(true);
    this.applyError.set('');
    this.api
      .correct(preview.session, Number(this.effectiveMinutes))
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.applying.set(false);
          this.closeReview(dialog);
          this.timer.lastSaved.set(null);
          this.message.set('Session and correction saved without applying task time.');
          this.load();
        },
        error: (error) => {
          this.applying.set(false);
          this.conflict.set(this.needsInspection(error));
          this.applyError.set(
            researchError(error) +
              ' Your duration correction is retained.' +
              (this.conflict() ? ' Inspect the latest record before retrying.' : ''),
          );
        },
      });
  }
  date(value: string | null) {
    if (!value) return 'No end date';
    return researchTimestamp(value, this.summary()?.timezone ?? 'UTC');
  }
  reviewDirty() {
    return !!this.preview() && this.effectiveMinutes !== this.initialMinutes;
  }
  canLeave() {
    return (
      !this.applying() &&
      (!this.applicationDialog()?.nativeElement.open ||
        !this.reviewDirty() ||
        window.confirm('Discard your unsaved duration correction? The saved session is preserved.'))
    );
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.applying() || (this.reviewDirty() && this.applicationDialog()?.nativeElement.open)) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  cancelReview(dialog: HTMLDialogElement) {
    if (this.canLeave()) this.closeReview(dialog);
  }
  private closeReview(dialog: HTMLDialogElement) {
    this.reviewRequest?.unsubscribe();
    this.reviewLoading.set(false);
    dialog.close();
    requestAnimationFrame(() => this.opener?.isConnected && this.opener.focus());
  }
  private needsInspection(error: unknown) {
    return (
      error instanceof HttpErrorResponse &&
      (error.status === 409 || error.status === 0 || error.status >= 500)
    );
  }
  eligible(session: FocusSession) {
    return !session.appliedAt && !session.discardedAt;
  }
  async discard() {
    if (
      globalThis.confirm(
        'Discard this timer? Its history is preserved, and its time can never be applied.',
      )
    ) {
      await this.timer.change('discard');
    }
  }
}
