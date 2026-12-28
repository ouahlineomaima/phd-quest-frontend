import { inject } from '@angular/core';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import type { HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError, tap, takeUntil } from 'rxjs';
import {
  AuthSession,
  AUTH_CSRF,
  AUTH_LOCAL_ERROR,
  PRIVATE_GENERATION,
  StaleAuthentication,
  authError,
} from './auth-session';
import { ToastService } from '../services/toast.service';
import { SyncRecovery } from '../services/sync-recovery';
import { PresentationContext } from '../services/presentation-context';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);
  const auth = inject(AuthSession),
    toasts = inject(ToastService),
    recovery = inject(SyncRecovery);
  const generation = auth.generation();
  const presentation = inject(PresentationContext);
  const owner = request.context.get(PRIVATE_GENERATION);
  if (owner !== null && (owner !== generation || auth.state().kind !== 'authenticated'))
    return throwError(() => new StaleAuthentication());
  const mutation = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  const csrf = auth.csrf(request.context.get(AUTH_CSRF));
  const headers: Record<string, string> = mutation
    ? { 'X-PhDQ-Auth': '1', 'Content-Type': 'application/json' }
    : {};
  if (mutation && csrf) headers['X-CSRF-Token'] = csrf;
  if (auth.state().kind === 'authenticated' && !request.url.startsWith('/api/auth/'))
    headers['X-PhDQ-Presentation-Tab'] = presentation.tab;
  let response = next(request.clone({ withCredentials: true, setHeaders: headers }));
  if (owner !== null) response = response.pipe(takeUntil(auth.ended$));
  return response.pipe(
    tap((event) => {
      if (generation !== auth.generation()) throw new StaleAuthentication();
      if (
        event instanceof HttpResponse &&
        event.ok &&
        mutation &&
        !/^\/api\/(?:auth|notifications|friends|competitions)(?:\/|$)/.test(request.url) &&
        !/(?:preview|export|snapshot)/.test(request.url)
      )
        presentation.committed.next(request.url.slice(5));
    }),
    catchError((error: unknown) => {
      if (generation === auth.generation())
        recovery.failed(error, recovery.scopes(request.url, mutation));
      if (
        generation === auth.generation() &&
        (!request.context.get(AUTH_LOCAL_ERROR) || owner !== null)
      ) {
        if (error instanceof HttpErrorResponse && error.status === 401) auth.invalidate();
        else if (error instanceof HttpErrorResponse && error.status === 403) {
          const body: unknown = error.error;
          if (
            body &&
            typeof body === 'object' &&
            'code' in body &&
            typeof body.code === 'string' &&
            ['WORKSPACE_ACCESS_DENIED', 'WORKSPACE_PERMISSION_DENIED'].includes(body.code)
          )
            auth.denied();
        }
        if (!request.context.get(AUTH_LOCAL_ERROR)) toasts.show(authError(error), 'error');
      }
      return throwError(() => error);
    }),
  );
};
