import { Component, DestroyRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import type { ElementRef } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { Icon } from './icon/icon';
import { RouterLink } from '@angular/router';
import { Router, NavigationStart } from '@angular/router';
import { Celebrations } from '../../core/services/celebrations';

@Component({
  selector: 'pq-toasts',
  standalone: true,
  imports: [Icon, RouterLink],
  template: `
    <section #stack popover="manual" class="toast-stack" aria-label="Notifications">
      @for (item of toasts.items(); track item.id) {
        <article
          class="toast"
          [attr.data-toast-id]="item.id"
          [class.achievement-toast]="!!item.achievement"
          [class.reminder-toast]="!!item.reminder"
          [attr.data-tone]="item.tone"
          (pointerenter)="toasts.pause(item.id, 'pointer')"
          (pointerleave)="toasts.resume(item.id, 'pointer')"
          (focusin)="toasts.pause(item.id, 'focus')"
          (focusout)="focusLeft($event, item.id)"
        >
          @if (item.achievement && effects.confetti()) {
            <span class="confetti" aria-hidden="true">
              @for (n of particles; track n) {
                <i
                  [style.--angle]="n * 22.5 + 'deg'"
                  [style.animation-delay]="(n % 4) * 0.025 + 's'"
                ></i>
              }
            </span>
          }
          <pq-icon
            [name]="
              item.reminder?.icon ??
              item.achievement?.icon ??
              (item.tone === 'success' ? 'check' : 'info')
            "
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
                  >{{ achievement.competitionId ? 'View competition' : 'View details' }}</a
                >
              }
            } @else if (item.reminder; as reminder) {
              <span class="reminder-label">{{ reminder.category }}</span>
              <strong>{{ reminder.title }}</strong>
              <span>{{ reminder.description }}</span>
              <a [routerLink]="routeUrl(reminder.route)" (click)="toasts.dismiss(item.id)">{{
                reminder.action
              }}</a>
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
  private readonly router = inject(Router, { optional: true });
  routeUrl(route: string) {
    return this.router?.parseUrl(route) ?? route;
  }
  readonly effects = inject(Celebrations);
  readonly particles = Array.from({ length: 16 }, (_, i) => i);
  readonly toasts = inject(ToastService);
  private readonly stack = viewChild.required<ElementRef<HTMLElement>>('stack');
  private home: Node | null = null;
  private positionFrame = 0;

  constructor() {
    const router = inject(Router, { optional: true });
    const navigation = router?.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.toasts.clearContext();
        this.toasts.releasePauses();
      }
    });
    inject(DestroyRef).onDestroy(() => navigation?.unsubscribe());
    effect(() => {
      for (const item of this.toasts.items())
        if (item.achievement) this.effects.celebrate(item.achievement.code);
        else if (item.reminder) this.effects.remind(item.reminder.id, item.reminder.sound);
      if (this.home) this.present();
    });
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const controller = new AbortController();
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
      const hidden = () => {
        if (document.visibilityState !== 'visible') this.toasts.releasePauses();
      };
      document.addEventListener('visibilitychange', hidden);
      window.addEventListener('blur', () => this.toasts.releasePauses(), {
        signal: controller.signal,
      });
      const scroll = () => {
        cancelAnimationFrame(this.positionFrame);
        this.positionFrame = requestAnimationFrame(reposition);
      };
      window.addEventListener('resize', reposition);
      window.addEventListener('scroll', scroll, true);
      destroy.onDestroy(() => {
        controller.abort();
        document.removeEventListener('visibilitychange', hidden);
        cancelAnimationFrame(this.positionFrame);
        window.removeEventListener('scroll', scroll, true);
        window.removeEventListener('resize', reposition);
        observer.disconnect();
        this.stack().nativeElement.remove();
      });
    });
  }
  focusLeft(event: FocusEvent, id: number) {
    if (
      !(event.relatedTarget instanceof Node) ||
      (event.currentTarget instanceof HTMLElement &&
        !event.currentTarget.contains(event.relatedTarget))
    )
      this.toasts.resume(id, 'focus');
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
    // Reparenting a top-layer surface may not dispatch pointerleave/focusout.
    for (const article of element.querySelectorAll<HTMLElement>('.toast')) {
      const item = this.toasts
        .items()
        .find((item) => item.id === Number(article.dataset['toastId']));
      if (!item) continue;
      if (!article.matches(':hover')) this.toasts.resume(item.id, 'pointer');
      if (!article.contains(document.activeElement)) this.toasts.resume(item.id, 'focus');
    }
  }
}
