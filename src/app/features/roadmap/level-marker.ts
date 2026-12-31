import { Component, computed, input, output } from '@angular/core';
import type { ResearchLevel } from '../../core/services/research-api';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { markerStatus } from './adventure-layout';
import { researchDate } from '../../shared/formatting/research-format';
import type { MarkerDeadline } from './adventure-layout';
@Component({
  selector: 'pq-level-marker',
  standalone: true,
  imports: [Icon, Tooltip],
  template: ` <button
    type="button"
    class="adventure-marker"
    [attr.data-status]="level().status"
    [attr.data-revalidation]="level().needsRevalidation || null"
    [attr.data-deadline]="deadline()"
    [disabled]="disabled()"
    [attr.aria-current]="level().status === 'current' ? 'step' : null"
    [attr.aria-label]="name()"
    [attr.aria-description]="label()"
    [pqTooltip]="label()"
    (click)="opened.emit(level())"
  >
    @if (level().needsRevalidation) {
      <pq-icon name="refresh" />
    } @else if (level().status === 'completed') {
      <pq-icon name="check" />
    } @else if (level().status === 'locked') {
      <pq-icon name="lock" />
    } @else {
      <span>{{ level().displayNumber ?? level().levelNumber }}</span>
    }
    <span class="deadline-badge" aria-hidden="true"><pq-icon name="clock" /></span>
  </button>`,
  styles: [
    `
      :host {
        display: block;
        width: 48px;
        height: 48px;
        position: relative;
        z-index: 4;
      }
      .adventure-marker {
        width: 48px;
        height: 48px;
        display: grid;
        place-items: center;
        border: 3px solid #a8a6ca;
        border-radius: 50%;
        background: linear-gradient(145deg, #35394f, #161b30);
        color: #f6f3ff;
        box-shadow:
          0 4px 8px #090b2080,
          inset 0 1px 4px #ffffff20;
        cursor: pointer;
        font:
          700 20px 'Space Grotesk',
          sans-serif;
        position: relative;
      }
      .adventure-marker pq-icon {
        width: 21px;
        height: 21px;
      }
      .adventure-marker[data-status='current'] {
        border-color: #d5b5ff;
        background: radial-gradient(circle at 40% 30%, #b174ff, #6535ba 80%);
        box-shadow:
          0 0 0 5px #a976ed30,
          0 0 22px #b583ff99,
          inset 0 1px 6px #fff5;
      }
      .adventure-marker[data-status='completed'] {
        border-color: #9ce8c3;
        background: linear-gradient(145deg, #306451, #153d39);
        color: #bcffdb;
      }
      .adventure-marker[data-revalidation='true'] {
        border-color: #f0d395;
        background: linear-gradient(145deg, #76603e, #3b3440);
        color: #ffdf9d;
      }
      .adventure-marker[data-status='locked'] {
        color: #d4d7ed;
        border-color: #777d9d;
      }
      .adventure-marker:hover {
        filter: brightness(1.15);
        transform: translateY(-2px);
      }
      .adventure-marker:focus-visible {
        outline: 3px solid var(--accent);
        outline-offset: 6px;
      }
      .adventure-marker:disabled {
        cursor: wait;
        opacity: 0.7;
      }
      .deadline-badge {
        position: absolute;
        right: -6px;
        bottom: -5px;
        display: grid;
        place-items: center;
        width: 23px;
        height: 23px;
        border-radius: 50%;
        background: #8a5c12;
        border: 2px solid #ffe0a1;
        color: white;
      }
      [data-deadline='none'] .deadline-badge {
        display: none;
      }
      .deadline-badge pq-icon {
        width: 13px;
        height: 13px;
      }
      [data-deadline='upcoming'] {
        outline: 2px solid #f3bd57;
        outline-offset: 3px;
      }
      [data-deadline='overdue'] {
        --deadline-color: #d69b36;
      }
      [data-deadline='overdue'] .deadline-badge {
        background: #88621f;
        border-color: #eac77f;
      }
      @media (prefers-reduced-motion: reduce) {
        .adventure-marker:hover {
          transform: none;
        }
      }
    `,
  ],
})
export class LevelMarker {
  readonly level = input.required<ResearchLevel>();
  readonly deadline = input<MarkerDeadline>('none');
  readonly disabled = input(false);
  readonly opened = output<ResearchLevel>();
  readonly name = computed(
    () => `Level ${this.level().displayNumber ?? this.level().levelNumber}: ${this.level().title}`,
  );
  readonly label = computed(
    () =>
      `${this.name()}. ${markerStatus(this.level())}${this.level().targetDate ? '. Due ' + researchDate(this.level().targetDate!) : ''}${this.deadline() === 'none' ? '' : this.deadline() === 'upcoming' ? '. Upcoming deadline' : '. Overdue'}`,
  );
}
