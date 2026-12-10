import {
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';
import { ResourceData } from './resource-data';
import type { ResourceDeletePreview, ResourceRecord } from './resource.models';
import { Icon } from '../../shared/components/icon/icon';
import { Loading } from '../../shared/components/ui';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
@Component({
  selector: 'pq-resource-lifecycle',
  standalone: true,
  imports: [Icon, Loading],
  styleUrl: './resource-ui.scss',
  template: ` <dialog
    #dialog
    class="pq-modal"
    [class.destructive-confirmation]="action() === 'delete'"
    aria-labelledby="resource-lifecycle-title"
    (cancel)="cancel($event)"
  >
    <header class="pq-modal-header">
      <h2 id="resource-lifecycle-title">
        {{
          action() === 'delete'
            ? 'Delete resource'
            : resource().archivedAt
              ? 'Restore resource'
              : 'Archive resource'
        }}
      </h2>
      <button
        class="icon-button"
        aria-label="Close resource confirmation"
        [disabled]="busy()"
        (click)="close()"
      >
        <pq-icon name="close" />
      </button>
    </header>
    <div class="pq-modal-body stack">
      <strong>{{ resource().title }}</strong>
      @if (busy()) {
        <pq-loading label="Checking resource" />
      }
      @if (error()) {
        <p class="field-error" role="alert">{{ error() }}</p>
      }
      @if (action() === 'delete') {
        @if (preview(); as proof) {
          <p>Delete this resource permanently?</p>
          <p class="small">
            {{ proof.impact.tasks }} task links and {{ proof.impact.goals }} goal links will be
            removed.
          </p>
          <p class="muted small">
            Research activities and progress are preserved. This cannot be undone.
          </p>
        } @else {
          <button class="button" [disabled]="busy()" (click)="load()">
            Review deletion impact
          </button>
        }
      } @else {
        <p class="muted small">
          {{
            resource().archivedAt
              ? 'Restore this entry to your active library.'
              : 'Move this entry to the archived library.'
          }}
          All activity links are preserved.
        </p>
      }
    </div>
    <footer class="pq-modal-footer">
      <button class="button" [disabled]="busy()" (click)="close()">Cancel</button
      ><button
        class="button"
        [class.danger]="action() === 'delete'"
        [class.primary]="action() !== 'delete'"
        [disabled]="busy() || (action() === 'delete' && !preview())"
        (click)="confirm()"
      >
        {{
          action() === 'delete'
            ? 'Delete resource'
            : resource().archivedAt
              ? 'Restore resource'
              : 'Archive resource'
        }}
      </button>
    </footer>
  </dialog>`,
})
export class ResourceLifecycle {
  readonly resource = input.required<ResourceRecord>();
  readonly action = input<'archive' | 'delete'>('archive');
  readonly closed = output<void>();
  readonly deleted = output<void>();
  private readonly data = inject(ResourceData);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly preview = signal<ResourceDeletePreview | null>(null);
  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      if (this.action() === 'delete') this.load();
    });
  }
  load() {
    this.busy.set(true);
    this.error.set('');
    this.data
      .previewDelete(this.resource().id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (proof) => {
          this.preview.set(proof);
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.error.set(researchError(error));
        },
      });
  }
  confirm() {
    if (this.busy()) return;
    const proof = this.preview();
    if (this.action() === 'delete' && !proof) return;
    this.busy.set(true);
    this.error.set('');
    const request: Observable<unknown> =
      this.action() === 'delete'
        ? this.data.delete(this.resource(), proof!)
        : this.data.archive(this.resource());
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.show(
          this.action() === 'delete'
            ? 'Resource and associations deleted.'
            : this.resource().archivedAt
              ? 'Resource restored.'
              : 'Resource archived.',
          'success',
        );
        if (this.action() === 'delete') this.deleted.emit();
        this.close();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.preview.set(null);
        this.error.set(researchError(error));
      },
    });
  }
  close() {
    if (this.busy()) return;
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
  cancel(event: Event) {
    event.preventDefault();
    this.close();
  }
}
