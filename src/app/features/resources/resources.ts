import { Component, DestroyRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Select } from '../../shared/components/select';
import { AuthSession } from '../../core/auth/auth-session';
import { ResourceData } from './resource-data';
import { emptyPage, resourceIcon, safeResourceUrl } from './resource.models';
import type { ResourceRecord } from './resource.models';
import { ResourceEditor } from './resource-editor';
import { ResourceCategories } from './resource-categories';
import { ResourceDrawer } from './resource-drawer';
import { ResourceLifecycle } from './resource-lifecycle';
import { Icon } from '../../shared/components/icon/icon';
import { ActionMenu } from '../../shared/components/action-menu';
import { Pagination } from '../../shared/components/pagination';
import { Card, Loading, EmptyState } from '../../shared/components/ui';
import { Tooltip } from '../../shared/components/tooltip';
import { researchError } from '../../core/services/research-api';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
@Component({
  selector: 'pq-resources',
  standalone: true,
  imports: [
    ResourceEditor,
    ResourceCategories,
    ResourceDrawer,
    ResourceLifecycle,
    Icon,
    ActionMenu,
    Pagination,
    Card,
    Loading,
    EmptyState,
    Tooltip,
    Select,
  ],
  templateUrl: './resources.html',
  styleUrls: ['./resource-ui.scss', './resources.scss'],
})
export class Resources {
  readonly accountGeneration = inject(AuthSession).generation();
  readonly data = inject(ResourceData);
  readonly result = signal(emptyPage<ResourceRecord>());
  readonly loading = signal(true);
  readonly error = signal('');
  readonly search = signal('');
  readonly category = signal('');
  readonly provider = signal('');
  readonly status = signal('active');
  readonly sort = signal('updated');
  readonly page = signal(1);
  readonly size = signal(5);
  readonly editor = signal<ResourceRecord | 'new' | null>(null);
  readonly categoriesOpen = signal(false);
  readonly selected = signal('');
  readonly lifecycle = signal<{ row: ResourceRecord; action: 'archive' | 'delete' } | null>(null);
  readonly icon = resourceIcon;
  readonly safeUrl = safeResourceUrl;
  readonly categoryOptions = computed(() => [
    { value: '', label: 'All categories' },
    ...this.data
      .selectorCategories()
      .map((row) => ({ value: row.id, label: row.name + (row.archivedAt ? ' (archived)' : '') })),
  ]);
  private readonly editorView = viewChild(ResourceEditor);
  private readonly categoriesView = viewChild(ResourceCategories);
  private readonly drawerView = viewChild(ResourceDrawer);
  constructor() {
    const destroy = inject(DestroyRef);
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(destroy))
      .subscribe((params) => {
        const id = params.get('resource');
        if (id && /^[a-f0-9]{24}$/.test(id) && this.canLeave()) this.selected.set(id);
      });
    effect((cleanup) => {
      this.data.revision();
      const search = this.search(),
        categoryId = this.category(),
        provider = this.provider(),
        status = this.status(),
        sort = this.sort(),
        page = this.page(),
        pageSize = this.size();
      this.loading.set(true);
      this.error.set('');
      const cats = this.data
        .loadCategories()
        .subscribe({ error: (error: unknown) => this.error.set(researchError(error)) });
      let request: { unsubscribe(): void } | undefined;
      const timer = setTimeout(
        () => {
          request = this.data
            .list({ search, categoryId, provider, status, sort, page, pageSize })
            .subscribe({
              next: (result) => {
                this.result.set(result);
                this.loading.set(false);
                if (!result.items.length && page > 1)
                  this.page.set(Math.max(1, result.pagination.totalPages));
              },
              error: (error: unknown) => {
                this.error.set(researchError(error));
                this.loading.set(false);
              },
            });
        },
        search || provider ? 180 : 0,
      );
      cleanup(() => {
        clearTimeout(timer);
        request?.unsubscribe();
        cats.unsubscribe();
      });
    });
    destroy.onDestroy(() => this.result.set(emptyPage()));
  }
  filter(field: 'search' | 'category' | 'provider' | 'status' | 'sort', event: Event | string) {
    this[field].set(typeof event === 'string' ? event : (event.target as HTMLInputElement).value);
    this.page.set(1);
  }
  menu(row: ResourceRecord, choice: string) {
    if (choice === 'edit') this.editor.set(row);
    else if (choice === 'details') this.selected.set(row.id);
    else this.lifecycle.set({ row, action: choice === 'delete' ? 'delete' : 'archive' });
  }
  reload() {
    this.data.invalidateCategories();
    this.data.revision.update((value) => value + 1);
  }
  canLeave() {
    return (
      !(
        (this.drawerView() && !this.drawerView()!.canLeave()) ||
        this.editorView()?.dirty() ||
        this.editorView()?.busy() ||
        this.categoriesView()?.dirty() ||
        this.categoriesView()?.busy()
      ) || window.confirm('Discard unsaved Resource Manager changes?')
    );
  }
}
