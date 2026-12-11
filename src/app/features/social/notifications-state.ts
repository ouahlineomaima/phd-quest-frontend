import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { of, switchMap, catchError, tap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SocialData } from './social-data';
import type { Notice } from './social.models';
import { researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
import { metricValue, metricLabel } from './social.models';
import { setChanged } from './silent-refresh';
@Injectable()
export class NotificationsState {
  readonly data = inject(SocialData);
  readonly recent = signal<Notice[]>([]);
  readonly unread = signal(0);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly stamp = signal(0);
  private destroy = inject(DestroyRef);
  private queued = false;
  private busy = false;
  private ready = false;
  private since = '';
  private toast = inject(ToastService);
  constructor() {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') this.refresh();
    }, 30000);
    const visible = () => {
      if (document.visibilityState === 'visible') this.refresh();
    };
    document.addEventListener('visibilitychange', visible);
    let seen = this.data.revision() + this.data.noticeRevision();
    effect(() => {
      const revision = this.data.revision() + this.data.noticeRevision();
      if (revision !== seen) {
        seen = revision;
        untracked(() => this.refresh());
      }
    });
    this.data
      .victoryBoundary()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          this.since = r.since;
          this.refresh();
        },
        error: () => this.refresh(),
      });
    this.destroy.onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      this.recent.set([]);
      this.unread.set(0);
    });
  }
  refresh() {
    if (this.destroy.destroyed || document.visibilityState !== 'visible') return;
    if (this.busy) {
      this.queued = true;
      return;
    }
    this.busy = true;
    this.loading.set(!this.ready);
    const epoch = this.data.epoch;
    // Claiming can settle a just-earned target using existing guarded commands.
    // Read the panel afterwards so the durable completion appears immediately too.
    const boundary = this.since
      ? of({ since: this.since })
      : this.data.victoryBoundary().pipe(tap((r) => (this.since = r.since)));
    const claims = boundary.pipe(
      switchMap((r) => this.data.claimVictories(r.since)),
      catchError(() => of({ items: [] })),
    );
    claims
      .pipe(
        tap((victories) => {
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
        switchMap(() => this.data.notices()),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (r) => {
          if (epoch !== this.data.epoch) {
            this.queued = true;
            this.finish();
            return;
          }
          this.ready = true;
          setChanged(this.recent, r.items);
          this.unread.set(r.unread);
          this.error.set('');
          this.stamp.update((n) => n + 1);
          this.finish();
        },
        error: (e: unknown) => {
          if (!this.ready) this.error.set(researchError(e));
          this.finish();
        },
      });
  }
  private finish() {
    this.busy = false;
    this.loading.set(false);
    if (this.queued) {
      this.queued = false;
      queueMicrotask(() => this.refresh());
    }
  }
}
