import { inject } from '@angular/core';
import { Router } from '@angular/router';
import type { CanActivateFn } from '@angular/router';
import { AuthSession } from './auth-session';
import { safeReturnUrl } from './auth.models';

export const authenticatedGuard: CanActivateFn = async (_route, target) => {
  const auth = inject(AuthSession),
    router = inject(Router);
  await auth.bootstrap();
  return auth.state().kind === 'unauthenticated'
    ? router.createUrlTree(['/login'], { queryParams: { returnUrl: safeReturnUrl(target.url) } })
    : true;
};
export const publicOnlyGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthSession),
    router = inject(Router);
  await auth.bootstrap();
  return auth.state().kind === 'authenticated' || auth.state().kind === 'workspace-denied'
    ? router.parseUrl(safeReturnUrl(route.queryParamMap.get('returnUrl')))
    : true;
};
