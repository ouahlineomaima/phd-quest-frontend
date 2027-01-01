import { DestroyRef, Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Subject,
  EMPTY,
  defer,
  filter,
  finalize,
  fromEvent,
  merge,
  retry,
  shareReplay,
  switchMap,
  take,
  takeUntil,
  tap,
  throwError,
} from 'rxjs';
import type { Observable } from 'rxjs';
import { backgroundChannel } from './sync-leader';

export class SyncDeferred extends Error {}
interface Block {
  until: number;
  failures: number;
}

/** Admission and recovery only. Never retries a mutation or persists response data. */
@Injectable({ providedIn: 'root' })
export class SyncRecovery {
  private readonly blocks = new Map<string, Block>();
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly reads = new Map<string, Observable<unknown>>();
  private readonly cancelled = new Subject<void>();
  private seen = new WeakSet<object>();
  private epoch = 0;
  private context = '';
  private readonly channel = backgroundChannel('phd-quest.sync-recovery');
  private timer?: ReturnType<typeof setTimeout>;
  private readonly resumed = new Subject<void>();
  readonly ready$ = this.resumed.asObservable();
  constructor() {
    if (this.channel)
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        const m = event.data;
        if (
          !m ||
          typeof m !== 'object' ||
          !('key' in m) ||
          !('until' in m) ||
          !('context' in m) ||
          typeof m.key !== 'string' ||
          typeof m.until !== 'number' ||
          !Number.isFinite(m.until) ||
          m.until <= Date.now() ||
          m.until > Date.now() + 86400000
        )
          return;
        if (
          !/^(ip|local):(identity|session_management|read|write|heavy_read|heavy_write|social_discovery|social_request|social_competition_invite|authenticated|transport)$/.test(
            m.key,
          ) &&
          !/^(?:ip|local):events:[a-f0-9]{24}:[a-f0-9]{24}$/.test(m.key)
        )
          return;
        if (!m.key.startsWith('ip:') && (!this.context || m.context !== this.context)) return;
        const previous = this.blocks.get(m.key);
        this.blocks.set(m.key, {
          until: Math.max(previous?.until ?? 0, m.until),
          failures: previous?.failures ?? 1,
        });
        this.arm();
      };
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.channel?.close();
      this.cancelled.next();
      this.cancelled.complete();
      this.reads.clear();
      this.pending.clear();
      this.resumed.complete();
    });
  }
  setContext(user: string) {
    this.context = user;
  }
  scopes(url: string, mutation: boolean): string[] {
    const path = url.split('?')[0];
    if (
      /^\/api\/(auth\/(me|csrf|sessions)|workspaces\/current|research\/initialization)$/.test(
        path,
      ) &&
      !mutation
    )
      return ['identity'];
    if (/^\/api\/auth\/(logout|logout-all|sessions\/[^/]+\/revoke)$/.test(path))
      return ['session_management'];
    if (/^\/api\/auth\//.test(path)) return [path.split('/').slice(3).join('_')];
    if (/^\/api\/(backup\/(export|preview)|(?:roadmap|weekly-plans)\/import\/preview)$/.test(path))
      return ['read', 'heavy_read'];
    if (!mutation && path === '/api/weekly-plans/workload') return ['read', 'heavy_read'];
    if (/^\/api\/(backup\/import|(?:roadmap|weekly-plans)\/import\/confirm)$/.test(path))
      return ['write', 'heavy_write'];
    if (mutation && path === '/api/friends/discover') return ['write', 'social_discovery'];
    if (mutation && path === '/api/friends/requests') return ['write', 'social_request'];
    if (mutation && /^\/api\/competitions\/[^/]+\/invitations$/.test(path))
      return ['write', 'social_competition_invite'];
    return [mutation ? 'write' : 'read'];
  }
  reset() {
    this.epoch++;
    this.context = '';
    // IP cooldowns contain no identity data and still apply after an account change.
    for (const key of this.blocks.keys())
      if (!key.startsWith('ip:') && !key.endsWith(':transport')) this.blocks.delete(key);
    this.pending.clear();
    this.cancelled.next();
    this.reads.clear();
    this.seen = new WeakSet();
    this.arm();
  }
  /** GET-only admission/recovery. Equivalent reads coalesce; callers retain cancellation. */
  read<T>(key: string, scopes: readonly string[], load: () => Observable<T>): Observable<T> {
    return defer(() => {
      const id = this.epoch + ':' + key;
      const previous = this.reads.get(id);
      if (previous) return previous as Observable<T>;
      if (this.reads.size >= 32)
        return throwError(() => new SyncDeferred('Too many pending reads.'));
      const visible = () =>
        typeof document === 'undefined' || document.visibilityState === 'visible';
      const ready = () =>
        merge(
          this.ready$,
          typeof document === 'undefined' ? EMPTY : fromEvent(document, 'visibilitychange'),
        ).pipe(
          filter(() => visible() && !this.delay(scopes)),
          take(1),
        );
      const value: Observable<T> = defer(() =>
        this.delay(scopes) || !visible() ? ready().pipe(switchMap(load)) : load(),
      ).pipe(
        retry({
          delay: (error: unknown) => {
            const transient =
              error instanceof HttpErrorResponse
                ? error.status === 0 || error.status === 429 || error.status >= 500
                : error instanceof Error && error.name === 'TimeoutError';
            if (!transient) return throwError(() => error);
            this.failed(error, scopes);
            return this.delay(scopes) ? ready() : throwError(() => error);
          },
        }),
        tap(() => this.blocks.delete('local:transport')),
        takeUntil(this.cancelled),
        finalize(() => {
          if (this.reads.get(id) === value) this.reads.delete(id);
        }),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
      this.reads.set(id, value);
      return value;
    });
  }
  delay(scopes: readonly string[]): number {
    const now = Date.now();
    let until = now;
    for (const [key, block] of this.blocks) {
      const scope = key.slice(key.indexOf(':') + 1);
      if (scope === 'transport' || scope === 'authenticated' || scopes.includes(scope))
        until = Math.max(until, block.until);
    }
    return Math.max(0, until - now);
  }
  async run<T>(key: string, scopes: readonly string[], work: () => Promise<T>): Promise<T> {
    const existing = this.pending.get(key);
    if (existing) return existing as Promise<T>;
    if (this.delay(scopes))
      throw new SyncDeferred('Synchronization is waiting for its recovery window.');
    const epoch = this.epoch;
    const pending = work()
      .then((value) => {
        if (epoch === this.epoch) this.blocks.delete('local:transport');
        return value;
      })
      .catch((error: unknown) => {
        if (epoch === this.epoch) this.failed(error, scopes);
        throw error;
      });
    this.pending.set(key, pending);
    try {
      return await pending;
    } finally {
      if (this.pending.get(key) === pending) this.pending.delete(key);
    }
  }
  failed(error: unknown, scopes: readonly string[]) {
    if (
      !error ||
      typeof error !== 'object' ||
      this.seen.has(error) ||
      error instanceof SyncDeferred
    )
      return;
    this.seen.add(error);
    const http = error instanceof HttpErrorResponse ? error : null;
    if (http && http.status !== 0 && http.status !== 429 && http.status < 500) return;
    if (!http && !('name' in error && error.name === 'TimeoutError')) return;
    const body: unknown = http?.error;
    const details: unknown =
      body && typeof body === 'object' && 'details' in body ? body.details : null;
    const data = details && typeof details === 'object' ? (details as Record<string, unknown>) : {};
    const rate = http?.status === 429;
    const known = ['identity', 'session_management', 'read', 'write', 'heavy_read', 'heavy_write'];
    const scope = rate
      ? typeof data['rateLimitScope'] === 'string'
        ? data['rateLimitScope']
        : scopes.some((s) => known.includes(s))
          ? 'authenticated'
          : scopes[0]
      : 'transport';
    const key = (rate && data['limitedBy'] === 'ip' ? 'ip:' : 'local:') + scope;
    const previous = this.blocks.get(key);
    const failures = (previous?.failures ?? 0) + 1;
    const header = http?.headers.get('Retry-After');
    const headerDelay = header
      ? /^\d+(?:\.\d+)?$/.test(header)
        ? Number(header) * 1000
        : Date.parse(header) - Date.now()
      : 0;
    const bodyDelay =
      typeof data['retryAfterSeconds'] === 'number' ? data['retryAfterSeconds'] * 1000 : 0;
    const fallback = rate
      ? 60000
      : Math.min(60000, 2000 * 2 ** Math.min(6, failures - 1) * (0.8 + Math.random() * 0.4));
    const wait = Math.max(
      1000,
      Number.isFinite(headerDelay) ? headerDelay : 0,
      Number.isFinite(bodyDelay) ? bodyDelay : 0,
      rate && (headerDelay > 0 || bodyDelay > 0) ? 0 : fallback,
    );
    this.blocks.set(key, { until: Math.max(previous?.until ?? 0, Date.now() + wait), failures });
    this.channel?.postMessage({ key, until: this.blocks.get(key)!.until, context: this.context });
    this.arm();
  }
  private arm() {
    clearTimeout(this.timer);
    const next = Math.min(
      ...Array.from(this.blocks.values())
        .map((b) => b.until)
        .filter((t) => t > Date.now()),
    );
    if (!Number.isFinite(next)) return;
    this.timer = setTimeout(
      () => {
        this.resumed.next();
        this.arm();
      },
      Math.max(1, next - Date.now() + 1),
    );
  }
}
