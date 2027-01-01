import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Card, EmptyState, Loading, Progress } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Pagination } from '../../shared/components/pagination';
import { FormValidation } from '../../shared/components/form-validation';
import { ActionMenu, type MenuAction } from '../../shared/components/action-menu';
import { ResearchApi, researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
import { PresentationContext } from '../../core/services/presentation-context';
import { privateCallbackActive, watchResearchChanges } from '../../core/auth/research-scope';
import { calendarDate } from '../../core/services/gamification-calendar';
import { researchDate } from '../../shared/formatting/research-format';
import {
  CHALLENGE_LABELS,
  CHALLENGE_ICONS,
  rewardPreview,
  challengeCountdown,
  simpleManual,
  type Challenge,
  type ChallengeFields,
  type ChallengeMetric,
  type ChallengePage,
  type ChallengePolicy,
  type RewardPage,
  type RewardPayments,
} from './challenge.models';
@Component({
  selector: 'pq-challenges',
  standalone: true,
  imports: [Card, EmptyState, Loading, Progress, Icon, Pagination, FormValidation, ActionMenu],
  templateUrl: './challenges.html',
  styleUrl: './challenges.scss',
})
export class Challenges {
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  private readonly alive = privateCallbackActive();
  private readonly route = inject(ActivatedRoute);
  private overlapConflict = false;
  private formValidationError = false;
  private formEpoch = 0;
  private reloadPending = false;
  readonly rewards = signal<RewardPage | null>(null);
  readonly expandedPenalty = signal('');
  readonly payments = signal<RewardPayments | null>(null);
  readonly paymentsBusy = signal(false);
  readonly paymentsError = signal('');
  private paymentEpoch = 0;
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  private readonly validation = viewChild(FormValidation);
  readonly confirmation = viewChild.required<ElementRef<HTMLDialogElement>>('confirmation');
  readonly progressEditor = viewChild.required<ElementRef<HTMLDialogElement>>('progressEditor');
  private readonly progressValidation = viewChild<FormValidation>('progressValidation');
  readonly progressRow = signal<Challenge | null>(null);
  readonly progressValue = signal(0);
  private progressRequestId = '';
  readonly simpleManual = simpleManual;
  readonly policy = signal<ChallengePolicy | null>(null);
  readonly data = signal<ChallengePage | null>(null);
  readonly tab = signal(
    this.route.snapshot.queryParamMap.get('tab') === 'rewards' ? 'rewards' : 'active',
  );
  readonly loading = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly formError = signal('');
  readonly blocked = signal(false);
  readonly editing = signal<Challenge | null>(null);
  readonly confirming = signal<{ row: Challenge; action: 'cancel' | 'complete' } | null>(null);
  readonly draft = signal<ChallengeFields>({
    title: '',
    description: '',
    personalReward: '',
    metric: 'tasks',
    target: 20,
    startDate: '',
    deadline: '',
  });
  readonly preview = computed(() =>
    rewardPreview(this.policy(), this.draft().metric, this.draft().target ?? 1),
  );
  readonly labels = CHALLENGE_LABELS;
  readonly icons = CHALLENGE_ICONS;
  readonly metrics = Object.keys(CHALLENGE_LABELS) as ChallengeMetric[];
  readonly date = researchDate;
  readonly page = signal(1);
  readonly size = signal(10);
  private requestId = '';
  private opener: HTMLElement | null = null;
  private initial = '';
  constructor() {
    this.api
      .get<ChallengePolicy>('challenges/policy')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (p) => {
          if (this.alive()) this.policy.set(p);
        },
        error: (e) => {
          if (this.alive()) this.error.set(researchError(e));
        },
      });
    this.load(true);
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      if (params.get('tab') === 'rewards' && this.tab() !== 'rewards') {
        this.tab.set('rewards');
        this.page.set(1);
        this.refresh();
      }
    });
    watchResearchChanges(() => this.refresh());
    inject(PresentationContext)
      .accountingChanged.pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.refresh());
  }
  load(synchronize = false) {
    if (this.loading() || !this.alive()) return;
    this.loading.set(true);
    this.error.set('');
    if (this.tab() === 'rewards') {
      this.api
        .get<RewardPage>(`challenges/rewards?page=${this.page()}&pageSize=${this.size()}`)
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (r) => {
            if (!this.alive()) return;
            this.rewards.set(r);
            if (this.expandedPenalty()) {
              if (r.items.some((i) => i.id === this.expandedPenalty()))
                this.loadPayments(this.payments()?.pagination.page ?? 1);
              else {
                this.expandedPenalty.set('');
                this.paymentEpoch++;
              }
            }
            this.page.set(r.pagination.page);
            this.finishLoad();
          },
          error: (e) => {
            if (!this.alive()) return;
            this.error.set(researchError(e));
            this.finishLoad();
          },
        });
      return;
    }
    const path = `challenges?tab=${this.tab() === 'history' ? 'history' : 'active'}&page=${this.page()}&pageSize=${this.size()}`;
    const read = synchronize
      ? this.api
          .change('POST', 'challenges/synchronize', {})
          .pipe(switchMap(() => this.api.get<ChallengePage>(path)))
      : this.api.get<ChallengePage>(path);
    read.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (r) => {
        if (!this.alive()) return;
        this.data.set(r);
        this.page.set(r.pagination.page);
        this.finishLoad();
      },
      error: (e) => {
        if (!this.alive()) return;
        this.error.set(researchError(e));
        this.finishLoad();
      },
    });
  }
  private refresh() {
    if (this.loading()) {
      this.reloadPending = true;
      return;
    }
    this.load();
  }
  togglePenalty(id: string) {
    this.paymentEpoch++;
    this.expandedPenalty.set(this.expandedPenalty() === id ? '' : id);
    this.payments.set(null);
    this.paymentsError.set('');
    if (this.expandedPenalty()) this.loadPayments();
  }
  loadPayments(page = 1) {
    const id = this.expandedPenalty(),
      epoch = ++this.paymentEpoch;
    if (!id) return;
    this.paymentsBusy.set(true);
    this.paymentsError.set('');
    this.api
      .get<RewardPayments>(
        `challenges/rewards/${encodeURIComponent(id)}/payments?page=${page}&pageSize=5`,
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          if (this.alive() && epoch === this.paymentEpoch) {
            this.payments.set(r);
            this.paymentsBusy.set(false);
          }
        },
        error: (e) => {
          if (this.alive() && epoch === this.paymentEpoch) {
            this.paymentsError.set(researchError(e));
            this.paymentsBusy.set(false);
          }
        },
      });
  }
  private finishLoad() {
    this.loading.set(false);
    if (this.reloadPending) {
      this.reloadPending = false;
      this.load();
    }
  }
  choose(tab: string) {
    if (this.tab() === tab || this.loading()) return;
    this.tab.set(tab);
    this.page.set(1);
    if (['active', 'history', 'rewards'].includes(tab)) this.load();
  }
  paginate(page: number) {
    this.page.set(page);
    this.load();
  }
  resize(size: number) {
    this.size.set(size);
    this.page.set(1);
    this.load();
  }
  field<K extends keyof ChallengeFields>(key: K, value: ChallengeFields[K]) {
    this.draft.update((d) => ({ ...d, [key]: value }));
    this.formEpoch++;
    if (
      this.formValidationError ||
      (this.overlapConflict && ['metric', 'target', 'startDate', 'deadline'].includes(key))
    ) {
      this.formError.set('');
      this.blocked.set(false);
      this.overlapConflict = false;
      this.formValidationError = false;
    }
  }
  open(row?: Challenge, template?: { title: string; metric: ChallengeMetric; target: number }) {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const today = calendarDate(Date.now(), this.policy()?.timezone ?? 'Africa/Casablanca');
    this.editing.set(row ?? null);
    this.draft.set(
      row
        ? {
            title: row.title,
            description: row.description,
            personalReward: row.personalReward,
            metric: row.metric,
            target: row.target,
            startDate: row.startDate,
            deadline: row.deadline,
            manualMode: row.manualMode ?? 'simple',
            manualUnit: row.manualUnit ?? '',
          }
        : {
            title: template?.title ?? '',
            description: '',
            personalReward: '',
            metric: template?.metric ?? 'tasks',
            target: template?.target ?? 20,
            startDate: today,
            deadline: '',
            manualMode: 'simple',
            manualUnit: '',
          },
    );
    this.initial = JSON.stringify(this.draft());
    this.requestId = crypto.randomUUID();
    this.formError.set('');
    this.blocked.set(false);
    this.overlapConflict = false;
    this.formValidationError = false;
    this.dialog().nativeElement.showModal();
  }
  close(event?: Event) {
    event?.preventDefault();
    if (this.busy()) return;
    if (
      JSON.stringify(this.draft()) !== this.initial &&
      !window.confirm('Discard unsaved challenge changes?')
    )
      return;
    this.dialog().nativeElement.close();
    this.opener?.focus();
  }
  submit(event: Event) {
    event.preventDefault();
    if (this.busy() || this.blocked() || !this.validation()?.validate()) return;
    if (
      this.draft().metric === 'manual' &&
      this.draft().manualMode === 'measurable' &&
      (!(this.draft().target! > 0) || !this.draft().manualUnit?.trim())
    ) {
      this.formError.set('Enter a positive target and a custom unit.');
      return;
    }
    const row = this.editing();
    const epoch = this.formEpoch;
    this.busy.set(true);
    this.formError.set('');
    this.api
      .change<Challenge>(
        row ? 'PATCH' : 'POST',
        row ? 'challenges/' + row.id : 'challenges',
        this.fieldsPayload(!row),
        row?.editVersion,
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          if (!this.alive()) return;
          this.busy.set(false);
          this.dialog().nativeElement.close();
          this.opener?.focus();
          this.toasts.show(row ? 'Challenge updated.' : 'Challenge created.', 'success');
          this.load();
        },
        error: (e) => {
          if (!this.alive()) return;
          this.busy.set(false);
          if (epoch !== this.formEpoch) return;
          this.formError.set(researchError(e));
          this.overlapConflict = /overlap|covers this metric/i.test(this.formError());
          this.formValidationError = e instanceof HttpErrorResponse && e.status === 400;
          this.blocked.set(true);
        },
      });
  }
  actions(row: Challenge): MenuAction[] {
    return [
      { id: 'edit', label: 'Edit challenge', icon: 'edit' },
      ...(row.metric === 'manual' && row.manualMode === 'measurable'
        ? [{ id: 'progress', label: 'Update progress', icon: 'edit' }]
        : []),
      ...(row.metric === 'manual' && row.status === 'active'
        ? [
            {
              id: 'complete',
              label: 'Complete challenge',
              icon: 'check',
              disabled: row.manualMode === 'measurable' && row.progress < row.target,
              reason:
                row.manualMode === 'measurable' && row.progress < row.target
                  ? 'Reach the target first.'
                  : undefined,
            },
          ]
        : []),
      { id: 'cancel', label: 'Cancel challenge', icon: 'close', danger: true },
    ];
  }
  action(row: Challenge, id: string) {
    if (id === 'progress') {
      this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      this.progressRow.set(row);
      this.progressValue.set(row.progress);
      this.progressRequestId = crypto.randomUUID();
      this.formError.set('');
      this.blocked.set(false);
      this.progressEditor().nativeElement.showModal();
      return;
    }
    if (id === 'edit') {
      this.open(row);
      return;
    }
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.confirming.set({ row, action: id === 'complete' ? 'complete' : 'cancel' });
    this.formError.set('');
    this.blocked.set(false);
    this.confirmation().nativeElement.showModal();
  }
  closeConfirmation(event?: Event) {
    event?.preventDefault();
    if (this.busy()) return;
    this.confirmation().nativeElement.close();
    this.confirming.set(null);
    this.opener?.focus();
  }
  confirm() {
    const c = this.confirming();
    if (!c || this.busy() || this.blocked()) return;
    this.busy.set(true);
    this.api
      .change('POST', `challenges/${c.row.id}/${c.action}`, {}, c.row.editVersion)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          if (!this.alive()) return;
          this.busy.set(false);
          this.closeConfirmation();
          this.toasts.show(
            c.action === 'complete' ? 'Challenge completed.' : 'Challenge cancelled.',
            'success',
          );
          this.load();
        },
        error: (e) => {
          if (!this.alive()) return;
          this.busy.set(false);
          this.formError.set(researchError(e));
          this.blocked.set(true);
        },
      });
  }
  amount(n: number) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n);
  }
  canLeave() {
    if (!this.alive()) return true;
    if (this.busy()) return false;
    if (
      this.progressEditor().nativeElement.open &&
      this.progressValue() !== this.progressRow()?.progress
    )
      return window.confirm('Discard unsaved progress changes?');
    return (
      !this.dialog().nativeElement.open ||
      JSON.stringify(this.draft()) === this.initial ||
      window.confirm('Discard unsaved challenge changes?')
    );
  }
  deadline(row: Challenge) {
    const today = calendarDate(Date.now(), this.policy()?.timezone ?? 'Africa/Casablanca');
    return challengeCountdown(row, today);
  }
  private fieldsPayload(create: boolean) {
    const { manualMode, manualUnit, target, ...fields } = this.draft();
    return {
      ...fields,
      ...(fields.metric === 'manual'
        ? {
            manualMode: manualMode ?? 'simple',
            ...(manualMode === 'measurable' ? { manualUnit, target } : {}),
          }
        : { target }),
      ...(create ? { requestId: this.requestId } : {}),
    };
  }
  closeProgress(event?: Event) {
    event?.preventDefault();
    if (this.busy()) return;
    this.progressEditor().nativeElement.close();
    this.progressRow.set(null);
    this.opener?.focus();
  }
  saveProgress(event: Event) {
    event.preventDefault();
    const row = this.progressRow();
    if (!row || this.busy() || this.blocked() || !this.progressValidation()?.validate()) return;
    this.busy.set(true);
    this.api
      .change(
        'POST',
        `challenges/${row.id}/progress`,
        { progress: this.progressValue(), requestId: this.progressRequestId },
        row.editVersion,
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          if (!this.alive()) return;
          this.busy.set(false);
          this.closeProgress();
          this.toasts.show('Challenge progress updated.', 'success');
          this.load();
        },
        error: (e) => {
          if (!this.alive()) return;
          this.busy.set(false);
          this.formError.set(researchError(e));
          this.blocked.set(true);
        },
      });
  }
}
