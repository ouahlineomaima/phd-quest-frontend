import { inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn, CanDeactivateFn } from '@angular/router';
import { AuthSession } from './auth-session';
import { safeReturnUrl } from './auth.models';

// The authentication gate destroys private views before logout navigation completes.
export const challengeLeaveGuard: CanDeactivateFn<{ canLeave(): boolean } | null> = (component) =>
  inject(AuthSession).state().kind !== 'authenticated' || !component || component.canLeave();

export const authenticatedGuard: CanActivateFn = async (_route, target) => {
  const auth = inject(AuthSession),
    router = inject(Router);
  await auth.bootstrap();
  const state = auth.state();
  if (state.kind === 'authenticated') return true;
  return router.createUrlTree([state.kind === 'unauthenticated' ? '/login' : '/auth/access'], {
    queryParams: { returnUrl: safeReturnUrl(target.url) },
  });
};
export const publicOnlyGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthSession),
    router = inject(Router);
  await auth.bootstrap();
  if (route.data?.['reauthenticate']) return true;
  return auth.state().kind === 'authenticated' || auth.state().kind === 'workspace-denied'
    ? router.parseUrl(safeReturnUrl(route.queryParamMap.get('returnUrl')))
    : true;
};
export const journeyGuard: CanActivateFn = (_route, target) => {
  const auth = inject(AuthSession),
    router = inject(Router),
    state = auth.state();
  return state.kind === 'authenticated' &&
    state.initialization.state === 'not_requested' &&
    !/^\/app\/(setup|account|settings|help)(?:[/?]|$)/.test(target.url)
    ? router.createUrlTree(['/app/setup'])
    : true;
};
export const initializationGuard: CanActivateFn = async () => {
  const auth = inject(AuthSession),
    router = inject(Router);
  await auth.refreshAccount();
  const state = auth.state();
  if (state.kind !== 'authenticated') return router.parseUrl('/auth/access');
  return state.initialization.canInitialize || router.parseUrl('/app/dashboard');
};
