import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpResponse } from '@angular/common/http';
import type { Provider } from '@angular/core';
import type { HttpEvent, HttpRequest } from '@angular/common/http';
import { Subject, defer, merge, takeUntil, tap, throwError } from 'rxjs';
import {
  AuthSession,
  AUTH_LOCAL_ERROR,
  PRIVATE_GENERATION,
  StaleAuthentication,
} from './auth-session';
import { ResearchApi } from '../services/research-api';
import { FocusApi } from '../services/focus-api';
import { FocusTimer } from '../services/focus-timer.service';
import { GamificationState } from '../services/gamification.service';
import { AchievementsState } from '../services/achievements.service';
import { HealthService } from '../services/health.service';
import { ToastService } from '../services/toast.service';
import { PlanningApi, PlanningEvents } from '../../features/weekly-plan/services/planning-api';
import { WeeklyPlansApi } from '../../features/weekly-plan/services/weekly-plans.service';
import { TaskCardDetailsState } from '../../features/weekly-plan/components/plan-task';
import { ActivityData } from '../services/activity.service';
import { ResourceData } from '../../features/resources/resource-data';
import { EntityNavigation } from '../navigation/entity-navigation';
import { SocialData } from '../../features/social/social-data';
import { NotificationsState } from '../../features/social/notifications-state';

@Injectable()
export class ResearchScope {
  readonly auth = inject(AuthSession);
  readonly generation = this.auth.generation();
  readonly workspaceId = (() => {
    const state = this.auth.state();
    return state.kind === 'authenticated' ? state.workspace.id : null;
  })();
  readonly sessionId = (() => {
    const state = this.auth.state();
    return state.kind === 'authenticated' ? state.sessionId : null;
  })();
  readonly revision = signal(0);
  readonly achievementsChanged = new Subject<boolean>();
  readonly disposed = new Subject<void>();
  private dead = false;
  private readonly proofs = new Map<string, number>();
  constructor() {
    const changes = this.auth.researchChanged.subscribe(() => {
      this.proofs.clear();
      this.revision.update((n) => n + 1);
    });
    inject(DestroyRef).onDestroy(() => {
      this.dead = true;
      this.disposed.next();
      this.achievementsChanged.complete();
      this.proofs.clear();
      changes.unsubscribe();
    });
  }
  active() {
    return (
      !this.dead &&
      this.auth.generation() === this.generation &&
      this.auth.state().kind === 'authenticated'
    );
  }
  handle(request: HttpRequest<unknown>, client: HttpClient) {
    return defer(() => {
      if (!this.active()) return throwError(() => new StaleAuthentication());
      const body: unknown = request.body;
      if (
        body &&
        typeof body === 'object' &&
        'digest' in body &&
        typeof body.digest === 'string' &&
        this.proofs.get(body.digest) !== this.revision()
      )
        return throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: {
                code: 'STALE_PREVIEW',
                message: 'Research changed. Preview again before confirming.',
              },
            }),
        );
      const preview = request.url.endsWith('/preview');
      return client
        .request(
          request.clone({
            context: request.context
              .set(PRIVATE_GENERATION, this.generation)
              .set(AUTH_LOCAL_ERROR, true),
          }),
        )
        .pipe(
          takeUntil(merge(this.disposed, this.auth.ended$)),
          tap((event: HttpEvent<unknown>) => {
            if (!this.active()) throw new StaleAuthentication();
            if (!(event instanceof HttpResponse)) return;
            const social = /^\/api\/(friends|competitions|notifications)(?:[/?]|$)/.test(
              request.url,
            );
            const state = this.auth.state();
            if (
              request.url !== '/api/health' &&
              ((social
                ? state.kind !== 'authenticated' ||
                  event.headers.get('X-PhDQ-User') !== state.user.id
                : event.headers.get('X-PhDQ-Workspace') !== this.workspaceId) ||
                event.headers.get('X-PhDQ-Session') !== this.sessionId)
            ) {
              void this.auth.bootstrap(true);
              throw new StaleAuthentication();
            }
            if (
              preview &&
              event.body &&
              typeof event.body === 'object' &&
              'digest' in event.body &&
              typeof event.body.digest === 'string'
            )
              this.proofs.set(event.body.digest, this.revision());
            if (!social && !['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !preview) {
              this.auth.notifyResearchChange();
              const path = request.url.split('?')[0];
              const silent = [
                '/api/backup/import',
                '/api/research/initialization',
                '/api/research/initialization/empty',
                '/api/goals/migration/confirm',
              ].includes(path);
              if (
                silent ||
                /^\/api\/weekly-plans\/(?:planning\/confirm|import\/confirm|[^/]+\/tasks\/[^/]+\/(?:complete|reopen))$/.test(
                  path,
                ) ||
                /^\/api\/goals\/[^/]+\/(?:complete|reopen|archive)$/.test(path) ||
                /^\/api\/roadmap\/\d+\/(?:complete|checkpoints\/[^/]+)$/.test(path) ||
                [
                  '/api/roadmap/commands',
                  '/api/roadmap/import/confirm',
                  '/api/achievements/evaluate',
                ].includes(path)
              )
                this.achievementsChanged.next(silent);
            }
          }),
        );
    });
  }
}

export const PRIVATE_RESEARCH_PROVIDERS: Provider[] = [
  ResearchScope,
  ResearchApi,
  FocusApi,
  FocusTimer,
  GamificationState,
  AchievementsState,
  ActivityData,
  ResourceData,
  SocialData,
  NotificationsState,
  EntityNavigation,
  HealthService,
  PlanningApi,
  PlanningEvents,
  WeeklyPlansApi,
  TaskCardDetailsState,
  {
    provide: HttpClient,
    useFactory: () => {
      const client = inject(HttpClient, { skipSelf: true }),
        scope = inject(ResearchScope);
      return new HttpClient({ handle: (request) => scope.handle(request, client) });
    },
  },
  {
    provide: ToastService,
    useFactory: () => {
      const root = inject(ToastService, { skipSelf: true }),
        scope = inject(ResearchScope);
      inject(DestroyRef).onDestroy(() => root.clear());
      return new Proxy(root, {
        get(target, key) {
          if (key === 'show')
            return (message: string, tone?: 'success' | 'error' | 'info' | 'warning') =>
              scope.active() ? target.show(message, tone) : null;
          if (key === 'showAchievement')
            return (...args: Parameters<ToastService['showAchievement']>) =>
              scope.active() ? target.showAchievement(...args) : null;
          const value: unknown = Reflect.get(target, key);
          return typeof value === 'function'
            ? (value as (...args: unknown[]) => unknown).bind(target)
            : value;
        },
      });
    },
  },
];
export function watchResearchChanges(work: () => void) {
  const scope = inject(ResearchScope, { optional: true });
  if (!scope) return;
  let seen = scope.revision();
  effect(() => {
    const current = scope.revision();
    if (current !== seen) {
      seen = current;
      untracked(work);
    }
  });
}
export function privateCallbackActive() {
  const scope = inject(ResearchScope, { optional: true }),
    destroy = inject(DestroyRef);
  return () => !destroy.destroyed && (!scope || scope.active());
}
