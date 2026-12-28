import { Component, computed, input, output, signal } from '@angular/core';
import { Icon } from './icon/icon';
import { Popover } from './popover';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}
let nextSelect = 0;
/** Shared single selection: native constraint validation plus the existing accessible popover. */
@Component({
  selector: 'pq-select',
  standalone: true,
  imports: [Icon, Popover],
  template: ` <select
      #native
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      [attr.aria-label]="label()"
      [required]="required()"
      [disabled]="disabled()"
      [value]="value()"
      (focus)="trigger.focus()"
      (change)="changed.emit($any($event.target).value)"
    >
      @for (option of options(); track option.value) {
        <option [value]="option.value" [disabled]="option.disabled">{{ option.label }}</option>
      }
    </select>
    <button
      #trigger
      type="button"
      class="select-trigger"
      [disabled]="disabled()"
      [attr.aria-label]="label() + ': ' + selectedLabel() + (required() ? '. Required' : '')"
      aria-haspopup="menu"
      [attr.aria-expanded]="menu.isOpen()"
      [attr.aria-controls]="id"
      (click)="menu.toggle(trigger)"
      (keydown.arrowdown)="$event.preventDefault(); menu.show(trigger)"
    >
      <span>{{ selectedLabel() }}</span><pq-icon name="chevron-down" />
    </button>
    <div
      [id]="id"
      pqPopover
      pqPopoverKind="menu"
      [pqPopoverMatchWidth]="true"
      #menu="pqPopover"
      class="select-options"
      [attr.aria-label]="label()"
    >
      @if (searchable()) {
        <input
          type="search"
          class="select-search"
          [attr.aria-label]="'Search ' + label()"
          [value]="search()"
          (input)="search.set($any($event.target).value)"
          autocomplete="off"
        />
      }
      @for (option of filtered(); track option.value) {
        <button
          type="button"
          role="menuitemradio"
          [attr.aria-checked]="value() === option.value"
          [disabled]="option.disabled"
          (click)="choose(option.value, native); menu.close(true)"
        >
          {{ option.label }}
        </button>
      }
    </div>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .select-search {
        width: 100%;
        position: sticky;
        top: 0;
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border);
        padding: var(--space-8);
      }
      .select-trigger {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-8);
        width: 100%;
        min-height: var(--control-md, 38px);
        padding: var(--space-8) var(--space-12);
        border: 1px solid var(--border);
        border-radius: var(--radius-8);
        background: var(--surface);
        color: var(--text);
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      .select-trigger span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .select-trigger pq-icon {
        flex-shrink: 0;
      }
      .select-trigger:disabled {
        opacity: 0.55;
        cursor: default;
      }
      .select-trigger[aria-invalid='true'] {
        border-color: var(--destructive);
      }
      .select-options {
        position: fixed;
        inset: auto;
        margin: 0;
        max-height: min(320px, 60vh);
        max-width: calc(100vw - 24px);
        min-width: 200px;
        overflow: auto;
        padding: var(--space-4);
        border: 1px solid var(--border);
        border-radius: var(--radius-8);
        background: var(--surface);
        color: var(--text);
        box-shadow: var(--shadow-popover, 0 8px 30px #0003);
      }
      .select-options button {
        display: block;
        width: 100%;
        border: 0;
        border-radius: var(--radius-6);
        background: transparent;
        color: var(--text);
        text-align: left;
        padding: var(--space-8) var(--space-12);
        font: inherit;
        cursor: pointer;
      }
      .select-options button[aria-checked='true'],
      .select-options button:hover {
        background: var(--primary-soft);
        color: var(--primary-text);
      }
      .select-options button:disabled {
        opacity: 0.5;
      }
      .select-trigger:focus-visible,
      .select-options button:focus-visible {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
      }
    `,
  ],
})
export class Select {
  readonly searchable = input(false);
  readonly search = signal('');
  readonly filtered = computed(() =>
    this.options().filter(
      (o) =>
        !this.searchable() ||
        o.label.toLowerCase().includes(this.search().toLowerCase()) ||
        o.value.toLowerCase().includes(this.search().toLowerCase()),
    ),
  );
  choose(value: string, native: HTMLSelectElement) {
    native.value = value;
    native.dispatchEvent(new Event('change', { bubbles: true }));
  }
  readonly label = input.required<string>();
  readonly value = input('');
  readonly options = input.required<readonly SelectOption[]>();
  readonly disabled = input(false);
  readonly required = input(false);
  readonly changed = output<string>();
  readonly id = `pq-select-${++nextSelect}`;
  readonly selectedLabel = computed(
    () =>
      this.options().find((option) => option.value === this.value())?.label ?? 'Select an option',
  );
}
