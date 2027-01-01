import { Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Card, Progress, SectionHeading } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { ResearchApi } from '../../core/services/research-api';
import { privateCallbackActive, watchResearchChanges } from '../../core/auth/research-scope';
import {
  challengeCounter,
  challengeCountdown,
  simpleManual,
  type Challenge,
  type ChallengePage,
} from './challenge.models';
import { calendarDate } from '../../core/services/gamification-calendar';
import { GamificationState } from '../../core/services/gamification.service';
@Component({
  selector: 'pq-challenge-widget',
  standalone: true,
  imports: [RouterLink, Card, Progress, Icon, SectionHeading],
  template: ` <pq-card density="compact"
    ><pq-section-heading density="compact" title="Personal challenges"
      ><a routerLink="/app/challenges" class="text-link">All challenges <pq-icon name="arrow" /></a
    ></pq-section-heading>
    @if (error()) {
      <p class="muted small" role="status">Challenges unavailable.</p>
      <button class="button small" (click)="load()">Retry</button>
    } @else {
      @for (row of data()?.items?.slice(0, 3) ?? []; track row.id) {
        <a class="challenge-mini" routerLink="/app/challenges"
          ><span>{{ row.title }}</span
          ><span class="muted small">{{
            row.status === 'upcoming' ? countdown(row) : counter(row)
          }}</span>
          @if (!simpleManual(row)) {
            <pq-progress
              [value]="(row.progress / row.target) * 100"
              [label]="row.title + ' progress'"
            />
          }
        </a>
      } @empty {
        <p class="muted small">
          {{
            loading() ? 'Loading challenges…' : 'Choose a personal challenge and build momentum.'
          }}
        </p>
      }
    }
  </pq-card>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      h2 {
        display: flex;
        gap: var(--space-8);
        align-items: center;
        font-size: var(--text-body);
      }
      .challenge-mini {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: var(--space-8);
        margin-top: var(--space-16);
        color: var(--text);
        text-decoration: none;
        overflow-wrap: anywhere;
      }
      .challenge-mini pq-progress {
        grid-column: 1/-1;
      }
      p {
        margin-top: var(--space-12);
      }
    `,
  ],
})
export class ChallengeWidget {
  private readonly gamification = inject(GamificationState);
  countdown(row: Challenge) {
    return challengeCountdown(
      row,
      calendarDate(Date.now(), this.gamification.summary()?.timezone ?? 'Africa/Casablanca'),
    );
  }
  readonly counter = challengeCounter;
  readonly simpleManual = simpleManual;
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly alive = privateCallbackActive();
  readonly data = signal<ChallengePage | null>(null);
  readonly error = signal(false);
  readonly loading = signal(false);
  constructor() {
    this.load();
    watchResearchChanges(() => this.load());
  }
  load() {
    if (this.loading() || !this.alive()) return;
    this.loading.set(true);
    this.error.set(false);
    this.api
      .get<ChallengePage>('challenges?tab=active&page=1&pageSize=5')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          if (this.alive()) {
            this.data.set(r);
            this.loading.set(false);
          }
        },
        error: () => {
          if (this.alive()) {
            this.error.set(true);
            this.loading.set(false);
          }
        },
      });
  }
  amount(n: number) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(n);
  }
}
