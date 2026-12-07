import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession, authError } from '../../core/auth/auth-session';
import { ToastService } from '../../core/services/toast.service';
import { ResearchScope } from '../../core/auth/research-scope';
import { Icon } from '../../shared/components/icon/icon';
import { Popover } from '../../shared/components/popover';
import { PROFILE_NAVIGATION } from '../../core/navigation/navigation';
@Component({
  selector: 'pq-account-menu',
  standalone: true,
  imports: [RouterLink, Icon, Popover],
  template: `@if (profile(); as user) {
    <button
      type="button"
      class="account-chip"
      #trigger
      aria-haspopup="menu"
      aria-controls="account-actions"
      [attr.aria-expanded]="menu.isOpen()"
      (click)="menu.toggle(trigger)"
      aria-label="Open account menu"
    >
      <span class="avatar" aria-hidden="true">{{
        user.displayName.slice(0, 1).toUpperCase()
      }}</span><span class="name">{{ user.displayName }}<small>Personal workspace</small></span>
      <pq-icon class="account-chevron" name="chevron-down" />
    </button>
    <nav
      id="account-actions"
      class="pq-popover pq-menu"
      pqPopover
      pqPopoverKind="menu"
      aria-label="Account"
      #menu="pqPopover"
    >
      <div class="account-identity">
        <span class="avatar" aria-hidden="true">{{
          user.displayName.slice(0, 1).toUpperCase()
        }}</span>
        <div>
          <strong>{{ user.displayName }}</strong><span class="email">{{ user.email }}</span>
        </div>
      </div>
      <hr class="pq-menu-separator" />
      <a role="menuitem" class="pq-menu-item" routerLink="/app/account" (click)="menu.close(false)"
        ><pq-icon name="user" />Manage account</a
      >
      @if (canInitialize()) {
        <a role="menuitem" class="pq-menu-item" routerLink="/app/setup" (click)="menu.close(false)"
          ><pq-icon name="roadmap" />Journey setup</a
        >
      }
      @for (link of profileLinks; track link.path) {
        <a role="menuitem" class="pq-menu-item" [routerLink]="link.path" (click)="menu.close(false)"
          ><pq-icon [name]="link.icon" />{{ link.label }}</a
        >
      }
      <hr class="pq-menu-separator" />
      <button
        role="menuitem"
        class="pq-menu-item destructive"
        type="button"
        (click)="menu.close(false); logout()"
      >
        <pq-icon name="sign-out" />Sign out
      </button>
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
        min-height: var(--control-md);
        padding: 0 var(--space-8);
        border-radius: var(--radius-8);
      }
      .account-chip:hover,
      .account-chip[aria-expanded='true'] {
        background: var(--surface-raised);
      }
      .account-chevron {
        width: var(--icon-sm);
        height: var(--icon-sm);
        color: var(--muted);
      }
      .avatar {
        display: grid;
        place-items: center;
        width: var(--control-md);
        height: var(--control-md);
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--primary-soft);
        color: var(--primary-text);
        font-weight: 700;
      }
      .name {
        font-size: var(--text-body);
        max-width: 150px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.4;
      }
      small {
        display: block;
        color: var(--muted);
        font-size: var(--text-caption);
      }
      .account-identity {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-8);
      }
      .account-identity > div {
        min-width: 0;
      }
      .account-identity strong {
        display: block;
        overflow-wrap: anywhere;
        font-size: var(--text-body);
      }
      .email {
        display: block;
        font-size: var(--text-caption);
        color: var(--muted);
        overflow-wrap: anywhere;
        margin-top: var(--space-4);
      }
      @media (max-width: 89.9375rem) {
        .name {
          display: none;
        }
      }
      @media (max-width: 760px) {
        .account-chip {
          min-height: var(--control-touch);
          min-width: var(--control-touch);
          padding: 2px;
        }
        .account-chevron {
          display: none;
        }
      }
    `,
  ],
})
export class AccountMenu {
  readonly profileLinks = PROFILE_NAVIGATION;
  private readonly scope = inject(ResearchScope);
  private readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  readonly profile = computed(() => {
    const state = this.auth.state();
    return state.kind === 'authenticated' ? state.user : null;
  });
  readonly canInitialize = computed(() => {
    const state = this.auth.state();
    return state.kind === 'authenticated' && state.initialization.canInitialize;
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
