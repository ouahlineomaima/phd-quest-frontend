import {
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, from, toArray } from 'rxjs';
import { ResourceData } from './resource-data';
import { Select } from '../../shared/components/select';
import { emptyPage, resourceIcon } from './resource.models';
import type { ResourceRecord, ResourceTarget } from './resource.models';
import { Icon } from '../../shared/components/icon/icon';
import { Pagination } from '../../shared/components/pagination';
import { Loading } from '../../shared/components/ui';
import { Switch } from '../../shared/components/switch';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
@Component({
  selector: 'pq-resource-picker',
  standalone: true,
  imports: [Icon, Pagination, Loading, Switch, Select],
  templateUrl: './resource-picker.html',
  styleUrl: './resource-ui.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class ResourcePicker {
  readonly target = input.required<ResourceTarget>();
  readonly closed = output<void>();
  readonly saved = output<void>();
  readonly create = output<void>();
  readonly data = inject(ResourceData);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly result = signal(emptyPage<ResourceRecord>());
  readonly selected = signal(new Map<string, ResourceRecord>());
  readonly query = signal('');
  readonly category = signal('');
  readonly status = signal('active');
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly allowArchived = signal(false);
  readonly archivedSelection = computed(() =>
    [...this.selected().values()].filter((row) => row.archivedAt),
  );
  readonly icon = resourceIcon;
  readonly categoryOptions = computed(() => [
    { value: '', label: 'All categories' },
    ...this.data
      .selectorCategories()
      .map((row) => ({ value: row.id, label: row.name + (row.archivedAt ? ' (archived)' : '') })),
  ]);
  private sequence = 0;
  readonly increment = (value: number) => value + 1;
  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
    effect((cleanup) => {
      this.data.revision();
      const query = this.query(),
        categoryId = this.category(),
        status = this.status(),
        page = this.page();
      const sequence = ++this.sequence;
      this.loading.set(true);
      this.error.set('');
      const timer = setTimeout(
        () => {
          this.data
            .loadCategories()
            .pipe(takeUntilDestroyed(this.destroy))
            .subscribe({ error: (error: unknown) => this.error.set(researchError(error)) });
          const subscription = this.data
            .list({ search: query, categoryId, status, page, pageSize: 5 })
            .subscribe({
              next: (result) => {
                if (sequence !== this.sequence) return;
                this.result.set(result);
                this.loading.set(false);
                if (!result.items.length && page > 1)
                  this.page.set(Math.max(1, result.pagination.totalPages));
              },
              error: (error: unknown) => {
                if (sequence === this.sequence) {
                  this.error.set(researchError(error));
                  this.loading.set(false);
                }
              },
            });
          cleanup(() => subscription.unsubscribe());
        },
        query ? 180 : 0,
      );
      cleanup(() => {
        clearTimeout(timer);
        this.sequence++;
      });
    });
  }
  filter(kind: 'search' | 'category' | 'status', event: Event | string) {
    const value = typeof event === 'string' ? event : (event.target as HTMLInputElement).value;
    if (kind === 'search') this.query.set(value);
    else if (kind === 'category') this.category.set(value);
    else this.status.set(value);
    this.page.set(1);
  }
  toggle(row: ResourceRecord) {
    this.selected.update((selected) => {
      const next = new Map(selected);
      if (next.has(row.id)) next.delete(row.id);
      else next.set(row.id, row);
      return next;
    });
  }
  save() {
    if (
      this.busy() ||
      !this.selected().size ||
      (this.archivedSelection().length && !this.allowArchived())
    )
      return;
    this.busy.set(true);
    this.error.set('');
    from([...this.selected().values()])
      .pipe(
        concatMap((row) => this.data.link(row.id, this.target(), this.allowArchived())),
        toArray(),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.selected.set(new Map());
          this.toast.show('Resource links saved.', 'success');
          this.saved.emit();
          this.dialog().nativeElement.close();
          this.closed.emit();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(
            researchError(error) +
              ' Some links may already be saved. Review the activity before saving again; existing links are idempotent.',
          );
        },
      });
  }
  close(create = false) {
    if (
      this.busy() ||
      (this.selected().size && !window.confirm('Discard this resource selection?'))
    )
      return;
    this.dialog().nativeElement.close();
    this.closed.emit();
    if (create) this.create.emit();
  }
  cancel(event: Event) {
    event.preventDefault();
    this.close();
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.selected().size || this.busy()) event.preventDefault();
  }
}
