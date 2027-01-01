import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ResearchApi, researchError } from '../../core/services/research-api';
import type { WorkloadForecast } from '../../core/models/workload.models';
import { Progress } from './ui';
import { Tooltip } from './tooltip';
import { Icon } from './icon/icon';
import { InlineMessage } from './inline-message';
import { workloadDuration, capacityUsage } from '../formatting/workload-format';

@Component({
  selector: 'pq-workload-overview',
  standalone: true,
  imports: [Progress, Tooltip, Icon, InlineMessage],
  templateUrl: './workload-overview.html',
  styleUrl: './workload-overview.scss',
})
export class WorkloadOverview {
  readonly weekId = input.required<string>();
  readonly version = input('');
  readonly capacityMinutes = input(0);
  readonly estimatedMinutes = input(0);
  readonly actualMinutes = input(0);
  readonly compact = input(false);
  readonly fromPreview = input(false);
  readonly projection = input<WorkloadForecast | null>(null);
  readonly loaded = signal<WorkloadForecast | null>(null);
  readonly error = signal('');
  readonly loading = signal(false);
  private readonly retry = signal(0);
  private readonly api = inject(ResearchApi);
  readonly duration = workloadDuration;
  readonly usage = capacityUsage;
  readonly model = computed(() => (this.fromPreview() ? this.projection() : this.loaded()));
  readonly capacity = computed(() => this.model()?.capacityMinutes ?? this.capacityMinutes());
  readonly estimated = computed(() => this.model()?.estimatedMinutes ?? this.estimatedMinutes());
  readonly actual = computed(() => this.model()?.actualMinutes ?? this.actualMinutes());
  readonly forecast = computed(() => this.model()?.forecastMinutes ?? null);
  readonly estimateOver = computed(() => this.estimated() > this.capacity());
  readonly forecastOver = computed(
    () => this.model()?.warnings.includes('FORECAST_OVER_CAPACITY') ?? false,
  );
  constructor() {
    effect((onCleanup) => {
      const week = this.weekId(),
        preview = this.fromPreview();
      this.version();
      this.retry();
      this.loaded.set(null);
      this.error.set('');
      this.loading.set(false);
      if (preview || !week) return;
      this.loading.set(true);
      const request = untracked(() => this.api.workload({ date: week })).subscribe({
        next: (value) => {
          this.loaded.set(value.plan);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.loading.set(false);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }
  reload() {
    this.retry.update((n) => n + 1);
  }
}
