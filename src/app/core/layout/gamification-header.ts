import { Notification } from '../../shared/components/notification';
import { Component, inject, output, signal, viewChild } from '@angular/core';
import { Icon } from '../../shared/components/icon/icon';
import { Popover } from '../../shared/components/popover';
import { RouterLink } from '@angular/router';
import { GamificationState } from '../services/gamification.service';

type Indicator = 'streak' | 'xp' | 'level';
@Component({
  selector: 'pq-gamification-header',
  imports: [Notification, Icon, Popover, RouterLink],
  templateUrl: './gamification-header.html',
  styleUrl: './gamification-header.scss',
})
export class GamificationHeader {
  readonly state = inject(GamificationState);
  readonly opening = output<void>();
  readonly open = signal<Indicator | null>(null);
  private readonly panel = viewChild<Popover>('details');
  toggle(kind: Indicator, event: Event) {
    if (this.open() === kind) return this.close(true);
    this.opening.emit();
    this.open.set(kind);
    this.panel()?.show(event.currentTarget as HTMLElement);
  }
  close(restoreFocus = false) {
    this.panel()?.close(restoreFocus);
    this.open.set(null);
  }
  indicators(count: number) {
    return Array.from({ length: Math.max(0, Math.min(7, count)) }, (_, i) => i);
  }
  readableDate(value: string) {
    // This is already the backend's local calendar date; do not shift it between zones.
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat('en', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(date)
      : 'Date unavailable';
  }
}
