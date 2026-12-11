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
import type { ResourceRecord, ResourceTarget } from './resource.models';
import { emptyPage } from './resource.models';
import { Icon } from '../../shared/components/icon/icon';
import { Pagination } from '../../shared/components/pagination';
import { Loading } from '../../shared/components/ui';
import { researchError } from '../../core/services/research-api';
import { ToastService } from '../../core/services/toast.service';
import { Switch } from '../../shared/components/switch';
interface ActivityOption extends ResourceTarget {
  title: string;
  status: string;
  date: string | null;
  linked: boolean;
}
@Component({
  selector: 'pq-resource-activity-picker',
  standalone: true,
  imports: [Icon, Pagination, Loading, Switch],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  styleUrl: './resource-ui.scss',
  template: `<dialog
    #dialog
    class="pq-modal"
    aria-labelledby="resource-activity-title"
    (cancel)="$event.preventDefault(); close()"
  >
    <header class="pq-modal-header">
      <h2 id="resource-activity-title">Link {{ type() === 'task' ? 'tasks' : 'goals' }}</h2>
      <button
        class="icon-button"
        aria-label="Close activity selection"
        [disabled]="busy()"
        (click)="close()"
      >
        <pq-icon name="close" />
      </button>
    </header>
    <div class="pq-modal-body stack">
      <p class="small">{{ resource().title }} · {{ selected().size }} new selections</p>
      @if (resource().archivedAt) {
        <pq-switch
          label="Allow linking this archived resource"
          [checked]="allowArchived()"
          [disabled]="busy()"
          (changed)="allowArchived.set($event)"
        />
      }
      <label
        >Search {{ type() === 'task' ? 'tasks' : 'goals'
        }}<input
          type="search"
          aria-label="Search activities"
          [value]="search()"
          [disabled]="busy()"
          (input)="search.set($any($event.target).value); page.set(1)"
      /></label>
      @if (error()) {
        <p class="field-error" role="alert">{{ error() }}</p>
      }
      @if (loading()) {
        <pq-loading label="Loading activities" />
      }
      @for (row of result().items; track row.targetRef) {
        <label class="resource-picker-row"
          ><input
            type="checkbox"
            [checked]="row.linked || selected().has(row.targetRef)"
            [disabled]="row.linked || busy()"
            (change)="toggle(row)"
          /><span
            ><strong>{{ row.title }}</strong
            ><small
              >{{ row.status }} {{ row.date || ''
              }}{{ row.linked ? ' · Already linked' : '' }}</small
            ></span
          ></label
        >
      } @empty {
        @if (!loading()) {
          <p class="muted small">No matching activities.</p>
        }
      }
      @if (result().pagination.total > 0) {
        <pq-pagination
          entity="activities"
          [total]="result().pagination.total"
          [page]="page()"
          [size]="5"
          [sizes]="[5]"
          [disabled]="loading() || busy()"
          (pageChanged)="page.set($event)"
        />
      }
    </div>
    <footer class="pq-modal-footer">
      <button class="button" [disabled]="busy()" (click)="close()">Cancel</button
      ><button
        class="button primary"
        [disabled]="busy() || !selected().size || (!!resource().archivedAt && !allowArchived())"
        (click)="save()"
      >
        Save links
      </button>
    </footer>
  </dialog>`,
})
export class ResourceActivityPicker {
  readonly resource = input.required<ResourceRecord>();
  readonly type = input.required<'task' | 'goal'>();
  readonly closed = output<void>();
  private readonly data = inject(ResourceData);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly page = signal(1);
  readonly search = signal('');
  readonly result = signal(emptyPage<ActivityOption>());
  readonly selected = signal(new Map<string, ResourceTarget>());
  readonly busy = signal(false);
  readonly allowArchived = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
    effect((cleanup) => {
      const id = this.resource().id,
        type = this.type(),
        page = this.page(),
        search = this.search();
      this.loading.set(true);
      let sub: { unsubscribe(): void } | undefined;
      const timer = setTimeout(
        () => {
          sub = this.data.activities<ActivityOption>(id, type, page, search).subscribe({
            next: (result) => {
              this.result.set(result);
              this.loading.set(false);
            },
            error: (error: unknown) => {
              this.error.set(researchError(error));
              this.loading.set(false);
            },
          });
        },
        search ? 180 : 0,
      );
      cleanup(() => {
        clearTimeout(timer);
        sub?.unsubscribe();
      });
    });
  }
  toggle(row: ActivityOption) {
    if (!this.selected().has(row.targetRef) && this.selected().size >= 100) {
      this.error.set('Link at most 100 activities at a time.');
      return;
    }
    this.selected.update((rows) => {
      const next = new Map(rows);
      if (next.has(row.targetRef)) next.delete(row.targetRef);
      else next.set(row.targetRef, { targetType: row.targetType, targetRef: row.targetRef });
      return next;
    });
  }
  save() {
    if (
      this.busy() ||
      !this.selected().size ||
      (!!this.resource().archivedAt && !this.allowArchived())
    )
      return;
    this.busy.set(true);
    this.error.set('');
    this.data
      .linkMany(this.resource().id, [...this.selected().values()], this.allowArchived())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.selected.set(new Map());
          this.toast.show('Resource links saved.', 'success');
          this.close();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(researchError(error));
        },
      });
  }
  close() {
    if (
      this.busy() ||
      (this.selected().size && !window.confirm('Discard unsaved activity selections?'))
    )
      return;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
  beforeUnload(event: BeforeUnloadEvent) {
    if (this.busy() || this.selected().size) event.preventDefault();
  }
}
