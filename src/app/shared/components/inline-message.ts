import { Component, input } from '@angular/core';
import { Icon } from './icon/icon';

/** Contextual advisory surface; never publishes a toast or interrupts focus. */
@Component({
  selector: 'pq-inline-message',
  standalone: true,
  imports: [Icon],
  template: '<pq-icon name="warning" /><div class="message-content"><ng-content /></div>',
  host: { role: 'note', '[attr.aria-label]': 'label()' },
  styles: [
    `
      :host {
        display: flex;
        align-items: flex-start;
        gap: var(--space-8);
        padding: var(--space-12);
        border: 1px solid color-mix(in srgb, var(--xp-gold) 30%, transparent);
        border-radius: var(--radius-8);
        background: var(--gold-soft);
        color: var(--xp-gold);
        font-size: var(--text-caption);
        line-height: 1.6;
      }
      pq-icon {
        flex: none;
        margin-top: 2px;
      }
      .message-content {
        min-width: 0;
      }
    `,
  ],
})
export class InlineMessage {
  readonly label = input('Workload warning');
}
