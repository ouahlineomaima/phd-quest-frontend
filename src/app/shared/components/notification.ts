import { Component, effect, inject, input, untracked } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import type { ToastTone } from '../../core/services/toast.service';

// Bridges existing feature feedback signals to the single application notification host.
@Component({
  selector: 'pq-notification',
  standalone: true,
  template: '',
  host: { hidden: '' },
})
export class Notification {
  readonly message = input.required<string>();
  readonly tone = input<ToastTone>('error');
  private readonly toasts = inject(ToastService);
  constructor() {
    effect(() => {
      const message = this.message(),
        tone = this.tone();
      untracked(() => this.toasts.show(message, tone));
    });
  }
}
