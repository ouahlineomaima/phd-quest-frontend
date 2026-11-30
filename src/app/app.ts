import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toasts } from './shared/components/toasts';
import { AuthSession } from './core/auth/auth-session';
import { AuthLifecycle } from './core/auth/auth-lifecycle';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Toasts],
  template:
    '<router-outlet />@if(auth.state().kind === "bootstrapping") { <p class="auth-loading" role="status">Connecting securely…</p> }<pq-toasts />',
  styleUrl: './app.scss',
})
export class App {
  readonly auth = inject(AuthSession);
  private readonly lifecycle = inject(AuthLifecycle);
}
