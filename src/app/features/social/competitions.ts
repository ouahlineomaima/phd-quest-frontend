import { Component, computed, DestroyRef, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { SocialData } from './social-data';
import { CompetitionEditor } from './competition-editor';
import { CompetitionDrawer } from './competition-drawer';
import type { Competition } from './social.models';
import { emptyPage, objective, scoreValue, competitionDates, reasonLabel } from './social.models';
import { SectionTabs } from '../../shared/components/section-tabs';
import { Pagination } from '../../shared/components/pagination';
import { Icon } from '../../shared/components/icon/icon';
import { Badge, Loading, EmptyState, Progress } from '../../shared/components/ui';
import { ActionMenu } from '../../shared/components/action-menu';
import { researchErrorDetails } from '../../core/services/research-api';
import { RefreshSnapshot, setChanged } from './silent-refresh';
import { challengeComparison, remainingTime } from './social.models';
@Component({
  selector: 'pq-competitions',
  imports: [
    CompetitionEditor,
    CompetitionDrawer,
    SectionTabs,
    Pagination,
    Icon,
    Badge,
    Loading,
    EmptyState,
    Progress,
    ActionMenu,
  ],
  templateUrl: './competitions.html',
  styleUrl: './social.scss',
})
export class Competitions {
  readonly data = inject(SocialData);
  readonly accountGeneration = this.data.auth.generation();
  private readonly clock = signal(0);
  readonly tab = signal('active');
  readonly page = signal(1);
  readonly search = signal('');
  readonly result = signal(emptyPage<Competition>());
  readonly summary = signal({ active: 0, upcoming: 0, victories: 0 });
  readonly loading = signal(true);
  readonly error = signal('');
  readonly selected = signal('');
  readonly creating = signal(false);
  readonly editor = viewChild(CompetitionEditor);
  readonly drawer = viewChild(CompetitionDrawer);
  readonly objective = objective;
  readonly value = scoreValue;
  readonly dates = competitionDates;
  readonly reason = reasonLabel;
  readonly compare = challengeComparison;
  remaining(c: Competition) {
    this.clock();
    return remainingTime(c);
  }
  private snapshot = new RefreshSnapshot();
  readonly tabs = [
    { id: 'active', label: 'Active' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'invitations', label: 'Invitations' },
    { id: 'history', label: 'History' },
  ];
  readonly pending = computed(() => this.selected() || this.creating());
  constructor() {
    const destroy = inject(DestroyRef);
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed(destroy))
      .subscribe((params) => {
        const id = params.get('competition');
        if (id && /^[a-f0-9-]{36}$/i.test(id) && this.canLeave()) this.selected.set(id);
      });
    effect((cleanup) => {
      this.data.revision();
      const tab = this.tab(),
        page = this.page(),
        search = this.search();
      const epoch = this.data.epoch;
      let initial = this.snapshot.begin(JSON.stringify([tab, page, search]));
      this.loading.set(initial);
      let polling: { destroy(): void } | undefined;
      const timer = setTimeout(
        () => {
          polling = this.data.watch(
            'competitions:' + JSON.stringify([tab, page, search]),
            () =>
              forkJoin({
                summary: this.data.competitionSummary(),
                rows: this.data.competitions(tab, page, search),
              }),
            (r) => {
              if (epoch !== this.data.epoch) return;
              this.snapshot.accept();
              initial = false;
              this.clock.set(Date.now());
              setChanged(this.summary, r.summary);
              setChanged(this.result, r.rows);
              this.error.set('');
              this.loading.set(false);
              if (!r.rows.items.length && page > 1)
                this.page.set(Math.max(1, r.rows.pagination.totalPages));
            },
            (e: unknown) => {
              if (initial) this.error.set(researchErrorDetails(e));
              this.loading.set(false);
            },
          );
        },
        search ? 180 : 0,
      );
      cleanup(() => {
        clearTimeout(timer);
        polling?.destroy();
      });
    });
  }
  choose(tab: string) {
    this.tab.set(tab);
    this.page.set(1);
    this.search.set('');
  }
  open(id: string) {
    if (this.canLeave()) this.selected.set(id);
  }
  canLeave() {
    return (
      (!this.editor() || this.editor()!.canLeave()) && (!this.drawer() || this.drawer()!.canLeave())
    );
  }
}
