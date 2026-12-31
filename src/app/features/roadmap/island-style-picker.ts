import { Component, input, output } from '@angular/core';
export const ISLAND_STYLES = ['watchtower', 'observatory', 'temple', 'fortress'] as const;
export type IslandStyle = (typeof ISLAND_STYLES)[number];
export function islandStyle(id: string): IslandStyle {
  return ISLAND_STYLES[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 4];
}
@Component({
  selector: 'pq-island-preview',
  standalone: true,
  template: `<img
    [src]="'/art/roadmap/' + style() + '-640.webp'"
    width="640"
    height="427"
    alt=""
    draggable="false"
    loading="lazy"
  />`,
  styles: [
    `
      :host {
        display: block;
      }
      img {
        display: block;
        width: 100%;
        height: auto;
        object-fit: contain;
      }
    `,
  ],
})
export class IslandPreview {
  readonly style = input<IslandStyle>('watchtower');
}
let nextPicker = 0;
@Component({
  selector: 'pq-island-style-picker',
  standalone: true,
  imports: [IslandPreview],
  template: `<fieldset>
    <legend>Island style</legend>
    <div class="styles">
      @for (style of styles; track style) {
        <label [class.selected]="value() === style"
          ><input
            type="radio"
            [name]="name"
            [value]="style"
            [checked]="value() === style"
            [disabled]="disabled()"
            (change)="changed.emit(style)"
          /><pq-island-preview [style]="style" /><span>{{
            style[0].toUpperCase() + style.slice(1)
          }}</span
          ><span class="indicator" aria-hidden="true">{{
            value() === style ? '✓' : ''
          }}</span></label
        >
      }
    </div>
  </fieldset>`,
  styles: [
    `
      fieldset {
        border: 0;
        padding: 0;
        min-width: 0;
      }
      legend {
        font-weight: 600;
        margin-bottom: var(--space-8);
      }
      .styles {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--space-12);
      }
      label {
        position: relative;
        display: block;
        border: 1px solid var(--border);
        border-radius: var(--radius-8);
        padding: var(--space-8);
        text-align: center;
        cursor: pointer;
        background: var(--surface);
      }
      label.selected {
        border-color: var(--primary);
        background: var(--primary-soft);
      }
      label:focus-within {
        outline: 2px solid var(--primary-text);
        outline-offset: 2px;
      }
      input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
      }
      .indicator {
        position: absolute;
        right: var(--space-8);
        top: var(--space-8);
        color: var(--primary-text);
      }
      span {
        font-size: var(--text-caption);
      }
    `,
  ],
})
export class IslandStylePicker {
  readonly styles = ISLAND_STYLES;
  readonly name = 'island-style-' + nextPicker++;
  readonly value = input<IslandStyle>('watchtower');
  readonly disabled = input(false);
  readonly changed = output<IslandStyle>();
}
