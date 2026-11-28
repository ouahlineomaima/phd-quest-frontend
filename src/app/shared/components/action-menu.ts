import { Component, input, output, signal, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { Icon } from './icon/icon';
export interface MenuAction {
  id: string;
  label: string;
  icon: string;
  disabled?: boolean;
  danger?: boolean;
  reason?: string;
}
@Component({
  selector: 'pq-action-menu',
  standalone: true,
  imports: [Icon],
  template: `<button
      #trigger
      type="button"
      class="icon-button action-trigger"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="open()"
      aria-haspopup="menu"
      (click)="toggle()"
    >
      <pq-icon name="more" />
    </button>
    <div
      #menu
      popover="auto"
      role="menu"
      tabindex="-1"
      [attr.aria-label]="label()"
      [style.left.px]="left()"
      [style.top.px]="top()"
      (toggle)="open.set(menu.matches(':popover-open'))"
      (keydown)="key($event)"
      class="action-menu"
    >
      @for (action of actions(); track action.id) {
        <button
          type="button"
          role="menuitem"
          [attr.aria-label]="action.label"
          [attr.aria-description]="action.reason || null"
          [class.danger]="action.danger"
          [disabled]="action.disabled"
          [title]="action.reason || ''"
          (click)="select(action)"
        >
          <pq-icon [name]="action.icon" /><span
            >{{ action.label }}
            @if (action.disabled && action.reason) {
              <small>{{ action.reason }}</small>
            }
          </span>
        </button>
      }
    </div>`,
  styles: [
    `
      .action-trigger {
        width: 30px;
        height: 30px;
        border-color: transparent;
        color: var(--muted);
      }
      .action-menu {
        position: fixed;
        inset: auto;
        margin: 0;
        width: min(245px, calc(100vw - 16px));
        padding: 6px;
        max-height: calc(100dvh - 16px);
        overflow: auto;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        box-shadow: var(--shadow);
        color: var(--text);
      }
      .action-menu button {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 10px;
        border: 0;
        border-radius: 7px;
        text-align: left;
        background: none;
        color: var(--text);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
      }
      .action-menu button:hover {
        background: var(--primary-soft);
      }
      .action-menu button pq-icon {
        width: 16px;
        height: 16px;
        color: var(--primary-text);
      }
      .action-menu .danger,
      .action-menu .danger pq-icon {
        color: var(--warning);
      }
      .action-menu button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .action-menu small {
        display: block;
        font-size: 10px;
        color: var(--muted);
        margin-top: 4px;
      }
    `,
  ],
})
export class ActionMenu {
  readonly label = input('Actions');
  readonly actions = input<MenuAction[]>([]);
  readonly chosen = output<string>();
  readonly open = signal(false);
  readonly left = signal(0);
  readonly top = signal(0);
  private readonly menu = viewChild.required<ElementRef<HTMLDivElement>>('menu');
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  toggle() {
    const menu = this.menu().nativeElement;
    if (menu.matches(':popover-open')) {
      menu.hidePopover();
      return;
    }
    const box = this.trigger().nativeElement.getBoundingClientRect();
    menu.showPopover();
    this.left.set(
      Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, box.right - menu.offsetWidth)),
    );
    this.top.set(Math.max(8, Math.min(innerHeight - menu.offsetHeight - 8, box.bottom + 6)));
    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }
  select(action: MenuAction) {
    this.menu().nativeElement.hidePopover();
    this.trigger().nativeElement.focus();
    this.chosen.emit(action.id);
  }
  key(event: KeyboardEvent) {
    const buttons = [
        ...this.menu().nativeElement.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
      ],
      index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      this.menu().nativeElement.hidePopover();
      this.trigger().nativeElement.focus();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      buttons[
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? buttons.length - 1
            : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      ]?.focus();
    }
  }
}
