import { Component, computed, inject, input, output } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import type { Goal, ResearchLevel } from '../../core/services/research-api';
import { ActionMenu } from '../../shared/components/action-menu';
import { Icon } from '../../shared/components/icon/icon';
import { Progress } from '../../shared/components/ui';
import { Disclosure } from '../../shared/components/disclosure';
import { ActivityResources } from '../resources/activity-resources';
import { Tooltip } from '../../shared/components/tooltip';
import { EntityNavigation } from '../../core/navigation/entity-navigation';
import { GoalStatus } from '../../shared/models/domain.enums';
import { goalPeriod, goalTypeLabel, scopeOf } from './goal.models';
import { researchDate, researchTimestamp } from '../../shared/formatting/research-format';
export type GoalTab = 'overview' | 'activities' | 'relationships' | 'resources';
@Component({
  selector: 'pq-goal-details',
  standalone: true,
  imports: [ActionMenu, Icon, Progress, Disclosure, ActivityResources, Tooltip],
  templateUrl: './goal-details.html',
  styleUrl: './goal-details.scss',
})
export class GoalDetails {
  readonly navigation = inject(EntityNavigation);
  private readonly toast = inject(ToastService);
  async copyReference() {
    try {
      await navigator.clipboard.writeText(this.goal().id);
      this.toast.show('Goal reference copied.', 'success');
    } catch {
      this.toast.show(
        'Clipboard unavailable. Copy the goal reference from its internal details URL.',
        'error',
      );
    }
  }
  readonly goal = input.required<Goal>();
  readonly editingActivities = input(false);
  readonly levels = input<ResearchLevel[]>([]);
  readonly relationshipsReady = input(false);
  readonly timezone = input('UTC');
  readonly timestamp = researchTimestamp;
  readonly tab = input<GoalTab>('overview');
  readonly tabChanged = output<GoalTab>();
  readonly edit = output<void>();
  readonly link = output<void>();
  readonly action = output<'complete' | 'reopen' | 'archive'>();
  readonly status = input('');
  readonly statusChanged = output<string>();
  readonly tabs: GoalTab[] = ['overview', 'activities', 'relationships', 'resources'];
  readonly date = researchDate;
  readonly period = goalPeriod;
  readonly scope = computed(() => scopeOf(this.goal()));
  readonly typeLabel = goalTypeLabel;
  readonly menu = computed(() =>
    this.goal().status === GoalStatus.Archived
      ? []
      : [
          {
            id: this.goal().completedAt ? 'reopen' : 'complete',
            label: this.goal().completedAt ? 'Reopen goal' : 'Validate goal',
            icon: 'check',
          },
          { id: 'archive', label: 'Archive goal', icon: 'archive', danger: true },
        ],
  );
  readonly groups = computed(() => {
    const tasks = (this.goal().linkedTasks ?? []).filter(
      (task) => !this.status() || String(task.status) === this.status(),
    );
    return [...new Set(tasks.map((task) => task.weekId))].sort().map((week) => ({
      week,
      days: [...new Set(tasks.filter((task) => task.weekId === week).map((task) => task.date))]
        .sort()
        .map((date) => ({
          date,
          tasks: tasks.filter((task) => task.weekId === week && task.date === date),
        })),
    }));
  });
  readonly checkpointLinks = computed(() =>
    this.levels().flatMap((level) =>
      level.checkpoints
        .filter((checkpoint) => checkpoint.goalIds?.includes(this.goal().id))
        .map((checkpoint) => ({
          key: level.id + ':' + (checkpoint.checkpointIdentity ?? checkpoint.id),
          level: level.displayNumber,
          title: checkpoint.title,
          id: checkpoint.id,
        })),
    ),
  );
  readonly relatedLevel = computed(() =>
    this.levels().find((level) =>
      this.goal().relatedRoadmapLevelId
        ? level.id === this.goal().relatedRoadmapLevelId
        : level.levelNumber === this.goal().relatedRoadmapLevel,
    ),
  );
  chosen(action: string) {
    if (action === 'complete' || action === 'reopen' || action === 'archive')
      this.action.emit(action);
  }
  tabKey(event: KeyboardEvent, tab: GoalTab) {
    const index = this.tabs.indexOf(tab);
    let next: number;
    if (event.key === 'ArrowRight') next = (index + 1) % this.tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + this.tabs.length - 1) % this.tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = this.tabs.length - 1;
    else return;
    event.preventDefault();
    this.tabChanged.emit(this.tabs[next]);
    (event.currentTarget as HTMLElement).parentElement
      ?.querySelector<HTMLButtonElement>('#goal-tab-' + this.tabs[next])
      ?.focus();
  }
}
