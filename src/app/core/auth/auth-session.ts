import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { Subject, firstValueFrom, takeUntil, timeout } from 'rxjs';
import type { Observable } from 'rxjs';
import type { AuthState, AuthUser, InitializationStatus, PersonalWorkspace } from './auth.models';

export const AUTH_CSRF = new HttpContextToken<'none' | 'flow' | 'session'>(() => 'session');
export const AUTH_LOCAL_ERROR = new HttpContextToken<boolean>(() => false);
export class StaleAuthentication extends Error {}

export function authError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse))
    return 'The service could not be reached. Please try again.';
  if (error.status === 429) return 'Too many attempts. Please wait before trying again.';
  const body: unknown = error.error;
  const code = body && typeof body === 'object' && 'code' in body ? body.code : '';
  if (code === 'INVALID_CREDENTIALS') return 'The email or password is incorrect.';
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
  private bootstrapPending: Promise<void> | null = null;
  private flowCsrf: string | null = null;
  private sessionCsrf: string | null = null;

  csrf(mode: 'none' | 'flow' | 'session') {
    return mode === 'flow' ? this.flowCsrf : mode === 'session' ? this.sessionCsrf : null;
  }
  private begin() {
    this.ended.next();
    this.currentGeneration.update((n) => n + 1);
    this.flowCsrf = this.sessionCsrf = null;
    this.bootstrapPending = null;
    this.value.set({ kind: 'bootstrapping' });
    return this.generation();
  }
  private check(generation: number) {
    if (generation !== this.generation()) throw new StaleAuthentication();
  }
  private async request<T>(request: Observable<T>, generation: number): Promise<T> {
    this.check(generation);
    try {
      const result = await firstValueFrom(request.pipe(timeout(20000), takeUntil(this.ended)));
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
    const result = await this.request(
      this.http.get<{ csrfToken: string }>('/api/auth/csrf', { context: this.context('none') }),
      generation,
    );
    this.sessionCsrf = result.csrfToken;
  }
  bootstrap(force = false): Promise<void> {
    if (!force && this.bootstrapPending) return this.bootstrapPending;
    if (!force && this.state().kind !== 'unknown') return Promise.resolve();
    const generation = this.begin();
    const pending = this.resolve(generation);
    this.bootstrapPending = pending;
    return pending.finally(() => {
      if (this.bootstrapPending === pending) this.bootstrapPending = null;
    });
  }
  private async resolve(generation: number) {
    try {
      const { user } = await this.request(
        this.http.get<{ user: AuthUser }>('/api/auth/me', { context: this.context('none') }),
        generation,
      );
      let workspace: PersonalWorkspace, initialization: InitializationStatus;
      try {
        workspace = await this.request(
          this.http.get<PersonalWorkspace>('/api/workspaces/current', {
            context: this.context('none'),
          }),
          generation,
        );
        initialization = await this.request(
          this.http.get<InitializationStatus>('/api/research/initialization', {
            context: this.context('none'),
          }),
          generation,
        );
      } catch (error) {
        if (!(error instanceof HttpErrorResponse) || error.status !== 403) throw error;
        await this.sessionToken(generation);
        this.value.set({ kind: 'workspace-denied', user });
        return;
      }
      if (!this.sessionCsrf) await this.sessionToken(generation);
      this.value.set({ kind: 'authenticated', user, workspace, initialization });
    } catch (error) {
      if (error instanceof StaleAuthentication) return;
      this.check(generation);
      this.value.set(
        error instanceof HttpErrorResponse && error.status === 401
          ? { kind: 'unauthenticated' }
          : { kind: 'error', message: authError(error) },
      );
    }
  }
  async login(email: string, password: string) {
    const generation = this.begin();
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
    }
  }
  async logout() {
    // Cancel pending bootstrap without discarding the token needed to revoke this session.
    const token = this.sessionCsrf;
    const generation = this.begin();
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
    }
  }
  invalidate() {
    this.begin();
    this.value.set({ kind: 'unauthenticated' });
  }
  denied() {
    const current = this.state();
    if (current.kind === 'authenticated')
      this.value.set({ kind: 'workspace-denied', user: current.user });
  }
}
