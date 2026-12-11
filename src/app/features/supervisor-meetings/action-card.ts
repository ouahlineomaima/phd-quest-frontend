import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Progress, Badge } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { Disclosure } from '../../shared/components/disclosure';
import { researchDate } from '../../shared/formatting/research-format';
import type { MeetingAction } from './meeting.models';
@Component({
  selector: 'pq-meeting-action',
  standalone: true,
  imports: [Progress, Badge, RouterLink, Icon, Tooltip, Disclosure],
  template: `<article class="meeting-action">
    <div class="action-heading">
      <div>
        <h3>{{ action().title }}</h3>
        <p class="muted small">
          {{ action().phase === 'pre_meeting' ? 'Preparation' : 'Follow-up' }} /
          {{ action().dueDate ? 'Due ' + date(action().dueDate!) : 'No due date'
          }}{{ action().overdue ? ' / Overdue' : '' }}
        </p>
      </div>
      <pq-badge [tone]="action().status === 'completed' ? 'success' : 'muted'">{{
        action().status.replace('_', ' ')
      }}</pq-badge>
    </div>
    @if (action().meetingTitle) {
      <a
        class="text-link small"
        [routerLink]="['/app/supervisor-meetings', action().meetingId]"
        queryParamsHandling="preserve"
        >{{ action().meetingTitle }}</a
      >
    }
    @if (action().description) {
      <p class="preserve small">{{ action().description }}</p>
    }
    <div class="action-bottom">
      <div class="action-progress">
        @if (action().progress.linked) {
          <span class="small muted"
            >Linked tasks: {{ action().progress.completed }}/{{
              action().progress.total
            }}
            available{{
              action().progress.percentage === null
                ? ''
                : ' / ' + action().progress.percentage + '%'
            }}</span
          >
          @if (action().progress.percentage !== null) {
            <pq-progress
              [value]="action().progress.percentage!"
              label="Linked-task progress, independent of manual status"
            />
          }
        } @else {
          <span class="muted small">No linked tasks / manual action</span>
        }
      </div>
      @if (editable()) {
        <div class="actions">
          @if (action().status !== 'completed') {
            <button
              type="button"
              class="button small"
              [disabled]="busy()"
              (click)="complete.emit(action())"
            >
              <pq-icon name="check" />Complete action
            </button>
          }
          <button
            type="button"
            class="icon-button compact"
            aria-label="Edit meeting action"
            pqTooltip="Edit meeting action"
            [disabled]="busy()"
            (click)="edit.emit(action())"
          >
            <pq-icon name="edit" /></button
          ><button
            type="button"
            class="icon-button compact destructive"
            aria-label="Remove meeting action"
            pqTooltip="Remove meeting action"
            [disabled]="busy()"
            (click)="remove.emit(action())"
          >
            <pq-icon name="trash" />
          </button>
        </div>
      }
    </div>
    @if (action().progress.missing) {
      <p class="warning small">
        {{ action().progress.missing }} linked tasks unavailable. Progress covers available tasks
        only.
      </p>
    }
    @if (action().linkedTasks.length) {
      <details pqDisclosure>
        <summary>Linked tasks ({{ action().linkedTasks.length }})</summary>
        <ul class="pq-disclosure-body">
          @for (task of action().linkedTasks; track task.sourceId) {
            <li>{{ task.title }} / {{ task.missing ? 'Unavailable' : task.status }}</li>
          }
        </ul>
      </details>
    }
    @if (action().meetingArchived) {
      <p class="muted small">Archived meeting / read-only</p>
    }
  </article>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .meeting-action {
        display: grid;
        gap: var(--space-8);
        padding: var(--space-12) var(--space-16);
        border: 1px solid var(--border);
        border-radius: var(--radius-12);
        background: var(--surface);
      }
      .action-heading,
      .action-bottom {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-12);
        flex-wrap: wrap;
      }
      .action-heading > div {
        flex: 1;
        min-width: 0;
      }
      h3 {
        font-size: var(--text-body);
        overflow-wrap: anywhere;
      }
      .preserve {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .action-progress {
        flex: 1;
        min-width: min(180px, 100%);
        display: grid;
        gap: var(--space-4);
      }
      .actions {
        display: flex;
        gap: var(--space-4);
        justify-content: flex-end;
        flex-wrap: wrap;
      }
      ul {
        padding-left: var(--space-32);
        font-size: var(--text-caption);
        color: var(--muted);
      }
      li {
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class ActionCard {
  readonly action = input.required<MeetingAction>();
  readonly editable = input(true);
  readonly busy = input(false);
  readonly edit = output<MeetingAction>();
  readonly remove = output<MeetingAction>();
  readonly complete = output<MeetingAction>();
  readonly date = researchDate;
}
