import { Component, effect, inject, input, output, signal } from '@angular/core';
import { SocialDialog } from './social-dialog';
import { SocialData } from './social-data';
import type { Profile } from './social.models';
import { METRICS, metricValue } from './social.models';
import { Loading } from '../../shared/components/ui';
import { researchError } from '../../core/services/research-api';
import { NotificationsState } from './notifications-state';
import { RefreshSnapshot, setChanged, accessRevoked } from './silent-refresh';
@Component({
  selector: 'pq-researcher-drawer',
  imports: [SocialDialog, Loading],
  styleUrl: './social.scss',
  template: `<pq-social-dialog
    [drawer]="true"
    eyebrow="Researcher profile"
    [title]="profile()?.displayName || 'Researcher'"
    (closed)="closed.emit()"
  >
    @if (loading()) {
      <pq-loading label="Loading permitted statistics" />
    }
    @if (error()) {
      <p class="social-error" role="alert">{{ error() }}</p>
      <button class="button" (click)="data.refresh()">Check access again</button>
    }
    @if (profile(); as row) {
      <div class="social-stack">
        <div class="social-row">
          <span class="social-avatar">{{ row.avatar.text }}</span>
          <div>
            <h3>{{ row.displayName }}</h3>
            <p class="support">Shared aggregate statistics only</p>
          </div>
        </div>
        <dl class="social-metrics">
          @for (metric of metrics; track metric.value) {
            <div>
              <dt>{{ metric.label }}</dt>
              <dd>{{ value(row.metrics[metric.value], metric.value) }}</dd>
            </div>
          }
          <div>
            <dt>Current streak</dt>
            <dd>{{ value(row.currentStreak, 'streak') }}</dd>
          </div>
          <div>
            <dt>Research level</dt>
            <dd>{{ row.researchLevel ?? 'Unavailable' }}</dd>
          </div>
          <div>
            <dt>Unlocked achievements</dt>
            <dd>{{ row.unlockedAchievements ?? 'Unavailable' }}</dd>
          </div>
        </dl>
      </div>
    }
    <div dialog-actions>
      <button class="button" (click)="closed.emit()">Close</button>
    </div></pq-social-dialog
  >`,
})
export class ResearcherDrawer {
  readonly userId = input.required<string>();
  readonly closed = output<void>();
  readonly data = inject(SocialData);
  private notices = inject(NotificationsState);
  readonly profile = signal<Profile | null>(null);
  readonly error = signal('');
  readonly loading = signal(true);
  readonly metrics = METRICS;
  readonly value = metricValue;
  private snapshot = new RefreshSnapshot();
  constructor() {
    effect((cleanup) => {
      this.data.revision();
      this.notices.stamp();
      const epoch = this.data.epoch;
      const initial = this.snapshot.begin(this.userId());
      this.loading.set(initial);
      const sub = this.data.profile(this.userId()).subscribe({
        next: (r) => {
          if (epoch !== this.data.epoch) return;
          this.snapshot.accept();
          setChanged(this.profile, r);
          this.error.set('');
          this.loading.set(false);
        },
        error: (e: unknown) => {
          if (accessRevoked(e)) this.profile.set(null);
          if (initial || accessRevoked(e)) this.error.set(researchError(e));
          this.loading.set(false);
        },
      });
      cleanup(() => sub.unsubscribe());
    });
  }
}
