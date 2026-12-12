import { Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  AuthSession,
  StaleAuthentication,
  AuthFlowError,
  authError,
} from '../../core/auth/auth-session';
import { newPasswordProblem, safeReturnUrl } from '../../core/auth/auth.models';
import { ToastService } from '../../core/services/toast.service';
import { GooglePopup } from '../../core/auth/google-popup';
import { SecurityChallenge } from '../../shared/components/security-challenge';

type Screen = 'welcome' | 'login' | 'register' | 'verify' | 'forgot' | 'reset' | 'complete';
@Component({
  selector: 'pq-auth-page',
  standalone: true,
  imports: [RouterLink, SecurityChallenge],
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  readonly auth = inject(AuthSession);
  readonly formChallenge = viewChild<SecurityChallenge>('formChallengeWidget');
  readonly googleChallenge = viewChild<SecurityChallenge>('googleChallengeWidget');
  private usedChallenge?: SecurityChallenge;
  private challengeBody(widget: SecurityChallenge | undefined) {
    this.usedChallenge = widget;
    if (!widget?.canSubmit()) throw new AuthFlowError('CHALLENGE_REQUIRED');
    return widget.token() ? { challengeToken: widget.token() } : {};
  }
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
  private readonly googlePopup = inject(GooglePopup);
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
      if (this.active) {
        void this.usedChallenge?.reset(true);
      }
      this.usedChallenge = undefined;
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
            ...this.challengeBody(this.formChallenge()),
            email: this.email(),
            displayName: this.name(),
            password: this.password(),
            passwordConfirmation: this.confirmation(),
          });
          if (this.active) {
            this.password.set('');
            this.confirmation.set('');
            this.success.set(
              'If this address is eligible, check your inbox and spam folder for verification. If no email arrives, sending may be temporarily limited; wait and request a fresh verification link. Confirm your email before signing in.',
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
          await this.auth.action('password/forgot', {
            email: this.email(),
            ...this.challengeBody(this.formChallenge()),
          });
          if (this.active)
            this.success.set(
              'If this address is eligible, check your inbox and spam folder for a reset link. If no email arrives, wait and explicitly request a fresh link later.',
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
      await this.auth.action('email/resend', {
        email: this.email(),
        ...this.challengeBody(this.formChallenge()),
      });
      if (this.active)
        this.success.set(
          'If this address is eligible, check for a fresh verification link. Sending may be temporarily limited; wait before requesting another link. Previous links may no longer work.',
        );
    });
  }
  async google() {
    await this.run(async () => {
      const proof = this.challengeBody(this.googleChallenge());
      this.auth.announcements.next('changing');
      try {
        const body = await this.googlePopup.open(
          () => this.auth.action('google/start', { returnPath: '/auth/complete', ...proof }),
          () => this.active,
        );
        if (
          body &&
          typeof body === 'object' &&
          'verificationRequired' in body &&
          body.verificationRequired
        ) {
          this.success.set(
            'Check your email to verify this Google account before signing in again.',
          );
          return;
        }
        if (!body || typeof body !== 'object' || !('user' in body))
          throw new Error('Sign-in not confirmed');
        await this.auth.externalSettled();
        if (this.active) await this.router.navigateByUrl(this.returnUrl);
      } finally {
        if (this.active) this.auth.announcements.next('changed');
      }
    });
  }
}
