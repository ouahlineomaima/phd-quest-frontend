import { Component, inject } from '@angular/core';
import { AuthSession } from '../../core/auth/auth-session';
import { Shell } from '../../core/layout/shell';
@Component({
  selector: 'pq-research-gate',
  standalone: true,
  imports: [Shell],
  template: `@if (auth.state().kind === 'authenticated') {
      @for (generation of [auth.generation()]; track generation) {
        <pq-shell />
      }
    } @else {
      <main class="gate" role="status">
        <h1>Checking account access…</h1>
        <p>Your research stays hidden while access is revalidated.</p>
        <button type="button" class="button" (click)="auth.bootstrap(true)">
          Retry connection
        </button>
      </main>
    }`,
  styles: [
    `
      :host {
        display: block;
      }
      .gate {
        max-width: 600px;
        margin: 12vh auto;
        padding: 32px;
      }
    `,
  ],
})
export class ResearchGate {
  readonly auth = inject(AuthSession);
}
