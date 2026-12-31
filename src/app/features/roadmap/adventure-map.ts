import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { ResearchLevel } from '../../core/services/research-api';
import { LevelMarker } from './level-marker';
import { Tooltip } from '../../shared/components/tooltip';
import { researchDate } from '../../shared/formatting/research-format';
import { adventureLayout } from './adventure-layout';
import type { IslandGroup, MarkerDeadline } from './adventure-layout';
@Component({
  selector: 'pq-adventure-map',
  standalone: true,
  imports: [LevelMarker, Tooltip],
  templateUrl: './adventure-map.html',
  styleUrl: './adventure-map.scss',
})
export class AdventureMap {
  readonly defenseTargetDate = input<string | null>(null);
  readonly defenseRemaining = input('');
  readonly date = researchDate;
  readonly appearance = input<'fantasy-game' | 'anime-adventure' | 'normal'>('fantasy-game');
  readonly groups = input<IslandGroup[]>([]);
  readonly disabled = input(false);
  readonly selected = input<string | null>(null);
  readonly deadlines = input<Record<string, MarkerDeadline>>({});
  readonly opened = output<ResearchLevel>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroy = inject(DestroyRef);
  readonly width = signal(1000);
  readonly layout = computed(() => adventureLayout(this.groups(), this.width(), this.appearance()));
  constructor() {
    afterNextRender(() => {
      const observer = new ResizeObserver(([entry]) => {
        if (entry?.contentRect.width) this.width.set(entry.contentRect.width);
      });
      observer.observe(this.host.nativeElement);
      this.destroy.onDestroy(() => observer.disconnect());
    });
  }
}
