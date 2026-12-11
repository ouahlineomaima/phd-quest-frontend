import { privateCallbackActive } from '../../core/auth/research-scope';
import { watchPlanningChanges } from '../weekly-plan/services/planning-api';
import { Notification } from '../../shared/components/notification';
import type { ElementRef } from '@angular/core';
import { Component, DestroyRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Card, EmptyState, Loading, Badge } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { StaleConflict } from '../../shared/components/stale-conflict';
import { EditorFeedback } from '../../shared/state/editor-feedback';
import { ResearchReferences } from '../../shared/state/research-references';
import { SkillsFacade } from './skills-facade';
import { SkillEditors } from './skill-editors';
import { SkillDetail } from './skill-detail';
import { PROFICIENCIES } from './skill.models';
import type { ResearchSkill } from './skill.models';
import { SKILL_LEVEL_VALUES } from '../../shared/models/domain.enums';
import type { SkillDetailTab } from './skill-detail-tabs';
import { AuthSession } from '../../core/auth/auth-session';
import { Proficiency } from '../../shared/components/proficiency';
import { Pagination } from '../../shared/components/pagination';
import { Tooltip } from '../../shared/components/tooltip';
@Component({
  selector: 'pq-skills',
  standalone: true,
  providers: [SkillsFacade, EditorFeedback, ResearchReferences],
  imports: [
    Notification,
    Card,
    EmptyState,
    Loading,
    Badge,
    Icon,
    StaleConflict,
    SkillEditors,
    SkillDetail,
    Proficiency,
    Pagination,
    Tooltip,
  ],
  templateUrl: './skills.html',
  styleUrl: './skills.scss',
  host: {
    '[class.drawer-open]': '!!current()',
    '[class.drawer-expanded]': 'expanded()',
    '(window:beforeunload)': 'beforeUnload($event)',
    '(window:focus)': 'synchronize()',
  },
})
export class Skills {
  private readonly accountAlive = privateCallbackActive();
  readonly accountGeneration = inject(AuthSession, { optional: true })?.generation();
  readonly state = inject(SkillsFacade);
  readonly feedback = inject(EditorFeedback);
  private readonly destroy = inject(DestroyRef);
  private focusFrame = 0;
  private readonly viewPositions = new Map<string, ReturnType<Skills['capturePosition']>>();
  private readonly workspace = viewChild<ElementRef<HTMLElement>>('workspace');
  private readonly detail = viewChild(SkillDetail);
  private readonly editors = viewChild(SkillEditors);
  readonly activeTab = signal<SkillDetailTab>('overview');
  readonly expanded = signal(false);
  readonly collapsedCategories = signal<ReadonlySet<string>>(new Set());
  readonly unavailable = signal('');
  readonly tree = this.state.tree;
  readonly current = this.state.current;
  readonly selectedId = this.state.selectedId;
  readonly loading = this.state.loading;
  readonly busy = computed(() => this.feedback.busy() || this.loading());
  readonly error = computed(() => this.state.error() || this.feedback.error());
  readonly success = this.feedback.success;
  readonly conflictDraft = this.feedback.conflictDraft;
  readonly latestRecord = this.feedback.latestRecord;
  readonly proficiencyNames = PROFICIENCIES;
  readonly allLevels = SKILL_LEVEL_VALUES;
  readonly search = signal('');
  readonly categoryFilter = signal('');
  readonly proficiencyFilter = signal('');
  readonly archived = signal('active');
  readonly sort = signal('custom');
  readonly view = signal('tree');
  readonly pageSize = signal(10);
  readonly page = signal(1);
  readonly currentPage = computed(() =>
    Math.min(this.page(), Math.max(1, Math.ceil(this.filtered().length / this.pageSize()))),
  );
  readonly paged = computed(() =>
    this.filtered().slice(
      (this.currentPage() - 1) * this.pageSize(),
      this.currentPage() * this.pageSize(),
    ),
  );
  readonly filtered = computed(() =>
    this.tree()
      .skills.filter((s) => {
        const category = this.tree().categories.find((c) => c.id === s.categoryId),
          historical = !!s.archivedAt || !category || !!category.archivedAt;
        return (
          (this.archived() === 'all' ||
            (this.archived() === 'archived' ? historical : !historical)) &&
          (!this.categoryFilter() || s.categoryId === this.categoryFilter()) &&
          (this.proficiencyFilter() === '' || String(s.proficiency) === this.proficiencyFilter()) &&
          s.name.toLowerCase().includes(this.search().toLowerCase())
        );
      })
      .sort((a, b) =>
        this.sort() === 'proficiency'
          ? b.proficiency - a.proficiency || a.name.localeCompare(b.name)
          : this.sort() === 'category'
            ? this.categoryName(a.categoryId).localeCompare(this.categoryName(b.categoryId)) ||
              a.sortOrder - b.sortOrder
            : a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      ),
  );
  readonly groups = computed(() => {
    const categories = [...this.tree().categories].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
    );
    return [
      ...categories.map((category) => ({
        category,
        skills: this.filtered().filter((s) => s.categoryId === category.id),
      })),
      {
        category: {
          id: 'missing',
          name: 'Unavailable category',
          color: 'purple',
          icon: 'book',
          description: 'Historical skills whose category is unavailable',
          sortOrder: 999,
          archivedAt: 'historical',
        },
        skills: this.filtered().filter((s) => !categories.some((c) => c.id === s.categoryId)),
      },
    ].filter((g) => g.skills.length);
  });
  categoryName(id: string) {
    return this.tree().categories.find((c) => c.id === id)?.name ?? 'Unavailable category';
  }
  categoryColor(id: string) {
    return this.tree().categories.find((c) => c.id === id)?.color ?? 'purple';
  }
  editable(skill: ResearchSkill) {
    const category = this.tree().categories.find((c) => c.id === skill.categoryId);
    return !skill.archivedAt && !!category && !category.archivedAt;
  }
  milestone(skill: ResearchSkill) {
    return skill.targeted?.some((g) => g.ready && g.targetLevel > skill.proficiency);
  }
  constructor() {
    effect(() => {
      this.search();
      this.categoryFilter();
      this.proficiencyFilter();
      this.archived();
      this.sort();
      this.pageSize();
      this.page.set(1);
    });
    watchPlanningChanges(() => this.state.load());
    this.state.load();
    this.destroy.onDestroy(() => cancelAnimationFrame(this.focusFrame));
    effect(() => {
      if (
        this.state.loaded() &&
        !this.loading() &&
        this.selectedId() &&
        !this.current() &&
        !this.editors()?.dialogOpen()
      ) {
        this.selectedId.set('');
        this.unavailable.set('The selected skill is no longer available. Choose another skill.');
        this.queueFocus(() =>
          document.getElementById('skill-search')?.focus({ preventScroll: true }),
        );
      }
    });
  }
  load(): void {
    this.state.load();
  }
  synchronize(): void {
    if (!this.busy() && !this.editors()?.dialogOpen() && !this.detail()?.hasUnsavedChanges())
      this.state.load();
  }
  select(id: string): void {
    if (this.busy() || this.editors()?.dialogOpen() || !this.tree().skills.some((s) => s.id === id))
      return;
    if (
      id !== this.selectedId() &&
      (!(this.detail()?.canLeave() ?? true) || !this.discardRetainedDraft())
    )
      return;
    const position = this.capturePosition();
    const opening = !this.current();
    this.detail()?.rememberScroll();
    this.unavailable.set('');
    this.selectedId.set(id);
    this.queueFocus(() => {
      if (opening) this.restorePosition(position);
      document.getElementById('skill-details')?.focus({ preventScroll: true });
    });
  }
  closeDetails(): void {
    if (this.busy() || this.editors()?.dialogOpen()) return;
    if (!(this.detail()?.canLeave() ?? true) || !this.discardRetainedDraft()) return;
    const id = this.selectedId(),
      position = this.capturePosition();
    this.selectedId.set('');
    this.queueFocus(() => {
      this.restorePosition(position);
      this.focusSkill(id);
    });
  }
  toggleExpanded(): void {
    if (this.busy() || this.editors()?.dialogOpen()) return;
    this.detail()?.prepareResize();
    this.expanded.update((value) => !value);
    this.queueFocus(() => this.detail()?.restoreScroll());
  }
  toggleCategory(id: string): void {
    const categories = new Set(this.collapsedCategories());
    if (!categories.delete(id)) categories.add(id);
    this.collapsedCategories.set(categories);
  }
  changeView(view: 'tree' | 'list'): void {
    if (this.busy() || this.editors()?.dialogOpen() || this.view() === view) return;
    this.viewPositions.set(this.view(), this.capturePosition());
    this.view.set(view);
    this.queueFocus(() =>
      this.restorePosition(this.viewPositions.get(view) ?? { top: 0, id: undefined, offset: 0 }),
    );
  }
  canLeave(): boolean {
    return (this.detail()?.canLeave() ?? true) && (this.editors()?.canLeave() ?? true);
  }
  beforeUnload(event: BeforeUnloadEvent): void {
    if (
      this.feedback.busy() ||
      this.conflictDraft() ||
      this.editors()?.hasUnsavedChanges() ||
      this.detail()?.hasUnsavedChanges()
    ) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  private queueFocus(work: () => void): void {
    cancelAnimationFrame(this.focusFrame);
    this.focusFrame = requestAnimationFrame(() => {
      if (!this.accountAlive()) return;
      if (!this.destroy.destroyed) work();
    });
  }
  private capturePosition() {
    const workspace = this.workspace()?.nativeElement;
    const top = workspace?.getBoundingClientRect().top ?? 0;
    const anchor = [
      ...(workspace?.querySelectorAll<HTMLElement>('.node-select, .list-row') ?? []),
    ].find(
      (node) =>
        node.getClientRects().length &&
        node.getBoundingClientRect().top >= top &&
        node.getBoundingClientRect().top < top + (workspace?.clientHeight ?? 0),
    );
    return {
      top: workspace?.scrollTop ?? 0,
      id: anchor?.id,
      offset: (anchor?.getBoundingClientRect().top ?? top) - top,
    };
  }
  private restorePosition(position: ReturnType<Skills['capturePosition']>): void {
    const workspace = this.workspace()?.nativeElement;
    if (!workspace) return;
    const anchor = position.id ? document.getElementById(position.id) : null;
    workspace.scrollTop = anchor?.getClientRects().length
      ? workspace.scrollTop +
        anchor.getBoundingClientRect().top -
        workspace.getBoundingClientRect().top -
        position.offset
      : position.top;
  }
  private focusSkill(id: string): void {
    const node = document.getElementById('skill-node-' + id);
    (node?.getClientRects().length && !node.matches(':disabled')
      ? node
      : document.getElementById('skill-search')
    )?.focus({
      preventScroll: true,
    });
  }
  returnToList(): void {
    if (this.expanded() || window.matchMedia('(max-width: 760px)').matches) this.closeDetails();
    else this.focusSkill(this.selectedId());
  }
  inspectLatest(): void {
    this.feedback.inspectLatest();
  }
  discardDraft(): void {
    this.feedback.discardDraft();
  }
  private discardRetainedDraft(): boolean {
    if (!this.conflictDraft()) return true;
    if (!window.confirm('Discard retained skill changes?')) return false;
    this.feedback.discardDraft();
    return true;
  }
}
