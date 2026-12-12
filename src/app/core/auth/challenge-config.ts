import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { AUTH_CSRF, AUTH_LOCAL_ERROR } from './auth-session';

export interface ChallengeConfig {
  mode: 'off' | 'optional' | 'required';
  siteKey: string | null;
}
export interface TurnstileApi {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: 'dark' | 'light';
      size: 'flexible';
      callback(token: string): void;
      'expired-callback'(): void;
      'error-callback'(): boolean;
      'response-field': boolean;
    },
  ): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}
@Injectable({ providedIn: 'root' })
export class ChallengeConfiguration {
  private readonly http = inject(HttpClient);
  private config?: Promise<ChallengeConfig>;
  private loadedAt = 0;
  private script?: Promise<TurnstileApi>;
  load(refresh = false): Promise<ChallengeConfig> {
    if (refresh || Date.now() - this.loadedAt > 300000) this.config = undefined;
    if (!this.config) {
      this.loadedAt = Date.now();
      this.config = firstValueFrom(
        this.http
          .get<ChallengeConfig>('/api/auth/protection', {
            context: new HttpContext().set(AUTH_CSRF, 'none').set(AUTH_LOCAL_ERROR, true),
          })
          .pipe(timeout(15000)),
      )
        .catch((error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 404)
            return { mode: 'off' as const, siteKey: null };
          this.config = undefined;
          throw error;
        })
        .then((value) => {
          if (
            !['off', 'optional', 'required'].includes(value.mode) ||
            (value.mode !== 'off' &&
              (!value.siteKey || !/^[a-zA-Z0-9_-]{10,100}$/.test(value.siteKey)))
          )
            throw new Error('Invalid security configuration');
          return value;
        });
    }
    return this.config;
  }
  api(): Promise<TurnstileApi> {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!this.script)
      this.script = new Promise<TurnstileApi>((resolve, reject) => {
        const script = document.createElement('script');
        const timer = setTimeout(() => {
          script.remove();
          reject(new Error('Security check unavailable'));
        }, 15000);
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = () => {
          clearTimeout(timer);
          if (window.turnstile) resolve(window.turnstile);
          else reject(new Error('Security check unavailable'));
        };
        script.onerror = () => {
          clearTimeout(timer);
          script.remove();
          reject(new Error('Security check unavailable'));
        };
        document.head.append(script);
      }).catch((error: unknown) => {
        this.script = undefined;
        throw error;
      });
    return this.script;
  }
}
