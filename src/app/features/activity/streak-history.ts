import { Component, effect, inject, signal, untracked } from '@angular/core';
import { ActivityData } from '../../core/services/activity.service';
import { GamificationState } from '../../core/services/gamification.service';
import { researchError } from '../../core/services/research-api';
import { Card, SectionHeading } from '../../shared/components/ui';
import { SectionTabs } from '../../shared/components/section-tabs';
import { Pagination } from '../../shared/components/pagination';
import { researchDate } from '../../shared/formatting/research-format';
import type { StreakHistory as History } from './activity.models';
@Component({
  selector: 'pq-streak-history',
  imports: [Card, SectionHeading, SectionTabs, Pagination],
  template: `<pq-card density="compact"
    ><pq-section-heading title="Streak history" density="compact" />
    @if (data(); as h) {
      @if (h.reconciliationPending) {
        <p class="small" role="status">Updating streak history...</p>
      }
      <section class="current-segment" aria-label="Current streak segment">
        <strong>Current {{ h.current.mode === 'weekly' ? 'weekly' : 'daily' }} segment</strong>
        <p>
          {{ period(h.current.from, h.current.to) }} &middot; {{ h.current.finalCount }}
          {{ h.current.unit }} &middot; Longest {{ h.current.longestCount }} {{ h.current.unit }}
        </p>
      </section>
    }
    <pq-section-tabs
      label="Streak history mode"
      prefix="streak-history"
      [tabs]="tabs"
      [selected]="mode()"
      (chosen)="choose($event)" />
    <section
      [id]="'streak-history-panel-' + mode()"
      role="tabpanel"
      [attr.aria-labelledby]="'streak-history-tab-' + mode()"
      [attr.aria-busy]="loading()"
    >
      @if (loading()) {
        <p class="small" role="status">Loading history...</p>
      }
      @if (error()) {
        <p class="small" role="alert">
          {{ error() }} <button class="text-link" (click)="api.invalidate()">Retry</button>
        </p>
      }
      @if (data(); as h) {
        @for (s of h.items; track s.id) {
          <article class="segment">
            <strong>{{ s.mode === 'weekly' ? 'Weekly' : 'Daily' }} segment</strong>
            <p>{{ period(s.from, s.to) }}</p>
            <p>
              Final {{ s.finalCount }} {{ s.unit }} <span aria-hidden="true">&middot;</span> Longest
              {{ s.longestCount }} {{ s.unit }}
            </p>
          </article>
        } @empty {
          <p class="small muted">No previous {{ mode() }} segments.</p>
        }
        <pq-pagination
          [page]="page()"
          [total]="h.pagination.total"
          [size]="5"
          [sizes]="[5]"
          entity="segments"
          [disabled]="loading()"
          (pageChanged)="page.set($event)"
        />
      }</section
  ></pq-card>`,
  styles: [
    `
      .current-segment {
        margin-block: var(--space-12);
        padding: var(--space-12);
        background: var(--primary-soft);
        border-radius: var(--radius-8);
      }
      .segment {
        padding-block: var(--space-12);
        border-bottom: 1px solid var(--border);
      }
      p {
        font-size: var(--text-caption);
        color: var(--muted);
        margin: var(--space-4) 0;
        line-height: 1.5;
      }
      strong {
        font-size: var(--text-body);
      }
    `,
  ],
})
export class StreakHistory {
  readonly api = inject(ActivityData);
  readonly mode = signal<'daily' | 'weekly'>(
    inject(GamificationState).summary()?.streakMode ?? 'daily',
  );
  readonly page = signal(1);
  readonly data = signal<History | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly tabs = [
    { id: 'daily', label: 'Daily history' },
    { id: 'weekly', label: 'Weekly history' },
  ];
  constructor() {
    effect((onCleanup) => {
      this.api.revision();
      const mode = this.mode(),
        page = this.page();
      const request = untracked(() => {
        this.loading.set(true);
        this.data.set(null);
        this.error.set('');
        return this.api.history(mode, page).subscribe({
          next: (h) => {
            this.data.set(h);
            this.loading.set(false);
          },
          error: (e) => {
            this.error.set(researchError(e));
            this.loading.set(false);
          },
        });
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  choose(mode: string) {
    this.page.set(1);
    this.mode.set(mode === 'weekly' ? 'weekly' : 'daily');
  }
  period(from: string | null, to: string) {
    return (from ? researchDate(from) : 'Start unavailable') + ' - ' + researchDate(to);
  }
}
