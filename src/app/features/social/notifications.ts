import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NotificationsState } from './notifications-state';
import { NotificationList } from './notification-list';
import { StatusChips } from '../../shared/components/status-chips';
import { Pagination } from '../../shared/components/pagination';
import { Loading, EmptyState } from '../../shared/components/ui';
import { emptyPage } from './social.models';
import type { Notice } from './social.models';
import { researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
import { RefreshSnapshot, setChanged } from './silent-refresh';
@Component({
  selector: 'pq-notifications',
  imports: [NotificationList, StatusChips, Pagination, Loading, EmptyState],
  styleUrl: './social.scss',
  template: `<header class="social-heading">
      <div>
        <p class="eyebrow">Social</p>
        <h1>Notifications</h1>
        <p>Your invitations and shared milestones.</p>
      </div>
      <button class="button" [disabled]="!state.unread() || busy()" (click)="readAll()">
        Mark all as read
      </button>
    </header>
    <div class="social-toolbar">
      <pq-status-chips
        label="Notification filter"
        [options]="[
          { value: 'all', label: 'All' },
          { value: 'unread', label: 'Unread' },
        ]"
        [value]="status()"
        (changed)="status.set($event); page.set(1)"
      /><span class="support">{{ state.unread() }} unread</span>
    </div>
    @if (loading()) {
      <pq-loading label="Loading notification history" />
    }
    @if (error()) {
      <p class="social-error" role="alert">{{ error() }}</p>
      <button class="button" (click)="state.refresh()">Retry notifications</button>
    }
    <pq-notification-list [items]="result().items" />
    @if (!loading() && !error() && !result().items.length) {
      <pq-empty-state
        density="compact"
        icon="bell"
        title="You’re all caught up"
        message="New invitations and competition updates appear here."
      />
    }
    <pq-pagination
      [total]="result().pagination.total"
      [page]="page()"
      [size]="5"
      [sizes]="[5]"
      [disabled]="loading()"
      (pageChanged)="page.set($event)"
      entity="notifications"
    />`,
})
export class Notifications {
  readonly state = inject(NotificationsState);
  readonly status = signal('all');
  readonly page = signal(1);
  readonly result = signal(emptyPage<Notice>());
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal(false);
  private destroy = inject(DestroyRef);
  private toast = inject(ToastService);
  private snapshot = new RefreshSnapshot();
  constructor() {
    effect((cleanup) => {
      this.state.stamp();
      this.state.data.revision();
      const page = this.page();
      const epoch = this.state.data.epoch;
      let initial = this.snapshot.begin(JSON.stringify([page, this.status()]));
      this.loading.set(initial);
      const status = this.status();
      if (page === 1 && status === 'all') {
        const value = this.state.page();
        if (value) {
          this.snapshot.accept();
          setChanged(this.result, value);
        }
        this.loading.set(this.state.loading() && !value);
        this.error.set(this.state.error());
        return;
      }
      const polling = this.state.data.watch(
        'notification-history:' + JSON.stringify([page, status]),
        () => this.state.data.notices(page, status),
        (r) => {
          if (epoch !== this.state.data.epoch) return;
          this.snapshot.accept();
          initial = false;
          setChanged(this.result, r);
          this.loading.set(false);
          this.error.set('');
          if (!r.items.length && page > 1) this.page.set(Math.max(1, r.pagination.totalPages));
        },
        (e: unknown) => {
          this.loading.set(false);
          if (initial) this.error.set(researchError(e));
        },
      );
      cleanup(() => polling.destroy());
    });
  }
  readAll() {
    if (this.busy()) return;
    this.busy.set(true);
    this.state.data
      .change('notifications/read-all')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => this.busy.set(false),
        error: (e: unknown) => {
          this.busy.set(false);
          this.toast.show(researchError(e), 'error');
        },
      });
  }
}
