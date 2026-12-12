import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { ElementRef } from '@angular/core';
import { ChallengeConfiguration } from '../../core/auth/challenge-config';
import { ThemeService } from '../../core/services/theme.service';
@Component({
  selector: 'pq-security-challenge',
  host: { '[style.display]': "state() === 'off' ? 'none' : null" },
  template: `<div [hidden]="state() === 'off'" class="challenge" aria-label="Security verification">
    <div #widget></div>
    @if (state() === 'loading') {
      <p class="muted" role="status">Loading security check...</p>
    }
    @if (state() === 'error' || state() === 'expired') {
      <p role="alert">
        {{
          state() === 'expired'
            ? 'The security check expired. Complete a fresh check.'
            : 'The security check is unavailable. Check your connection and try again.'
        }}
      </p>
      <button class="button" type="button" (click)="reset(true)">Retry security check</button>
    }
  </div>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .challenge {
        display: grid;
        gap: var(--space-8);
        margin-block: var(--space-12);
        min-width: 0;
      }
      .challenge p {
        font-size: var(--text-caption);
        line-height: 1.5;
        margin: 0;
      }
      [hidden] {
        display: none !important;
      }
    `,
  ],
})
export class SecurityChallenge {
  readonly action = input.required<'register' | 'forgot' | 'resend' | 'google'>();
  readonly token = signal('');
  readonly state = signal<'off' | 'loading' | 'ready' | 'error' | 'expired'>('loading');
  readonly canSubmit = computed(
    () => this.state() === 'off' || (this.state() === 'ready' && !!this.token()),
  );
  private readonly config = inject(ChallengeConfiguration);
  private readonly theme = inject(ThemeService);
  private readonly destroy = inject(DestroyRef);
  private readonly widget = viewChild.required<ElementRef<HTMLElement>>('widget');
  private id?: string;
  private started = false;
  private epoch = 0;
  constructor() {
    afterNextRender(() => {
      this.started = true;
      void this.reset();
    });
    effect(() => {
      this.theme.theme();
      this.action();
      if (this.started) void this.reset();
    });
    this.destroy.onDestroy(() => {
      this.epoch++;
      this.token.set('');
      if (this.id) window.turnstile?.remove(this.id);
    });
  }
  async reset(refresh = false) {
    const epoch = ++this.epoch,
      theme = this.theme.theme(),
      action = this.action();
    this.token.set('');
    this.state.set('loading');
    if (this.id) {
      window.turnstile?.remove(this.id);
      this.id = undefined;
    }
    try {
      const cfg = await this.config.load(refresh);
      if (this.destroy.destroyed || epoch !== this.epoch) return;
      if (cfg.mode === 'off') {
        this.state.set('off');
        return;
      }
      const api = await this.config.api();
      if (this.destroy.destroyed || epoch !== this.epoch) return;
      this.id = api.render(this.widget().nativeElement, {
        sitekey: cfg.siteKey!,
        action,
        theme,
        size: 'flexible',
        'response-field': false,
        callback: (token) => {
          if (!this.destroy.destroyed && epoch === this.epoch) {
            this.token.set(token);
            this.state.set('ready');
          }
        },
        'expired-callback': () => {
          if (!this.destroy.destroyed && epoch === this.epoch) {
            this.token.set('');
            this.state.set('expired');
          }
        },
        'error-callback': () => {
          if (!this.destroy.destroyed && epoch === this.epoch) {
            this.token.set('');
            this.state.set('error');
          }
          return true;
        },
      });
      if (this.state() === 'loading') this.state.set('ready');
    } catch {
      if (!this.destroy.destroyed && epoch === this.epoch) this.state.set('error');
    }
  }
}
