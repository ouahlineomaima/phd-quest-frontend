import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResourceData } from './resource-data';
import { emptyPage, resourceIcon, safeResourceUrl } from './resource.models';
import type { ResourceLink, ResourceTarget } from './resource.models';
import { ResourceEditor } from './resource-editor';
import { ResourcePicker } from './resource-picker';
import { Icon } from '../../shared/components/icon/icon';
import { Pagination } from '../../shared/components/pagination';
import { Loading } from '../../shared/components/ui';
import { Tooltip } from '../../shared/components/tooltip';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
import { EntityNavigation } from '../../core/navigation/entity-navigation';
@Component({
  selector: 'pq-activity-resources',
  standalone: true,
  imports: [ResourceEditor, ResourcePicker, Icon, Pagination, Loading, Tooltip],
  templateUrl: './activity-resources.html',
  styleUrl: './resource-ui.scss',
})
export class ActivityResources {
  readonly target = input.required<ResourceTarget>();
  readonly data = inject(ResourceData);
  readonly navigation = inject(EntityNavigation);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  readonly page = signal(1);
  readonly result = signal(emptyPage<ResourceLink>());
  readonly loading = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly picker = signal(false);
  readonly editor = signal(false);
  readonly icon = resourceIcon;
  readonly safeUrl = safeResourceUrl;
  readonly identity = computed(() => this.target().targetType + ':' + this.target().targetRef);
  private seenIdentity = '';
  constructor() {
    effect((cleanup) => {
      this.data.revision();
      const identity = this.identity(),
        target = this.target(),
        page = this.page();
      if (identity !== this.seenIdentity) {
        this.seenIdentity = identity;
        this.result.set(emptyPage());
        if (page !== 1) {
          this.page.set(1);
          return;
        }
      }
      this.loading.set(true);
      this.error.set('');
      this.data
        .loadCategories()
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({ error: (error: unknown) => this.error.set(researchError(error)) });
      const sub = this.data.byTarget(target, page).subscribe({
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
      cleanup(() => sub.unsubscribe());
    });
  }
  reload() {
    this.data.revision.update((value) => value + 1);
  }
  unlink(row: ResourceLink) {
    if (this.busy() || !window.confirm('Unlink this resource? It will remain in your library.'))
      return;
    this.busy.set(true);
    this.error.set('');
    this.data
      .unlink(row)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.show('Resource unlinked. Library entry preserved.', 'success');
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.busy.set(false);
        },
      });
  }
}
