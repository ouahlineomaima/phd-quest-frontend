import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResearchApi, researchError } from '../../core/services/research-api';
import { GamificationState } from '../../core/services/gamification.service';
import { Icon } from '../../shared/components/icon/icon';
import { ToastService } from '../../core/services/toast.service';
import { Card, SectionHeading } from '../../shared/components/ui';
interface Policy {
  mode: 'daily' | 'weekly';
  restDays: number;
  effectiveFrom: string;
  id: string;
}
interface Preferences {
  revision: number;
  weeklyCapacityMinutes: number;
  current: Policy;
  upcoming: Policy | null;
  timezone: string;
}
@Component({
  selector: 'pq-research-preferences',
  imports: [Card, SectionHeading, Icon],
  templateUrl: './research-preferences.html',
  styleUrl: './settings.scss',
})
export class ResearchPreferences {
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly game = inject(GamificationState);
  readonly record = signal<Preferences | null>(null);
  readonly hours = signal(6);
  readonly mode = signal<'daily' | 'weekly'>('daily');
  readonly restDays = signal(0);
  readonly busy = signal(false);
  readonly error = signal('');
  private readonly toasts = inject(ToastService);
  readonly dirty = computed(() => {
    const r = this.record();
    return (
      !!r &&
      (Math.round(this.hours() * 60) !== r.weeklyCapacityMinutes ||
        this.mode() !== (r.upcoming ?? r.current).mode ||
        this.restDays() !== (r.upcoming ?? r.current).restDays)
    );
  });
  discard() {
    const r = this.record();
    if (!r || this.busy()) return;
    this.hours.set(r.weeklyCapacityMinutes / 60);
    this.mode.set((r.upcoming ?? r.current).mode);
    this.restDays.set((r.upcoming ?? r.current).restDays);
    if (!this.blocked()) this.error.set('');
  }
  readableDate(d: string) {
    return new Intl.DateTimeFormat('en', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(d + 'T12:00:00Z'));
  }
  readonly blocked = signal(false);
  constructor() {
    this.load();
  }
  chooseMode(value: string) {
    this.mode.set(value === 'weekly' ? 'weekly' : 'daily');
    this.restDays.set(value === 'weekly' ? 3 : 0);
  }
  load() {
    this.busy.set(true);
    this.error.set('');
    this.api
      .get<Preferences>('research-preferences')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          this.record.set(r);
          this.hours.set(r.weeklyCapacityMinutes / 60);
          this.mode.set((r.upcoming ?? r.current).mode);
          this.restDays.set((r.upcoming ?? r.current).restDays);
          this.busy.set(false);
          this.blocked.set(false);
        },
        error: (e) => {
          this.error.set(researchError(e));
          this.busy.set(false);
        },
      });
  }
  save() {
    const r = this.record();
    if (!r || this.busy() || this.blocked() || !this.dirty()) return;
    const minutes = Math.round(this.hours() * 60);
    if (!Number.isFinite(this.hours()) || minutes < 0 || minutes > 10080) {
      this.error.set('Enter a weekly capacity between 0 and 168 hours.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .change('POST', 'research-preferences', {
        revision: r.revision,
        weeklyCapacityMinutes: minutes,
        mode: this.mode(),
        restDays: this.restDays(),
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.toasts.show('Research preferences saved.', 'success');
          this.game.refresh();
          this.load();
        },
        error: (e) => {
          this.error.set(researchError(e));
          this.busy.set(false);
          this.blocked.set(true);
        },
      });
  }
  cancel() {
    const r = this.record();
    if (!r?.upcoming || this.busy()) return;
    this.busy.set(true);
    this.api
      .change('POST', 'research-preferences/cancel-upcoming', { revision: r.revision })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.toasts.show('Upcoming change cancelled.', 'success');
          this.game.refresh();
          this.load();
        },
        error: (e) => {
          this.error.set(researchError(e));
          this.busy.set(false);
          this.blocked.set(true);
        },
      });
  }
}
