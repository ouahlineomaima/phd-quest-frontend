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
import { Badge, Card, Progress } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { StaleConflict } from '../../shared/components/stale-conflict';
import { SkillProgressCard } from './skill-progress';
import { PROFICIENCIES, PROFICIENCY_MEANINGS, SOURCE_LABELS } from './skill.models';
import type { ResearchSkill, SkillEvidence } from './skill.models';
import { SkillLevel } from '../../shared/models/domain.enums';
import type { TargetSkillLevel } from '../../shared/models/domain.enums';
import { SKILL_DETAIL_TABS, skillTabForKey } from './skill-detail-tabs';
import type { SkillDetailTab } from './skill-detail-tabs';
@Component({
  selector: 'pq-skill-detail',
  standalone: true,
  imports: [Badge, Card, Progress, Icon, SkillProgressCard, StaleConflict],
  templateUrl: './skill-detail.html',
  styleUrls: ['./skills.scss', './skill-detail.scss'],
})
export class SkillDetail {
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
    if (this.busy() || document.querySelector('dialog:modal')) return;
    this.rememberScroll();
    this.tabChanged.emit(tab);
  }
  tabKey(event: KeyboardEvent, tab: SkillDetailTab) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = skillTabForKey(tab, event.key);
    if (!next || this.busy()) return;
    event.preventDefault();
    this.chooseTab(next);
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
  changeTarget(event: Event, index: number) {
    const select = event.target as HTMLSelectElement;
    this.target.emit({ index, value: select.value });
    // This is an immediate command; show the authoritative value until refresh confirms it.
    select.value = String(this.skill().associations[index].targetLevel ?? '');
  }
  readonly edit = output<void>();
  readonly proficiency = output<void>();
  readonly archive = output<void>();
  readonly link = output<void>();
  readonly target = output<{ index: number; value: string }>();
  readonly unlink = output<number>();
  readonly evidence = output<SkillEvidence | null>();
  readonly removeEvidence = output<SkillEvidence>();
  readonly selected = output<string>();
  readonly returnToList = output<void>();
  readonly proficiencyNames = PROFICIENCIES;
  readonly proficiencyMeanings = PROFICIENCY_MEANINGS;
  readonly sourceLabels = SOURCE_LABELS;
  readonly SkillLevel = SkillLevel;
  readonly targetLevels = [
    SkillLevel.Beginner,
    SkillLevel.Developing,
    SkillLevel.Proficient,
    SkillLevel.Advanced,
  ];
  readonly targetedGroups = computed(() => this.skill().targeted.filter((g) => g.total > 0));
  suggested(target: TargetSkillLevel): string {
    return target > this.skill().proficiency
      ? 'Ready to review Level ' + target + ' / ' + PROFICIENCIES[target]
      : 'Achieved activity milestone';
  }
}
