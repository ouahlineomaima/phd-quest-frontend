import { Component, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthSession, StaleAuthentication, authError } from '../../core/auth/auth-session';
import { BackupPanel } from '../settings/backup-panel';
import { Card, PageHeader } from '../../shared/components/ui';
@Component({
  selector: 'pq-journey-setup',
  standalone: true,
  imports: [BackupPanel, Card, PageHeader],
  template: `<pq-page-header
      title="Your research journey"
      subtitle="Choose how to begin. Existing custom or imported work is always preserved."
    />
    <div class="choices">
      <pq-card
        ><span class="eyebrow">01 · A GUIDED START</span>
        <h2>Start with the default journey</h2>
        <p>
          Preparation Camp, your research roadmap, starter skills and locked achievements. Progress
          begins at zero in a new workspace.
        </p>
        <button
          type="button"
          class="button primary"
          [disabled]="busy() || !canInitialize()"
          (click)="defaults()"
        >
          Use the default journey
        </button></pq-card
      ><pq-card
        ><span class="eyebrow">02 · BRING YOUR WORK</span>
        <h2>Restore a research backup</h2>
        <p>
          Review your backup before explicitly replacing this workspace’s research. Restored content
          stays exactly as you chose it.
        </p>
        <button type="button" class="button" (click)="restore.set(!restore())" [disabled]="busy()">
          Choose a backup
        </button></pq-card
      ><pq-card
        ><span class="eyebrow">03 · MAKE IT YOUR OWN</span>
        <h2>Start with an empty workspace</h2>
        <p>
          Continue without adding defaults. This choice persists across devices and never deletes
          existing or imported records. You can return here later.
        </p>
        <button type="button" class="button" (click)="empty()" [disabled]="busy()">
          Continue without defaults
        </button></pq-card
      >
    </div>
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
    @if (restore()) {
      <pq-card
        ><h2>Review and restore your backup</h2>
        <pq-backup-panel
      /></pq-card>
    }`,
  styles: [
    `
      :host {
        display: block;
        position: relative;
        isolation: isolate;
      }
      :host::before {
        content: '';
        position: absolute;
        inset: -30px 0 35%;
        z-index: -1;
        pointer-events: none;
        background: radial-gradient(ellipse at 40% 0, var(--primary-soft), transparent 70%);
      }
      .choices pq-card {
        position: relative;
        overflow: hidden;
        padding: 28px;
        border-radius: 20px;
        box-shadow: none;
      }
      .choices pq-card::before {
        content: '';
        position: absolute;
        inset: 0 0 auto;
        height: 3px;
        background: linear-gradient(90deg, var(--primary), var(--primary-text), transparent);
      }
      .choices h2 {
        font-size: 22px;
        line-height: 1.25;
      }
      .choices .eyebrow {
        letter-spacing: 0.12em;
        font-size: 10px;
      }
      .choices {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 20px;
        margin-bottom: 24px;
      }
      h2 {
        margin: 14px 0;
      }
      p {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.8;
      }
      .button {
        margin-top: 12px;
      }
      @media (max-width: 1000px) {
        .choices {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class JourneySetup {
  private readonly http = inject(HttpClient);
  readonly auth = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly restore = signal(false);
  canInitialize() {
    const state = this.auth.state();
    return state.kind === 'authenticated' && state.initialization.canInitialize;
  }
  async defaults() {
    if (
      !globalThis.confirm(
        'Add the default roadmap, starter skills and locked achievement definitions? Existing research and progress will be preserved.',
      )
    )
      return;
    await this.choose('');
  }
  async empty() {
    await this.choose('/empty');
  }
  private async choose(suffix: string) {
    if (this.busy()) return;
    const state = this.auth.state();
    if (state.kind !== 'authenticated') return;
    const owner = state.workspace.id;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.http.post('/api/research/initialization' + suffix, {}));
      await this.auth.researchReset();
      const next = this.auth.state();
      if (next.kind === 'authenticated' && next.workspace.id === owner)
        await this.router.navigateByUrl('/app/dashboard');
    } catch (error) {
      if (!this.destroy.destroyed && !(error instanceof StaleAuthentication))
        this.error.set(authError(error));
    } finally {
      if (!this.destroy.destroyed) this.busy.set(false);
    }
  }
}
