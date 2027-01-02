import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ResearchApi, researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
import { watchResearchChanges } from '../../core/auth/research-scope';
import { Badge, Card, Loading, Stat } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import type { MetricPreview } from '../../shared/models/preview.models';
import { InlineMessage } from '../../shared/components/inline-message';
import { REFLECTIONS, reviewAnswers } from './models/weekly-review.models';
import type { ReflectionKey, WeeklyReview as Review } from './models/weekly-review.models';
import { durationText } from './models/planning.models';

@Component({
  selector: 'pq-weekly-review',
  imports: [RouterLink, DatePipe, Badge, Card, Loading, Stat, Icon, InlineMessage],
  templateUrl: './weekly-review.html',
  styleUrl: './weekly-review.scss',
})
export class WeeklyReview {
  private readonly api = inject(ResearchApi);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private request?: Subscription;
  id = '';
  readonly review = signal<Review | null>(null);
  readonly answers = signal<ReturnType<typeof reviewAnswers> | null>(null);
  readonly editing = signal(false);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly uncertain = signal(false);
  readonly fields = REFLECTIONS;
  readonly ratings = [1, 2, 3, 4, 5];
  readonly metrics = computed<MetricPreview[]>(() => {
    const summary = this.review()?.summary;
    if (!summary) return [];
    return [
      {
        label: 'Completed tasks',
        value: `${summary.completedTasks} / ${summary.totalTasks}`,
        icon: 'check',
        tone: 'success',
        note: '',
      },
      {
        label: 'Weekly earned XP',
        value: `${summary.earnedXp} XP`,
        icon: 'sparkles',
        tone: 'gold',
        note: '',
      },
      {
        label: 'Validated weekly goals',
        value: `${summary.validatedGoals} / ${summary.totalGoals}`,
        icon: 'target',
        tone: 'primary',
        note: '',
      },
      {
        label: 'Estimated workload',
        value: durationText(summary.estimatedMinutes),
        icon: 'clock',
        tone: 'primary',
        note: '',
      },
      {
        label: 'Actual workload',
        value: durationText(summary.actualMinutes),
        icon: 'timer',
        tone: 'accent',
        note: '',
      },
      {
        label: 'Active research days',
        value: `${summary.activeDays} / 7`,
        icon: 'calendar',
        tone: 'success',
        note: '',
      },
    ];
  });
  readonly dirty = computed(() => {
    const review = this.review(),
      answers = this.answers();
    return (
      !!review && !!answers && JSON.stringify(answers) !== JSON.stringify(reviewAnswers(review))
    );
  });
  readonly readonly = computed(() => this.review()?.status === 'completed' && !this.editing());
  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.request?.unsubscribe();
      this.id = params.get('id')!;
      this.review.set(null);
      this.answers.set(null);
      this.editing.set(false);
      this.loading.set(false);
      this.uncertain.set(false);
      this.load();
    });
    watchResearchChanges(() => {
      if (!this.busy() && !this.loading() && !this.dirty() && !this.editing() && !this.uncertain())
        this.load();
    });
  }
  canLeave() {
    return !this.busy() && (!this.dirty() || window.confirm('Discard unsaved review changes?'));
  }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.dirty() || this.busy()) event.preventDefault();
  }
  private accept(review: Review) {
    this.review.set(review);
    this.answers.set(reviewAnswers(review));
    this.editing.set(false);
    this.uncertain.set(false);
  }
  load() {
    if (
      this.busy() ||
      this.loading() ||
      (this.dirty() && !window.confirm('Discard changes and reload this review?'))
    )
      return;
    this.loading.set(true);
    this.error.set('');
    this.request = this.api
      .get<Review>(`weekly-plans/${this.id}/review`)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (review) => {
          this.accept(review);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.loading.set(false);
        },
      });
  }
  answer(key: ReflectionKey, event: Event) {
    const current = this.answers();
    if (current)
      this.answers.set({
        ...current,
        reflections: { ...current.reflections, [key]: (event.target as HTMLTextAreaElement).value },
      });
  }
  rate(satisfaction: number | null) {
    const current = this.answers();
    if (current) this.answers.set({ ...current, satisfaction });
  }
  cancel() {
    const review = this.review();
    if (review && !this.busy()) this.accept(review);
    this.error.set('');
  }
  save(action: 'draft' | 'complete' | 'edit') {
    const review = this.review(),
      answers = this.answers();
    if (!review || !answers || this.busy() || this.loading() || this.uncertain()) return;
    this.busy.set(true);
    this.error.set('');
    this.api
      .change<Review>('POST', `weekly-plans/${this.id}/review`, {
        ...answers,
        action,
        revision: review.revision,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          this.accept(saved);
          this.busy.set(false);
          this.toast.show(
            action === 'complete'
              ? 'Weekly review completed.'
              : action === 'edit'
                ? 'Weekly review updated.'
                : 'Weekly review draft saved.',
            'success',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.uncertain.set(true);
          this.error.set(
            researchError(error) + ' Reload the review to check its saved state before continuing.',
          );
        },
      });
  }
}
