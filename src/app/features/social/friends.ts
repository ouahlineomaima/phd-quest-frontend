import { Component, DestroyRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { forkJoin } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SocialData } from './social-data';
import { SocialDialog } from './social-dialog';
import { SocialConfirm } from './social-confirm';
import { ResearcherDrawer } from './researcher-drawer';
import { emptyPage, METRICS, metricValue } from './social.models';
import type { Friend, Leaderboard, Metric } from './social.models';
import { SectionTabs } from '../../shared/components/section-tabs';
import { StatusChips } from '../../shared/components/status-chips';
import { Pagination } from '../../shared/components/pagination';
import { Select } from '../../shared/components/select';
import { Icon } from '../../shared/components/icon/icon';
import { ActionMenu } from '../../shared/components/action-menu';
import { RefreshSnapshot, setChanged } from './silent-refresh';
import { Loading, EmptyState } from '../../shared/components/ui';
import { Tooltip } from '../../shared/components/tooltip';
import { ToastService } from '../../core/services/toast.service';
import { researchErrorDetails } from '../../core/services/research-api';
import { researchDate } from '../../shared/formatting/research-format';
@Component({
  selector: 'pq-friends',
  imports: [
    SocialDialog,
    SocialConfirm,
    ResearcherDrawer,
    SectionTabs,
    StatusChips,
    Pagination,
    Select,
    Icon,
    ActionMenu,
    Loading,
    EmptyState,
    Tooltip,
  ],
  templateUrl: './friends.html',
  styleUrl: './social.scss',
})
export class Friends {
  readonly data = inject(SocialData);
  readonly accountGeneration = this.data.auth.generation();
  private destroy = inject(DestroyRef);
  private toast = inject(ToastService);
  readonly dialog = viewChild<SocialDialog>('addDialog');
  readonly summary = signal({ friends: 0, incoming: 0, outgoing: 0 });
  readonly tab = signal('friends');
  readonly direction = signal('incoming');
  readonly result = signal(emptyPage<Friend>());
  readonly league = signal<Leaderboard | null>(null);
  readonly period = signal('weekly');
  readonly metric = signal<Metric>('xp');
  readonly page = signal(1);
  readonly search = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly add = signal(false);
  readonly method = signal('email');
  readonly query = signal('');
  readonly busy = signal(false);
  private addToast: number | null = null;
  private snapshot = new RefreshSnapshot();
  readonly selected = signal('');
  readonly confirmation = signal<{ row: Friend; action: string } | null>(null);
  readonly confirmError = signal('');
  readonly metrics = METRICS;
  readonly value = metricValue;
  readonly date = researchDate;
  readonly tabs = [
    { id: 'friends', label: 'My friends' },
    { id: 'requests', label: 'Requests' },
    { id: 'leaderboard', label: 'Leaderboard' },
  ];
  readonly total = computed(() =>
    this.tab() === 'leaderboard'
      ? (this.league()?.pagination.total ?? 0)
      : this.result().pagination.total,
  );
  readonly me = computed(() => {
    const s = this.data.auth.state();
    return s.kind === 'authenticated' ? s.user.id : '';
  });
  constructor() {
    this.data
      .initialize()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: (e: unknown) => this.error.set(researchErrorDetails(e)) });
    effect((cleanup) => {
      this.data.revision();
      const tab = this.tab(),
        direction = this.direction(),
        page = this.page(),
        search = this.search(),
        metric = this.metric(),
        period = this.period();
      const epoch = this.data.epoch;
      let initial = this.snapshot.begin(
        JSON.stringify([tab, direction, page, search, metric, period]),
      );
      this.loading.set(initial);
      let polling: { destroy(): void } | undefined;
      const timer = setTimeout(
        () => {
          polling = this.data.watch(
            'friends:' + JSON.stringify([tab, direction, page, search, metric, period]),
            () =>
              forkJoin({
                summary: this.data.friendSummary(),
                rows:
                  tab === 'leaderboard'
                    ? this.data.leaderboard(metric, period, page, search)
                    : this.data.friends(tab === 'friends' ? 'friends' : direction, page, search),
              }),
            (r) => {
              if (epoch !== this.data.epoch) return;
              this.snapshot.accept();
              initial = false;
              setChanged(this.summary, r.summary);
              if (tab === 'leaderboard') setChanged(this.league, r.rows as Leaderboard);
              else setChanged(this.result, r.rows as ReturnType<typeof emptyPage<Friend>>);
              this.error.set('');
              this.loading.set(false);
              if (!r.rows.items.length && page > 1)
                this.page.set(Math.max(1, r.rows.pagination.totalPages));
            },
            (e: unknown) => {
              if (initial) this.error.set(researchErrorDetails(e));
              this.loading.set(false);
            },
          );
        },
        search ? 180 : 0,
      );
      cleanup(() => {
        clearTimeout(timer);
        polling?.destroy();
      });
    });
  }
  choose(tab: string) {
    this.tab.set(tab);
    this.page.set(1);
    this.search.set('');
  }
  filter(value: string) {
    this.search.set(value);
    this.page.set(1);
  }
  action(row: Friend, action: string) {
    this.confirmError.set('');
    this.confirmation.set({ row, action });
  }
  confirm() {
    const c = this.confirmation();
    if (!c || this.busy()) return;
    this.busy.set(true);
    this.data
      .friendAction(c.row, c.action)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.confirmation.set(null);
          if (c.action === 'remove') this.selected.set('');
          this.toast.show(
            c.action === 'accept'
              ? 'Friend request accepted.'
              : c.action === 'remove'
                ? 'Friend removed.'
                : c.action === 'decline'
                  ? 'Friend request declined.'
                  : 'Friend request cancelled.',
            'success',
          );
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.confirmError.set(researchErrorDetails(e));
          this.data.refresh();
        },
      });
  }
  send() {
    if (this.busy()) return;
    this.clearAddFeedback();
    const value = this.query().trim();
    if (
      !value ||
      (this.method() === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) ||
      (this.method() === 'code' && !/^[a-f0-9]{24}$/i.test(value))
    ) {
      this.addToast = this.toast.show(
        this.method() === 'email'
          ? 'Enter a valid email address.'
          : 'Enter a valid 24-character friend code.',
        'error',
      );
      return;
    }
    this.busy.set(true);
    this.data
      .change('friends/requests', { by: this.method(), value: this.query().trim() })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.query.set('');
          this.add.set(false);
          this.toast.show('Friend request sent.', 'success');
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.addToast = this.toast.show(researchErrorDetails(e), 'error');
        },
      });
  }
  clearAddFeedback() {
    if (this.addToast !== null) this.toast.dismiss(this.addToast);
    this.addToast = null;
  }
  async copy() {
    try {
      await navigator.clipboard.writeText(this.data.code());
      if (!this.destroy.destroyed) this.toast.show('Friend code copied.', 'success');
    } catch {
      if (!this.destroy.destroyed) this.toast.show('Select and copy your friend code.', 'info');
    }
  }
  canLeave() {
    return !this.busy() && (!this.add() || !!this.dialog()?.canLeave());
  }
  labels(action: string) {
    return (
      {
        accept: 'Accept request',
        decline: 'Decline request',
        cancel: 'Cancel request',
        remove: 'Remove friend',
      }[action] ?? action
    );
  }
}
