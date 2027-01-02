import { inject } from '@angular/core';
import type { Routes } from '@angular/router';
import {
  authenticatedGuard,
  challengeLeaveGuard,
  initializationGuard,
  journeyGuard,
  publicOnlyGuard,
} from './core/auth/auth.guards';
import { AuthSession } from './core/auth/auth-session';
import type { Skills } from './features/skills/skills';
import type { Roadmap } from './features/roadmap/roadmap';
import type { SupervisorMeetings } from './features/supervisor-meetings/supervisor-meetings';
import type { Focus } from './features/focus/focus';
import type { Account } from './features/account/account';
import type { Resources } from './features/resources/resources';
import type { Friends } from './features/social/friends';
import type { Competitions } from './features/social/competitions';
const leaveSupervision = (component: SupervisorMeetings) => {
  const auth = inject(AuthSession);
  return (
    auth.state().kind !== 'authenticated' ||
    component.accountGeneration !== auth.generation() ||
    component.canLeave()
  );
};
const page = () => import('./features/auth/auth-page').then((m) => m.AuthPage);
export const routes: Routes = [
  {
    path: 'privacy',
    title: 'Privacy policy — PhD Quest',
    data: { legal: 'privacy' },
    loadComponent: () => import('./features/legal/legal').then((m) => m.Legal),
  },
  {
    path: 'terms',
    title: 'Terms of use — PhD Quest',
    data: { legal: 'terms' },
    loadComponent: () => import('./features/legal/legal').then((m) => m.Legal),
  },
  {
    path: '',
    pathMatch: 'full',
    title: 'PhD Quest — Make your research journey extraordinary',
    loadComponent: () => import('./features/landing/landing').then((m) => m.Landing),
  },
  {
    path: '',
    loadComponent: () => import('./features/auth/auth-shell').then((m) => m.AuthShell),
    children: [
      {
        path: 'login',
        title: 'Sign in — PhD Quest',
        canActivate: [publicOnlyGuard],
        loadComponent: page,
        data: { screen: 'login' },
      },
      {
        path: 'register',
        title: 'Start your journey — PhD Quest',
        canActivate: [publicOnlyGuard],
        loadComponent: page,
        data: { screen: 'register' },
      },
      {
        path: 'auth/reauthenticate',
        canActivate: [publicOnlyGuard],
        loadComponent: page,
        data: { screen: 'login', reauthenticate: true },
      },
      { path: 'verify-email', loadComponent: page, data: { screen: 'verify' } },
      { path: 'auth/verify-email', loadComponent: page, data: { screen: 'verify' } },
      { path: 'forgot-password', loadComponent: page, data: { screen: 'forgot' } },
      { path: 'reset-password', loadComponent: page, data: { screen: 'reset' } },
      { path: 'auth/reset-password', loadComponent: page, data: { screen: 'reset' } },
      { path: 'auth/complete', loadComponent: page, data: { screen: 'complete' } },
      {
        path: 'auth/access',
        loadComponent: () =>
          import('./features/auth/auth-transition').then((m) => m.AuthTransition),
      },
    ],
  },
  {
    path: 'app',
    canActivate: [authenticatedGuard],
    canActivateChild: [authenticatedGuard, journeyGuard],
    loadComponent: () => import('./features/auth/research-gate').then((m) => m.ResearchGate),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'weekly-plan/:id/review',
        canDeactivate: [challengeLeaveGuard],
        loadComponent: () =>
          import('./features/weekly-plan/weekly-review').then((m) => m.WeeklyReview),
      },
      {
        path: 'weekly-plan',
        loadComponent: () => import('./features/weekly-plan/weekly-plan').then((m) => m.WeeklyPlan),
      },
      {
        path: 'focus',
        canDeactivate: [
          (component: Focus) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              component.accountGeneration !== auth.generation() ||
              component.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/focus/focus').then((m) => m.Focus),
      },
      {
        path: 'supervisor-meetings',
        canDeactivate: [leaveSupervision],
        loadComponent: () =>
          import('./features/supervisor-meetings/supervisor-meetings').then(
            (m) => m.SupervisorMeetings,
          ),
      },
      {
        path: 'supervisor-meetings/:id',
        canDeactivate: [leaveSupervision],
        loadComponent: () =>
          import('./features/supervisor-meetings/supervisor-meetings').then(
            (m) => m.SupervisorMeetings,
          ),
      },
      {
        path: 'roadmap/manage',
        data: { management: true },
        canDeactivate: [
          (component: Roadmap) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              component.accountGeneration !== auth.generation() ||
              component.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/roadmap/roadmap').then((m) => m.Roadmap),
      },
      {
        path: 'roadmap',
        canDeactivate: [
          (component: Roadmap) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              component.accountGeneration !== auth.generation() ||
              component.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/roadmap/roadmap').then((m) => m.Roadmap),
      },
      { path: 'goals', loadComponent: () => import('./features/goals/goals').then((m) => m.Goals) },
      {
        path: 'challenges',
        canDeactivate: [challengeLeaveGuard],
        loadComponent: () => import('./features/challenges/challenges').then((m) => m.Challenges),
      },
      {
        path: 'friends',
        canDeactivate: [
          (c: Friends) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              auth.generation() !== c.accountGeneration ||
              c.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/social/friends').then((m) => m.Friends),
      },
      {
        path: 'competitions',
        canDeactivate: [
          (c: Competitions) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              auth.generation() !== c.accountGeneration ||
              c.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/social/competitions').then((m) => m.Competitions),
      },
      {
        path: 'notifications',
        loadComponent: () => import('./features/social/notifications').then((m) => m.Notifications),
      },
      {
        path: 'resources',
        title: 'Resources — PhD Quest',
        canDeactivate: [
          (component: Resources) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              auth.generation() !== component.accountGeneration ||
              component.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/resources/resources').then((m) => m.Resources),
      },
      {
        path: 'skills',
        canDeactivate: [
          (component: Skills) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              component.accountGeneration !== auth.generation() ||
              component.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/skills/skills').then((m) => m.Skills),
      },
      {
        path: 'activity',
        loadComponent: () => import('./features/activity/activity').then((m) => m.Activity),
      },
      {
        path: 'achievements',
        loadComponent: () =>
          import('./features/achievements/achievements').then((m) => m.Achievements),
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
      { path: 'help', loadComponent: () => import('./features/help/help').then((m) => m.Help) },
      {
        path: 'account',
        canDeactivate: [
          (component: Account) => {
            const auth = inject(AuthSession);
            return (
              auth.state().kind !== 'authenticated' ||
              component.accountGeneration !== auth.generation() ||
              component.canLeave()
            );
          },
        ],
        loadComponent: () => import('./features/account/account').then((m) => m.Account),
      },
      {
        path: 'setup',
        canActivate: [initializationGuard],
        loadComponent: () => import('./features/account/journey-setup').then((m) => m.JourneySetup),
      },
      {
        path: '**',
        loadComponent: () => import('./core/layout/not-found').then((m) => m.NotFound),
      },
    ],
  },
  ...[
    'dashboard',
    'weekly-plan',
    'focus',
    'supervisor-meetings',
    'roadmap',
    'goals',
    'skills',
    'achievements',
    'settings',
    'help',
  ].map((path) => ({ path, pathMatch: 'full' as const, redirectTo: 'app/' + path })),
  { path: 'supervisor-meetings/:id', redirectTo: 'app/supervisor-meetings/:id' },
  { path: '**', redirectTo: 'app' },
];
