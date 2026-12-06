import { Component, input, output } from '@angular/core';
export interface StatusChoice {
  value: string;
  label: string;
}
@Component({
  selector: 'pq-status-chips',
  standalone: true,
  template: `<div class="status-chips" role="group" [attr.aria-label]="label()">
    @for (option of options(); track option.value) {
      <button
        type="button"
        [attr.aria-pressed]="value() === option.value"
        [disabled]="disabled()"
        (click)="changed.emit(option.value)"
      >
        {{ option.label }}
      </button>
    }
  </div>`,
  styles: [
    `
      .status-chips {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--space-4);
      }
      button {
        min-height: var(--control-sm);
        padding: var(--space-4) var(--space-12);
        border: 1px solid var(--border);
        border-radius: var(--radius-pill);
        font: inherit;
        font-size: var(--text-caption);
        background: var(--surface);
        color: var(--muted);
        cursor: pointer;
      }
      button[aria-pressed='true'] {
        border-color: var(--primary);
        background: var(--primary-soft);
        color: var(--primary-text);
        font-weight: 600;
      }
      button:disabled {
        opacity: 0.5;
      }
      @media (pointer: coarse), (max-width: 760px) {
        button {
          min-height: var(--control-touch);
        }
      }
    `,
  ],
})
export class StatusChips {
  readonly options = input<readonly StatusChoice[]>([]);
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly changed = output<string>();
}
