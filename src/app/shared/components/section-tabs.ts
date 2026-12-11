import { Component, input, output } from '@angular/core';
export interface SectionTab {
  id: string;
  label: string;
}
@Component({
  selector: 'pq-section-tabs',
  standalone: true,
  template: `<div class="section-tabs" role="tablist" [attr.aria-label]="label()">
    @for (tab of tabs(); track tab.id) {
      <button
        type="button"
        role="tab"
        [id]="prefix() + '-tab-' + tab.id"
        [attr.aria-controls]="prefix() + '-panel-' + tab.id"
        [attr.aria-selected]="selected() === tab.id"
        [attr.tabindex]="selected() === tab.id ? 0 : -1"
        [disabled]="disabled()"
        (click)="chosen.emit(tab.id)"
        (keydown)="navigate($event, tab.id)"
      >
        {{ tab.label }}
      </button>
    }
  </div>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .section-tabs {
        display: flex;
        gap: var(--space-4);
        border-bottom: 1px solid var(--border);
        overflow-x: auto;
      }
      button {
        flex: 1 0 auto;
        min-height: var(--control-touch);
        padding: var(--space-8) var(--space-16);
        border: 0;
        border-bottom: 2px solid transparent;
        background: transparent;
        color: var(--muted);
        font: inherit;
        font-size: var(--text-body);
        white-space: nowrap;
        cursor: pointer;
      }
      button[aria-selected='true'] {
        border-bottom-color: var(--primary);
        color: var(--primary-text);
        font-weight: 600;
      }
      button:disabled {
        opacity: 0.5;
        cursor: wait;
      }
    `,
  ],
})
export class SectionTabs {
  readonly tabs = input<readonly SectionTab[]>([]);
  readonly selected = input.required<string>();
  readonly label = input('Sections');
  readonly prefix = input.required<string>();
  readonly disabled = input(false);
  readonly chosen = output<string>();
  navigate(event: KeyboardEvent, id: string) {
    if (event.altKey || event.ctrlKey || event.metaKey || this.disabled()) return;
    const index = this.tabs().findIndex((t) => t.id === id),
      last = this.tabs().length - 1;
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % (last + 1)
        : event.key === 'ArrowLeft'
          ? (index + last) % (last + 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : -1;
    if (next < 0) return;
    event.preventDefault();
    this.chosen.emit(this.tabs()[next].id);
    requestAnimationFrame(() => {
      const parent = (event.target as HTMLElement).parentElement;
      parent?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    });
  }
}
