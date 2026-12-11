import { Component, computed, input, output } from '@angular/core';
import { Icon } from './icon/icon';
@Component({
  selector: 'pq-pagination',
  standalone: true,
  imports: [Icon],
  host: { '[hidden]': 'total() === 0' },
  template: `<nav class="pagination" aria-label="List pagination">
    <span role="status"
      >{{ total() ? (current() - 1) * pageSize() + 1 : 0 }}–{{ end() }} of {{ total() }}
      {{ entity() }}</span
    >
    @if (sizes().length > 1) {
      <label
        >Per page<select
          [attr.aria-label]="sizeLabel()"
          [value]="pageSize()"
          [disabled]="disabled()"
          (change)="sizeChanged.emit(+$any($event.target).value)"
        >
          @for (option of sizes(); track option) {
            <option [value]="option">{{ option }}</option>
          }
        </select></label
      >
    }
    <div class="row">
      <button
        type="button"
        class="icon-button compact"
        aria-label="Previous page"
        [disabled]="disabled() || current() <= 1"
        (click)="pageChanged.emit(current() - 1)"
      >
        <pq-icon name="chevron-left" />
      </button>
      @for (number of numbers(); track number) {
        <button
          type="button"
          class="page-number"
          [class.near]="number >= current() - 1 && number <= current() + 1"
          [attr.aria-label]="'Go to page ' + number"
          [attr.aria-current]="number === current() ? 'page' : null"
          [disabled]="disabled()"
          (click)="number !== current() && pageChanged.emit(number)"
        >
          {{ number }}
        </button>
      }
      <span class="page-count">Page {{ current() }} of {{ pages() }}</span>
      <button
        type="button"
        class="icon-button compact"
        aria-label="Next page"
        [disabled]="disabled() || current() >= pages()"
        (click)="pageChanged.emit(current() + 1)"
      >
        <pq-icon name="chevron-right" />
      </button>
    </div>
  </nav>`,
  styles: [
    ':host([hidden]){display:none}',
    `
      .pagination {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-12);
        flex-wrap: wrap;
        padding-block: var(--space-12);
        font-size: var(--text-caption);
        color: var(--muted);
      }
      label {
        display: flex;
        align-items: center;
        gap: var(--space-8);
      }
      select {
        width: auto;
        min-height: var(--control-sm);
        padding-block: var(--space-4);
      }
      .row {
        gap: var(--space-4);
      }
      .page-number {
        min-width: var(--control-sm);
        min-height: var(--control-sm);
        border: 1px solid transparent;
        border-radius: var(--radius-6);
        background: transparent;
        color: var(--muted);
        font: inherit;
        cursor: pointer;
      }
      .page-number[aria-current='page'] {
        background: var(--primary-soft);
        color: var(--primary-text);
        border-color: var(--primary);
      }
      .page-number:disabled {
        opacity: 0.5;
        cursor: wait;
      }
      .page-count {
        margin-inline: var(--space-4);
      }
      @media (max-width: 600px) {
        .page-count,
        .page-number:not(.near) {
          display: none;
        }
        .page-number,
        select,
        .icon-button {
          min-height: var(--control-touch);
          min-width: var(--control-touch);
        }
      }
    `,
  ],
})
export class Pagination {
  readonly entity = input('items');
  readonly sizeLabel = input('Items per page');
  readonly page = input(1);
  readonly size = input(10);
  readonly disabled = input(false);
  readonly total = input.required<number>();
  readonly pageChanged = output<number>();
  readonly sizeChanged = output<number>();
  readonly sizes = input<readonly number[]>([10, 20, 50]);
  readonly pageSize = computed(() =>
    this.sizes().includes(this.size()) ? this.size() : this.sizes()[0] || 10,
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly current = computed(() =>
    Math.max(1, Math.min(Number.isInteger(this.page()) ? this.page() : 1, this.pages())),
  );
  readonly end = computed(() => Math.min(this.total(), this.current() * this.pageSize()));
  readonly numbers = computed(() => {
    const start = Math.max(1, Math.min(this.current() - 2, this.pages() - 4));
    return Array.from({ length: Math.min(5, this.pages()) }, (_, index) => start + index);
  });
}
