import { Component, DestroyRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { Icon } from './icon/icon';

@Component({
  selector: 'pq-toasts',
  standalone: true,
  imports: [Icon],
  template: `
    <section #stack popover="manual" class="toast-stack" aria-label="Notifications">
      @for (item of toasts.items(); track item.id) {
        <article
          class="toast"
          [attr.data-tone]="item.tone"
          (pointerenter)="toasts.pause(item.id, 'pointer')"
          (pointerleave)="toasts.resume(item.id, 'pointer')"
          (focusin)="toasts.pause(item.id, 'focus')"
          (focusout)="toasts.resume(item.id, 'focus')"
        >
          <pq-icon [name]="item.tone === 'success' ? 'check' : 'info'" />
          <p [attr.role]="item.tone === 'error' ? 'alert' : 'status'" aria-atomic="true">
            {{ item.message }}
          </p>
          <button
            type="button"
            class="icon-button"
            aria-label="Dismiss notification"
            (click)="toasts.dismiss(item.id)"
          >
            <pq-icon name="close" />
          </button>
        </article>
      }
    </section>
  `,
  styleUrl: './toasts.scss',
})
export class Toasts {
  readonly toasts = inject(ToastService);
  private readonly stack = viewChild.required<ElementRef<HTMLElement>>('stack');
  private home: Node | null = null;

  constructor() {
    effect(() => {
      this.toasts.items();
      if (this.home) this.present();
    });
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      this.home = this.stack().nativeElement.parentNode;
      // Native dialogs own the top layer and make outside controls inert. Keep the one
      // notification surface inside the active dialog while it is open, then return it.
      const observer = new MutationObserver(() => this.present());
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['open'],
      });
      this.present();
      destroy.onDestroy(() => {
        observer.disconnect();
        this.stack().nativeElement.remove();
      });
    });
  }

  private present(): void {
    const element = this.stack().nativeElement;
    const parent = document.querySelector('dialog:modal') ?? this.home;
    if (!parent) return;
    if (element.parentNode !== parent) {
      if (element.matches(':popover-open')) element.hidePopover();
      parent.appendChild(element);
    }
    if (this.toasts.items().length) {
      if (!element.matches(':popover-open')) element.showPopover();
    } else if (element.matches(':popover-open')) element.hidePopover();
  }
}
