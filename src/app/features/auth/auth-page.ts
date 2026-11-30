import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthSession, StaleAuthentication, authError } from '../../core/auth/auth-session';
import { newPasswordProblem, safeReturnUrl } from '../../core/auth/auth.models';
import { ToastService } from '../../core/services/toast.service';

type Screen = 'welcome' | 'login' | 'register' | 'verify' | 'forgot' | 'reset' | 'complete';
@Component({
  selector: 'pq-auth-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  readonly auth = inject(AuthSession);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  readonly screen = this.route.snapshot.data['screen'] as Screen;
  readonly email = signal('');
  readonly name = signal('');
  readonly password = signal('');
  readonly confirmation = signal('');
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly token = signal(
    new URLSearchParams(this.route.snapshot.fragment ?? '').get('token') ?? '',
  );
  private active = true;
  private popup: Window | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;
  readonly returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
  constructor() {
    if (this.token())
      globalThis.history.replaceState(
        null,
        '',
        globalThis.location.pathname + globalThis.location.search,
      );
    inject(DestroyRef).onDestroy(() => {
      this.active = false;
      this.closePopup();
      this.password.set('');
      this.confirmation.set('');
      this.token.set('');
    });
  }
  text(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  async retryBootstrap() {
    await this.auth.bootstrap(true);
    if (this.active && this.auth.state().kind === 'authenticated')
      await this.router.navigateByUrl(this.returnUrl);
  }
  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.success.set('');
    try {
      await action();
    } catch (error) {
      if (this.active && !(error instanceof StaleAuthentication)) {
        const message = authError(error);
        this.error.set(message);
        this.toasts.show(message, 'error');
      }
    } finally {
      if (this.active) this.busy.set(false);
    }
  }
  async submit(event: Event) {
    event.preventDefault();
    if (
      (this.screen === 'register' || this.screen === 'reset') &&
      newPasswordProblem(this.password(), this.confirmation())
    ) {
      this.error.set(newPasswordProblem(this.password(), this.confirmation())!);
      return;
    }
    await this.run(async () => {
      switch (this.screen) {
        case 'login':
          await this.auth.login(this.email(), this.password());
          if (this.active) {
            this.password.set('');
            await this.router.navigateByUrl(
              this.auth.state().kind === 'unauthenticated' ? '/login' : this.returnUrl,
            );
          }
          break;
        case 'register':
          await this.auth.action('register', {
            email: this.email(),
            displayName: this.name(),
            password: this.password(),
            passwordConfirmation: this.confirmation(),
          });
          if (this.active) {
            this.password.set('');
            this.confirmation.set('');
            this.success.set(
              'If this address is eligible, a verification email is on its way. Open the link and confirm your email before signing in.',
            );
          }
          break;
        case 'verify':
          await this.auth.action('email/verify', {
            token: this.token(),
            ...(this.password() ? { password: this.password() } : {}),
          });
          if (this.active) {
            this.password.set('');
            this.token.set('');
            this.success.set('Email confirmed. You can now sign in.');
          }
          break;
        case 'forgot':
          await this.auth.action('password/forgot', { email: this.email() });
          if (this.active)
            this.success.set(
              'If this address is eligible, you will receive a password reset link. Check your inbox and spam folder.',
            );
          break;
        case 'reset':
          await this.auth.action('password/reset', {
            token: this.token(),
            password: this.password(),
            passwordConfirmation: this.confirmation(),
          });
          if (this.active) {
            this.password.set('');
            this.confirmation.set('');
            this.token.set('');
            this.success.set('Password updated. Sign in again with your new password.');
          }
          break;
        default:
          break;
      }
    });
  }
  async resend(event: Event) {
    event.preventDefault();
    await this.run(async () => {
      await this.auth.action('email/resend', { email: this.email() });
      if (this.active)
        this.success.set(
          'If this address is eligible, a fresh verification link is on its way. Previous links may no longer work.',
        );
    });
  }
  private closePopup() {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
    this.popup?.close();
    this.popup = null;
  }
  async google() {
    if (this.busy()) return;
    this.popup = globalThis.open('about:blank', '_blank', 'popup,width=520,height=720');
    if (!this.popup) {
      this.error.set('Allow the sign-in popup, then try again.');
      return;
    }
    this.popup.document.title = 'Connecting to Google…';
    await this.run(async () => {
      const result = await this.auth.action('google/start', { returnPath: '/auth/complete' });
      if (!this.active) return;
      if (
        !result ||
        typeof result !== 'object' ||
        !('authorizationUrl' in result) ||
        typeof result.authorizationUrl !== 'string'
      )
        throw new Error('Invalid sign-in response');
      const url = new URL(result.authorizationUrl);
      if (
        url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
      )
        throw new Error('Invalid provider URL');
      this.popup!.location.href = url.href;
      const generation = this.auth.generation();
      this.busy.set(true);
      const started = Date.now();
      this.poll = setInterval(() => {
        if (generation !== this.auth.generation() || !this.active) {
          this.closePopup();
          return;
        }
        if (!this.popup || this.popup.closed || Date.now() - started > 600000) {
          this.closePopup();
          this.busy.set(false);
          this.error.set('Google sign-in was closed or expired. You can try again.');
          return;
        }
        try {
          if (
            this.popup.location.origin !== globalThis.location.origin ||
            this.popup.location.pathname !== '/api/auth/google/callback' ||
            this.popup.document.readyState !== 'complete'
          )
            return;
          const body: unknown = JSON.parse(this.popup.document.body.textContent ?? '{}');
          this.closePopup();
          this.busy.set(false);
          void this.finishGoogle(body);
        } catch {
          /* Cross-origin provider pages cannot be inspected. */
        }
      }, 500);
    });
    if (!this.poll) this.closePopup();
    else this.busy.set(true);
  }
  private async finishGoogle(body: unknown) {
    await this.run(async () => {
      if (
        body &&
        typeof body === 'object' &&
        'verificationRequired' in body &&
        body.verificationRequired
      ) {
        this.success.set('Check your email to verify this Google account before signing in again.');
        return;
      }
      if (!body || typeof body !== 'object' || !('user' in body)) {
        this.error.set(
          'Google sign-in could not be completed. It may have been cancelled, or this account may require another sign-in method. Accounts are never merged automatically.',
        );
        return;
      }
      await this.auth.bootstrap(true);
      if (this.active) await this.router.navigateByUrl(this.returnUrl);
    });
  }
}
