import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { AuthSession } from './auth-session';
import { safeReturnUrl } from './auth.models';
import { ToastService } from '../services/toast.service';
import { backgroundChannel } from '../services/sync-leader';

@Injectable({ providedIn: 'root' })
export class AuthLifecycle {
  private readonly auth = inject(AuthSession);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  constructor() {
    effect(() => {
      const kind = this.auth.state().kind;
      untracked(() => {
        if (kind === 'authenticated' && this.router.url.split('?')[0] === '/auth/access')
          void this.router.navigateByUrl('/app');
        if (!this.router.url.startsWith('/app')) return;
        if (kind === 'unauthenticated')
          void this.router.navigate(['/login'], {
            queryParams: { returnUrl: safeReturnUrl(this.router.url) },
          });
        if (kind === 'error' || kind === 'workspace-denied')
          void this.router.navigate(['/auth/access']);
      });
    });
    const window = this.document.defaultView;
    if (!window) return;
    const style = this.document.createElement('style');
    style.textContent = 'pq-shell{display:none!important}';
    this.document.head.appendChild(style);
    const presentation = this.auth.presentation.subscribe(({ generation, ready }) => {
      style.textContent = ready
        ? `pq-shell:not([data-private-generation="${generation}"]){display:none!important}`
        : 'pq-shell{display:none!important}';
      if (!ready) {
        this.toasts.clear();
        this.document
          .querySelectorAll<HTMLDialogElement>('pq-shell dialog[open]')
          .forEach((dialog) => dialog.close());
        this.document
          .querySelectorAll<HTMLElement>('pq-shell [popover]:popover-open')
          .forEach((popover) => popover.hidePopover());
        try {
          window.localStorage.removeItem('phd-quest.focus.v1');
        } catch {
          /* No unowned local timer is adopted. */
        }
      }
    });
    try {
      window.localStorage.removeItem('phd-quest.focus.v1');
    } catch {
      /* Optional storage. */
    }
    const channel = backgroundChannel('phd-quest.auth');
    const key = 'phd-quest.auth-event';
    let recovery: ReturnType<typeof setTimeout> | undefined;
    let probe: ReturnType<typeof setTimeout> | undefined;
    const seen = new Set<string>();
    const settle = async () => {
      await this.auth.bootstrap(true);
      const state = this.auth.state();
      const path = this.router.url.split('?')[0];
      if (state.kind === 'authenticated' && ['/login', '/register', '/auth/access'].includes(path))
        await this.router.navigateByUrl('/app');
      else if (
        state.kind === 'authenticated' &&
        state.initialization.state === 'not_requested' &&
        path.startsWith('/app') &&
        !/^\/app\/(setup|account|settings|help)(?:[/?]|$)/.test(path)
      )
        await this.router.navigateByUrl('/app/setup');
      else if (state.kind === 'unauthenticated' && path.startsWith('/app'))
        await this.router.navigate(['/login'], {
          queryParams: { returnUrl: safeReturnUrl(this.router.url) },
        });
    };
    const receive = (data: unknown) => {
      if (!data || typeof data !== 'object' || !('type' in data)) return;
      if ('id' in data && typeof data.id === 'string') {
        if (seen.has(data.id)) return;
        if (seen.size >= 128) seen.delete(seen.values().next().value!);
        seen.add(data.id);
      }
      if (data.type === 'research') {
        this.auth.researchChanged.next();
        return;
      }
      if (data.type === 'research-reset') {
        this.auth.suspend();
        void settle();
        return;
      }
      clearTimeout(recovery);
      if (data.type === 'changing') {
        this.auth.suspend();
        recovery = setTimeout(() => {
          void settle();
        }, 15000);
      }
      if (data.type === 'changed') {
        this.auth.suspend();
        void settle();
      }
    };
    if (channel) channel.onmessage = (event) => receive(event.data as unknown);
    const storage = (event: StorageEvent) => {
      if (event.key === key && event.newValue) {
        try {
          receive(JSON.parse(event.newValue) as unknown);
        } catch {
          /* Malformed signals never authenticate. */
        }
      }
    };
    window.addEventListener('storage', storage);
    const announcements = this.auth.announcements.subscribe((type) => {
      const data = { type, id: crypto.randomUUID() };
      if (channel) channel.postMessage(data);
      else
        try {
          window.localStorage.setItem(key, JSON.stringify(data));
          window.localStorage.removeItem(key);
        } catch {
          /* Focus/BFCache checks remain active. */
        }
    });
    const returned = (event: PageTransitionEvent) => {
      if (event.persisted) void settle();
    };
    const leaving = () => {
      if (this.auth.state().kind === 'authenticated') this.auth.suspend();
    };
    const check = () => {
      clearTimeout(probe);
      if (this.document.visibilityState === 'visible')
        probe = setTimeout(() => {
          void this.auth.checkSession();
        }, 75);
    };
    window.addEventListener('pageshow', returned);
    window.addEventListener('pagehide', leaving);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    this.document.addEventListener('visibilitychange', check);
    const poll = setInterval(check, 300000);
    inject(DestroyRef).onDestroy(() => {
      presentation.unsubscribe();
      announcements.unsubscribe();
      channel?.close();
      clearTimeout(recovery);
      clearTimeout(probe);
      clearInterval(poll);
      style.remove();
      window.removeEventListener('storage', storage);
      window.removeEventListener('pageshow', returned);
      window.removeEventListener('pagehide', leaving);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
      this.document.removeEventListener('visibilitychange', check);
    });
  }
}
