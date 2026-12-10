import {
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { ResourceData } from './resource-data';
import { RESOURCE_COLORS, RESOURCE_ICONS, resourceIcon } from './resource.models';
import type { ResourceCategory } from './resource.models';
import { FormValidation } from '../../shared/components/form-validation';
import { VisualPicker } from '../../shared/components/visual-picker';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { Loading } from '../../shared/components/ui';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
@Component({
  selector: 'pq-resource-categories',
  standalone: true,
  imports: [FormValidation, VisualPicker, Icon, Tooltip, Loading],
  templateUrl: './resource-categories.html',
  styleUrl: './resource-ui.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
})
export class ResourceCategories {
  readonly closed = output<void>();
  readonly data = inject(ResourceData);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly loaded = signal(false);
  readonly editing = signal<ResourceCategory | 'new' | null>(null);
  readonly fields = signal({ name: '', icon: 'link', color: 'purple' });
  readonly order = signal<string[]>([]);
  private initialOrder = '';
  private initialFields = '';
  readonly icons = RESOURCE_ICONS;
  readonly colors = RESOURCE_COLORS;
  readonly icon = resourceIcon;
  readonly active = computed(() =>
    this.order()
      .map((id) => this.data.category(id))
      .filter((row): row is ResourceCategory => !!row),
  );
  readonly archived = computed(() => this.data.categories().filter((row) => row.archivedAt));
  readonly orderDirty = computed(() => JSON.stringify(this.order()) !== this.initialOrder);
  readonly dirty = computed(
    () =>
      this.orderDirty() ||
      (!!this.editing() && JSON.stringify(this.fields()) !== this.initialFields),
  );
  constructor() {
    afterNextRender(() => {
      this.load();
      this.dialog().nativeElement.showModal();
    });
  }
  load() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.data
      .loadCategories()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (rows) => {
          this.order.set(rows.filter((row) => !row.archivedAt).map((row) => row.id));
          this.initialOrder = JSON.stringify(this.order());
          this.loaded.set(true);
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.busy.set(false);
        },
      });
  }
  edit(row: ResourceCategory | null) {
    if (this.orderDirty() || this.busy()) return;
    this.fields.set(
      row
        ? { name: row.name, icon: row.icon, color: row.color }
        : { name: '', icon: 'link', color: 'purple' },
    );
    this.initialFields = JSON.stringify(this.fields());
    this.editing.set(row ?? 'new');
    this.error.set('');
  }
  name(event: Event) {
    this.fields.update((fields) => ({ ...fields, name: (event.target as HTMLInputElement).value }));
  }
  appearance(field: 'icon' | 'color', value: string) {
    this.fields.update((fields) => ({ ...fields, [field]: value }));
  }
  mutate(request: Observable<unknown>, message: string, deletion = false) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(null);
        this.initialFields = '';
        this.data.invalidateCategories();
        this.toast.show(message, 'success');
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (
          deletion &&
          error instanceof HttpErrorResponse &&
          (error.error as { code?: string })?.code === 'RESOURCE_CATEGORY_IN_USE'
        ) {
          this.toast.show(researchError(error), 'warning');
          return;
        }
        this.error.set(researchError(error));
      },
    });
  }
  save() {
    const row = this.editing();
    if (row)
      this.mutate(
        this.data.saveCategory(this.fields(), row === 'new' ? undefined : row),
        'Category saved.',
      );
  }
  archive(row: ResourceCategory) {
    this.mutate(
      this.data.archiveCategory(row),
      row.archivedAt ? 'Category restored.' : 'Category archived. Resources preserved.',
    );
  }
  delete(row: ResourceCategory) {
    if (
      row.defaultKey ||
      !window.confirm(
        'Permanently delete category “' +
          row.name +
          '”? Only unused custom categories can be deleted.',
      )
    )
      return;
    this.mutate(this.data.deleteCategory(row), 'Unused category deleted.', true);
  }
  move(index: number, delta: number) {
    const rows = [...this.order()],
      next = index + delta;
    if (this.busy() || next < 0 || next >= rows.length) return;
    [rows[index], rows[next]] = [rows[next], rows[index]];
    this.order.set(rows);
  }
  saveOrder() {
    this.mutate(this.data.reorder(this.order()), 'Category order saved.');
  }
  cancelOrder() {
    this.order.set(JSON.parse(this.initialOrder || '[]') as string[]);
  }
  cancelEdit() {
    if (this.dirty() && !window.confirm('Discard unsaved category changes?')) return;
    this.editing.set(null);
    this.error.set('');
  }
  reload() {
    if (this.dirty() && !window.confirm('Discard unsaved category changes and reload?')) return;
    this.editing.set(null);
    this.data.invalidateCategories();
    this.load();
  }
  close() {
    if (this.busy() || (this.dirty() && !window.confirm('Discard unsaved category changes?')))
      return;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
  cancel(event: Event) {
    event.preventDefault();
    this.close();
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.dirty() || this.busy()) event.preventDefault();
  }
}
