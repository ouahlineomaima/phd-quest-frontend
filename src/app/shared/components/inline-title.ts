import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Icon } from './icon/icon';
import { Tooltip } from './tooltip';
import { FormValidation } from './form-validation';

@Component({
  selector: 'pq-inline-title',
  standalone: true,
  imports: [Icon, Tooltip, FormValidation],
  template: `
    @if (!editing()) {
      <div class="title-display">
        <h2>
          <button
            type="button"
            class="title-text"
            [disabled]="disabled() || busy()"
            [attr.aria-label]="label() + ': ' + value() + '. Press Enter to edit.'"
            [pqTooltip]="hint()"
            (dblclick)="start()"
            (click)="$event.detail === 0 && start()"
            (keydown.enter)="start($event)"
            (keydown.space)="start($event)"
          >
            {{ value() }}
          </button>
        </h2>
        <button
          type="button"
          class="icon-button edit-title"
          [attr.aria-label]="'Edit ' + label().toLowerCase()"
          [disabled]="disabled() || busy()"
          (click)="start()"
        >
          <pq-icon name="edit" />
        </button>
      </div>
    } @else {
      <form
        pqFormValidation
        class="compact-form inline-form"
        (submit)="submit($event)"
        (keydown.escape)="escape($event)"
      >
        <label
          >{{ label()
          }}<input
            #field
            name="title"
            required
            maxlength="160"
            [disabled]="busy()"
            [value]="draft()"
            (input)="draft.set($any($event.target).value)"
        /></label>
        <div class="inline-actions">
          <button
            type="button"
            class="icon-button"
            [disabled]="busy()"
            [attr.aria-label]="'Cancel ' + label().toLowerCase() + ' editing'"
            (click)="cancel()"
          >
            <pq-icon name="close" />
          </button>
          <button type="submit" class="button small primary" [disabled]="busy()">
            {{ busy() ? 'Saving...' : 'Save' }}
          </button>
        </div>
        @if (error()) {
          <p class="warning" role="alert">{{ error() }}</p>
        }
      </form>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .title-display {
        display: flex;
        align-items: center;
        gap: var(--space-8);
      }
      h2 {
        min-width: 0;
        font-size: 1rem;
        line-height: 1.5;
      }
      .title-text {
        padding: 0;
        border: 0;
        background: transparent;
        text-align: left;
        color: var(--text);
        font: inherit;
        font-weight: 600;
        overflow-wrap: anywhere;
        cursor: text;
      }
      .edit-title {
        flex-shrink: 0;
        width: var(--control-sm);
        height: var(--control-sm);
        opacity: 0;
      }
      .title-display:hover .edit-title,
      .title-display:focus-within .edit-title {
        opacity: 1;
      }
      .inline-form {
        display: flex;
        align-items: end;
        flex-wrap: wrap;
        gap: var(--space-8);
      }
      .inline-form label {
        flex: 1;
        min-width: min(220px, 100%);
      }
      .inline-actions {
        display: flex;
        align-items: center;
        gap: var(--space-4);
      }
      .inline-form p {
        flex-basis: 100%;
      }
      @media (pointer: coarse), (max-width: 760px) {
        .edit-title {
          opacity: 1;
          width: var(--control-touch);
          height: var(--control-touch);
        }
        .inline-actions .button {
          min-height: var(--control-touch);
        }
      }
    `,
  ],
})
export class InlineTitle {
  readonly value = input.required<string>();
  readonly label = input('Year title');
  readonly hint = input('Double-click to edit year title');
  readonly disabled = input(false);
  readonly busy = input(false);
  readonly saved = output<string>();
  readonly started = output<void>();
  readonly ended = output<void>();
  readonly editing = signal(false);
  readonly draft = signal('');
  readonly error = signal('');
  private readonly validation = viewChild(FormValidation);
  private readonly tooltip = viewChild(Tooltip);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroy = inject(DestroyRef);
  private original = '';
  dirty() {
    return this.editing() && this.draft() !== this.original;
  }
  start(event?: Event) {
    event?.preventDefault();
    if (this.disabled() || this.busy() || this.editing()) return;
    this.tooltip()?.hide();
    this.original = this.value();
    this.draft.set(this.original);
    this.error.set('');
    this.editing.set(true);
    this.started.emit();
    requestAnimationFrame(() => {
      if (!this.destroy.destroyed) {
        this.field()?.nativeElement.focus();
        this.field()?.nativeElement.select();
      }
    });
  }
  submit(event: Event) {
    event.preventDefault();
    if (this.busy() || !this.validation()?.validate()) return;
    if (!this.draft().trim()) {
      this.validation()?.serverErrors([
        { field: 'title', message: this.label() + ' is required.' },
      ]);
      return;
    }
    this.error.set('');
    this.saved.emit(this.draft().trim());
  }
  fail(message: string, details?: unknown) {
    this.error.set(message);
    requestAnimationFrame(() => {
      if (!this.destroy.destroyed) this.validation()?.serverErrors(details);
    });
  }
  accept() {
    this.finish();
  }
  cancel(force = false): boolean {
    if (this.busy()) return false;
    if (
      !force &&
      this.dirty() &&
      !window.confirm('Discard unsaved ' + this.label().toLowerCase() + ' changes?')
    )
      return false;
    this.draft.set(this.original);
    this.finish();
    return true;
  }
  escape(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.cancel(true);
  }
  private finish() {
    this.editing.set(false);
    this.error.set('');
    this.ended.emit();
    requestAnimationFrame(() => {
      if (!this.destroy.destroyed)
        this.host.nativeElement.querySelector<HTMLButtonElement>('.title-text')?.focus();
    });
  }
}
