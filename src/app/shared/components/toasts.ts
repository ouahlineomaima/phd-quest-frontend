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
      // A real modal makes outside controls inert. Its child popover remains interactive,
      // but is always a global floating surface, never part of a drawer's content flow.
      const observer = new MutationObserver(() => this.present());
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['open'],
      });
      this.present();
      const reposition = () => this.present();
      window.addEventListener('resize', reposition);
      destroy.onDestroy(() => {
        window.removeEventListener('resize', reposition);
        observer.disconnect();
        this.stack().nativeElement.remove();
      });
    });
  }

  private present(): void {
    const element = this.stack().nativeElement;
    const modal = document.querySelector('dialog:modal');
    const parent = modal ?? this.home;
    if (!parent) return;
    if (element.matches(':popover-open') && element.parentNode !== parent) element.hidePopover();
    const drawer = modal ?? document.querySelector('dialog.pq-drawer[open], .skill-drawer');
    const header = drawer?.querySelector('header');
    const footer = drawer?.querySelector('footer');
    // Avoid close controls and fixed footer actions, including on small screens.
    const top = header ? Math.max(16, header.getBoundingClientRect().bottom + 8) : 16;
    const bottom = footer
      ? Math.max(16, window.innerHeight - footer.getBoundingClientRect().top + 8)
      : 16;
    element.style.setProperty('--toast-top', top + 'px');
    element.style.setProperty('--toast-bottom', bottom + 'px');
    if (element.parentNode !== parent) {
      parent.appendChild(element);
    }
    if (this.toasts.items().length) {
      if (!element.matches(':popover-open')) element.showPopover();
    } else if (element.matches(':popover-open')) element.hidePopover();
  }
}
