import { TaskStatus } from '../../../shared/models/domain.enums';
import { Component, computed, input, output } from '@angular/core';
import { DurationInput } from './duration-input';
import { durationText } from '../models/planning.models';
import type { WorkloadDraft } from '../models/planning.models';
import type { SavedWeeklyPlan } from '../models/weekly-plan.models';
@Component({
  selector: 'pq-workload-editor',
  standalone: true,
  imports: [DurationInput],
  template: `<section class="stack" [attr.aria-label]="'Workload for ' + plan().weekId">
    <h3>{{ plan().title }} / {{ plan().weekId }}</h3>
    <pq-duration-input
      label="Proposed weekly capacity"
      [value]="capacity()"
      [min]="0"
      [max]="10080"
      [shortcuts]="false"
      (changed)="capacityChanged($event)"
    />
    <div class="workload-stats">
      <span
        >Proposed planned workload<strong>{{ text(planned()) }}</strong></span
      ><span
        >{{ remaining() < 0 ? 'Excess workload' : 'Remaining capacity'
        }}<strong [class.warning]="remaining() < 0">{{ text(Math.abs(remaining())) }}</strong></span
      >
    </div>
    <p class="muted small">
      All tasks count, including completed and optional tasks. Only pending estimates can change. XP
      rewards and actual research time are preserved.
    </p>
    <div class="workload-tasks">
      @for (task of plan().tasks; track task.id) {
        <div class="workload-task">
          <div>
            <strong>{{ task.title }}</strong><small
              >{{ task.status }} / {{ task.xpReward }} XP</small
            >
          </div>
          <pq-duration-input
            [label]="'Estimate for ' + task.title"
            [value]="estimate(task.id, task.estimatedMinutes)"
            [shortcuts]="false"
            [disabled]="task.status !== TaskStatus.Pending"
            (changed)="estimateChanged(task.id, $event)"
          />
          @if (task.status !== TaskStatus.Pending) {
            <p class="muted small">Protected estimate: task is no longer pending.</p>
          }
          @if (task.status !== TaskStatus.Pending && hasAdjustment(task.id)) {
            <button type="button" class="button" (click)="removeAdjustment(task.id)">
              Discard draft estimate for this protected task
            </button>
          }
        </div>
      } @empty {
        <p class="muted small">No tasks in this week.</p>
      }
    </div>
  </section>`,
  styles: [
    `
      .workload-stats {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }
      .workload-stats span {
        font-size: 11px;
        color: var(--muted);
      }
      .workload-stats strong {
        display: block;
        font-size: 18px;
        color: var(--text);
        margin-top: 4px;
      }
      .workload-stats .warning {
        color: var(--warning);
      }
      .workload-tasks {
        display: grid;
        gap: 12px;
        max-height: 45vh;
        overflow: auto;
        padding: 2px;
      }
      .workload-task {
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 12px;
        display: grid;
        gap: 10px;
      }
      .workload-task strong {
        font-size: 12px;
        overflow-wrap: anywhere;
      }
      .workload-task small {
        display: block;
        color: var(--muted);
        font-size: 10px;
        margin-top: 4px;
      }
    `,
  ],
})
export class WorkloadEditor {
  readonly TaskStatus = TaskStatus;
  readonly plan = input.required<SavedWeeklyPlan>();
  readonly draft = input<WorkloadDraft | undefined>();
  readonly version = input<string | undefined>();
  readonly changed = output<WorkloadDraft>();
  readonly text = durationText;
  readonly Math = Math;
  readonly capacity = computed(() => this.draft()?.capacityMinutes ?? this.plan().capacityMinutes);
  readonly planned = computed(() =>
    this.plan().tasks.reduce((sum, task) => sum + this.estimate(task.id, task.estimatedMinutes), 0),
  );
  readonly remaining = computed(() => this.capacity() - this.planned());
  estimate(id: string, fallback: number) {
    return this.plan().tasks.find((task) => task.id === id)?.status !== TaskStatus.Pending
      ? fallback
      : (this.draft()?.estimates?.find((entry) => entry.taskId === id)?.estimatedMinutes ??
          fallback);
  }
  hasAdjustment(id: string) {
    return this.draft()?.estimates?.some((entry) => entry.taskId === id) ?? false;
  }
  removeAdjustment(id: string) {
    this.changed.emit({
      ...this.base(),
      estimates: this.draft()?.estimates?.filter((entry) => entry.taskId !== id),
    });
  }
  capacityChanged(capacityMinutes: number) {
    this.changed.emit({ ...this.base(), capacityMinutes });
  }
  estimateChanged(taskId: string, estimatedMinutes: number) {
    const base = this.base();
    this.changed.emit({
      ...base,
      estimates: [
        ...(base.estimates ?? []).filter((entry) => entry.taskId !== taskId),
        { taskId, estimatedMinutes },
      ],
    });
  }
  private base(): WorkloadDraft {
    return {
      ...this.draft(),
      weekId: this.plan().weekId,
      ...(this.version() ? { editVersion: this.version() } : {}),
    };
  }
}
