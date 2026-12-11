import { afterNextRender, Component, input, output, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
let nextDialog = 0;
@Component({
  selector: 'pq-social-dialog',
  imports: [Icon, Tooltip],
  template: `<dialog
    #dialog
    class="pq-modal"
    [class.pq-drawer]="drawer()"
    [class.drawer-expanded]="expanded"
    [attr.aria-labelledby]="titleId"
    (cancel)="$event.preventDefault(); close()"
  >
    <header class="pq-modal-header">
      <div>
        <p class="muted small">{{ eyebrow() }}</p>
        <h2 [id]="titleId">{{ title() }}</h2>
      </div>
      <div class="row">
        @if (drawer()) {
          <button
            type="button"
            class="icon-button"
            aria-label="Expand or collapse details"
            pqTooltip="Expand or collapse details"
            (click)="expanded = !expanded"
          >
            <pq-icon name="collapse" />
          </button>
        }
        <button
          type="button"
          class="icon-button"
          aria-label="Close dialog"
          [disabled]="busy()"
          (click)="close()"
        >
          <pq-icon name="close" />
        </button>
      </div>
    </header>
    <div class="pq-modal-body"><ng-content /></div>
    <footer class="pq-modal-footer"><ng-content select="[dialog-actions]" /></footer>
  </dialog>`,
  host: { '(window:beforeunload)': 'unload($event)' },
  styles: [
    `
      :host {
        display: contents;
      }
      .pq-modal-body {
        display: block;
      }
      .row {
        gap: var(--space-4);
      }
    `,
  ],
})
export class SocialDialog {
  readonly titleId = 'social-dialog-' + ++nextDialog;
  readonly title = input.required<string>();
  readonly eyebrow = input('');
  readonly drawer = input(false);
  readonly busy = input(false);
  readonly dirty = input(false);
  readonly closed = output<void>();
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  expanded = false;
  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }
  canLeave() {
    return !this.busy() && (!this.dirty() || window.confirm('Discard unsaved changes?'));
  }
  close() {
    if (this.canLeave()) {
      this.dialog().nativeElement.close();
      this.closed.emit();
    }
  }
  unload(e: BeforeUnloadEvent) {
    if (this.dirty() || this.busy()) {
      e.preventDefault();
      e.returnValue = '';
    }
  }
}
