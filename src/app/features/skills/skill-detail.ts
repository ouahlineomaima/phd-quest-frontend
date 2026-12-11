import { privateCallbackActive } from '../../core/auth/research-scope';
import type { ElementRef } from '@angular/core';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Badge, Card } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { StaleConflict } from '../../shared/components/stale-conflict';
import { SkillProgressCard } from './skill-progress';
import { PROFICIENCIES, PROFICIENCY_MEANINGS, SOURCE_LABELS } from './skill.models';
import type { ResearchSkill, SkillEvidence } from './skill.models';
import type { TargetSkillLevel } from '../../shared/models/domain.enums';
import { SKILL_DETAIL_TABS, skillTabForKey } from './skill-detail-tabs';
import type { SkillDetailTab } from './skill-detail-tabs';
import { SkillActivities } from './skill-activities';
import { Proficiency } from '../../shared/components/proficiency';
import { Tooltip } from '../../shared/components/tooltip';
import { researchTimestamp } from '../../shared/formatting/research-format';
import { GamificationState } from '../../core/services/gamification.service';
@Component({
  selector: 'pq-skill-detail',
  standalone: true,
  imports: [
    Badge,
    Card,
    Icon,
    SkillProgressCard,
    StaleConflict,
    SkillActivities,
    Proficiency,
    Tooltip,
  ],
  templateUrl: './skill-detail.html',
  styleUrls: ['./skills.scss', './skill-detail.scss'],
})
export class SkillDetail {
  private readonly activities = viewChild(SkillActivities);
  private readonly calendar = inject(GamificationState);
  readonly timestamp = researchTimestamp;
  readonly timezone = computed(() => this.calendar.summary()?.timezone ?? 'UTC');
  readonly history = computed(() =>
    [...this.skill().proficiencyHistory].sort((a, b) => b.changedAt.localeCompare(a.changedAt)),
  );
  readonly assessmentTitle = computed(() =>
    this.history().length ? 'Proficiency assessment history' : 'Proficiency history',
  );
  canLeave() {
    return this.activities()?.canLeave() ?? true;
  }
  hasUnsavedChanges() {
    return !!this.activities()?.dirty() || !!this.activities()?.saving();
  }
  private readonly accountAlive = privateCallbackActive();
  readonly skill = input.required<ResearchSkill>();
  readonly categoryName = input.required<string>();
  readonly editable = input.required<boolean>();
  readonly busy = input(false);
  readonly tab = input<SkillDetailTab>('overview');
  readonly expanded = input(false);
  readonly conflictDraft = input('');
  readonly latestRecord = input('');
  readonly inspect = output<void>();
  readonly discard = output<void>();
  readonly tabChanged = output<SkillDetailTab>();
  readonly expand = output<void>();
  readonly closed = output<void>();
  readonly tabs = SKILL_DETAIL_TABS;
  readonly tabLabels = {
    overview: 'Overview',
    activities: 'Activities',
    evidence: 'Evidence',
    history: 'History',
  };
  readonly categoryIcon = input('skills');
  private readonly body = viewChild<ElementRef<HTMLElement>>('body');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly scrollPositions = new Map<string, number>();
  private context = '';
  private restoringScroll = false;
  private frame = 0;
  constructor() {
    effect(() => {
      const context = this.skill().id + ':' + this.tab();
      if (this.context === context) return;
      this.context = context;
      this.restoringScroll = true;
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => {
        if (this.accountAlive()) this.restoreScroll();
      });
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }
  rememberScroll() {
    if (this.restoringScroll) return;
    if (this.context)
      this.scrollPositions.set(this.context, this.body()?.nativeElement.scrollTop ?? 0);
  }
  restoreScroll() {
    const body = this.body()?.nativeElement;
    if (body) body.scrollTop = this.scrollPositions.get(this.context) ?? 0;
    this.restoringScroll = false;
  }
  prepareResize() {
    this.rememberScroll();
    this.restoringScroll = true;
  }
  chooseTab(tab: SkillDetailTab) {
    if (this.busy() || document.querySelector('dialog:modal')) return false;
    if (tab !== this.tab() && !(this.activities()?.canLeave() ?? true)) return false;
    this.rememberScroll();
    this.tabChanged.emit(tab);
    return true;
  }
  tabKey(event: KeyboardEvent, tab: SkillDetailTab) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = skillTabForKey(tab, event.key);
    if (!next || this.busy()) return;
    event.preventDefault();
    if (!this.chooseTab(next)) return;
    this.panel()
      ?.nativeElement.querySelector<HTMLButtonElement>('#skill-tab-' + next)
      ?.focus({ preventScroll: true });
  }
  escape(event: Event) {
    if (document.querySelector('dialog:modal') || this.busy()) return;
    event.preventDefault();
    event.stopPropagation();
    this.closed.emit();
  }
  readonly edit = output<void>();
  readonly proficiency = output<void>();
  readonly archive = output<void>();
  readonly evidence = output<SkillEvidence | null>();
  readonly removeEvidence = output<SkillEvidence>();
  readonly selected = output<string>();
  readonly returnToList = output<void>();
  readonly proficiencyNames = PROFICIENCIES;
  readonly proficiencyMeanings = PROFICIENCY_MEANINGS;
  readonly sourceLabels = SOURCE_LABELS;
  readonly targetedGroups = computed(() => this.skill().targeted.filter((g) => g.total > 0));
  suggested(target: TargetSkillLevel): string {
    return target > this.skill().proficiency
      ? 'Ready to review proficiency ' + target + ' / ' + PROFICIENCIES[target]
      : 'Achieved activity milestone';
  }
}
