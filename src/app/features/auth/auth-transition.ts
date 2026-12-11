import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession, authError } from '../../core/auth/auth-session';
@Component({
  selector: 'pq-auth-transition',
  standalone: true,
  imports: [RouterLink],
  template: `
    <p class="eyebrow">PHD QUEST · YOUR ACCOUNT</p>
    @if (auth.state().kind === 'authenticated') {
      <h1>You’re signed in.</h1>
      <p>
        Your account and personal workspace are connected. You can sign out or return to the welcome
        page.
      </p>
    } @else if (auth.state().kind === 'workspace-denied') {
      <h1>Workspace access denied.</h1>
      <p>
        Your sign-in is valid, but access to a personal workspace could not be confirmed. You can
        retry or sign out and sign in again.
      </p>
    } @else if (auth.state().kind === 'error') {
      <h1>Connection interrupted.</h1>
      <p>{{ problem() }}</p>
    } @else {
      <h1>Checking your account…</h1>
      <p role="status">Please wait while we confirm access.</p>
    }
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    <div class="actions">
      <button class="button" type="button" (click)="retry()" [disabled]="busy()">
        Retry connection</button
      ><button class="button primary" type="button" (click)="logout()" [disabled]="busy()">
        Sign out
      </button>
    </div>
    <p><a routerLink="/">← Public home</a></p>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      h1 {
        margin: 16px 0;
        font-size: 34px;
      }
      p {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
      }
      .actions {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 26px 0;
      }
      a {
        color: var(--primary-text);
      }
    `,
  ],
})
export class AuthTransition {
  readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal('');
  problem() {
    const state = this.auth.state();
    return state.kind === 'error' ? state.message : '';
  }
  private active = true;
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.active = false;
    });
  }
  async retry() {
    this.busy.set(true);
    await this.auth.bootstrap(true);
    if (!this.active) return;
    this.busy.set(false);
    if (this.auth.state().kind === 'unauthenticated') await this.router.navigateByUrl('/login');
    if (this.auth.state().kind === 'authenticated') await this.router.navigateByUrl('/app');
  }
  async logout() {
    this.busy.set(true);
    try {
      await this.auth.logout();
      if (this.active) await this.router.navigateByUrl('/login');
    } catch (error) {
      if (this.active) this.error.set(authError(error));
    } finally {
      if (this.active) this.busy.set(false);
    }
  }
}
