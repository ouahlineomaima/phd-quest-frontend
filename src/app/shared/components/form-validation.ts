import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
let nextFieldId = 0;

export function fieldMessage(validity: ValidityState, label: string): string {
  if (validity.valueMissing)
    return label === 'Confirmation' ? 'Confirm this option to continue.' : `${label} is required.`;
  if (validity.typeMismatch) return `Enter a valid ${label.toLowerCase()}.`;
  if (validity.rangeUnderflow || validity.rangeOverflow)
    return `${label} is outside the allowed range.`;
  if (validity.stepMismatch || validity.badInput)
    return `Enter a valid whole value for ${label.toLowerCase()}.`;
  if (validity.tooLong) return `${label} is too long.`;
  if (validity.patternMismatch) return `Check the format of ${label.toLowerCase()}.`;
  return `Check ${label.toLowerCase()}.`;
}

@Directive({
  selector: 'form[pqFormValidation]',
  exportAs: 'pqFormValidation',
  host: { novalidate: '', class: 'pq-validated-form' },
})
export class FormValidation {
  private readonly form = inject<ElementRef<HTMLFormElement>>(ElementRef).nativeElement;
  private attempted = false;
  private touched = new WeakSet<Field>();
  private readonly errors = new Map<Field, HTMLElement>();
  private readonly server = new Map<Field, string>();
  private readonly labels = new WeakMap<Field, string>();
  constructor() {
    const input = (event: Event) => {
      const field = this.field(event.target);
      if (!field) return;
      this.server.delete(field);
      if (this.attempted || this.touched.has(field)) this.render(field);
    };
    const blur = (event: Event) => {
      const field = this.field(event.target);
      if (!field) return;
      this.touched.add(field);
      this.render(field);
    };
    this.form.addEventListener('input', input, true);
    this.form.addEventListener('change', input, true);
    this.form.addEventListener('focusout', blur, true);
    const observer = new MutationObserver(() => this.prepare());
    afterNextRender(() => {
      this.prepare();
      observer.observe(this.form, { childList: true, subtree: true });
    });
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      this.form.removeEventListener('input', input, true);
      this.form.removeEventListener('change', input, true);
      this.form.removeEventListener('focusout', blur, true);
    });
  }
  private field(node: EventTarget | null): Field | null {
    return node instanceof HTMLInputElement ||
      node instanceof HTMLSelectElement ||
      node instanceof HTMLTextAreaElement
      ? node
      : null;
  }
  private fields(): Field[] {
    return Array.from(this.form.elements).filter((node): node is Field => !!this.field(node));
  }
  private prepare() {
    for (const field of this.fields()) {
      if (!field.id) field.id = `pq-field-${++nextFieldId}`;
      const label = field.labels?.[0];
      const explicitLabel = field.getAttribute('aria-label');
      if (explicitLabel) this.labels.set(field, explicitLabel);
      if (!this.labels.has(field))
        this.labels.set(
          field,
          field.type === 'checkbox'
            ? 'Confirmation'
            : field.getAttribute('aria-label') ||
                Array.from(label?.childNodes ?? [])
                  .filter((node) => node.nodeType === Node.TEXT_NODE)
                  .map((node) => node.textContent?.trim())
                  .filter(Boolean)
                  .join(' ') ||
                label?.textContent?.trim() ||
                'This field',
        );
      if (label && field.type !== 'checkbox') {
        let caption = label.querySelector<HTMLElement>(':scope > .pq-field-label');
        if (!caption && field.required) {
          const text = Array.from(label.childNodes).filter(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
          );
          caption = label.querySelector<HTMLElement>(':scope > span:not(.pq-field-error)');
          if (!caption && text.length) {
            caption = document.createElement('span');
            label.insertBefore(caption, text[0]);
            for (const node of text) caption.appendChild(node);
          }
          caption?.classList.add('pq-field-label');
        }
        let marker = caption?.querySelector<HTMLElement>('.pq-required-marker');
        if (caption && field.required && !marker) {
          marker = document.createElement('span');
          marker.className = 'pq-required-marker';
          marker.setAttribute('aria-hidden', 'true');
          marker.textContent = '*';
          caption.appendChild(marker);
          if (!field.hasAttribute('aria-label'))
            field.setAttribute('aria-label', this.labels.get(field) ?? 'This field');
        }
        if (marker) marker.hidden = !field.required;
      }
    }
  }
  private render(field: Field) {
    this.prepare();
    const message =
      field.willValidate && (!field.validity.valid || this.server.has(field))
        ? (this.server.get(field) ??
          fieldMessage(field.validity, this.labels.get(field) ?? 'This field'))
        : '';
    let error = this.errors.get(field);
    const id = field.id + '-validation';
    const descriptions = new Set(
      (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean),
    );
    if (message) {
      if (!error) {
        error = document.createElement('span');
        error.id = id;
        error.className = 'pq-field-error';
        error.setAttribute('role', 'alert');
        const label = field.closest('label');
        (label ?? field.parentElement)?.appendChild(error);
        this.errors.set(field, error);
      }
      if (error.textContent !== message) error.textContent = message;
      field.setAttribute('aria-invalid', 'true');
      descriptions.add(id);
      // Keep the field's accessible name independent of its inline error text.
      if (!field.hasAttribute('aria-label') && field.type !== 'checkbox')
        field.setAttribute('aria-label', this.labels.get(field) ?? 'This field');
    } else {
      error?.remove();
      this.errors.delete(field);
      field.removeAttribute('aria-invalid');
      descriptions.delete(id);
    }
    if (descriptions.size) field.setAttribute('aria-describedby', [...descriptions].join(' '));
    else field.removeAttribute('aria-describedby');
    const proxy = field.closest('pq-select')?.querySelector('button.select-trigger');
    if (proxy) {
      for (const attribute of ['aria-invalid', 'aria-describedby']) {
        const value = field.getAttribute(attribute);
        if (value) proxy.setAttribute(attribute, value);
        else proxy.removeAttribute(attribute);
      }
    }
  }
  validate(): boolean {
    this.attempted = true;
    this.prepare();
    const fields = this.fields();
    for (const field of fields) this.render(field);
    const first = fields.find((field) => field.getAttribute('aria-invalid') === 'true');
    if (first) this.focus(first);
    return !first;
  }
  private focus(field: Field) {
    field.dispatchEvent(new Event('invalid', { cancelable: true }));
    for (let parent = field.parentElement; parent; parent = parent.parentElement)
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'nearest' });
  }
  reset() {
    this.attempted = false;
    this.touched = new WeakSet();
    this.server.clear();
    for (const [field, error] of this.errors) {
      error.remove();
      field.removeAttribute('aria-invalid');
      const ids = (field.getAttribute('aria-describedby') ?? '')
        .split(/\s+/)
        .filter((id) => id && id !== error.id);
      if (ids.length) field.setAttribute('aria-describedby', ids.join(' '));
      else field.removeAttribute('aria-describedby');
    }
    this.errors.clear();
  }
  serverErrors(details: unknown) {
    if (!Array.isArray(details)) return;
    this.prepare();
    for (const item of details as unknown[]) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as { field?: unknown; message?: unknown };
      if (typeof entry.field !== 'string') continue;
      const name = entry.field.replace(/^command\./, '');
      for (const field of this.fields())
        if (field.name && (field.name === name || field.name.startsWith(name + '.'))) {
          this.server.set(
            field,
            typeof entry.message === 'string' ? entry.message : 'Check this value.',
          );
          this.render(field);
        }
    }
    const first = this.fields().find((field) => this.server.has(field));
    if (first) this.focus(first);
  }
}
