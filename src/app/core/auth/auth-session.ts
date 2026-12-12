import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { Subject, firstValueFrom, takeUntil, timeout } from 'rxjs';
import { API_WAIT_MS } from '../services/api-timeout';
import type { Observable } from 'rxjs';
import type { AuthState, AuthUser, InitializationStatus, PersonalWorkspace } from './auth.models';
import { SyncDeferred, SyncRecovery } from '../services/sync-recovery';

export const AUTH_CSRF = new HttpContextToken<'none' | 'flow' | 'session'>(() => 'session');
export const AUTH_LOCAL_ERROR = new HttpContextToken<boolean>(() => false);
export const PRIVATE_GENERATION = new HttpContextToken<number | null>(() => null);
export class StaleAuthentication extends Error {}
export class AuthFlowError extends Error {
  constructor(readonly code: string) {
    super('Authentication flow could not be completed.');
  }
}

export function authError(error: unknown): string {
  if (error instanceof AuthFlowError)
    return authError(new HttpErrorResponse({ status: 400, error: { code: error.code } }));
  if (!(error instanceof HttpErrorResponse))
    return 'The service could not be reached. Check the current state before retrying an action.';
  if (error.status === 0)
    return 'The connection was interrupted. Check the current state before retrying an action.';
  const body: unknown = error.error;
  const code = body && typeof body === 'object' && 'code' in body ? body.code : '';
  if (code === 'CHALLENGE_REQUIRED')
    return 'Complete a fresh security check, then explicitly try this action again.';
  if (code === 'CHALLENGE_UNAVAILABLE' || code === 'CHALLENGE_BUSY')
    return 'Security verification is temporarily unavailable. Wait briefly, then retry the security check.';
  if (code === 'REGISTRATION_CAPACITY')
    return 'New account capacity has been reached for today. Try again after midnight UTC. Existing accounts can still sign in.';
  if (code === 'REGISTRATION_BUSY')
    return 'Account creation is temporarily busy. Wait a minute, then explicitly try again.';
  if (code === 'EMAIL_TEMPORARILY_UNAVAILABLE')
    return 'Email delivery is temporarily limited. Please wait and request a fresh verification or recovery link later. Existing verified accounts can still sign in.';
  if (error.status === 429)
    return 'Requests are temporarily limited. Background synchronization will wait before checking access again. Your session has not been signed out.';
  if (code === 'INVALID_CREDENTIALS') return 'The email or password is incorrect.';
  if (code === 'OIDC_CANCELLED') return 'Google sign-in was closed or expired. You can try again.';
  if (code === 'POPUP_BLOCKED') return 'Allow the sign-in popup, then try again.';
  if (code === 'VERIFICATION_REQUIRED')
    return 'Verify your email before signing in. You can request a new link below.';
  if (code === 'INVALID_AUTH_TOKEN')
    return 'This link is invalid, expired or already used. Request a new link.';
  if (code === 'VERIFICATION_PROOF_REQUIRED')
    return 'Open this link in the browser that requested it, or enter your current account password to confirm.';
  if (code === 'CSRF_REQUIRED' || code === 'UNTRUSTED_AUTH_REQUEST')
    return 'Refresh your connection before trying this action again. It has not been retried automatically.';
  if (code === 'IDENTITY_CONFLICT')
    return 'This Google identity cannot be used here. Sign in using your existing method; accounts are never merged automatically.';
  if (code === 'REAUTHENTICATION_REQUIRED')
    return 'Confirm your credentials again, then explicitly retry this action.';
  if (error.status === 403)
    return 'This request was denied. Refresh your sign-in flow and try again.';
  if (error.status === 400)
    return 'Please check your details. If using a link, it may be invalid, expired or already used.';
  if (error.status === 503)
    return 'This sign-in service is temporarily unavailable. Please try again later.';
  return 'The request could not be completed. Please try again.';
}

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly http = inject(HttpClient);
  private readonly value = signal<AuthState>({ kind: 'unknown' });
  readonly state = this.value.asReadonly();
  private readonly currentGeneration = signal(0);
  readonly generation = this.currentGeneration.asReadonly();
  private readonly ended = new Subject<void>();
  readonly ended$ = this.ended.asObservable();
  readonly presentation = new Subject<{ generation: number; ready: boolean }>();
  readonly announcements = new Subject<'changing' | 'changed' | 'research' | 'research-reset'>();
  readonly researchChanged = new Subject<void>();
  private bootstrapPending: Promise<void> | null = null;
  private flowCsrf: string | null = null;
  private sessionCsrf: string | null = null;
  readonly recovery = inject(SyncRecovery);
  private lastProbeAt = 0;
  private bootstrapRecovery = false;
  private probeRecovery = false;
  constructor() {
    const sub = this.recovery.ready$.subscribe(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
      if (this.bootstrapRecovery) void this.bootstrap(true);
      else if (this.probeRecovery && this.state().kind === 'authenticated')
        void this.checkSession();
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  csrf(mode: 'none' | 'flow' | 'session') {
    return mode === 'flow' ? this.flowCsrf : mode === 'session' ? this.sessionCsrf : null;
  }
  private begin() {
    this.recovery.reset();
    this.bootstrapRecovery = false;
    this.probeRecovery = false;
    this.lastProbeAt = 0;
    this.currentGeneration.update((n) => n + 1);
    this.value.set({ kind: 'bootstrapping' });
    this.presentation.next({ generation: this.generation(), ready: false });
    this.ended.next();
    this.flowCsrf = this.sessionCsrf = null;
    this.bootstrapPending = null;
    return this.generation();
  }
  private check(generation: number) {
    if (generation !== this.generation()) throw new StaleAuthentication();
  }
  private async request<T>(request: Observable<T>, generation: number): Promise<T> {
    this.check(generation);
    try {
      const result = await firstValueFrom(
        request.pipe(timeout(API_WAIT_MS), takeUntil(this.ended)),
      );
      this.check(generation);
      return result;
    } catch (error) {
      this.check(generation);
      throw error;
    }
  }
  private context(mode: 'none' | 'flow' | 'session') {
    return new HttpContext().set(AUTH_CSRF, mode).set(AUTH_LOCAL_ERROR, true);
  }
  private async flow(generation: number) {
    const result = await this.request(
      this.http.post<{ csrfToken: string }>(
        '/api/auth/flow',
        {},
        { context: this.context('none') },
      ),
      generation,
    );
    this.flowCsrf = result.csrfToken;
  }
  private async sessionToken(generation: number) {
    const result = await this.readToken(generation);
    this.sessionCsrf = result.body.csrfToken;
  }
  private readToken(generation: number) {
    return this.recovery.run('csrf:' + generation, ['identity'], () =>
      this.contextRead<{ csrfToken: string }>('/api/auth/csrf', generation),
    );
  }
  bootstrap(force = false): Promise<void> {
    if (this.bootstrapPending) return this.bootstrapPending;
    if (!force && this.state().kind !== 'unknown') return Promise.resolve();
    if (this.recovery.delay(['identity'])) {
      this.bootstrapRecovery = true;
      if (this.state().kind !== 'authenticated')
        this.value.set({
          kind: 'error',
          message:
            'Access checks are waiting for the temporary service cooldown. They will resume automatically.',
        });
      return Promise.resolve();
    }
    const generation = this.begin();
    const pending = this.resolve(generation);
    this.bootstrapPending = pending;
    return pending.finally(() => {
      if (this.bootstrapPending === pending) this.bootstrapPending = null;
    });
  }
  private async contextRead<T>(
    path: string,
    generation: number,
    user?: string,
    session?: string,
    workspace?: string,
  ) {
    const response = await this.request(
      this.http.get<T>(path, { context: this.context('none'), observe: 'response' }),
      generation,
    );
    const ownUser = response.headers.get('X-PhDQ-User'),
      ownSession = response.headers.get('X-PhDQ-Session'),
      ownWorkspace = response.headers.get('X-PhDQ-Workspace');
    if (
      response.body === null ||
      !ownUser ||
      !ownSession ||
      (user && ownUser !== user) ||
      (session && ownSession !== session) ||
      (workspace && ownWorkspace !== workspace)
    )
      throw new Error('Account context changed during confirmation');
    return { body: response.body, user: ownUser, session: ownSession, workspace: ownWorkspace };
  }
  private async resolve(generation: number) {
    try {
      const me = await this.contextRead<{ user: AuthUser; methods?: ('password' | 'google')[] }>(
        '/api/auth/me',
        generation,
      );
      if (me.body.user.id !== me.user) throw new Error('Identity confirmation changed');
      const { user, methods = [] } = me.body;
      let workspace: PersonalWorkspace, initialization: InitializationStatus;
      try {
        const current = await this.contextRead<PersonalWorkspace>(
          '/api/workspaces/current',
          generation,
          me.user,
          me.session,
        );
        if (current.workspace !== current.body.id)
          throw new Error('Workspace confirmation changed');
        workspace = current.body;
        initialization = (
          await this.contextRead<InitializationStatus>(
            '/api/research/initialization',
            generation,
            me.user,
            me.session,
            workspace.id,
          )
        ).body;
      } catch (error) {
        if (!(error instanceof HttpErrorResponse) || error.status !== 403) throw error;
        const token = await this.readToken(generation);
        if (token.user !== me.user || token.session !== me.session)
          throw new Error('Account context changed during confirmation', { cause: error });
        this.sessionCsrf = token.body.csrfToken;
        this.value.set({ kind: 'workspace-denied', user });
        return;
      }
      const token = await this.readToken(generation);
      if (token.user !== me.user || token.session !== me.session)
        throw new Error('Account context changed during confirmation');
      this.sessionCsrf = token.body.csrfToken;
      this.lastProbeAt = Date.now();
      this.probeRecovery = false;
      this.recovery.setContext(user.id);
      this.bootstrapRecovery = false;
      this.value.set({
        kind: 'authenticated',
        user,
        workspace,
        initialization,
        methods,
        sessionId: me.session,
      });
      this.presentation.next({ generation, ready: true });
    } catch (error) {
      if (error instanceof StaleAuthentication) return;
      this.check(generation);
      this.bootstrapRecovery =
        error instanceof SyncDeferred ||
        (error instanceof HttpErrorResponse &&
          (error.status === 0 || error.status === 429 || error.status >= 500)) ||
        (error instanceof Error && error.name === 'TimeoutError');
      this.recovery.failed(error, ['identity']);
      this.value.set(
        error instanceof HttpErrorResponse && error.status === 401
          ? { kind: 'unauthenticated' }
          : { kind: 'error', message: authError(error) },
      );
    }
  }
  async login(email: string, password: string) {
    const generation = this.begin();
    this.announcements.next('changing');
    try {
      await this.flow(generation);
      const result = await this.request(
        this.http.post<{ user: AuthUser; csrfToken: string }>(
          '/api/auth/login',
          { email, password },
          { context: this.context('flow') },
        ),
        generation,
      );
      this.flowCsrf = null;
      this.sessionCsrf = result.csrfToken;
      await this.resolve(generation);
      this.check(generation);
    } catch (error) {
      this.failed(error, generation);
      throw error;
    } finally {
      if (generation === this.generation()) this.announcements.next('changed');
    }
  }
  private failed(error: unknown, generation: number) {
    this.check(generation);
    this.value.set(
      error instanceof HttpErrorResponse && error.status > 0 && error.status < 500
        ? { kind: 'unauthenticated' }
        : { kind: 'error', message: authError(error) },
    );
  }
  async action(
    endpoint:
      | 'register'
      | 'email/verify'
      | 'email/resend'
      | 'password/forgot'
      | 'password/reset'
      | 'google/start',
    body: object,
  ) {
    const generation = this.begin();
    if (endpoint === 'password/reset') this.announcements.next('changing');
    try {
      await this.flow(generation);
      const result = await this.request(
        this.http.post<unknown>('/api/auth/' + endpoint, body, { context: this.context('flow') }),
        generation,
      );
      this.value.set({ kind: 'unauthenticated' });
      return result;
    } catch (error) {
      this.failed(error, generation);
      throw error;
    } finally {
      if (endpoint === 'password/reset' && generation === this.generation())
        this.announcements.next('changed');
    }
  }
  async logout() {
    // Cancel pending bootstrap without discarding the token needed to revoke this session.
    const token = this.sessionCsrf;
    const generation = this.begin();
    this.announcements.next('changing');
    this.sessionCsrf = token;
    try {
      if (!token) {
        try {
          await this.sessionToken(generation);
        } catch (error) {
          if (!(error instanceof HttpErrorResponse) || error.status !== 401) throw error;
          await this.flow(generation);
        }
      }
      await this.request(
        this.http.post(
          '/api/auth/logout',
          {},
          { context: this.context(this.sessionCsrf ? 'session' : 'flow') },
        ),
        generation,
      );
      this.flowCsrf = this.sessionCsrf = null;
      this.value.set({ kind: 'unauthenticated' });
    } catch (error) {
      this.check(generation);
      if (error instanceof HttpErrorResponse && [401, 403].includes(error.status))
        this.sessionCsrf = null;
      this.value.set({
        kind: 'error',
        message: 'Sign-out could not be confirmed. Retry to revoke this browser session.',
      });
      throw error;
    } finally {
      if (generation === this.generation()) this.announcements.next('changed');
    }
  }
  invalidate() {
    this.begin();
    this.value.set({ kind: 'unauthenticated' });
    this.announcements.next('changed');
  }
  denied() {
    const current = this.state();
    if (current.kind === 'authenticated') {
      this.begin();
      this.value.set({ kind: 'workspace-denied', user: current.user });
    }
  }
  suspend() {
    this.begin();
  }
  async checkSession() {
    if (this.bootstrapRecovery) {
      await this.bootstrap(true);
      return;
    }
    if (this.state().kind !== 'authenticated') return;
    // Coalescing protects simultaneous events; freshness also bounds successive returns.
    // Only confirmed identity reads advance this clock. Context changes reset it.
    if (!this.probeRecovery && Date.now() - this.lastProbeAt < 60000) return;
    if (this.recovery.delay(['identity'])) {
      this.probeRecovery = true;
      return;
    }
    const generation = this.generation();
    try {
      const before = this.state();
      const token = await this.readToken(generation);
      this.check(generation);
      this.lastProbeAt = Date.now();
      this.probeRecovery = false;
      if (
        before.kind === 'authenticated' &&
        (token.user !== before.user.id ||
          token.session !== before.sessionId ||
          token.body.csrfToken !== this.sessionCsrf)
      )
        await this.bootstrap(true);
    } catch (error) {
      if (error instanceof SyncDeferred) return;
      if (generation === this.generation())
        this.probeRecovery =
          (error instanceof HttpErrorResponse &&
            (error.status === 0 || error.status === 429 || error.status >= 500)) ||
          (error instanceof Error && error.name === 'TimeoutError');
      if (
        !(error instanceof StaleAuthentication) &&
        generation === this.generation() &&
        error instanceof HttpErrorResponse &&
        error.status === 401
      )
        this.invalidate();
    }
  }
  async accountRead<T>(path: 'sessions' | 'me', generation = this.generation()) {
    const state = this.state();
    if (state.kind !== 'authenticated') throw new StaleAuthentication();
    const response = await this.request(
      this.http.get<T>('/api/auth/' + path, { observe: 'response' }),
      generation,
    );
    if (
      response.headers.get('X-PhDQ-User') !== state.user.id ||
      response.headers.get('X-PhDQ-Session') !== state.sessionId
    ) {
      void this.bootstrap(true);
      throw new StaleAuthentication();
    }
    if (response.body === null) throw new Error('Empty account response');
    return response.body;
  }
  async refreshAccount(generation = this.generation()) {
    this.check(generation);
    await this.resolve(generation);
    this.check(generation);
  }
  async accountAction<T>(
    path: string,
    body: object = {},
    generation = this.generation(),
    localError = false,
  ) {
    return this.request(
      this.http.post<T>('/api/auth/' + path, body, {
        context: new HttpContext().set(AUTH_LOCAL_ERROR, localError),
      }),
      generation,
    );
  }
  async externalSettled() {
    this.suspend();
    await this.bootstrap(true);
    this.announcements.next('changed');
  }
  async researchReset() {
    this.suspend();
    await this.bootstrap(true);
    this.announcements.next('research-reset');
  }
  notifyResearchChange() {
    this.researchChanged.next();
    this.announcements.next('research');
  }
}
