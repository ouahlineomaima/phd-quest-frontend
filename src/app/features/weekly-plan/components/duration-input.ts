import { Component, computed, input, output } from '@angular/core';
import { durationText } from '../models/planning.models';
@Component({
  selector: 'pq-duration-input',
  standalone: true,
  template: `<fieldset [disabled]="disabled()">
    <legend>{{ label() }}</legend>
    <div class="duration-fields">
      <label
        >Hours<input
          type="number"
          min="0"
          [max]="maxHours()"
          step="1"
          required
          [value]="hours()"
          (input)="hoursChanged($event)"
      /></label>
      <label
        >Minutes<input
          type="number"
          min="0"
          max="59"
          step="1"
          required
          [value]="minutes()"
          (input)="minutesChanged($event)"
      /></label>
      <strong>{{ text(value()) }} total</strong>
    </div>
    @if (shortcuts() && !disabled()) {
      <div class="shortcuts" aria-label="Duration shortcuts">
        @for (minutes of [15, 30, 45, 60, 90, 120]; track minutes) {
          <button
            type="button"
            class="button"
            [attr.aria-pressed]="value() === minutes"
            (click)="changed.emit(minutes)"
          >
            {{ text(minutes) }}
          </button>
        }
      </div>
    }
    @if (value() < min() || value() > max() || !valid()) {
      <p role="alert" class="field-error">Use {{ min() }}–{{ max() }} whole minutes.</p>
    }
  </fieldset>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      fieldset {
        border: 0;
        padding: 0;
        margin: 0;
        min-width: 0;
      }
      legend {
        font-size: 11px;
        font-weight: 600;
        margin-bottom: 8px;
      }
      .duration-fields {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .duration-fields label {
        flex: 1;
        min-width: 75px;
      }
      .duration-fields strong {
        font-size: 11px;
        color: var(--muted);
      }
      .shortcuts {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 8px;
      }
      .shortcuts .button {
        font-size: 10px;
        min-height: 30px;
        padding: 5px 9px;
      }
      .shortcuts [aria-pressed='true'] {
        border-color: var(--primary);
        color: var(--primary-text);
      }
      .field-error {
        color: var(--warning);
        font-size: 11px;
        margin-top: 6px;
      }
    `,
  ],
})
export class DurationInput {
  readonly value = input.required<number>();
  readonly label = input('Estimated duration');
  readonly disabled = input(false);
  readonly shortcuts = input(true);
  readonly min = input(1);
  readonly max = input(1440);
  readonly changed = output<number>();
  readonly text = durationText;
  readonly hours = computed(() => Math.floor(this.value() / 60));
  readonly minutes = computed(() => this.value() % 60);
  readonly maxHours = computed(() => Math.floor(this.max() / 60));
  readonly valid = computed(() => Number.isInteger(this.value()));
  hoursChanged(event: Event) {
    this.changed.emit(Number((event.target as HTMLInputElement).value) * 60 + this.minutes());
  }
  minutesChanged(event: Event) {
    this.changed.emit(this.hours() * 60 + Number((event.target as HTMLInputElement).value));
  }
}
