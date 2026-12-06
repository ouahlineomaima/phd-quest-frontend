import { Component, computed, input, output } from '@angular/core';
import { Icon } from './icon/icon';
@Component({
  selector: 'pq-pagination',
  standalone: true,
  imports: [Icon],
  template: `<nav class="pagination" aria-label="List pagination">
    <span role="status"
      >{{ total() ? (page() - 1) * size() + 1 : 0 }}–{{ end() }} of {{ total() }}
      {{ entity() }}</span
    >
    <label
      >Per page<select
        [attr.aria-label]="sizeLabel()"
        [value]="size()"
        (change)="sizeChanged.emit(+$any($event.target).value)"
      >
        @for (option of sizes; track option) {
          <option [value]="option">{{ option }}</option>
        }
      </select></label
    >
    <div class="row">
      <button
        type="button"
        class="icon-button compact"
        aria-label="Previous page"
        [disabled]="page() <= 1"
        (click)="pageChanged.emit(page() - 1)"
      >
        <pq-icon name="chevron-left" />
      </button>
      <span>Page {{ page() }} of {{ pages() }}</span
      ><button
        type="button"
        class="icon-button compact"
        aria-label="Next page"
        [disabled]="page() >= pages()"
        (click)="pageChanged.emit(page() + 1)"
      >
        <pq-icon name="chevron-right" />
      </button>
    </div>
  </nav>`,
  styles: [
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
        gap: var(--space-8);
      }
    `,
  ],
})
export class Pagination {
  readonly entity = input('items');
  readonly sizeLabel = input('Items per page');
  readonly page = input.required<number>();
  readonly size = input.required<number>();
  readonly total = input.required<number>();
  readonly pageChanged = output<number>();
  readonly sizeChanged = output<number>();
  readonly sizes = [10, 20, 50];
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.size())));
  readonly end = computed(() => Math.min(this.total(), this.page() * this.size()));
}
