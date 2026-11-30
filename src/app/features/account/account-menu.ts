import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession, authError } from '../../core/auth/auth-session';
import { ToastService } from '../../core/services/toast.service';
import { ResearchScope } from '../../core/auth/research-scope';
@Component({
  selector: 'pq-account-menu',
  standalone: true,
  imports: [RouterLink],
  template: `@if (profile(); as user) {
    <button
      type="button"
      class="account-chip"
      popovertarget="account-actions"
      aria-label="Open account menu"
    >
      <span class="avatar">{{ user.displayName.slice(0, 1).toUpperCase() }}</span><span class="name"
        >{{ user.displayName }}<small>Personal workspace</small></span
      >
    </button>
    <nav id="account-actions" popover="auto" aria-label="Account" #menu>
      <strong>{{ user.displayName }}</strong><span class="email">{{ user.email }}</span
      ><a routerLink="/app/account" (click)="menu.hidePopover()">Manage account</a
      ><a routerLink="/app/setup" (click)="menu.hidePopover()">Journey setup</a
      ><button type="button" (click)="menu.hidePopover(); logout()">Sign out</button>
    </nav>
  }`,
  styles: [
    `
      :host {
        display: block;
      }
      .account-chip {
        display: flex;
        align-items: center;
        gap: 8px;
        background: transparent;
        border: 0;
        color: var(--text);
        text-align: left;
      }
      .avatar {
        display: grid;
        place-items: center;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: var(--primary-soft);
        color: var(--primary-text);
        font-weight: 700;
      }
      .name {
        font-size: 11px;
        max-width: 130px;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      small {
        display: block;
        color: var(--muted);
        font-size: 9px;
      }
      nav {
        position: fixed;
        inset: 64px 18px auto auto;
        margin: 0;
        width: min(280px, calc(100vw - 32px));
        padding: 16px;
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: 12px;
        box-shadow: var(--shadow);
      }
      nav > * {
        display: block;
      }
      nav a,
      nav button {
        width: 100%;
        padding: 10px 0;
        color: var(--text);
        text-align: left;
        background: none;
        border: 0;
        font-size: 13px;
      }
      .email {
        font-size: 11px;
        color: var(--muted);
        overflow-wrap: anywhere;
        margin: 4px 0 12px;
      }
      @media (max-width: 1100px) {
        .name {
          display: none;
        }
      }
    `,
  ],
})
export class AccountMenu {
  private readonly scope = inject(ResearchScope);
  private readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  readonly profile = computed(() => {
    const state = this.auth.state();
    return state.kind === 'authenticated' ? state.user : null;
  });
  async logout() {
    if (!this.scope.active()) return;
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.toasts.show(authError(error), 'error');
    }
  }
}
