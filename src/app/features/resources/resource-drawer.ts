import {
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ResourceData } from './resource-data';
import { emptyPage, safeResourceUrl } from './resource.models';
import type { ResourceLink, ResourceRecord } from './resource.models';
import { ResourceEditor } from './resource-editor';
import { ResourceLifecycle } from './resource-lifecycle';
import { ResourceActivityPicker } from './resource-activity-picker';
import { EntityNavigation } from '../../core/navigation/entity-navigation';
import { Icon } from '../../shared/components/icon/icon';
import { ActionMenu } from '../../shared/components/action-menu';
import { SectionTabs } from '../../shared/components/section-tabs';
import { Pagination } from '../../shared/components/pagination';
import { Badge, Loading } from '../../shared/components/ui';
import { Tooltip } from '../../shared/components/tooltip';
import { researchTimestamp } from '../../shared/formatting/research-format';
import { researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
@Component({
  selector: 'pq-resource-drawer',
  standalone: true,
  imports: [
    ResourceEditor,
    ResourceLifecycle,
    ResourceActivityPicker,
    Badge,
    Icon,
    ActionMenu,
    SectionTabs,
    Pagination,
    Loading,
    Tooltip,
  ],
  templateUrl: './resource-drawer.html',
  styleUrl: './resource-ui.scss',
  host: { '(window:resize)': 'present()' },
})
export class ResourceDrawer {
  readonly id = input.required<string>();
  readonly closed = output<void>();
  readonly data = inject(ResourceData);
  readonly navigation = inject(EntityNavigation);
  readonly activityPicker = signal<'task' | 'goal' | null>(null);
  private readonly editorView = viewChild(ResourceEditor);
  private readonly activityView = viewChild(ResourceActivityPicker);
  private readonly lifecycleView = viewChild(ResourceLifecycle);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly resource = signal<ResourceRecord | null>(null);
  readonly tab = signal('overview');
  readonly expanded = signal(false);
  readonly editor = signal(false);
  readonly action = signal<'archive' | 'delete' | null>(null);
  readonly loading = signal(true);
  readonly linksLoading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly page = signal(1);
  readonly links = signal(emptyPage<ResourceLink>());
  readonly safeUrl = safeResourceUrl;
  readonly timestamp = researchTimestamp;
  readonly tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'task', label: 'Linked tasks' },
    { id: 'goal', label: 'Linked goals' },
  ];
  private modal = false;
  private presented = false;
  private origin: HTMLElement | null = null;
  private viewedId = '';
  constructor() {
    afterNextRender(() => {
      this.origin = document.activeElement as HTMLElement;
      this.presented = true;
      this.present();
    });
    this.destroy.onDestroy(() => {
      if (this.origin?.isConnected) this.origin.focus({ preventScroll: true });
    });
    effect((cleanup) => {
      this.data.revision();
      const id = this.id();
      this.loading.set(true);
      this.error.set('');
      if (id !== this.viewedId) {
        this.viewedId = id;
        this.resource.set(null);
        this.tab.set('overview');
        this.page.set(1);
        this.links.set(emptyPage());
      }
      const sub = this.data.detail(id).subscribe({
        next: (row) => {
          this.resource.set(row);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.loading.set(false);
        },
      });
      cleanup(() => sub.unsubscribe());
    });
    effect((cleanup) => {
      this.data.revision();
      const id = this.id(),
        tab = this.tab(),
        page = this.page();
      if (tab !== 'task' && tab !== 'goal') return;
      this.linksLoading.set(true);
      this.error.set('');
      const sub = this.data.links(id, tab, page).subscribe({
        next: (result) => {
          this.links.set(result);
          this.linksLoading.set(false);
          if (!result.items.length && page > 1)
            this.page.set(Math.max(1, result.pagination.totalPages));
        },
        error: (error: unknown) => {
          this.error.set(researchError(error));
          this.linksLoading.set(false);
        },
      });
      cleanup(() => sub.unsubscribe());
    });
  }
  present() {
    if (!this.presented || this.editor() || this.action() || this.activityPicker()) return;
    const dialog = this.dialog().nativeElement,
      modal = window.innerWidth <= 760;
    if (dialog.open && modal === this.modal) return;
    if (dialog.open) dialog.close();
    this.modal = modal;
    if (modal) dialog.showModal();
    else dialog.show();
  }
  choose(tab: string) {
    this.tab.set(tab);
    this.page.set(1);
    this.links.set(emptyPage());
  }
  unlink(row: ResourceLink) {
    if (
      this.busy() ||
      !window.confirm(
        'Unlink this resource from the activity? The library entry and activity will be kept.',
      )
    )
      return;
    this.busy.set(true);
    this.data
      .unlink(row)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.show('Resource unlinked.', 'success');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(researchError(error));
        },
      });
  }
  close() {
    if (this.editor() || this.action() || this.busy() || this.activityPicker()) return;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
  cancel(event: Event) {
    event.preventDefault();
    this.close();
  }
  escape(event: Event) {
    if ((event.target as Element)?.closest('dialog') !== this.dialog().nativeElement) return;
    this.cancel(event);
  }
  reload() {
    this.data.revision.update((value) => value + 1);
  }
  canLeave() {
    return (
      !this.lifecycleView()?.busy() &&
      !this.editorView()?.dirty() &&
      !this.editorView()?.busy() &&
      !this.activityView()?.selected().size &&
      !this.activityView()?.busy() &&
      !this.busy()
    );
  }
}
