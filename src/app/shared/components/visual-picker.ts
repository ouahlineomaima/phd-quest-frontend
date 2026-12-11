import { Component, input, output } from '@angular/core';
import { Icon } from './icon/icon';
@Component({
  selector: 'pq-visual-picker',
  standalone: true,
  imports: [Icon],
  template: `<div class="options" role="group" [attr.aria-label]="label()">
    @for (option of options(); track option) {
      <button
        type="button"
        class="choice"
        [disabled]="disabled()"
        [attr.aria-label]="option"
        [attr.aria-pressed]="value() === option"
        [attr.data-color]="kind() === 'color' ? option : null"
        (click)="changed.emit(option)"
      >
        @if (kind() === 'icon') {
          <pq-icon [name]="option" />
        } @else {
          <span class="swatch" aria-hidden="true"></span>
        }
        <span>{{ option }}</span>
      </button>
    }
  </div>`,
  styles: [
    `
      .options {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-8);
      }
      .choice {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        border: 1px solid var(--border);
        border-radius: var(--radius-8);
        background: var(--surface);
        color: var(--text);
        padding: var(--space-8);
        min-height: var(--control-touch);
        font-size: var(--text-caption);
      }
      .choice[aria-pressed='true'] {
        border-color: var(--primary);
        background: var(--primary-soft);
        box-shadow: 0 0 0 1px var(--primary);
      }
      pq-icon,
      .swatch {
        width: 20px;
        height: 20px;
      }
      .swatch {
        border-radius: 50%;
        background: var(--primary);
      }
      [data-color='cyan'] .swatch {
        background: var(--accent);
      }
      [data-color='gold'] .swatch {
        background: var(--xp-gold);
      }
      [data-color='green'] .swatch {
        background: var(--success);
      }
    `,
  ],
})
export class VisualPicker {
  readonly options = input<readonly string[]>([]);
  readonly value = input('');
  readonly kind = input<'icon' | 'color'>('icon');
  readonly label = input.required<string>();
  readonly disabled = input(false);
  readonly changed = output<string>();
}
