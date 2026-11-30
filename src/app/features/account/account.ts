import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession, StaleAuthentication, authError } from '../../core/auth/auth-session';
import { GooglePopup } from '../../core/auth/google-popup';
import { ResearchScope } from '../../core/auth/research-scope';
import { PageHeader, Card } from '../../shared/components/ui';
interface AccountSession {
  id: string;
  current: boolean;
  createdAt: string;
  lastActivityAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
}
@Component({
  selector: 'pq-account',
  standalone: true,
  imports: [DatePipe, RouterLink, PageHeader, Card],
  templateUrl: './account.html',
  styles: [
    `
      :host {
        display: block;
      }
      .account-grid {
        display: grid;
        gap: 22px;
        max-width: 960px;
      }
      dl {
        display: grid;
        grid-template-columns: minmax(100px, 1fr) 3fr;
        gap: 12px;
      }
      dt {
        color: var(--muted);
      }
      dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      .session {
        padding: 16px 0;
        border-bottom: 1px solid var(--border);
      }
      .session p {
        margin: 6px 0;
        color: var(--muted);
        font-size: 12px;
      }
      .actions {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin: 16px 0;
      }
      label {
        display: block;
        margin: 16px 0 6px;
      }
      input {
        width: min(100%, 420px);
        padding: 12px;
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: 8px;
      }
      .feedback {
        padding: 12px;
        border: 1px solid var(--border);
        border-radius: 8px;
      }
      .methods {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .method {
        border: 1px solid var(--border);
        padding: 8px 12px;
        border-radius: 8px;
      }
    `,
  ],
})
export class Account {
  private readonly scope = inject(ResearchScope);
  readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly popup = inject(GooglePopup);
  private readonly destroy = inject(DestroyRef);
  readonly sessions = signal<AccountSession[]>([]);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly password = signal('');
  constructor() {
    void this.load();
    this.destroy.onDestroy(() => {
      this.sessions.set([]);
      this.password.set('');
      this.message.set('');
      this.error.set('');
    });
  }
  private async run(work: () => Promise<void>) {
    if (!this.scope.active() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await work();
    } catch (error) {
      if (this.scope.active() && !(error instanceof StaleAuthentication))
        this.error.set(authError(error));
    } finally {
      if (this.scope.active()) this.busy.set(false);
    }
  }
  async load() {
    await this.run(async () => {
      const sessions = await this.auth.accountRead<AccountSession[]>(
        'sessions',
        this.scope.generation,
      );
      if (this.scope.active()) this.sessions.set(sessions);
    });
  }
  async reauthenticate(event: Event) {
    event.preventDefault();
    await this.run(async () => {
      await this.auth.accountAction(
        'reauthenticate',
        { password: this.password() },
        this.scope.generation,
      );
      if (this.scope.active()) {
        this.password.set('');
        this.message.set(
          'Credentials confirmed. You can now explicitly retry your security action.',
        );
      }
    });
  }
  async revoke(session: AccountSession) {
    if (
      !this.scope.active() ||
      !globalThis.confirm(
        session.current ? 'Sign out of this browser session?' : 'Revoke this session?',
      )
    )
      return;
    await this.run(async () => {
      await this.auth.accountAction(
        'sessions/' + encodeURIComponent(session.id) + '/revoke',
        {},
        this.scope.generation,
      );
      if (session.current) {
        this.auth.invalidate();
        await this.router.navigateByUrl('/login');
      } else if (this.scope.active()) {
        this.sessions.set(
          await this.auth.accountRead<AccountSession[]>('sessions', this.scope.generation),
        );
        this.message.set('Session revoked.');
      }
    });
  }
  async logoutAll() {
    if (
      !this.scope.active() ||
      !globalThis.confirm('Sign out of all sessions? Running timers will continue.')
    )
      return;
    await this.run(async () => {
      await this.auth.accountAction('logout-all', {}, this.scope.generation);
      this.auth.invalidate();
      await this.router.navigateByUrl('/login');
    });
  }
  async linkGoogle() {
    await this.run(async () => {
      const body = await this.popup.open(
        () =>
          this.auth.accountAction(
            'identities/google/link',
            { returnPath: '/auth/complete' },
            this.scope.generation,
          ),
        () => this.scope.active(),
      );
      if (!body || typeof body !== 'object' || !('linked' in body) || body.linked !== true)
        throw Error('Link not confirmed');
      await this.auth.externalSettled();
    });
  }
  text(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
}
