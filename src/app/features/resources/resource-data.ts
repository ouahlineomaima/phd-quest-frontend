import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { EMPTY, expand, finalize, map, of, reduce, shareReplay, tap, switchMap } from 'rxjs';
import type { Observable } from 'rxjs';
import { ResearchApi } from '../../core/services/research-api';
import { AuthSession } from '../../core/auth/auth-session';
import type {
  CategoryPage,
  Page,
  ResourceCategory,
  ResourceCreate,
  ResourceDeletePreview,
  ResourceFields,
  ResourceLink,
  ResourceRecord,
  ResourceTarget,
} from './resource.models';
@Injectable()
export class ResourceData {
  private readonly api = inject(ResearchApi);
  readonly revision = signal(0);
  readonly categories = signal<ResourceCategory[]>([]);
  readonly categoryRevision = signal(0);
  private loaded = false;
  private initialized = false;
  private pending: Observable<ResourceCategory[]> | null = null;
  constructor() {
    const subscription = inject(AuthSession).researchChanged.subscribe(() => {
      this.invalidateCategories();
      this.revision.update((value) => value + 1);
    });
    inject(DestroyRef).onDestroy(() => {
      subscription.unsubscribe();
      this.categories.set([]);
      this.pending = null;
      this.loaded = false;
    });
  }
  category(id: string) {
    return this.categories().find((row) => row.id === id);
  }
  selectorCategories() {
    return [...this.categories()].sort(
      (a, b) =>
        Number(a.defaultKey === 'other' || a.name.toLowerCase() === 'other') -
        Number(b.defaultKey === 'other' || b.name.toLowerCase() === 'other'),
    );
  }
  invalidateCategories() {
    this.loaded = false;
    this.pending = null;
  }
  loadCategories(): Observable<ResourceCategory[]> {
    if (this.loaded) return of(this.categories());
    if (this.pending) return this.pending;
    const initialization: Observable<unknown> = this.initialized
      ? of(null)
      : this.initialize().pipe(
          tap(() => {
            this.initialized = true;
          }),
        );
    const request: Observable<ResourceCategory[]> = initialization.pipe(
      switchMap(() => this.api.get<CategoryPage>('resource-categories?status=all&pageSize=50')),
      expand((page) =>
        page.pagination.hasNext && page.pagination.page < 4
          ? this.api.get<CategoryPage>(
              'resource-categories?status=all&pageSize=50&page=' + (page.pagination.page + 1),
            )
          : EMPTY,
      ),
      reduce((pages, page) => [...pages, page], [] as CategoryPage[]),
      map((pages) => {
        if (pages.some((page) => page.revision !== pages[0].revision))
          throw new Error('Categories changed. Reload them.');
        this.categoryRevision.set(pages[0].revision);
        return pages.flatMap((page) => page.items);
      }),
      tap((categories) => {
        this.categories.set(categories);
        this.loaded = true;
      }),
      finalize(() => {
        if (this.pending === request) this.pending = null;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.pending = request;
    return request;
  }
  list(query: Record<string, string | number> = {}) {
    return this.api.get<Page<ResourceRecord>>(
      'resources?' +
        new URLSearchParams(
          Object.entries(query)
            .filter(([, value]) => value !== '')
            .map(([key, value]) => [key, String(value)]),
        ).toString(),
    );
  }
  detail(id: string) {
    return this.api.get<ResourceRecord>('resources/' + encodeURIComponent(id));
  }
  create(input: ResourceCreate) {
    return this.api.change<{ resource: ResourceRecord; reused: boolean }>(
      'POST',
      'resources',
      input,
    );
  }
  edit(row: ResourceRecord, input: ResourceFields) {
    return this.api.change<ResourceRecord>('PATCH', 'resources/' + row.id, input, row.editVersion);
  }
  archive(row: ResourceRecord) {
    return this.api.change<ResourceRecord>(
      'POST',
      'resources/' + row.id + (row.archivedAt ? '/restore' : '/archive'),
      {},
      row.editVersion,
    );
  }
  previewDelete(id: string) {
    return this.api.change<ResourceDeletePreview>(
      'POST',
      'resources/' + id + '/delete/preview',
      {},
    );
  }
  delete(row: ResourceRecord, preview: ResourceDeletePreview) {
    return this.api.change<{ deleted: boolean }>(
      'DELETE',
      'resources/' + row.id,
      { revision: preview.revision, digest: preview.digest, confirmation: 'DELETE RESOURCE' },
      preview.editVersion,
    );
  }
  links(id: string, type: 'task' | 'goal', page = 1) {
    return this.api.get<Page<ResourceLink>>(
      'resources/' + id + '/links?targetType=' + type + '&pageSize=5&page=' + page,
    );
  }
  byTarget(target: ResourceTarget, page = 1) {
    return this.api.get<Page<ResourceLink>>(
      'resources/targets/' +
        target.targetType +
        '/' +
        encodeURIComponent(target.targetRef) +
        '?pageSize=5&page=' +
        page,
    );
  }
  link(id: string, target: ResourceTarget, allowArchived = false) {
    return this.api.change<{ items: ResourceLink[] }>('POST', 'resources/' + id + '/links', {
      links: [target],
      allowArchived,
    });
  }
  linkMany(id: string, links: ResourceTarget[], allowArchived = false) {
    return this.api.change('POST', 'resources/' + id + '/links', { links, allowArchived });
  }
  activities<T>(id: string, type: 'task' | 'goal', page: number, search: string) {
    return this.api.get<Page<T>>(
      'resources/activities?' +
        new URLSearchParams({
          resourceId: id,
          targetType: type,
          page: String(page),
          pageSize: '5',
          search,
        }).toString(),
    );
  }
  unlink(link: ResourceLink) {
    return this.api.change<{ unlinked: boolean }>(
      'DELETE',
      'resources/' + link.resourceId + '/links/' + link.id,
      {},
    );
  }
  initialize() {
    return this.api.change<{ items: ResourceCategory[] }>(
      'POST',
      'resource-categories/initialize',
      {},
    );
  }
  saveCategory(input: Pick<ResourceCategory, 'name' | 'icon' | 'color'>, row?: ResourceCategory) {
    return this.api.change<ResourceCategory>(
      row ? 'PATCH' : 'POST',
      'resource-categories' + (row ? '/' + row.id : ''),
      input,
      row?.editVersion,
    );
  }
  archiveCategory(row: ResourceCategory) {
    return this.api.change<ResourceCategory>(
      'POST',
      'resource-categories/' + row.id + (row.archivedAt ? '/restore' : '/archive'),
      {},
      row.editVersion,
    );
  }
  deleteCategory(row: ResourceCategory) {
    return this.api.change(
      'DELETE',
      'resource-categories/' + row.id,
      { confirmation: 'DELETE CATEGORY' },
      row.editVersion,
    );
  }
  reorder(ids: string[]) {
    return this.api.change('POST', 'resource-categories/reorder', {
      categoryIds: ids,
      revision: this.categoryRevision(),
    });
  }
}
