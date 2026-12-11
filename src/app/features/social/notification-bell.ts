import { Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink, NavigationEnd } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { Popover } from '../../shared/components/popover';
import { NotificationList } from './notification-list';
import { NotificationsState } from './notifications-state';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
@Component({
  selector: 'pq-notification-bell',
  imports: [Icon, Tooltip, Popover, RouterLink, NotificationList],
  template: `<button
      #trigger
      type="button"
      class="icon-button bell"
      [attr.aria-label]="'Notifications, ' + state.unread() + ' unread'"
      pqTooltip="Notifications"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      aria-controls="notification-panel"
      (click)="panel.toggle(trigger)"
    >
      <pq-icon name="bell" />
      @if (state.unread()) {
        <span class="unread-count" aria-hidden="true">{{
          state.unread() > 99 ? '99+' : state.unread()
        }}</span>
      }
    </button>
    <section
      pqPopover
      #panel="pqPopover"
      id="notification-panel"
      class="pq-popover notice-panel"
      role="dialog"
      aria-label="Recent notifications"
      (pqPopoverOpen)="open.set($event)"
    >
      <header>
        <h2>Notifications</h2>
        <button class="button small" [disabled]="!state.unread() || busy()" (click)="readAll()">
          Mark all read
        </button>
      </header>
      @if (open()) {
        @if (state.error()) {
          <p class="social-error" role="alert">{{ state.error() }}</p>
          <button class="button small" (click)="state.refresh()">Retry notifications</button>
        } @else if (!state.recent().length) {
          <p class="support" role="status">
            {{ state.loading() ? 'Loading notifications…' : 'You’re all caught up.' }}
          </p>
        }
        <pq-notification-list [items]="state.recent()" />
      }
      <footer>
        <a routerLink="/app/notifications" (click)="panel.close(false)">View all notifications</a
        ><button class="button small" (click)="panel.close(true)">Close</button>
      </footer>
    </section>`,
  styleUrls: ['./social.scss', './notifications.scss'],
})
export class NotificationBell {
  readonly state = inject(NotificationsState);
  readonly open = signal(false);
  readonly busy = signal(false);
  private toast = inject(ToastService);
  private destroy = inject(DestroyRef);
  private panel = viewChild<Popover>('panel');
  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd) this.panel()?.close(false);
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
