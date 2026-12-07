import { Component, computed, input, output } from '@angular/core';
import { Tooltip } from './tooltip';
import { researchDate } from '../formatting/research-format';
import {
  MONTHS,
  WEEKDAYS,
  METRIC_LEGENDS,
  dayStatus,
  focusDuration,
  heatmapColumns,
  intensity,
} from '../../features/activity/activity.models';
import type { ActivityDay, ActivityMetric } from '../../features/activity/activity.models';

@Component({
  selector: 'pq-activity-heatmap',
  standalone: true,
  imports: [Tooltip],
  template: ` <div
      class="heatmap-scroll"
      tabindex="0"
      [attr.aria-label]="label() + '. Scroll horizontally to see all dates.'"
    >
      <div class="heatmap" [class.compact]="compact()" role="group" [attr.aria-label]="label()">
        <div class="weekday-labels" aria-hidden="true">
          <span></span>
          @for (day of weekdays; track day) {
            <span>{{ day }}</span>
          }
        </div>
        @for (column of columns(); track $index; let columnIndex = $index) {
          <div class="week-column">
            <span class="month-label" aria-hidden="true">{{
              monthLabel(column, columnIndex)
            }}</span>
            @for (day of column; track $index) {
              @if (day) {
                <button
                  type="button"
                  class="heat-cell"
                  [attr.data-date]="day.date"
                  [attr.data-level]="level(day, metric())"
                  [attr.data-period]="day.period"
                  [class.selected]="selected() === day.date"
                  [class.today]="today() === day.date"
                  [attr.aria-label]="description(day)"
                  [attr.aria-pressed]="selected() === day.date"
                  [attr.tabindex]="day.date === focusDate() ? 0 : -1"
                  [pqTooltip]="description(day)"
                  (focus)="focused = day.date"
                  (click)="dateSelected.emit(day.date)"
                  (keydown)="navigate($event, day.date)"
                ></button>
              } @else {
                <span class="padding-cell" aria-hidden="true"></span>
              }
            }
          </div>
        }
      </div>
    </div>
    <div class="heat-legend" aria-label="Activity intensity legend">
      @for (text of legend(); track $index; let level = $index) {
        <span
          ><i class="heat-cell" [attr.data-level]="level" aria-hidden="true"></i>{{ text }}</span
        >
      }
      @if (!compact()) {
        <span><i class="heat-cell" data-period="no-history" aria-hidden="true"></i>Unavailable</span
        ><span><i class="heat-cell" data-period="future" aria-hidden="true"></i>Future</span>
      }
    </div>
    @if (metric() === 'focus') {
      <p class="focus-unit-note">
        Positive minutes round up for intensity only; details keep measured time.
      </p>
    }`,
  styleUrl: './activity-heatmap.scss',
})
export class ActivityHeatmap {
  readonly days = input.required<ActivityDay[]>();
  readonly metric = input<ActivityMetric>('xp');
  readonly selected = input('');
  readonly today = input('');
  readonly label = input('Research activity');
  readonly compact = input(false);
  readonly dateSelected = output<string>();
  readonly weekdays = WEEKDAYS;
  readonly columns = computed(() => heatmapColumns(this.days()));
  readonly legend = computed(() => METRIC_LEGENDS[this.metric()]);
  readonly level = intensity;
  focused = '';
  focusDate() {
    return this.days().some((d) => d.date === this.focused)
      ? this.focused
      : this.days().some((d) => d.date === this.selected())
        ? this.selected()
        : this.days().some((d) => d.date === this.today())
          ? this.today()
          : this.days()[0]?.date;
  }
  monthLabel(column: (ActivityDay | null)[], index: number) {
    const first =
      column.find((day) => day?.date.endsWith('-01')) ??
      (index === 0 ? column.find((day) => day !== null) : null);
    return first ? MONTHS[Number(first.date.slice(5, 7)) - 1].slice(0, 3) : '';
  }
  description(day: ActivityDay) {
    return `${researchDate(day.date, true)}: ${day.metrics ? `${day.metrics.xpEarned} XP; ${day.metrics.tasksCompleted} first task completions; ${focusDuration(day.metrics.focusSeconds)} measured Focus; ` : 'XP unavailable; task completions unavailable; measured Focus unavailable; '}${dayStatus(day)}${day.period === 'elapsed' ? '. Retained records only.' : ''}`;
  }
  navigate(event: KeyboardEvent, date: string) {
    const shifts: Record<string, number> = {
      ArrowUp: -1,
      ArrowDown: 1,
      ArrowLeft: -7,
      ArrowRight: 7,
    };
    const index = this.days().findIndex((day) => day.date === date);
    let target = index + (shifts[event.key] ?? 0);
    if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = this.days().length - 1;
    else if (!(event.key in shifts)) return;
    event.preventDefault();
    target = Math.max(0, Math.min(this.days().length - 1, target));
    const button = (event.currentTarget as HTMLElement)
      .closest('.heatmap')
      ?.querySelector<HTMLButtonElement>(`[data-date="${this.days()[target].date}"]`);
    this.focused = this.days()[target].date;
    button?.focus();
  }
}
