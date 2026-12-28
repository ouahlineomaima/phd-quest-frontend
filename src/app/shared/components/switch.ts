import { Component, input, output } from '@angular/core';

@Component({
  selector: 'pq-switch',
  standalone: true,
  template: `<button
    type="button"
    role="switch"
    class="switch"
    [class.compact]="compact()"
    [attr.aria-checked]="checked()"
    [disabled]="disabled()"
    (click)="toggle()"
  >
    <span class="switch-label">{{ label() }}</span><span class="switch-track" aria-hidden="true"
      ><span class="switch-thumb"></span
    ></span>
  </button>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .switch {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-12);
        min-height: var(--control-touch);
        width: 100%;
        padding: var(--space-4) 0;
        border: 0;
        background: transparent;
        color: var(--text);
        font: inherit;
        font-size: var(--text-caption);
        text-align: left;
        cursor: pointer;
      }
      .switch-label {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .switch.compact {
        width: auto;
        justify-content: flex-start;
        gap: var(--space-8);
      }
      .switch-track {
        box-sizing: border-box;
        display: flex;
        align-items: center;
        flex: none;
        width: 2.375rem;
        height: 1.375rem;
        padding: 2px;
        border: 1px solid var(--muted);
        border-radius: var(--radius-pill);
        background: color-mix(in srgb, var(--muted) 25%, var(--surface-raised));
        transition:
          background var(--motion-fast),
          border-color var(--motion-fast);
      }
      .switch-thumb {
        display: block;
        width: 1rem;
        height: 1rem;
        flex: none;
        border-radius: 50%;
        background: var(--on-primary);
        box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
        transition: transform var(--motion-fast);
      }
      [aria-checked='true'] .switch-track {
        background: var(--button-primary);
        border-color: var(--button-primary);
      }
      [aria-checked='true'] .switch-thumb {
        transform: translateX(1rem);
      }
      .switch:focus-visible {
        outline: 2px solid var(--primary-text);
        outline-offset: 3px;
        border-radius: var(--radius-6);
      }
      .switch:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      @media (prefers-reduced-motion: reduce) {
        .switch-track,
        .switch-thumb {
          transition: none;
        }
      }
      @media (forced-colors: active) {
        .switch-track {
          background: Canvas;
          border-color: ButtonText;
        }
        [aria-checked='true'] .switch-track {
          background: Highlight;
          border-color: Highlight;
        }
        .switch-thumb {
          background: ButtonText;
        }
        [aria-checked='true'] .switch-thumb {
          background: HighlightText;
        }
      }
    `,
  ],
})
export class Switch {
  readonly compact = input(false);
  readonly label = input.required<string>();
  readonly checked = input(false);
  readonly disabled = input(false);
  readonly changed = output<boolean>();
  toggle() {
    if (!this.disabled()) this.changed.emit(!this.checked());
  }
}
