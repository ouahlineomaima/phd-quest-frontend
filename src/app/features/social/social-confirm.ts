import { Component, input, output } from '@angular/core';
import { SocialDialog } from './social-dialog';
@Component({
  selector: 'pq-social-confirm',
  imports: [SocialDialog],
  template: `<pq-social-dialog [title]="title()" [busy]="busy()" (closed)="closed.emit()"
    ><p>{{ message() }}</p>
    @if (error()) {
      <p class="field-error" role="alert">{{ error() }}</p>
    }
    <div dialog-actions>
      <button class="button" [disabled]="busy()" (click)="closed.emit()">Cancel</button
      ><button
        class="button"
        [class.destructive]="danger()"
        [class.primary]="!danger()"
        [disabled]="busy()"
        (click)="confirmed.emit()"
      >
        {{ busy() ? 'Saving…' : action() }}
      </button>
    </div></pq-social-dialog
  >`,
})
export class SocialConfirm {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly action = input.required<string>();
  readonly danger = input(true);
  readonly busy = input(false);
  readonly error = input('');
  readonly confirmed = output<void>();
  readonly closed = output<void>();
}
