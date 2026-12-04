import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

// Native details preserve all controls and draft state; never conditionally destroy the body.
@Directive({ selector: 'details[pqDisclosure]', host: { class: 'pq-disclosure' } })
export class Disclosure {
  constructor() {
    const element = inject<ElementRef<HTMLDetailsElement>>(ElementRef).nativeElement;
    let attempted = false;
    const mark = () => {
      if (attempted)
        element.classList.toggle(
          'has-error',
          !!element.querySelector(':invalid,[aria-invalid="true"]'),
        );
    };
    const invalid = () => {
      attempted = true;
      element.open = true;
      mark();
    };
    element.addEventListener('invalid', invalid, true);
    element.addEventListener('input', mark, true);
    element.addEventListener('change', mark, true);
    inject(DestroyRef).onDestroy(() => {
      element.removeEventListener('invalid', invalid, true);
      element.removeEventListener('input', mark, true);
      element.removeEventListener('change', mark, true);
    });
  }
}
