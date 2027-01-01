import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { tap, of, shareReplay, finalize, defer, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { ResearchApi } from '../../core/services/research-api';
import { AuthSession, StaleAuthentication } from '../../core/auth/auth-session';
import { SyncRecovery } from '../../core/services/sync-recovery';
import { backgroundChannel } from '../../core/services/sync-leader';
import { watchSocial } from './social-sync';
import { PresentationContext } from '../../core/services/presentation-context';
import type {
  Competition,
  CompetitionFields,
  Friend,
  Leaderboard,
  Metric,
  NoticeContext,
  NoticePage,
  Page,
  Profile,
  NoticePresentation,
} from './social.models';
@Injectable()
export class SocialData {
  private readonly api = inject(ResearchApi);
  private readonly presentation = inject(PresentationContext);
  readonly revision = signal(0);
  readonly noticeRevision = signal(0);
  readonly contextRevision = signal(0);
  readonly code = signal('');
  epoch = 0;
  readonly auth = inject(AuthSession);
  private readonly recovery = inject(SyncRecovery);
  private readonly destroy = inject(DestroyRef);
  private readonly generation = this.auth.generation();
  private readonly contexts = new Map<string, { value: NoticeContext; at: number }>();
  private readonly contextReads = new Map<string, Observable<NoticeContext>>();
  private readonly channel = backgroundChannel('phd-quest.social-actions');
  private readonly source = crypto.randomUUID();
  private scope() {
    const state = this.auth.state();
    return state.kind === 'authenticated' ? state.user.id + ':' + state.workspace.id : '';
  }
  constructor() {
    // AuthLifecycle already delivers research invalidations across tabs.
    const sub = this.auth.researchChanged.subscribe(() => this.refresh(false));
    if (this.channel)
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        const m = event.data as { scope?: unknown; source?: unknown; type?: unknown } | null;
        if (!m || m.scope !== this.scope() || m.source === this.source) return;
        if (m.type === 'notices') this.noticeRevision.update((n) => n + 1);
        else if (m.type === 'research') this.refresh(false);
      };
    this.destroy.onDestroy(() => {
      sub.unsubscribe();
      this.channel?.close();
      this.contexts.clear();
      this.contextReads.clear();
      this.code.set('');
    });
  }
  refresh(announce = true) {
    this.epoch++;
    this.invalidateContexts();
    this.revision.update((n) => n + 1);
    if (announce)
      this.channel?.postMessage({ scope: this.scope(), source: this.source, type: 'research' });
  }
  invalidateContexts() {
    this.contexts.clear();
    this.contextReads.clear();
    this.contextRevision.update((n) => n + 1);
  }
  watch<T>(
    key: string,
    load: () => Observable<T>,
    next: (value: T) => void,
    error: (e: unknown) => void,
    retainAcrossMutations = false,
  ) {
    const epoch = this.epoch;
    const scope = this.scope();
    return watchSocial(
      key,
      scope,
      this.recovery,
      () =>
        !!scope &&
        this.scope() === scope &&
        !this.destroy.destroyed &&
        this.auth.generation() === this.generation &&
        (retainAcrossMutations || this.epoch === epoch),
      load,
      next,
      error,
    );
  }
  get<T>(path: string, query: Record<string, string | number> = {}) {
    const params = new URLSearchParams(
      Object.entries(query)
        .filter(([, v]) => v !== '')
        .map(([k, v]) => [k, String(v)]),
    );
    const queryPath = path + (params.size ? '?' + params.toString() : '');
    return this.api.get<T>(queryPath, 'social:' + this.epoch + ':' + queryPath);
  }
  change<T>(path: string, body: unknown = {}, method: 'POST' | 'PATCH' = 'POST') {
    return this.command<T>(method, path, body).pipe(
      tap(() => {
        if (/^notifications\/(?:read-all|[^/]+\/read-state)$/.test(path)) {
          this.noticeRevision.update((n) => n + 1);
          this.channel?.postMessage({ scope: this.scope(), source: this.source, type: 'notices' });
        } else {
          this.refresh();
          if (path.startsWith('competitions/')) this.presentation.accountingChanged.next();
        }
      }),
    );
  }
  private command<T>(method: 'POST' | 'PATCH', path: string, body: unknown) {
    return defer(() => {
      const wait = this.recovery.delay(this.recovery.scopes('/api/' + path, true));
      if (wait)
        return throwError(
          () =>
            new HttpErrorResponse({
              status: 429,
              error: {
                code: 'AUTH_RATE_LIMITED',
                message:
                  'Please wait ' +
                  Math.ceil(wait / 1000) +
                  ' seconds, then explicitly try this action again. It has not been sent.',
              },
            }),
        );
      return this.api.change<T>(method, path, body);
    });
  }
  initialize() {
    return this.command<{ friendCode: string }>('POST', 'friends/initialize', {}).pipe(
      tap((r) => this.code.set(r.friendCode)),
    );
  }
  friends(list = 'friends', page = 1, search = '', pageSize = 5) {
    return this.get<Page<Friend>>('friends', { list, page, search, pageSize });
  }
  friendSummary() {
    return this.get<{ friends: number; incoming: number; outgoing: number }>('friends/summary');
  }
  discover(by: string, value: string) {
    return this.command<{ eligible: true }>('POST', 'friends/discover', { by, value });
  }
  friendAction(row: Pick<Friend, 'id' | 'version'>, action: string) {
    return this.change('friends/' + row.id + '/' + action, { version: row.version });
  }
  profile(userId: string) {
    return this.get<Profile>('friends/' + encodeURIComponent(userId) + '/profile');
  }
  leaderboard(metric: Metric, period: string, page: number, search: string) {
    return this.get<Leaderboard>('friends/leaderboard', {
      metric,
      period,
      page,
      search,
      pageSize: 5,
    });
  }
  competitions(list: string, page = 1, search = '') {
    return this.get<Page<Competition>>('competitions', { list, page, search, pageSize: 5 });
  }
  competitionSummary() {
    return this.get<{ active: number; upcoming: number; victories: number }>(
      'competitions/summary',
    );
  }
  competition(id: string, page = 1, pageSize = 20) {
    return this.get<Competition>('competitions/' + encodeURIComponent(id), { page, pageSize });
  }
  saveCompetition(input: CompetitionFields, id?: string, version?: number) {
    return this.change<Competition & { acceptancesReset?: boolean }>(
      'competitions' + (id ? '/' + id : ''),
      { ...input, ...(id ? { version } : {}) },
      id ? 'PATCH' : 'POST',
    );
  }
  competitionAction(
    c: Pick<Competition, 'id' | 'version'>,
    action: string,
    acceptHighStakes = false,
  ) {
    return this.change(
      'competitions/' + c.id + '/' + action,
      ['accept', 'decline', 'cancel'].includes(action)
        ? { version: c.version, ...(action === 'accept' ? { acceptHighStakes } : {}) }
        : {},
    );
  }
  invite(c: Pick<Competition, 'id' | 'version'>, userId: string) {
    return this.change('competitions/' + c.id + '/invitations', { userId, version: c.version });
  }
  notices(page = 1, status = 'all', victorySince = '', category = 'all') {
    return this.get<NoticePage>('notifications', {
      page,
      pageSize: 5,
      status,
      victorySince,
      category,
    });
  }
  claimPresentations(ids: string[], since: string) {
    return this.command<{ items: NoticePresentation[] }>(
      'POST',
      'notifications/presentations/claim',
      { ids, since },
    );
  }
  victoryBoundary() {
    return this.api.get<{ since: string }>('notifications/victories/boundary');
  }
  claimVictories(since: string) {
    return this.command<{
      items: {
        id: string;
        competitionId: string;
        competitionName: string;
        metric: Metric;
        target: number;
        shared: boolean;
        freezesEarned?: number;
        rank?: number;
        winner?: boolean;
        toast?: boolean;
        desktop?: boolean;
      }[];
    }>('POST', 'notifications/victories/claim', { since });
  }
  context(id: string, fresh = false) {
    const cached = this.contexts.get(id);
    if (!fresh && cached && Date.now() - cached.at < 60000) return of(cached.value);
    const pending = this.contextReads.get(id);
    if (pending) return pending;
    const revision = this.contextRevision();
    const result: Observable<NoticeContext> = this.api
      .get<NoticeContext>(
        'notifications/' + id + '/context',
        'notification-context:' + revision + ':' + id,
      )
      .pipe(
        tap((value) => {
          if (revision !== this.contextRevision() || this.destroy.destroyed)
            throw new StaleAuthentication();
          if (this.contexts.size >= 100) this.contexts.delete(this.contexts.keys().next().value!);
          this.contexts.set(id, { value, at: Date.now() });
        }),
        finalize(() => {
          if (this.contextReads.get(id) === result) this.contextReads.delete(id);
        }),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
    this.contextReads.set(id, result);
    return result;
  }
  read(id: string, read: boolean) {
    return this.change('notifications/' + id + '/read-state', { state: read ? 'read' : 'unread' });
  }
}
