import { Component, DestroyRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { Icon } from './icon/icon';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'pq-toasts',
  standalone: true,
  imports: [Icon, RouterLink],
  template: `
    <section #stack popover="manual" class="toast-stack" aria-label="Notifications">
      @for (item of toasts.items(); track item.id) {
        <article
          class="toast"
          [class.achievement-toast]="!!item.achievement"
          [attr.data-tone]="item.tone"
          (pointerenter)="toasts.pause(item.id, 'pointer')"
          (pointerleave)="toasts.resume(item.id, 'pointer')"
          (focusin)="toasts.pause(item.id, 'focus')"
          (focusout)="toasts.resume(item.id, 'focus')"
        >
          <pq-icon
            [name]="item.achievement?.icon ?? (item.tone === 'success' ? 'check' : 'info')"
          />
          <p [attr.role]="item.tone === 'error' ? 'alert' : 'status'" aria-atomic="true">
            @if (item.achievement; as achievement) {
              <span class="achievement-label">{{
                achievement.label ?? 'Achievement unlocked'
              }}</span>
              <strong>{{ achievement.title }}</strong>
              <span>{{ achievement.description }}</span>
              @if (achievement.route) {
                <a
                  [routerLink]="achievement.route"
                  [queryParams]="{ competition: achievement.competitionId }"
                  (click)="toasts.dismiss(item.id)"
                  >View competition</a
                >
              }
            } @else {
              {{ item.message }}
            }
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
  private positionFrame = 0;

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
      const scroll = () => {
        cancelAnimationFrame(this.positionFrame);
        this.positionFrame = requestAnimationFrame(reposition);
      };
      window.addEventListener('resize', reposition);
      window.addEventListener('scroll', scroll, true);
      destroy.onDestroy(() => {
        cancelAnimationFrame(this.positionFrame);
        window.removeEventListener('scroll', scroll, true);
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
    const header =
      drawer?.querySelector('header') ?? document.querySelector('[data-pq-page-header]');
    const footer = drawer?.querySelector('footer');
    // Avoid close controls and fixed footer actions, including on small screens.
    let top = header ? Math.max(16, header.getBoundingClientRect().bottom + 8) : 16;
    for (const actions of document.querySelectorAll<HTMLElement>('[data-pq-context-actions]')) {
      const rect = actions.getBoundingClientRect();
      // Sticky contextual controls take priority over transient feedback. Hidden and
      // off-screen disclosures must not move the global notification surface.
      if (rect.width && rect.height && rect.bottom > 0 && rect.top <= Math.max(180, top + 80))
        top = Math.max(top, rect.bottom + 8);
    }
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
