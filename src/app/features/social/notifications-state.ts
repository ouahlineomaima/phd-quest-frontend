import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';
import { of, switchMap, catchError, tap, filter } from 'rxjs';
import { SocialData } from './social-data';
import type { Notice, NoticePage } from './social.models';
import { researchError } from '../../core/services/research-api';
import { SyncRecovery } from '../../core/services/sync-recovery';
import { ToastService } from '../../core/services/toast.service';
import { metricValue, metricLabel } from './social.models';
import { setChanged } from './silent-refresh';
import { socialFingerprint } from './social-sync';

@Injectable()
export class NotificationsState {
  readonly data = inject(SocialData);
  readonly recent = signal<Notice[]>([]);
  readonly page = signal<NoticePage | null>(null);
  readonly unread = signal(0);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly stamp = signal(0);
  private readonly recovery = inject(SyncRecovery);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private polling?: { refresh(): void; destroy(): void };
  private ready = false;
  private since = '';
  private signature = '';
  private contextSignature = '';
  constructor() {
    this.polling = this.data.watch(
      'notifications',
      () => this.load(),
      (r) => this.accept(r),
      (e) => {
        if (!this.ready) this.error.set(researchError(e));
        this.loading.set(false);
      },
      true,
    );
    let seen = this.data.revision() + this.data.noticeRevision();
    effect(() => {
      const revision = this.data.revision() + this.data.noticeRevision();
      if (revision !== seen) {
        seen = revision;
        this.polling?.refresh();
      }
    });
    this.destroy.onDestroy(() => {
      this.polling?.destroy();
      this.recent.set([]);
      this.page.set(null);
      this.unread.set(0);
    });
  }
  refresh() {
    this.polling?.refresh();
  }
  private load() {
    const epoch = this.data.epoch;
    const noticeRevision = this.data.noticeRevision();
    this.loading.set(!this.ready);
    const boundary = this.since
      ? of({ since: this.since })
      : this.data.victoryBoundary().pipe(
          tap((r) => {
            this.since = r.since;
          }),
        );
    return boundary.pipe(
      switchMap(() => this.data.notices(1, 'all', this.since)),
      switchMap((page) => {
        if (
          this.destroy.destroyed ||
          epoch !== this.data.epoch ||
          !page.victoryPending ||
          this.recovery.delay(['write'])
        )
          return of(page);
        // Authoritative pending metadata precedes every attempt; never blindly retry a POST.
        return this.data.claimVictories(this.since).pipe(
          tap((victories) => {
            if (this.destroy.destroyed) return;
            for (const win of victories.items)
              this.toast.showAchievement({
                code: 'competition:' + win.id,
                title: win.competitionName,
                description:
                  'Target achieved · ' +
                  metricLabel(win.metric) +
                  ': ' +
                  metricValue(win.target, win.metric),
                icon: 'trophy',
                label: win.shared ? 'Shared competition victory' : 'Competition won',
                route: '/app/competitions',
                competitionId: win.competitionId,
              });
          }),
          switchMap(() => this.data.notices(1, 'all', this.since)),
          catchError(() => of(page)),
        );
      }),
      filter(() => epoch === this.data.epoch && noticeRevision === this.data.noticeRevision()),
    );
  }
  private accept(value: NoticePage) {
    this.ready = true;
    const signature = socialFingerprint([value.items, value.unread, value.pagination]);
    const contexts = socialFingerprint(
      value.items.map((r) => [r._id, r.version, r.type, r.reference]),
    );
    if (contexts !== this.contextSignature) {
      this.contextSignature = contexts;
      this.data.invalidateContexts();
    }
    if (signature !== this.signature) {
      this.signature = signature;
      setChanged(this.recent, value.items);
      setChanged(this.page, value);
      this.unread.set(value.unread);
      this.stamp.update((n) => n + 1);
    }
    this.error.set('');
    this.loading.set(false);
  }
}
