import { Component, inject, output } from '@angular/core';
import { ThemeService } from '../../core/services/theme.service';
import { Icon } from './icon/icon';

@Component({
  selector: 'pq-theme-switch',
  standalone: true,
  imports: [Icon],
  template: `<button
    class="theme-toggle"
    type="button"
    role="switch"
    aria-label="Dark theme"
    [attr.aria-checked]="theme.theme() === 'dark'"
    (click)="theme.toggle(); toggled.emit()"
  >
    <span class="theme-indicator" aria-hidden="true"></span>
    <pq-icon class="sun" name="sun" /><pq-icon class="moon" name="moon" />
  </button>`,
  styles: [
    `
      :host {
        display: inline-flex;
        flex-shrink: 0;
      }
      .theme-toggle {
        position: relative;
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        align-items: center;
        justify-items: center;
        flex-shrink: 0;
        width: 72px;
        height: var(--control-md, 40px);
        padding: 3px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: var(--background);
        color: var(--muted);
        transition: border-color 200ms ease;
      }
      .theme-toggle:hover {
        border-color: var(--primary-text);
      }
      .theme-toggle:focus-visible {
        outline: 2px solid var(--primary-text);
        outline-offset: 3px;
      }
      .theme-indicator {
        position: absolute;
        inset: 4px auto 4px 4px;
        width: calc(50% - 4px);
        border-radius: inherit;
        background: var(--primary-soft);
        box-shadow: 0 1px 3px #00000014;
        transition: transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1);
      }
      .theme-toggle[aria-checked='true'] .theme-indicator {
        transform: translateX(100%);
      }
      .theme-toggle pq-icon {
        position: relative;
        width: var(--icon-sm, 16px);
        height: var(--icon-sm, 16px);
        transition: color 200ms ease;
      }
      .theme-toggle[aria-checked='true'] .moon,
      .theme-toggle[aria-checked='false'] .sun {
        color: var(--primary-text);
      }

      @media (pointer: coarse), (max-width: 760px) {
        .theme-toggle {
          height: var(--control-touch, 44px);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
          transition: none !important;
        }
      }
    `,
  ],
})
export class ThemeSwitch {
  readonly theme = inject(ThemeService);
  readonly toggled = output<void>();
}
