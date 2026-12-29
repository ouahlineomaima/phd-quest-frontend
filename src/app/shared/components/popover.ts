import { Directive, DestroyRef, ElementRef, inject, input, output, signal } from '@angular/core';
import { popoverPosition } from './popover-position';

/** Native light dismissal with shared placement, keyboard handling and focus return. */
@Directive({
  selector: '[pqPopover]',
  exportAs: 'pqPopover',
  host: {
    popover: 'auto',
    tabindex: '-1',
    '[attr.role]': 'kind()',
    '(toggle)': 'onToggle($event)',
    '(beforetoggle)': 'beforeToggle($event)',
    '(keydown)': 'key($event)',
  },
})
export class Popover {
  readonly kind = input<'dialog' | 'menu' | 'group'>('dialog', { alias: 'pqPopoverKind' });
  readonly matchWidth = input(false, { alias: 'pqPopoverMatchWidth' });
  readonly opened = output<boolean>({ alias: 'pqPopoverOpen' });
  readonly isOpen = signal(false);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private trigger: HTMLElement | null = null;
  private observer: ResizeObserver | null = null;
  private frame = 0;
  private destroyed = false;
  private readonly reposition = () => this.position();
  private readonly onFocus = (event: FocusEvent) => this.focusChanged(event);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.cleanup();
    });
  }
  toggle(anchor: HTMLElement) {
    if (this.isOpen() && this.trigger === anchor) this.close(true);
    else this.show(anchor);
  }
  show(anchor: HTMLElement) {
    this.trigger = anchor;
    if (!this.element.matches(':popover-open')) this.element.showPopover();
    this.isOpen.set(true);
    this.opened.emit(true);
    this.position();
    this.observer?.disconnect();
    this.observer = new ResizeObserver(this.reposition);
    this.observer.observe(this.element);
    this.observer.observe(anchor);
    window.addEventListener('resize', this.reposition);
    window.addEventListener('scroll', this.reposition, true);
    document.addEventListener('focusin', this.onFocus);
    if (this.kind() === 'menu') (this.items()[0] ?? this.element).focus({ preventScroll: true });
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      if (this.destroyed || !this.isOpen()) return;
      this.position();
      if (this.kind() !== 'menu') this.element.focus({ preventScroll: true });
    });
  }
  close(restoreFocus = false) {
    if (!this.isOpen()) return;
    this.element.hidePopover();
    this.isOpen.set(false);
    this.opened.emit(false);
    this.cleanup();
    if (restoreFocus && this.trigger?.isConnected) this.trigger.focus({ preventScroll: true });
  }
  onToggle(event: Event) {
    if ((event as ToggleEvent).newState === 'closed') {
      this.isOpen.set(false);
      this.opened.emit(false);
      this.cleanup();
    }
  }
  beforeToggle(event: Event) {
    if (
      (event as ToggleEvent).newState === 'closed' &&
      this.element.contains(document.activeElement)
    )
      this.trigger?.focus({ preventScroll: true });
  }
  key(event: KeyboardEvent) {
    const target = event.target;
    const editing =
      target instanceof HTMLElement &&
      (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable);
    if (editing && ['Home', 'End'].includes(event.key)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    } else if (
      this.kind() === 'menu' &&
      ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)
    ) {
      event.preventDefault();
      const items = this.items(),
        index = items.indexOf(document.activeElement as HTMLElement);
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    }
  }
  focusChanged(event: FocusEvent) {
    if (
      this.isOpen() &&
      event.target instanceof Node &&
      event.target !== this.trigger &&
      !this.element.contains(event.target)
    )
      this.close(false);
  }
  private items() {
    return [
      ...this.element.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not(:disabled):not([aria-disabled="true"]),[role="menuitemradio"]:not(:disabled):not([aria-disabled="true"])',
      ),
    ];
  }
  private position() {
    if (!this.isOpen() || !this.trigger) return;
    const anchor = this.trigger.getBoundingClientRect();
    if (this.matchWidth()) {
      if (anchor.bottom < 0 || anchor.top > innerHeight) {
        this.close();
        return;
      }
      this.element.style.width = Math.min(anchor.width, innerWidth - 16) + 'px';
      this.element.style.minWidth = '0';
      this.element.style.maxHeight =
        Math.max(40, Math.min(320, Math.max(innerHeight - anchor.bottom - 16, anchor.top - 16))) +
        'px';
      this.element.style.boxSizing = 'border-box';
    }
    const point = popoverPosition(anchor, this.element.getBoundingClientRect(), {
      width: innerWidth,
      height: innerHeight,
    });
    this.element.style.left = point.left + 'px';
    this.element.style.top = point.top + 'px';
  }
  private cleanup() {
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    this.observer = null;
    window.removeEventListener('resize', this.reposition);
    window.removeEventListener('scroll', this.reposition, true);
    document.removeEventListener('focusin', this.onFocus);
  }
}
