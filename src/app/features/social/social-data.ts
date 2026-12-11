import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { ResearchApi } from '../../core/services/research-api';
import { AuthSession } from '../../core/auth/auth-session';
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
} from './social.models';
@Injectable()
export class SocialData {
  private readonly api = inject(ResearchApi);
  readonly revision = signal(0);
  readonly noticeRevision = signal(0);
  readonly code = signal('');
  epoch = 0;
  readonly auth = inject(AuthSession);
  constructor() {
    const sub = this.auth.researchChanged.subscribe(() => this.refresh());
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      this.code.set('');
    });
  }
  refresh() {
    this.epoch++;
    this.revision.update((n) => n + 1);
  }
  get<T>(path: string, query: Record<string, string | number> = {}) {
    const params = new URLSearchParams(
      Object.entries(query)
        .filter(([, v]) => v !== '')
        .map(([k, v]) => [k, String(v)]),
    );
    return this.api.get<T>(path + (params.size ? '?' + params.toString() : ''));
  }
  change<T>(path: string, body: unknown = {}, method: 'POST' | 'PATCH' = 'POST') {
    return this.api.change<T>(method, path, body).pipe(
      tap(() => {
        this.epoch++;
        return /^notifications\/(?:read-all|[^/]+\/read-state)$/.test(path)
          ? this.noticeRevision.update((n) => n + 1)
          : this.refresh();
      }),
    );
  }
  initialize() {
    return this.api
      .change<{ friendCode: string }>('POST', 'friends/initialize', {})
      .pipe(tap((r) => this.code.set(r.friendCode)));
  }
  friends(list = 'friends', page = 1, search = '', pageSize = 5) {
    return this.get<Page<Friend>>('friends', { list, page, search, pageSize });
  }
  friendSummary() {
    return this.get<{ friends: number; incoming: number; outgoing: number }>('friends/summary');
  }
  discover(by: string, value: string) {
    return this.api.change<{ eligible: true }>('POST', 'friends/discover', { by, value });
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
  competition(id: string) {
    return this.get<Competition>('competitions/' + encodeURIComponent(id));
  }
  saveCompetition(input: CompetitionFields, id?: string, version?: number) {
    return this.change<Competition & { acceptancesReset?: boolean }>(
      'competitions' + (id ? '/' + id : ''),
      { ...input, ...(id ? { version } : {}) },
      id ? 'PATCH' : 'POST',
    );
  }
  competitionAction(c: Pick<Competition, 'id' | 'version'>, action: string) {
    return this.change(
      'competitions/' + c.id + '/' + action,
      ['accept', 'decline', 'cancel'].includes(action) ? { version: c.version } : {},
    );
  }
  invite(c: Pick<Competition, 'id' | 'version'>, userId: string) {
    return this.change('competitions/' + c.id + '/invitations', { userId, version: c.version });
  }
  notices(page = 1, status = 'all') {
    return this.get<NoticePage>('notifications', { page, pageSize: 5, status });
  }
  victoryBoundary() {
    return this.api.get<{ since: string }>('notifications/victories/boundary');
  }
  claimVictories(since: string) {
    return this.api.change<{
      items: {
        id: string;
        competitionId: string;
        competitionName: string;
        metric: Metric;
        target: number;
        shared: boolean;
      }[];
    }>('POST', 'notifications/victories/claim', { since });
  }
  context(id: string) {
    return this.get<NoticeContext>('notifications/' + id + '/context');
  }
  read(id: string, read: boolean) {
    return this.change('notifications/' + id + '/read-state', { state: read ? 'read' : 'unread' });
  }
}
