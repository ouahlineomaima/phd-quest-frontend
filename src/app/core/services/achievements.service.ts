import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResearchApi, researchError } from './research-api';
import type { Achievement } from './research-api';
import { ToastService } from './toast.service';

/** One collection per authenticated shell. Reads never evaluate or unlock achievements. */
@Injectable()
export class AchievementsState {
  private readonly api = inject(ResearchApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  readonly items = signal<Achievement[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  private baseline: Map<string, boolean> | null = null;
  private queued = false;
  private timer?: ReturnType<typeof setTimeout>;
  private confirmedAt = 0;
  private epoch = 0;

  constructor() {
    this.load();
    const refreshIfStale = () => {
      if (document.visibilityState === 'visible' && Date.now() - this.confirmedAt >= 60000)
        this.load();
    };
    window.addEventListener('focus', refreshIfStale);
    window.addEventListener('online', refreshIfStale);
    document.addEventListener('visibilitychange', refreshIfStale);
    this.destroy.onDestroy(() => {
      clearTimeout(this.timer);
      window.removeEventListener('focus', refreshIfStale);
      window.removeEventListener('online', refreshIfStale);
      document.removeEventListener('visibilitychange', refreshIfStale);
    });
  }

  changed(silent: boolean) {
    if (silent) {
      this.baseline = null;
      this.epoch++;
      this.toasts.clearAchievements();
    }
    this.queued = true;
    clearTimeout(this.timer);
    // Coalesce rapid successful operations, without polling or replaying a mutation.
    this.timer = setTimeout(() => this.drain(), 100);
  }

  private drain() {
    if (!this.queued || this.loading()) return;
    this.queued = false;
    this.load(true);
  }

  load(announce = false) {
    if (this.loading() || this.destroy.destroyed) return;
    announce = announce || this.queued;
    this.queued = false;
    clearTimeout(this.timer);
    const epoch = this.epoch;
    this.loading.set(true);
    this.error.set('');
    this.api
      .get<Achievement[]>('achievements')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (items) => {
          if (epoch === this.epoch) {
            if ((announce || this.queued) && this.baseline)
              for (const item of items)
                if (item.unlockedAt && this.baseline.get(item.code) === false)
                  this.toasts.showAchievement(item);
            this.baseline = new Map(items.map((item) => [item.code, !!item.unlockedAt]));
            this.items.set(items);
            this.confirmedAt = Date.now();
          }
          this.loading.set(false);
          this.drain();
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.loading.set(false);
          this.drain();
        },
      });
  }
}
