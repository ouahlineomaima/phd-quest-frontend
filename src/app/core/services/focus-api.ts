import type { FocusMode, FocusCompletion, TaskStatus } from '../../shared/models/domain.enums';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';
import { HttpContext } from '@angular/common/http';
import { AUTH_LOCAL_ERROR } from '../auth/auth-session';
export interface FocusBreak {
  breakId: string;
  policy: 'target';
  targetSeconds: number;
  state: 'running' | 'paused' | 'stopped';
  startedAt: string;
  endedAt: string | null;
  confirmedMilliseconds: number;
  intervalStartedAt: string | null;
  lastChangedAt: string;
  notifiedAt?: string;
  elapsedMilliseconds: number;
  needsFinalization: boolean;
}
export interface FocusSession {
  sessionId: string;
  mode: FocusMode;
  targetSeconds: number | null;
  startedAt: string;
  endedAt: string | null;
  focusedSeconds: number;
  taskRef: string | null;
  taskTitle: string | null;
  completionType: FocusCompletion | null;
  appliedAt: string | null;
  discardedAt?: string | null;
  appliedMinutes: number;
  editVersion?: string;
  state?: 'running' | 'paused' | 'stopped';
  timerPolicy?: 'manual';
  kind?: 'focus' | 'break';
  effectiveSeconds?: number;
  applicationMode?: 'task-actual';
  actualMinutesBefore?: number;
  actualMinutesAfter?: number;
  break?: FocusBreak;
  breakPolicy?: 'target';
  breakNotifiedAt?: string;
  standaloneBreak?: FocusBreak;
}
export interface ActiveFocusSession extends FocusSession {
  state: 'running' | 'paused' | 'stopped';
  kind: 'focus' | 'break';
  editVersion: string;
  confirmedMilliseconds: number;
  elapsedMilliseconds: number;
  serverNow: string;
  leaseUntil: string | null;
  activityUntil: string | null;
  ownerId: string | null;
  ownerToken: string | null;
  heartbeatSequence: number;
  recovered: boolean;
}
export interface FocusHistory {
  items: FocusSession[];
  total: number;
  page: number;
  limit: number;
}
export interface FocusSummary {
  timezone: string;
  today: string;
  weekId: string;
  todayMinutes: number;
  weekMinutes: number;
  overallMinutes: number;
  sessionCount: number;
  completedCountdowns: number;
}
export interface ApplicationPreview {
  session: FocusSession;
  task: {
    title: string;
    status: TaskStatus;
    manualActualMinutes: number;
    appliedFocusMinutes: number;
  } | null;
  proposedMinutes: number;
}
@Injectable({ providedIn: 'root' })
export class FocusApi {
  private readonly http = inject(HttpClient);
  current() {
    return this.http
      .get<ActiveFocusSession | null>('/api/focus-sessions/current')
      .pipe(timeout(10000));
  }
  startBreak(session: ActiveFocusSession, breakId: string, minutes: number) {
    return this.http
      .post<ActiveFocusSession>(
        '/api/focus-sessions/' + session.sessionId + '/breaks',
        { breakId, targetSeconds: minutes * 60 },
        { headers: { 'If-Match': JSON.stringify(session.editVersion) } },
      )
      .pipe(timeout(15000));
  }
  breakCommand(
    session: ActiveFocusSession,
    breakId: string,
    action: 'pause' | 'resume' | 'end' | 'reconcile',
  ) {
    return this.http
      .post<ActiveFocusSession>(
        '/api/focus-sessions/' + session.sessionId + '/breaks/' + breakId + '/' + action,
        {},
        {
          headers: { 'If-Match': JSON.stringify(session.editVersion) },
          context: new HttpContext().set(AUTH_LOCAL_ERROR, action === 'reconcile'),
        },
      )
      .pipe(timeout(15000));
  }
  claimBreakNotice(session: ActiveFocusSession, breakId: string) {
    return this.http
      .post<{ session: ActiveFocusSession; announce: boolean }>(
        '/api/focus-sessions/' + session.sessionId + '/breaks/' + breakId + '/notice',
        {},
        {
          headers: { 'If-Match': JSON.stringify(session.editVersion) },
          context: new HttpContext().set(AUTH_LOCAL_ERROR, true),
        },
      )
      .pipe(timeout(10000));
  }
  start(input: object) {
    return this.http
      .post<ActiveFocusSession>('/api/focus-sessions/start', input)
      .pipe(timeout(15000));
  }
  command(
    session: ActiveFocusSession,
    action: 'pause' | 'resume' | 'stop' | 'claim' | 'reconcile' | 'discard',
    ownerId?: string,
    quiet = false,
  ) {
    return this.http
      .post<ActiveFocusSession>(
        '/api/focus-sessions/' + encodeURIComponent(session.sessionId) + '/' + action,
        ownerId ? { ownerId } : {},
        {
          headers: { 'If-Match': '"' + session.editVersion + '"' },
          context: new HttpContext().set(AUTH_LOCAL_ERROR, quiet),
        },
      )
      .pipe(timeout(15000));
  }
  heartbeat(session: ActiveFocusSession, ownerId: string, activity: boolean) {
    return this.http
      .post<ActiveFocusSession>(
        '/api/focus-sessions/' + encodeURIComponent(session.sessionId) + '/heartbeat',
        {
          ownerId,
          ownerToken: session.ownerToken,
          sequence: session.heartbeatSequence + 1,
          activity,
        },
      )
      .pipe(timeout(10000));
  }
  correct(session: FocusSession, effectiveMinutes: number) {
    return this.http
      .post<FocusSession>(
        '/api/focus-sessions/' + encodeURIComponent(session.sessionId) + '/correction',
        { effectiveMinutes },
        { headers: { 'If-Match': '"' + session.editVersion + '"' } },
      )
      .pipe(timeout(15000));
  }
  save(input: object) {
    return this.http.post<FocusSession>('/api/focus-sessions', input).pipe(timeout(30000));
  }
  history(
    page = 1,
    limit = 10,
    filters: { search?: string; status?: string; source?: string } = {},
  ) {
    return this.http
      .get<FocusHistory>('/api/focus-sessions', { params: { page, limit, ...filters } })
      .pipe(timeout(15000));
  }
  summary() {
    return this.http.get<FocusSummary>('/api/focus-sessions/summary').pipe(timeout(15000));
  }
  preview(id: string) {
    return this.http
      .get<ApplicationPreview>(
        '/api/focus-sessions/' + encodeURIComponent(id) + '/application-preview',
      )
      .pipe(timeout(15000));
  }
  apply(id: string, effectiveMinutes?: number, version?: string, expectedActualMinutes?: number) {
    return this.http
      .post<FocusSession>(
        '/api/focus-sessions/' + encodeURIComponent(id) + '/apply-time',
        {
          confirm: true,
          ...(effectiveMinutes === undefined ? {} : { effectiveMinutes, expectedActualMinutes }),
        },
        { headers: version ? { 'If-Match': '"' + version + '"' } : {} },
      )
      .pipe(timeout(30000));
  }
  taskTimes(weekId: string) {
    return this.http
      .get<Record<string, number>>('/api/focus-sessions/task-times', { params: { weekId } })
      .pipe(timeout(15000));
  }
}
