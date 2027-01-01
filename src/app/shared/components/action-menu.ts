import { Component, input, output, viewChild } from '@angular/core';
import { Icon } from './icon/icon';
import { Popover } from './popover';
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
  imports: [Icon, Popover],
  template: `<button
      #trigger
      type="button"
      class="icon-button action-trigger"
      [attr.aria-label]="label()"
      [attr.aria-expanded]="menu.isOpen()"
      aria-haspopup="menu"
      (click)="menu.toggle(trigger)"
    >
      <pq-icon name="more" />
    </button>
    <div
      pqPopover
      #menu="pqPopover"
      pqPopoverKind="menu"
      [attr.aria-label]="label()"
      class="pq-popover pq-menu action-menu"
    >
      @for (action of actions(); track action.id) {
        <button
          type="button"
          role="menuitem"
          class="pq-menu-item"
          [attr.aria-label]="action.label"
          [attr.aria-description]="action.reason || null"
          [class.destructive]="action.danger"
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
        width: var(--control-sm);
        height: var(--control-sm);
        min-height: var(--control-sm);
        border-color: transparent;
        background: transparent;
        color: var(--text);
      }
      .action-menu {
        --popover-width: 245px;
      }
      small {
        display: block;
        font-size: var(--text-caption);
        color: var(--muted);
        margin-top: var(--space-4);
      }
      @media (pointer: coarse), (max-width: 760px) {
        .action-trigger {
          min-width: var(--control-touch);
          min-height: var(--control-touch);
        }
      }
    `,
  ],
})
export class ActionMenu {
  readonly label = input('Actions');
  readonly actions = input<MenuAction[]>([]);
  readonly chosen = output<string>();
  private readonly menu = viewChild.required<Popover>('menu');
  select(action: MenuAction) {
    this.menu().close(true);
    this.chosen.emit(action.id);
  }
}
