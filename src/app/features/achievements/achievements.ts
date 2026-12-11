import { Component, computed, inject, signal } from '@angular/core';
import { Badge, Card, EmptyState, Loading, PageHeader, Progress } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { StatusChips } from '../../shared/components/status-chips';
import { AchievementsState } from '../../core/services/achievements.service';
import { researchTimestamp } from '../../shared/formatting/research-format';
import { GamificationState } from '../../core/services/gamification.service';
@Component({
  selector: 'pq-achievements',
  standalone: true,
  imports: [Badge, Card, EmptyState, Loading, PageHeader, Progress, Icon, StatusChips],
  templateUrl: './achievements.html',
  styleUrl: './achievements.scss',
})
export class Achievements {
  readonly state = inject(AchievementsState);
  readonly gamification = inject(GamificationState);
  readonly filter = signal('all');
  readonly filters = [
    { value: 'all', label: 'All' },
    { value: 'unlocked', label: 'Unlocked' },
    { value: 'locked', label: 'Locked' },
  ];
  readonly unlocked = computed(() => this.state.items().filter((a) => a.unlockedAt).length);
  readonly visible = computed(() =>
    this.state
      .items()
      .filter(
        (a) =>
          this.filter() === 'all' ||
          (this.filter() === 'unlocked' ? !!a.unlockedAt : !a.unlockedAt),
      )
      .sort(
        (a, b) =>
          (b.unlockedAt ? Date.parse(b.unlockedAt) : -Infinity) -
            (a.unlockedAt ? Date.parse(a.unlockedAt) : -Infinity) || a.code.localeCompare(b.code),
      ),
  );
  readonly timestamp = researchTimestamp;
  readonly timezone = computed(() => this.gamification.summary()?.timezone ?? 'UTC');
  constructor() {
    this.state.load();
  }
}
