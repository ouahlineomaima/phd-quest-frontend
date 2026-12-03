import { Directive, DestroyRef, ElementRef, effect, inject, input } from '@angular/core';
let nextTooltipId = 0;
@Directive({
  selector: '[pqTooltip]',
  host: {
    '(pointerenter)': 'show(false)',
    '(pointerleave)': 'leave()',
    '(focusin)': 'show(true)',
    '(focusout)': 'hide()',
    '(document:keydown.escape)': 'hide()',
    '(click)': 'hide()',
    '(window:resize)': 'hide()',
  },
})
export class Tooltip {
  readonly text = input('', { alias: 'pqTooltip' });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private panel: HTMLDivElement | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private describedBy: string | null = null;
  constructor() {
    effect(() => {
      if (!this.text()) this.hide();
    });
    inject(DestroyRef).onDestroy(() => {
      this.hide();
      this.panel?.remove();
    });
  }
  show(immediate: boolean) {
    clearTimeout(this.timer);
    if (!this.text()) return;
    const present = () => {
      if (!this.text()) return;
      if (!this.panel) {
        this.panel = document.createElement('div');
        this.panel.id = 'pq-tooltip-' + ++nextTooltipId;
        this.panel.className = 'pq-tooltip';
        this.panel.setAttribute('role', 'tooltip');
        this.panel.setAttribute('popover', 'manual');
        this.panel.addEventListener('pointerenter', () => clearTimeout(this.timer));
        this.panel.addEventListener('pointerleave', () => this.leave());
        document.body.append(this.panel);
      }
      if (this.panel.matches(':popover-open')) return;
      this.panel.textContent = this.text();
      this.describedBy = this.host.getAttribute('aria-describedby');
      this.host.setAttribute(
        'aria-describedby',
        [this.describedBy, this.panel.id].filter(Boolean).join(' '),
      );
      this.panel.showPopover();
      const box = this.host.getBoundingClientRect(),
        size = this.panel.getBoundingClientRect();
      const beside = box.right + size.width + 16 <= innerWidth;
      this.panel.style.left =
        Math.max(
          8,
          Math.min(
            beside ? box.right + 8 : box.left + (box.width - size.width) / 2,
            innerWidth - size.width - 8,
          ),
        ) + 'px';
      this.panel.style.top =
        Math.max(
          8,
          Math.min(
            beside ? box.top + (box.height - size.height) / 2 : box.bottom + 8,
            innerHeight - size.height - 8,
          ),
        ) + 'px';
    };
    if (immediate) present();
    else this.timer = setTimeout(present, 300);
  }
  leave() {
    if (document.activeElement !== this.host) this.timer = setTimeout(() => this.hide(), 120);
  }
  hide() {
    clearTimeout(this.timer);
    if (!this.panel?.matches(':popover-open')) return;
    this.panel.hidePopover();
    if (this.describedBy) this.host.setAttribute('aria-describedby', this.describedBy);
    else this.host.removeAttribute('aria-describedby');
  }
}
