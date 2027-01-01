import { Directive, DestroyRef, ElementRef, effect, inject, input } from '@angular/core';
let nextTooltipId = 0;
@Directive({
  selector: '[pqTooltip]',
  host: {
    '(pointerenter)': 'enter($event)',
    '(pointermove)': 'move($event)',
    '(pointerdown)': 'touch($event)',
    '(pointercancel)': 'hide()',
    '(pointerleave)': 'leave($event)',
    '(focusin)': 'focusIn()',
    '(focusout)': 'focusOut($event)',
    '(click)': 'activate()',
    '(dblclick)': 'hide()',
  },
})
export class Tooltip {
  // One pending/visible owner across the application, including independently rendered widgets.
  private static owner: Tooltip | null = null;
  readonly text = input('', { alias: 'pqTooltip' });
  readonly heading = input('', { alias: 'pqTooltipHeading' });
  readonly atPointer = input(false, { alias: 'pqTooltipAtPointer' });
  private point: { x: number; y: number } | null = null;
  private touchClick = false;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private panel: HTMLDivElement | null = null;
  private showTimer?: ReturnType<typeof setTimeout>;
  private hideTimer?: ReturnType<typeof setTimeout>;
  private generation = 0;
  private hostHovered = false;
  private panelHovered = false;
  private focused = false;
  private destroyed = false;
  private readonly dismiss = () => this.hide();
  private readonly outside = (event: Event) => {
    if (
      event.target instanceof Node &&
      !this.host.contains(event.target) &&
      !this.panel?.contains(event.target)
    )
      this.hide();
  };
  private readonly key = (event: KeyboardEvent) => {
    if (event.key === 'Escape') this.hide();
  };
  private readonly scroll = (event: Event) => {
    if (event.target instanceof Node && this.panel?.contains(event.target)) return;
    if (this.atPointer() && this.touchClick) return;
    this.hide();
  };
  constructor() {
    effect(() => {
      const text = this.text();
      this.heading();
      if (!text) this.hide();
      else if (Tooltip.owner === this && this.panel?.matches(':popover-open')) {
        this.renderContent();
        this.position();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.hide();
      this.panel?.remove();
    });
  }
  enter(event?: PointerEvent) {
    if (this.atPointer() && event) this.point = { x: event.clientX, y: event.clientY };
    this.hostHovered = true;
    if (this.atPointer() && event?.pointerType === 'touch') return;
    this.show(false);
  }
  move(event: PointerEvent) {
    if (!this.atPointer() || event.pointerType === 'touch') return;
    this.point = { x: event.clientX, y: event.clientY };
    this.position();
  }
  touch(event: PointerEvent) {
    if (!this.atPointer() || event.pointerType !== 'touch') return;
    this.point = { x: event.clientX, y: event.clientY };
    this.touchClick = true;
    this.focused = true;
    this.clearTimers();
  }
  activate() {
    if (this.atPointer() && this.touchClick) {
      this.touchClick = false;
      this.show(true);
      return;
    }
    this.hide();
  }
  leave(event?: PointerEvent) {
    if (this.atPointer() && event?.pointerType === 'touch') return;
    this.hostHovered = false;
    // Pointer interaction relinquishes focus ownership too; a mouse-focused control
    // must not pin a tooltip after its pointer leaves. The hover bridge stays available.
    this.focused = false;
    this.deferHide();
  }
  focusIn() {
    if (this.atPointer() && this.touchClick) return;
    if (!this.touchClick) this.point = null;
    this.focused = true;
    this.show(true);
  }
  focusOut(event: FocusEvent) {
    this.focused = event.relatedTarget instanceof Node && this.host.contains(event.relatedTarget);
    if (!this.focused) this.hide();
  }
  show(immediate: boolean) {
    this.clearTimers();
    if (!this.text() || this.destroyed) return;
    const handoff =
      Tooltip.owner !== null &&
      Tooltip.owner !== this &&
      !!Tooltip.owner.panel?.matches(':popover-open');
    if (Tooltip.owner && Tooltip.owner !== this) Tooltip.owner.hide();
    Tooltip.owner = this;
    const generation = ++this.generation;
    this.listen();
    const present = () => {
      this.showTimer = undefined;
      if (
        this.destroyed ||
        generation !== this.generation ||
        Tooltip.owner !== this ||
        !this.text() ||
        !(this.hostHovered || this.focused || this.panelHovered)
      )
        return;
      if (!this.panel) {
        this.panel = document.createElement('div');
        this.panel.id = 'pq-tooltip-' + ++nextTooltipId;
        this.panel.className = 'pq-tooltip';
        this.panel.setAttribute('role', 'tooltip');
        this.panel.setAttribute('popover', 'manual');
        this.panel.addEventListener('pointerenter', () => {
          this.panelHovered = true;
          this.clearTimers();
        });
        this.panel.addEventListener('pointerleave', () => {
          this.panelHovered = false;
          this.deferHide();
        });
        document.body.append(this.panel);
      }
      this.renderContent();
      const ids = new Set(
        (this.host.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean),
      );
      ids.add(this.panel.id);
      this.host.setAttribute('aria-describedby', [...ids].join(' '));
      if (!this.panel.matches(':popover-open')) this.panel.showPopover();
      this.position();
    };
    // Focus may be restored while the browser is still showing/hiding another
    // native popover. Present after that operation completes, in the same frame.
    // The generation/owner checks also cancel superseded microtasks.
    if (immediate || handoff || this.panel?.matches(':popover-open')) queueMicrotask(present);
    else this.showTimer = setTimeout(present, 300);
  }
  private deferHide() {
    this.clearTimers();
    ++this.generation; // Invalidate any queued open before it can become a stale popover.
    if (this.hostHovered || this.panelHovered || this.focused) return;
    if (!this.panel?.matches(':popover-open')) {
      this.hide();
      return;
    }
    this.hideTimer = setTimeout(() => {
      if (!this.hostHovered && !this.panelHovered && !this.focused) this.hide();
    }, 120); // Allow the pointer to cross the gap into hoverable tooltip content.
  }
  private renderContent() {
    if (!this.panel) return;
    const heading = this.heading();
    this.panel.classList.toggle('pq-tooltip-structured', !!heading);
    if (!heading) {
      this.panel.textContent = this.text();
      return;
    }
    const title = document.createElement('strong');
    title.className = 'pq-tooltip-heading';
    title.textContent = heading;
    const value = document.createElement('span');
    value.className = 'pq-tooltip-value';
    value.textContent = this.text();
    this.panel.replaceChildren(title, value);
  }
  hide() {
    this.clearTimers();
    ++this.generation;
    if (Tooltip.owner === this) Tooltip.owner = null;
    this.unlisten();
    this.hostHovered = false;
    this.focused = false;
    this.panelHovered = false;
    this.point = null;
    this.touchClick = false;
    if (!this.panel) return;
    if (this.panel.matches(':popover-open')) this.panel.hidePopover();
    const ids = (this.host.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .filter((id) => id && id !== this.panel?.id);
    if (ids.length) this.host.setAttribute('aria-describedby', ids.join(' '));
    else this.host.removeAttribute('aria-describedby');
  }
  private clearTimers() {
    clearTimeout(this.showTimer);
    clearTimeout(this.hideTimer);
    this.showTimer = undefined;
    this.hideTimer = undefined;
  }
  private position() {
    if (!this.panel?.matches(':popover-open')) return;
    const box = this.host.getBoundingClientRect(),
      size = this.panel.getBoundingClientRect();
    if (!this.visibleAnchor(box)) {
      this.hide();
      return;
    }
    if (this.atPointer()) {
      const point = this.point ?? { x: box.left + box.width / 2, y: box.bottom };
      const x =
        point.x + 12 + size.width <= innerWidth - 8 ? point.x + 12 : point.x - size.width - 12;
      const y =
        point.y + 12 + size.height <= innerHeight - 8 ? point.y + 12 : point.y - size.height - 12;
      this.panel.style.left = Math.max(8, Math.min(x, innerWidth - size.width - 8)) + 'px';
      this.panel.style.top = Math.max(8, Math.min(y, innerHeight - size.height - 8)) + 'px';
      return;
    }
    // Tall targets need vertical placement so a tooltip cannot cover neighboring hover targets.
    // Compact controls (including collapsed navigation) retain their existing side placement.
    const beside = box.height <= box.width * 1.5 && box.right + size.width + 16 <= innerWidth;
    const left = beside ? box.right + 8 : box.left + (box.width - size.width) / 2;
    const above = box.top - size.height - 8;
    const top = beside
      ? box.top + (box.height - size.height) / 2
      : above >= 8
        ? above
        : box.bottom + 8;
    this.panel.style.left = Math.max(8, Math.min(left, innerWidth - size.width - 8)) + 'px';
    this.panel.style.top = Math.max(8, Math.min(top, innerHeight - size.height - 8)) + 'px';
  }
  private visibleAnchor(box: DOMRect) {
    if (!this.host.isConnected) return false;
    let top = Math.max(0, box.top),
      bottom = Math.min(innerHeight, box.bottom);
    let left = Math.max(0, box.left),
      right = Math.min(innerWidth, box.right);
    for (let parent = this.host.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent),
        bounds = parent.getBoundingClientRect();
      if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) {
        top = Math.max(top, bounds.top + parent.clientTop);
        bottom = Math.min(bottom, bounds.top + parent.clientTop + parent.clientHeight);
      }
      if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) {
        left = Math.max(left, bounds.left + parent.clientLeft);
        right = Math.min(right, bounds.left + parent.clientLeft + parent.clientWidth);
      }
    }
    return bottom > top && right > left;
  }
  private listen() {
    if (this.atPointer()) document.addEventListener('pointerdown', this.outside);
    document.addEventListener('keydown', this.key);
    window.addEventListener('scroll', this.scroll, true);
    window.addEventListener('resize', this.dismiss);
    window.addEventListener('blur', this.dismiss);
  }
  private unlisten() {
    document.removeEventListener('pointerdown', this.outside);
    document.removeEventListener('keydown', this.key);
    window.removeEventListener('scroll', this.scroll, true);
    window.removeEventListener('resize', this.dismiss);
    window.removeEventListener('blur', this.dismiss);
  }
}
