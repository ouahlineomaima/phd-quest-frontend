import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SocialData } from './social-data';
import type { Notice, NoticeContext } from './social.models';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
import { researchTimestamp } from '../../shared/formatting/research-format';
import { setChanged } from './silent-refresh';
import { socialFingerprint } from './social-sync';
@Component({
  selector: 'pq-notification-list',
  imports: [RouterLink, Icon, Tooltip],
  template: `<div class="notice-list">
    @for (row of items(); track row._id) {
      <article class="notice-row" [class.unread]="!row.readAt">
        <div class="social-row">
          <pq-icon
            [name]="
              row.category === 'reminders'
                ? 'clock'
                : row.category === 'readiness'
                  ? 'target'
                  : row.type.startsWith('friend-')
                    ? 'meetings'
                    : 'trophy'
            "
          /><strong>{{ row.title }}</strong>
          @if (!row.readAt) {
            <span class="unread-dot" aria-label="Unread"></span>
          }
        </div>
        @if (row.description) {
          <p class="support">{{ row.description }}</p>
        }
        <time [attr.datetime]="row.createdAt">{{ date(row.createdAt, timezone()) }}</time>
        <div class="notice-actions">
          @if (contexts()[row._id]; as context) {
            @if (context.route && !context.obsolete) {
              <a
                class="text-link"
                [routerLink]="context.route.split('?')[0]"
                [queryParams]="
                  row.type.startsWith('competition-')
                    ? { competition: row.reference }
                    : row.type === 'research-ready' && context.route.includes('goal=')
                      ? { goal: context.route.split('goal=')[1] }
                      : {}
                "
                >{{
                  row.type === 'research-ready'
                    ? 'Review readiness'
                    : row.type.startsWith('research-')
                      ? 'View research'
                      : row.type.startsWith('friend-')
                        ? 'View requests'
                        : 'View competition'
                }}</a
              >
            } @else {
              <span class="support">No longer actionable</span>
            }
            @for (action of context.actions; track action) {
              <button
                class="button small"
                [class.primary]="action === 'accept'"
                [disabled]="!!busy()"
                (click)="act(row, action)"
              >
                {{ action === 'accept' ? 'Accept' : 'Decline' }}
              </button>
            }
          } @else {
            <button class="button small" [disabled]="!!busy()" (click)="inspect(row)">
              Check available actions
            </button>
          }
          <button
            class="icon-button"
            [attr.aria-label]="row.readAt ? 'Mark notification unread' : 'Mark notification read'"
            [pqTooltip]="row.readAt ? 'Mark unread' : 'Mark read'"
            [disabled]="!!busy()"
            (click)="read(row)"
          >
            <pq-icon [name]="row.readAt ? 'mail' : 'check'" />
          </button>
        </div>
        @if (errorId() === row._id) {
          <p class="social-error" role="alert">{{ error() }}</p>
        }
      </article>
    }
  </div>`,
  styleUrls: ['./social.scss', './notifications.scss'],
})
export class NotificationList {
  readonly items = input<Notice[]>([]);
  readonly contexts = signal<Record<string, NoticeContext>>({});
  readonly busy = signal('');
  readonly error = signal('');
  readonly errorId = signal('');
  private data = inject(SocialData);
  private destroy = inject(DestroyRef);
  private toast = inject(ToastService);
  readonly date = researchTimestamp;
  private readonly contextRows = computed(
    () => this.items().map((row) => ({ id: row._id, version: row.version })),
    { equal: (a, b) => socialFingerprint(a) === socialFingerprint(b) },
  );
  private contextKey = '';
  constructor() {
    effect((cleanup) => {
      const rows = this.contextRows();
      const key = socialFingerprint([this.data.contextRevision(), rows]);
      if (key === this.contextKey) return;
      this.contextKey = key;
      const sub = (
        rows.length ? forkJoin(rows.map((r) => this.data.context(r.id))) : of([])
      ).subscribe({
        next: (values) =>
          setChanged(this.contexts, Object.fromEntries(values.map((c) => [c.id, c]))),
        error: () => {
          this.contextKey = '';
          /* Actions stay hidden until their authority is confirmed. */
        },
      });
      cleanup(() => sub.unsubscribe());
    });
  }
  timezone() {
    const state = this.data.auth.state();
    return state.kind === 'authenticated' ? state.user.timezone : 'UTC';
  }
  inspect(row: Notice) {
    this.data
      .context(row._id, true)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (c) => this.contexts.update((all) => ({ ...all, [c.id]: c })),
        error: (e: unknown) => this.fail(row, e),
      });
  }
  read(row: Notice) {
    if (this.busy()) return;
    this.busy.set(row._id);
    this.data
      .read(row._id, !row.readAt)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set('');
          this.errorId.set('');
        },
        error: (e: unknown) => this.fail(row, e),
      });
  }
  act(row: Notice, action: string) {
    if (this.busy()) return;
    this.busy.set(row._id);
    this.data
      .context(row._id, true)
      .pipe(
        switchMap((context) => {
          if (
            context.version !== row.version ||
            !context.actions.includes(action as 'accept' | 'decline')
          )
            throw new Error(
              'This invitation no longer offers that action. Check its latest state.',
            );
          return this.data.change('notifications/' + row._id + '/action', {
            version: row.version,
            action,
          });
        }),
      )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set('');
          this.contexts.update((all) => ({
            ...all,
            [row._id]: {
              id: row._id,
              version: row.version,
              actions: [],
              route:
                row.type === 'friend-request'
                  ? '/app/friends'
                  : '/app/competitions?competition=' + row.reference,
            },
          }));
          this.toast.show(
            action === 'accept' ? 'Invitation accepted.' : 'Invitation declined.',
            'success',
          );
        },
        error: (e: unknown) => {
          this.fail(row, e);
          this.contexts.update((all) => {
            const next = { ...all };
            delete next[row._id];
            return next;
          });
          this.data.refresh();
        },
      });
  }
  private fail(row: Notice, e: unknown) {
    this.busy.set('');
    this.errorId.set(row._id);
    this.error.set(researchError(e));
  }
}
