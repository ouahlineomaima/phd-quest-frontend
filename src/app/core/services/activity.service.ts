import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, shareReplay, takeUntil, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { ResearchApi } from './research-api';
import { AuthSession, StaleAuthentication } from '../auth/auth-session';
import { GamificationState } from './gamification.service';
import type {
  ActivityDetail,
  ActivityEvents,
  ActivityEventType,
  ActivityRange,
  ActivitySummary,
  StreakHistory,
} from '../../features/activity/activity.models';

/** Private shell lifetime, bounded read cache; never persisted in browser storage. */
@Injectable()
export class ActivityData {
  private readonly api = inject(ResearchApi);
  private readonly auth = inject(AuthSession);
  private readonly destroy = inject(DestroyRef);
  private readonly player = inject(GamificationState);
  private readonly generation = this.auth.generation();
  private readonly cache = new Map<string, Observable<unknown>>();
  private readonly obsolete = new Subject<void>();
  private timer?: ReturnType<typeof setTimeout>;
  private confirmedAt = Date.now();
  readonly revision = signal(0);
  constructor() {
    const changes = this.auth.researchChanged.subscribe(() => this.invalidate());
    const ended = this.auth.ended$.subscribe(() => {
      clearTimeout(this.timer);
      this.obsolete.next();
      this.cache.clear();
      this.revision.update((n) => n + 1);
    });
    let date = this.player.summary()?.todayActivity.date;
    effect(() => {
      const today = this.player.summary()?.todayActivity.date;
      if (date && today && today !== date) this.invalidate();
      date = today;
    });
    const visible = () => {
      if (document.visibilityState === 'visible' && Date.now() - this.confirmedAt > 60000)
        this.invalidate();
    };
    window.addEventListener('online', visible);
    window.addEventListener('focus', visible);
    document.addEventListener('visibilitychange', visible);
    this.destroy.onDestroy(() => {
      changes.unsubscribe();
      ended.unsubscribe();
      clearTimeout(this.timer);
      this.obsolete.next();
      this.obsolete.complete();
      this.cache.clear();
      window.removeEventListener('online', visible);
      window.removeEventListener('focus', visible);
      document.removeEventListener('visibilitychange', visible);
    });
  }
  invalidate() {
    this.obsolete.next();
    this.cache.clear();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.confirmedAt = Date.now();
      this.revision.update((n) => n + 1);
    }, 100);
  }
  private read<T>(path: string): Observable<T> {
    if (this.auth.generation() !== this.generation || this.auth.state().kind !== 'authenticated')
      return throwError(() => new StaleAuthentication());
    const cached = this.cache.get(path);
    if (cached) return cached as Observable<T>;
    const result = this.api.get<T>(path).pipe(
      takeUntil(this.obsolete),
      takeUntilDestroyed(this.destroy),
      catchError((error: unknown) => {
        this.cache.delete(path);
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    if (this.cache.size >= 24) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(path, result);
    return result;
  }
  history(mode: 'daily' | 'weekly', page: number) {
    return this.read<StreakHistory>(
      'activity/streak-history?mode=' + mode + '&page=' + page + '&pageSize=5',
    );
  }
  summary(year: number) {
    return this.read<ActivitySummary>(`activity/summary?year=${year}`);
  }
  daily(from: string, to: string) {
    return this.read<ActivityRange>(`activity/daily?from=${from}&to=${to}`);
  }
  detail(date: string) {
    return this.read<ActivityDetail>(`activity/daily/${date}`);
  }
  events(date: string, type: ActivityEventType, page: number, pageSize: number) {
    return this.read<ActivityEvents>(
      `activity/daily/${date}/events?type=${type}&page=${page}&pageSize=${pageSize}`,
    );
  }
}
