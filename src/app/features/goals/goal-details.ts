import { ToastService } from '../../core/services/toast.service';
import { Component, DestroyRef, effect, inject, untracked, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResearchApi } from '../../core/services/research-api';
import type { Goal } from '../../core/services/research-api';
import { PlanningApi, watchPlanningChanges } from '../weekly-plan/services/planning-api';
import { goalPeriod } from './goal.models';
import { Icon } from '../../shared/components/icon/icon';
import { Disclosure } from '../../shared/components/disclosure';
@Component({
  selector: 'pq-goal-details',
  standalone: true,
  imports: [Icon, Disclosure],
  template: `<dialog
    #dialog
    class="pq-modal"
    aria-labelledby="goal-detail-title"
    (cancel)="close($event)"
  >
    @if (planning.details(); as goal) {
      <header class="pq-modal-header">
        <h2 id="goal-detail-title">Goal details</h2>
        <button type="button" class="icon-button" aria-label="Close goal details" (click)="close()">
          <pq-icon name="close" />
        </button>
      </header>
      <div class="pq-modal-body stack">
        <h3>{{ goal.title }}</h3>
        <p class="muted small">{{ period(goal) }}</p>
        <p class="description">{{ goal.description || 'No description added.' }}</p>
        @if (goal.deliverable) {
          <section>
            <h4>Expected deliverable</h4>
            <p>{{ goal.deliverable }}</p>
          </section>
        }
        <p class="muted small">
          {{ goal.completedAt ? 'Validated ' + goal.completedAt : 'Not yet validated'
          }}{{ goal.firstCompletedAt ? ' · First validation ' + goal.firstCompletedAt : '' }}
        </p>
        <section>
          <h4>Contributing tasks</h4>
          @for (task of goal.linkedTasks || []; track task.sourceId) {
            <p class="small">{{ task.title }} · {{ task.date }} · {{ task.status }}</p>
          } @empty {
            <p class="muted small">No task contributions. This goal is managed manually.</p>
          }
        </section>
        @if (goal.migrationSources?.length) {
          <details pqDisclosure>
            <summary>Preserved legacy history</summary>
            <div class="pq-disclosure-body">
              @for (
                source of goal.migrationSources;
                track source.planId + ':' + source.objectiveId
              ) {
                <p class="small">
                  {{ source.title }} · Week {{ source.weekId }} ·
                  {{
                    source.validatedAt
                      ? 'Validated ' + source.validatedAt
                      : 'Not validated at migration'
                  }}
                </p>
                @if (source.description) {
                  <p>{{ source.description }}</p>
                }
                @if (source.deliverable) {
                  <p>{{ source.deliverable }}</p>
                }
              }
            </div>
          </details>
        }
      </div>
      <footer class="pq-modal-footer">
        @if (goal.status !== 'archived') {
          <button class="button" (click)="edit(goal)">Edit goal and activities</button
          ><button class="button" (click)="edit(goal, true)">Link activities</button
          ><button
            class="button primary"
            (click)="action(goal, goal.completedAt ? 'reopen' : 'complete')"
          >
            {{ goal.completedAt ? 'Reopen goal' : 'Validate goal' }}</button
          ><button class="button" (click)="action(goal, 'archive')">Archive goal</button>
        }
      </footer>
    }
  </dialog>`,
  styles: [
    `
      :host {
        display: contents;
      }
      dialog {
        --modal-width: 680px;
      }
      h2 {
        font-size: 21px;
      }
      h3 {
        font-size: 17px;
        overflow-wrap: anywhere;
      }
      h4 {
        font-size: 12px;
        margin-bottom: 10px;
      }
      p {
        font-size: 12px;
        line-height: 1.7;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      section {
        border-top: 1px solid var(--border);
        padding-top: 14px;
      }
      .description {
        color: var(--muted);
      }
    `,
  ],
})
export class GoalDetails {
  readonly planning = inject(PlanningApi);
  private readonly api = inject(ResearchApi);
  private readonly toasts = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  readonly period = goalPeriod;
  private opener: HTMLElement | null = null;
  constructor() {
    effect(() => {
      const goal = this.planning.details();
      untracked(() => {
        const dialog = this.dialog()?.nativeElement;
        if (!dialog) return;
        if (goal && !dialog.open) {
          this.opener =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          dialog.showModal();
        } else if (!goal) dialog.close();
      });
    });
    watchPlanningChanges(() => {
      const id = this.planning.details()?.id;
      if (id)
        this.api
          .get<Goal[]>('goals')
          .pipe(takeUntilDestroyed(this.destroy))
          .subscribe({
            next: (goals) =>
              this.planning.details.set(goals.find((goal) => goal.id === id) ?? null),
            error: () =>
              this.toasts.show(
                'Goal details could not refresh. Reopen the details to try again.',
                'error',
              ),
          });
    });
  }
  close(event?: Event) {
    event?.preventDefault();
    this.dialog()?.nativeElement.close();
    this.planning.details.set(null);
    if (this.opener?.isConnected) this.opener.focus();
  }
  edit(goal: Goal, linksOnly = false) {
    this.close();
    this.planning.open('edit-goal', { goal, linksOnly });
  }
  action(goal: Goal, goalAction: 'complete' | 'reopen' | 'archive') {
    this.close();
    this.planning.open('goal-action', { goal, goalAction });
  }
}
