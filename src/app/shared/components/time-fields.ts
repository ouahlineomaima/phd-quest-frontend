import { Component, input, output } from '@angular/core';
import { Select } from './select';
@Component({
  selector: 'pq-time-fields',
  imports: [Select],
  template:
    '<div role="group" [attr.aria-label]="label()" class="time-fields"><pq-select [label]="label()+\' hours\'" [value]="value().slice(0,2)" [options]="hours" [disabled]="disabled()" (changed)="changed.emit($event+\':\'+value().slice(3))"/><span aria-hidden="true">:</span><pq-select [label]="label()+\' minutes\'" [value]="value().slice(3)" [options]="minutes" [disabled]="disabled()" (changed)="changed.emit(value().slice(0,2)+\':\'+$event)"/></div>',
  styles: [
    '.time-fields{display:flex;align-items:center;gap:var(--space-8)}pq-select{min-width:5rem;flex:1}',
  ],
})
export class TimeFields {
  readonly label = input.required<string>();
  readonly value = input('18:00');
  readonly disabled = input(false);
  readonly changed = output<string>();
  readonly hours = Array.from({ length: 24 }, (_, i) => ({
    value: String(i).padStart(2, '0'),
    label: String(i).padStart(2, '0'),
  }));
  readonly minutes = Array.from({ length: 60 }, (_, i) => ({
    value: String(i).padStart(2, '0'),
    label: String(i).padStart(2, '0'),
  }));
}
