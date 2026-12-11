import { Component, computed, input, output, signal } from '@angular/core';
import type { ResearchLevel } from '../../core/services/research-api';
@Component({
  selector: 'pq-checkpoint-picker',
  standalone: true,
  template: `<section class="stack" aria-label="Roadmap checkpoint selection">
    <label
      >Search checkpoints<input
        type="search"
        [value]="search()"
        [disabled]="disabled()"
        (input)="search.set($any($event.target).value)"
    /></label>
    @for (level of filtered(); track level.id) {
      <fieldset>
        <legend>Level {{ level.displayNumber ?? level.levelNumber }} · {{ level.title }}</legend>
        @for (cp of level.checkpoints; track cp.checkpointIdentity || cp.id) {
          <label class="option"
            ><input
              type="checkbox"
              [disabled]="disabled() || blocked().includes(level.levelNumber + ':' + cp.id)"
              [checked]="selected().includes(level.levelNumber + ':' + cp.id)"
              (change)="toggle(level.levelNumber + ':' + cp.id, $any($event.target).checked)"
            /><span
              >{{ cp.title
              }}<small>{{ cp.completed ? 'Manually validated' : 'Not validated' }}</small></span
            ></label
          >
        }
      </fieldset>
    } @empty {
      <p class="muted small">No matching checkpoints. Existing selections are retained.</p>
    }
  </section>`,
  styles: [
    `
      fieldset {
        border: 0;
        padding: 0;
        min-width: 0;
      }
      legend {
        font-size: var(--text-caption);
        color: var(--muted);
        padding-bottom: var(--space-8);
      }
      .option {
        display: flex;
        align-items: start;
        gap: var(--space-8);
        padding: var(--space-8);
        margin-bottom: var(--space-4);
        border-radius: var(--radius-8);
        background: var(--surface-raised);
      }
      input[type='checkbox'] {
        width: auto;
        margin-top: 3px;
      }
      .option span {
        overflow-wrap: anywhere;
        min-width: 0;
        font-size: var(--text-body);
      }
      small {
        display: block;
        color: var(--muted);
        font-size: var(--text-caption);
      }
    `,
  ],
})
export class CheckpointPicker {
  readonly levels = input<ResearchLevel[]>([]);
  readonly selected = input<string[]>([]);
  readonly disabled = input(false);
  readonly blocked = input<string[]>([]);
  readonly changed = output<string[]>();
  readonly search = signal('');
  readonly filtered = computed(() =>
    this.levels()
      .map((l) => ({
        ...l,
        checkpoints: l.checkpoints.filter((c) =>
          (l.title + ' ' + c.title).toLowerCase().includes(this.search().trim().toLowerCase()),
        ),
      }))
      .filter((l) => l.checkpoints.length),
  );
  toggle(id: string, checked: boolean) {
    this.changed.emit(
      checked
        ? [...new Set([...this.selected(), id])]
        : this.selected().filter((old) => old !== id),
    );
  }
}
