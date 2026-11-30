import type { Routes } from '@angular/router';
import { authenticatedGuard, publicOnlyGuard } from './core/auth/auth.guards';

const page = () => import('./features/auth/auth-page').then((m) => m.AuthPage);
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/auth/auth-shell').then((m) => m.AuthShell),
    children: [
      { path: '', pathMatch: 'full', loadComponent: page, data: { screen: 'welcome' } },
      {
        path: 'login',
        canActivate: [publicOnlyGuard],
        loadComponent: page,
        data: { screen: 'login' },
      },
      {
        path: 'register',
        canActivate: [publicOnlyGuard],
        loadComponent: page,
        data: { screen: 'register' },
      },
      { path: 'verify-email', loadComponent: page, data: { screen: 'verify' } },
      { path: 'auth/verify-email', loadComponent: page, data: { screen: 'verify' } },
      { path: 'forgot-password', loadComponent: page, data: { screen: 'forgot' } },
      { path: 'reset-password', loadComponent: page, data: { screen: 'reset' } },
      { path: 'auth/reset-password', loadComponent: page, data: { screen: 'reset' } },
      { path: 'auth/complete', loadComponent: page, data: { screen: 'complete' } },
      {
        path: 'app',
        canActivate: [authenticatedGuard],
        children: [
          {
            path: '**',
            loadComponent: () =>
              import('./features/auth/auth-transition').then((m) => m.AuthTransition),
          },
        ],
      },
      { path: '**', redirectTo: 'app' },
    ],
  },
];
