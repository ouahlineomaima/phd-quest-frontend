import { Component, effect, inject, input, output, signal } from '@angular/core';
import { SocialData } from './social-data';
import { emptyPage } from './social.models';
import type { Friend } from './social.models';
import { Pagination } from '../../shared/components/pagination';
import { Loading } from '../../shared/components/ui';
import { researchError } from '../../core/services/research-api';
@Component({
  selector: 'pq-friend-picker',
  imports: [Pagination, Loading],
  styleUrl: './social.scss',
  template: `<div class="social-stack">
    <label
      >Search accepted friends<input
        type="search"
        aria-label="Search accepted friends"
        placeholder="Search friends…"
        [disabled]="disabled()"
        [value]="search()"
        (input)="search.set($any($event.target).value); page.set(1)"
    /></label>
    <p class="support" role="status">
      {{ selected().length }} selected · Invitations require explicit acceptance.
    </p>
    @if (loading()) {
      <pq-loading label="Loading friends" />
    }
    @if (error()) {
      <p class="social-error" role="alert">{{ error() }}</p>
      <button type="button" class="button small" (click)="reload.update(inc)">Retry friends</button>
    }
    @for (row of result().items; track row.userId) {
      <label class="social-row"
        ><input
          type="checkbox"
          [checked]="selected().includes(row.userId)"
          [disabled]="
            disabled() ||
            excluded().includes(row.userId) ||
            (!selected().includes(row.userId) && selected().length >= 19)
          "
          (change)="toggle(row.userId)"
        /><span
          >{{ row.displayName }}
          @if (excluded().includes(row.userId)) {
            <small class="support">Already invited</small>
          }
        </span></label
      >
    }
    @if (!loading() && !error() && !result().items.length) {
      <p class="support">No matching accepted friends.</p>
    }
    <pq-pagination
      [total]="result().pagination.total"
      [page]="page()"
      [size]="5"
      [sizes]="[5]"
      [disabled]="disabled() || loading()"
      (pageChanged)="page.set($event)"
      entity="friends"
    />
  </div>`,
})
export class FriendPicker {
  readonly selected = input<string[]>([]);
  readonly excluded = input<string[]>([]);
  readonly disabled = input(false);
  readonly changed = output<string[]>();
  readonly search = signal('');
  readonly page = signal(1);
  readonly reload = signal(0);
  readonly result = signal(emptyPage<Friend>());
  readonly error = signal('');
  readonly loading = signal(false);
  readonly inc = (n: number) => n + 1;
  private data = inject(SocialData);
  constructor() {
    effect((cleanup) => {
      this.reload();
      this.data.revision();
      const page = this.page(),
        search = this.search();
      this.loading.set(true);
      let sub: { unsubscribe(): void } | undefined;
      const timer = setTimeout(
        () => {
          sub = this.data.friends('friends', page, search).subscribe({
            next: (r) => {
              this.result.set(r);
              this.error.set('');
              this.loading.set(false);
              if (!r.items.length && page > 1) this.page.set(Math.max(1, r.pagination.totalPages));
            },
            error: (e: unknown) => {
              this.error.set(researchError(e));
              this.loading.set(false);
            },
          });
        },
        search ? 180 : 0,
      );
      cleanup(() => {
        clearTimeout(timer);
        sub?.unsubscribe();
      });
    });
  }
  toggle(id: string) {
    this.changed.emit(
      this.selected().includes(id)
        ? this.selected().filter((v) => v !== id)
        : [...this.selected(), id],
    );
  }
}
