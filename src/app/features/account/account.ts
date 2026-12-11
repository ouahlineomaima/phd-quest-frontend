import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthSession, StaleAuthentication, authError } from '../../core/auth/auth-session';
import { GooglePopup } from '../../core/auth/google-popup';
import { ResearchScope } from '../../core/auth/research-scope';
import { ToastService } from '../../core/services/toast.service';
import { PageHeader, Card, Badge } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { FormValidation } from '../../shared/components/form-validation';
import { Pagination } from '../../shared/components/pagination';
import { researchTimestamp } from '../../shared/formatting/research-format';
import { orderedSessions } from './account.models';
import type { AccountSession } from './account.models';
@Component({
  selector: 'pq-account',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    PageHeader,
    Card,
    Badge,
    Icon,
    Tooltip,
    FormValidation,
    Pagination,
  ],
  templateUrl: './account.html',
  styleUrl: './account.scss',
})
export class Account {
  private readonly scope = inject(ResearchScope);
  readonly accountGeneration = this.scope.generation;
  readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly popup = inject(GooglePopup);
  private readonly toasts = inject(ToastService);
  readonly sessions = signal<AccountSession[]>([]);
  readonly currentSession = computed(() => this.sessions().find((s) => s.current));
  readonly otherSessions = computed(() =>
    orderedSessions(this.sessions().filter((s) => !s.current)),
  );
  readonly page = signal(1);
  readonly currentPage = computed(() =>
    Math.max(1, Math.min(this.page(), Math.ceil(this.otherSessions().length / 5) || 1)),
  );
  readonly visibleSessions = computed(() =>
    this.otherSessions().slice((this.currentPage() - 1) * 5, this.currentPage() * 5),
  );
  readonly busy = signal(false);
  readonly error = signal('');
  readonly password = signal('');
  readonly editor = signal<'profile' | 'workspace' | null>(null);
  readonly name = signal('');
  private original = '';
  readonly pending = signal<AccountSession | 'all' | null>(null);
  readonly securityLabel = computed(() => {
    const action = this.pending();
    return action === 'all'
      ? 'Sign out everywhere'
      : action?.current
        ? 'Sign out this session'
        : 'Revoke session';
  });
  constructor() {
    void this.load();
    inject(DestroyRef).onDestroy(() => {
      this.sessions.set([]);
      this.password.set('');
      this.name.set('');
    });
  }
  date(value: string) {
    const state = this.auth.state();
    return researchTimestamp(value, state.kind === 'authenticated' ? state.user.timezone : 'UTC');
  }
  private async run(work: () => Promise<void>) {
    if (!this.scope.active() || this.busy()) return false;
    this.busy.set(true);
    this.error.set('');
    try {
      await work();
      return true;
    } catch (error) {
      if (this.scope.active() && !(error instanceof StaleAuthentication))
        this.error.set(
          error instanceof HttpErrorResponse && error.status === 409
            ? 'This name changed elsewhere. Your draft is retained. Cancel and reload the account before saving again.'
            : authError(error),
        );
      return false;
    } finally {
      if (this.scope.active()) this.busy.set(false);
    }
  }
  async load() {
    await this.run(async () => {
      const rows = await this.auth.accountRead<AccountSession[]>('sessions', this.scope.generation);
      if (this.scope.active()) this.sessions.set(orderedSessions(rows));
    });
  }
  openEditor(kind: 'profile' | 'workspace', dialog: HTMLDialogElement) {
    const state = this.auth.state();
    if (state.kind !== 'authenticated' || this.busy()) return;
    this.original = kind === 'profile' ? state.user.displayName : state.workspace.name;
    this.name.set(this.original);
    this.editor.set(kind);
    this.error.set('');
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input')?.focus();
  }
  dirty() {
    return !!this.editor() && this.name().trim() !== this.original;
  }
  canLeave() {
    return !this.busy() && (!this.dirty() || globalThis.confirm('Discard unsaved name changes?'));
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    if (this.scope.active() && (this.busy() || this.dirty())) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  closeEditor(dialog: HTMLDialogElement) {
    if (this.canLeave()) {
      this.editor.set(null);
      this.name.set('');
      this.error.set('');
      dialog.close();
    }
  }
  async saveName(dialog: HTMLDialogElement) {
    const kind = this.editor();
    if (!kind) return;
    const name = this.name().trim();
    if (!name || name.length > (kind === 'profile' ? 100 : 110)) return;
    const saved = await this.run(async () => {
      await this.auth.accountAction(
        kind === 'profile' ? 'profile' : 'workspace',
        kind === 'profile'
          ? { displayName: name, expectedDisplayName: this.original }
          : { name, expectedName: this.original },
        this.scope.generation,
        true,
      );
      await this.auth.refreshAccount(this.scope.generation);
    });
    if (saved && this.scope.active()) {
      this.editor.set(null);
      dialog.close();
      this.toasts.show(
        kind === 'profile' ? 'Display name updated.' : 'Workspace name updated.',
        'success',
      );
    }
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
        this.toasts.show(
          'Credentials confirmed. Retry your security action explicitly.',
          'success',
        );
      }
    });
  }
  confirmSession(session: AccountSession | 'all', dialog: HTMLDialogElement) {
    this.pending.set(session);
    this.error.set('');
    dialog.showModal();
  }
  closeSecurity(dialog: HTMLDialogElement) {
    if (!this.busy()) {
      this.pending.set(null);
      this.error.set('');
      dialog.close();
    }
  }
  async confirmSecurity(dialog: HTMLDialogElement) {
    const action = this.pending();
    if (!action) return;
    await this.run(async () => {
      await this.auth.accountAction(
        action === 'all' ? 'logout-all' : 'sessions/' + encodeURIComponent(action.id) + '/revoke',
        {},
        this.scope.generation,
      );
      dialog.close();
      this.pending.set(null);
      if (action === 'all' || action.current) {
        this.auth.invalidate();
        await this.router.navigateByUrl('/login');
      } else if (this.scope.active()) {
        this.sessions.set(
          orderedSessions(
            await this.auth.accountRead<AccountSession[]>('sessions', this.scope.generation),
          ),
        );
        this.toasts.show('Session revoked.', 'success');
      }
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
