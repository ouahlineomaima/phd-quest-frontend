import { Component, input } from '@angular/core';
import { SKILL_LEVEL_LABELS, type SkillLevel } from '../models/domain.enums';

@Component({
  selector: 'pq-proficiency',
  standalone: true,
  template: `<span
    class="proficiency"
    [attr.aria-label]="'Confirmed proficiency ' + value() + ' of 4: ' + names[value()]"
  >
    <span class="steps" aria-hidden="true">
      @for (step of steps; track step) {
        <i [class.filled]="value() >= step"></i>
      }
    </span>
    <span
      >{{ names[value()] }} <small>{{ value() }}/4</small></span
    >
  </span>`,
  styles: [
    `
      :host {
        display: inline-block;
        min-width: 0;
      }
      .proficiency {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        font-size: var(--text-caption);
        color: var(--text);
      }
      .steps {
        display: flex;
        gap: 3px;
        flex: none;
      }
      .steps i {
        width: 10px;
        height: 6px;
        background: var(--border);
        border-radius: 3px;
      }
      .steps i.filled {
        background: var(--branch, var(--primary));
      }
      small {
        color: var(--muted);
        white-space: nowrap;
      }
    `,
  ],
})
export class Proficiency {
  readonly value = input.required<SkillLevel>();
  readonly names = SKILL_LEVEL_LABELS;
  readonly steps = [1, 2, 3, 4];
}
