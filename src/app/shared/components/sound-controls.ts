import { Component, effect, inject, input, output } from '@angular/core';
import { Celebrations } from '../../core/services/celebrations';
import type { CelebrationStyle, ReminderSoundStyle } from '../../core/services/celebrations';
import { Select } from './select';
import type { SelectOption } from './select';
import { Icon } from './icon/icon';
import { Tooltip } from './tooltip';
let nextSound = 0;
@Component({
  selector: 'pq-sound-controls',
  imports: [Select, Icon, Tooltip],
  template: `<div class="sound-choice">
      <pq-select
        [label]="label() + ' sound style'"
        [options]="options()"
        [value]="selectedStyle()"
        [disabled]="disabled()"
        (changed)="styleChanged.emit($event)"
      />
      <button
        type="button"
        class="sound-play icon-button"
        [disabled]="disabled() || !enabled() || volume() === 0"
        [attr.aria-label]="
          playing()
            ? 'Stop ' + label().toLowerCase() + ' preview'
            : 'Preview ' + label().toLowerCase() + ' sound'
        "
        [pqTooltip]="playing() ? 'Stop preview' : 'Preview sound'"
        (click)="toggle()"
      >
        <pq-icon [name]="playing() ? 'stop' : 'play'" />
      </button>
    </div>
    <label class="volume-heading" [for]="id"
      ><span>Volume</span><output>{{ volume() }}%</output></label
    >
    <input
      [id]="id"
      type="range"
      min="0"
      max="100"
      step="1"
      [attr.aria-label]="label() + ' volume'"
      [value]="volume()"
      [disabled]="disabled()"
      (input)="volumeChanged.emit(+$any($event.target).value)"
    />`,
  styles: [
    `
      :host {
        display: grid;
        gap: var(--space-8);
        min-width: 0;
      }
      .sound-choice {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 44px;
        gap: var(--space-8);
        align-items: end;
        --control-md: 44px;
      }
      .sound-play {
        width: 44px;
        height: 44px;
        min-height: 44px;
        display: grid;
        place-items: center;
        border: 1px solid var(--border);
        border-radius: var(--radius-8);
        background: var(--surface);
        color: var(--primary-text);
      }
      .volume-heading {
        display: flex;
        justify-content: space-between;
        gap: var(--space-12);
        font-size: var(--text-caption);
        margin-top: var(--space-8);
      }
      input {
        width: 100%;
        accent-color: var(--primary);
      }
    `,
  ],
})
export class SoundControls {
  readonly label = input.required<string>();
  readonly family = input.required<'celebration' | 'reminder'>();
  readonly options = input.required<readonly SelectOption[]>();
  readonly selectedStyle = input.required<string>();
  readonly volume = input.required<number>();
  readonly enabled = input(true);
  readonly disabled = input(false);
  readonly styleChanged = output<string>();
  readonly volumeChanged = output<number>();
  readonly id = 'sound-volume-' + ++nextSound;
  private readonly audio = inject(Celebrations);
  playing() {
    return this.audio.previewing() === this.family();
  }
  constructor() {
    effect(() => {
      if ((!this.enabled() || this.volume() === 0 || this.disabled()) && this.playing())
        this.audio.stop();
    });
  }
  toggle() {
    if (this.playing()) {
      this.audio.stop();
      return;
    }
    if (!this.enabled() || this.disabled() || this.volume() === 0) return;
    if (this.family() === 'reminder')
      this.audio.previewReminder(this.selectedStyle() as ReminderSoundStyle, this.volume());
    else this.audio.preview(this.selectedStyle() as CelebrationStyle, this.volume());
  }
}
