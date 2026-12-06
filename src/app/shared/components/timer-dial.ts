import { Component, input } from '@angular/core';
@Component({
  selector: 'pq-timer-dial',
  standalone: true,
  host: { '[attr.data-tone]': 'tone()', '[style.--timer-characters]': 'value().length' },
  template: `<svg viewBox="0 0 240 240" aria-hidden="true">
      <circle class="track" cx="120" cy="120" r="108" />
      <circle
        class="indicator"
        cx="120"
        cy="120"
        r="108"
        pathLength="100"
        [attr.stroke-dashoffset]="progress() === null ? 0 : 100 - progress()!"
      />
    </svg>
    <div
      class="timer-value"
      [class.long]="value().length > 5"
      role="timer"
      aria-live="off"
      [attr.aria-label]="label() + ': ' + value()"
    >
      <strong>{{ value() }}</strong><span>{{ label() }}</span>
    </div>`,
  styles: [
    `
      :host {
        --dial-accent: var(--primary);
        container-type: inline-size;
        display: grid;
        place-items: center;
        position: relative;
        width: min(296px, 100%);
        aspect-ratio: 1;
        margin: var(--space-16) auto;
        color: var(--primary-text);
      }
      svg {
        width: 100%;
        height: 100%;
        transform: rotate(-90deg);
      }
      circle {
        fill: none;
        stroke-width: 6;
      }
      .track {
        stroke: var(--border);
      }
      .indicator {
        stroke: var(--dial-accent);
        stroke-dasharray: 100;
        stroke-linecap: round;
        transition: stroke-dashoffset 0.25s;
      }
      .timer-value {
        position: absolute;
        inset: 20% 10%;
        text-align: center;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: var(--space-8);
      }
      :host([data-tone='break']) {
        --dial-accent: var(--accent);
        color: var(--accent);
      }
      strong {
        font-family: 'Space Grotesk', sans-serif;
        font-size: min(60px, calc(120cqi / var(--timer-characters, 5)));
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.04em;
      }
      span {
        font-size: var(--text-caption);
        color: var(--muted);
      }
      @media (prefers-reduced-motion: reduce) {
        .indicator {
          transition: none;
        }
      }
    `,
  ],
})
export class TimerDial {
  readonly tone = input<'focus' | 'break'>('focus');
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly progress = input<number | null>(null);
}
