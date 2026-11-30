import { Injectable, inject } from '@angular/core';
import { AuthSession, AuthFlowError, StaleAuthentication } from './auth-session';
@Injectable({ providedIn: 'root' })
export class GooglePopup {
  private readonly auth = inject(AuthSession);
  async open(start: () => Promise<unknown>, active: () => boolean): Promise<unknown> {
    const popup = globalThis.open('about:blank', '_blank', 'popup,width=520,height=720');
    if (!popup) throw new AuthFlowError('POPUP_BLOCKED');
    let poll: ReturnType<typeof setInterval> | undefined;
    try {
      popup.document.title = 'Connecting to Google…';
      const result = await start();
      if (!active()) throw new StaleAuthentication();
      if (
        !result ||
        typeof result !== 'object' ||
        !('authorizationUrl' in result) ||
        typeof result.authorizationUrl !== 'string'
      )
        throw new Error('Invalid provider response');
      const url = new URL(result.authorizationUrl);
      if (
        url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))
      )
        throw new Error('Invalid provider URL');
      const generation = this.auth.generation();
      popup.location.href = url.href;
      return await new Promise<unknown>((resolve, reject) => {
        const started = Date.now();
        poll = setInterval(() => {
          if (!active() || generation !== this.auth.generation()) {
            reject(new StaleAuthentication());
            return;
          }
          if (popup.closed || Date.now() - started > 600000) {
            reject(new AuthFlowError('OIDC_CANCELLED'));
            return;
          }
          try {
            if (
              popup.location.origin !== globalThis.location.origin ||
              popup.location.pathname !== '/api/auth/google/callback' ||
              popup.document.readyState !== 'complete'
            )
              return;
            const body: unknown = JSON.parse(popup.document.body.textContent ?? '{}');
            if (
              body &&
              typeof body === 'object' &&
              'statusCode' in body &&
              typeof body.statusCode === 'number' &&
              body.statusCode >= 400
            )
              reject(
                new AuthFlowError(
                  'code' in body && typeof body.code === 'string' ? body.code : 'OIDC_FAILED',
                ),
              );
            else resolve(body);
          } catch {
            /* Cross-origin provider pages are intentionally inaccessible. */
          }
        }, 300);
      });
    } finally {
      clearInterval(poll);
      popup.close();
    }
  }
}
