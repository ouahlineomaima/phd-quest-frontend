import {
  DestroyRef,
  Injectable,
  InjectionToken,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { AuthSession } from '../auth/auth-session';
import { SyncRecovery } from './sync-recovery';
import { RealtimeConnection } from './realtime-connection';
import type { RealtimeConsumer } from './realtime-connection';

/** Explicit future rollout opt-in. Merely injecting or registering does not enable SSE. */
export const REALTIME_ENABLED = new InjectionToken<boolean>('REALTIME_ENABLED', {
  providedIn: 'root',
  factory: () => false,
});

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly auth = inject(AuthSession);
  private readonly recovery = inject(SyncRecovery);
  private readonly enabled = inject(REALTIME_ENABLED);
  private readonly registrations = new Map<
    string,
    { consumer: RealtimeConsumer; generation: number }
  >();
  private readonly changes = signal(0);
  private connection?: RealtimeConnection;
  private connectionKey = '';
  private readonly releases = new Map<
    string,
    { consumer: RealtimeConsumer; release: () => void }
  >();
  constructor() {
    effect(() => {
      this.changes();
      const state = this.auth.state(),
        generation = this.auth.generation();
      untracked(() => {
        for (const [key, value] of this.registrations)
          if (value.generation !== generation) this.registrations.delete(key);
        const key =
          state.kind === 'authenticated'
            ? [generation, state.user.id, state.workspace.id, state.sessionId].join(':')
            : '';
        const replaced = [...this.releases].some(
          ([id, value]) =>
            this.registrations.has(id) && this.registrations.get(id)?.consumer !== value.consumer,
        );
        if (
          !this.enabled ||
          !key ||
          !this.registrations.size ||
          key !== this.connectionKey ||
          replaced
        ) {
          this.connection?.close();
          this.connection = undefined;
          this.connectionKey = '';
          this.releases.clear();
        }
        if (!this.enabled || state.kind !== 'authenticated' || !this.registrations.size) return;
        const scope = {
          user: state.user.id,
          workspace: state.workspace.id,
          session: state.sessionId,
          generation,
        };
        const current = () => {
          const latest = this.auth.state();
          return (
            latest.kind === 'authenticated' &&
            this.auth.generation() === generation &&
            latest.user.id === scope.user &&
            latest.workspace.id === scope.workspace &&
            latest.sessionId === scope.session
          );
        };
        this.connection ??= new RealtimeConnection({
          scope,
          current,
          recovery: {
            delay: (scopes) => this.recovery.delay(scopes),
            failed: (status, retryAfter, rateScope) =>
              this.recovery.failed(
                new HttpErrorResponse({
                  status,
                  headers: new HttpHeaders(retryAfter ? { 'Retry-After': retryAfter } : {}),
                  error: { details: { rateLimitScope: rateScope, limitedBy: 'account' } },
                }),
                [rateScope],
              ),
          },
          accessLost: () => {
            if (current()) this.auth.invalidate();
          },
        });
        this.connectionKey = key;
        for (const { consumer } of this.registrations.values())
          if (!this.releases.has(consumer.key))
            this.releases.set(consumer.key, {
              consumer,
              release: this.connection.register(consumer),
            });
        for (const [id, value] of this.releases)
          if (!this.registrations.has(id)) {
            value.release();
            this.releases.delete(id);
          }
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.connection?.close();
      this.registrations.clear();
    });
  }
  register(consumer: RealtimeConsumer): () => void {
    if (this.registrations.has(consumer.key) || this.registrations.size >= 16)
      throw new Error('Duplicate or excessive real-time consumer.');
    const registration = { consumer, generation: this.auth.generation() };
    this.registrations.set(consumer.key, registration);
    this.changes.update((n) => n + 1);
    return () => {
      if (this.registrations.get(consumer.key) !== registration) return;
      this.registrations.delete(consumer.key);
      this.changes.update((n) => n + 1);
    };
  }
}
