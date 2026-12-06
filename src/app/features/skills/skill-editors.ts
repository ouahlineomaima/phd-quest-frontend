import { privateCallbackActive } from '../../core/auth/research-scope';
import {
  Component,
  ChangeDetectorRef,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { StaleConflict } from '../../shared/components/stale-conflict';
import { Notification } from '../../shared/components/notification';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { Disclosure } from '../../shared/components/disclosure';
import { FormValidation } from '../../shared/components/form-validation';
import { VisualPicker } from '../../shared/components/visual-picker';
import { concatMap, from, map, tap, toArray } from 'rxjs';
import { EditorFeedback } from '../../shared/state/editor-feedback';
import { SkillsFacade } from './skills-facade';
import { PROFICIENCIES, PROFICIENCY_MEANINGS, SKILL_ICONS, SKILL_COLORS } from './skill.models';
import type {
  ResearchSkill,
  SkillCategory,
  SkillEvidence,
  SkillIcon,
  SkillColor,
} from './skill.models';
import { SkillLevel, EvidenceType, SKILL_LEVEL_VALUES } from '../../shared/models/domain.enums';
@Component({
  selector: 'pq-skill-editors',
  standalone: true,
  imports: [StaleConflict, Notification, Icon, Tooltip, Disclosure, FormValidation, VisualPicker],
  templateUrl: './skill-editors.html',
  styleUrl: './skills.scss',
})
export class SkillEditors {
  private readonly accountAlive = privateCallbackActive();
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly state = inject(SkillsFacade);
  readonly feedback = inject(EditorFeedback);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly tree = this.state.tree;
  readonly current = this.state.current;
  readonly busy = this.feedback.busy;
  readonly error = this.feedback.error;
  readonly conflictDraft = this.feedback.conflictDraft;
  readonly latestRecord = this.feedback.latestRecord;
  readonly proficiencyNames = PROFICIENCIES;
  readonly proficiencyMeanings = PROFICIENCY_MEANINGS;
  readonly allLevels = SKILL_LEVEL_VALUES;
  readonly prerequisiteSearch = signal('');
  order: string[] = [];
  private initialOrder = '';
  readonly partialOrder = signal(false);
  private orderRows: { id: string; name: string; sortOrder: number; editVersion: string }[] = [];
  private orderKind = 'skill';
  orderId() {
    return (
      (this.orderKind === 'category' ? this.editingCategory?.id : this.editingSkill?.id) ?? 'new'
    );
  }
  prepareOrder(kind: string) {
    this.orderKind = kind;
    this.orderRows = [
      ...(kind === 'category'
        ? this.tree().categories.filter((c) => !c.archivedAt)
        : this.tree().skills.filter(
            (s) => !s.archivedAt && s.categoryId === this.skillForm.categoryId,
          )),
    ].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    this.order = this.orderRows.map((r) => r.id);
    if (!this.order.includes(this.orderId())) this.order.push(this.orderId());
    this.initialOrder = JSON.stringify(this.order);
    this.partialOrder.set(false);
  }
  orderPosition() {
    return this.order.indexOf(this.orderId());
  }
  moveOrder(delta: number) {
    const index = this.orderPosition(),
      next = index + delta;
    if (this.busy() || next < 0 || next >= this.order.length) return;
    const rows = [...this.order];
    [rows[index], rows[next]] = [rows[next], rows[index]];
    this.order = rows;
  }
  pickIcon(value: string) {
    this.categoryForm.icon = value as SkillIcon;
  }
  pickColor(value: string) {
    this.categoryForm.color = value as SkillColor;
  }
  readonly icons = SKILL_ICONS;
  readonly colors = SKILL_COLORS;
  private draftVersion?: string;
  readonly dialogOpen = signal(false);
  actionSkill: ResearchSkill | null = null;
  private activeDialog: HTMLDialogElement | null = null;
  private initialDraft = '';
  private opener: HTMLElement | null = null;
  private readonly pendingFocus = signal<{ opener: HTMLElement | null } | null>(null);
  private focusFrame = 0;
  constructor() {
    effect(() => {
      const pending = this.pendingFocus();
      if (!pending || this.state.loading() || this.busy() || this.dialogOpen()) return;
      cancelAnimationFrame(this.focusFrame);
      this.focusFrame = requestAnimationFrame(() => {
        if (!this.accountAlive()) return;
        if (this.state.loading() || this.busy() || this.dialogOpen()) return;
        const opener = pending.opener;
        const target =
          opener?.isConnected && !opener.matches(':disabled') && opener.getClientRects().length
            ? opener
            : document.getElementById(this.current() ? 'skill-details' : 'skill-manage-categories');
        target?.focus({ preventScroll: true });
        this.pendingFocus.set(null);
      });
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.focusFrame));
  }

  private readonly categoriesDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('categoriesDialog');
  private readonly skillEditor = viewChild.required<ElementRef<HTMLDialogElement>>('skillEditor');
  private readonly categoryEditor =
    viewChild.required<ElementRef<HTMLDialogElement>>('categoryEditor');
  private readonly proficiencyDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('proficiencyDialog');
  private readonly evidenceDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('evidenceDialog');
  private readonly confirmDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  editingCategory: SkillCategory | null = null;
  categoryForm = {
    name: '',
    description: '',
    icon: 'book' as SkillIcon,
    color: 'purple' as SkillColor,
    sortOrder: 0,
  };
  editingSkill: ResearchSkill | null = null;
  skillForm = {
    name: '',
    description: '',
    categoryId: '',
    sortOrder: 0,
    prerequisiteIds: [] as string[],
  };
  proficiency: SkillLevel = SkillLevel.NotStarted;
  justification = '';
  confirmed = false;
  editingEvidence: SkillEvidence | null = null;
  evidenceForm = { title: '', type: EvidenceType.Note, description: '', url: '' };
  confirmTitle = '';
  confirmText = '';
  private confirmWork: (() => void) | null = null;
  openCategory(category: SkillCategory | null, dialog: HTMLDialogElement) {
    if (this.conflictDraft()) return;
    this.draftVersion = category?.editVersion;
    this.editingCategory = category;
    this.categoryForm = category
      ? {
          name: category.name,
          description: category.description,
          icon: category.icon,
          color: category.color,
          sortOrder: category.sortOrder,
        }
      : {
          name: '',
          description: '',
          icon: 'book',
          color: 'purple',
          sortOrder: this.tree().categories.length,
        };
    this.conflictDraft.set('');
    this.latestRecord.set('');
    this.error.set('');
    this.prepareOrder('category');
    this.openDialog(dialog);
  }
  saveCategory(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    this.saveOrdered(
      this.editingCategory ? 'PATCH' : 'POST',
      'categories' + (this.editingCategory ? '/' + this.editingCategory.id : ''),
      this.categoryForm,
      dialog,
    );
  }
  openSkill(skill: ResearchSkill | null, dialog: HTMLDialogElement) {
    if (this.conflictDraft()) return;
    this.draftVersion = skill?.editVersion;
    this.editingSkill = skill;
    this.skillForm = skill
      ? {
          name: skill.name,
          description: skill.description,
          categoryId: skill.categoryId,
          sortOrder: skill.sortOrder,
          prerequisiteIds: [...skill.prerequisiteIds],
        }
      : {
          name: '',
          description: '',
          categoryId: this.tree().categories.find((c) => !c.archivedAt)?.id ?? '',
          sortOrder: this.tree().skills.length,
          prerequisiteIds: [],
        };
    this.conflictDraft.set('');
    this.latestRecord.set('');
    this.error.set('');
    this.prerequisiteSearch.set('');
    this.prepareOrder('skill');
    this.openDialog(dialog);
  }
  unavailablePrerequisites() {
    return this.skillForm.prerequisiteIds.filter(
      (id) => !this.tree().skills.some((skill) => skill.id === id),
    );
  }
  togglePrerequisite(id: string, checked: boolean) {
    this.skillForm.prerequisiteIds = this.skillForm.prerequisiteIds.filter((p) => p !== id);
    if (checked) this.skillForm.prerequisiteIds.push(id);
  }
  saveSkill(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    this.saveOrdered(
      this.editingSkill ? 'PATCH' : 'POST',
      this.editingSkill ? this.editingSkill.id : '',
      this.skillForm,
      dialog,
    );
  }
  openProficiency(dialog: HTMLDialogElement) {
    if (this.conflictDraft()) return;
    this.actionSkill = this.current();
    this.draftVersion = this.actionSkill?.editVersion;
    this.proficiency = this.actionSkill!.proficiency;
    this.justification = '';
    this.confirmed = false;
    this.conflictDraft.set('');
    this.latestRecord.set('');
    this.error.set('');
    this.openDialog(dialog);
  }
  saveProficiency(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    if (this.confirmed)
      this.mutate(
        'PATCH',
        this.actionSkill!.id + '/proficiency',
        { level: Number(this.proficiency), confirm: true, justification: this.justification },
        dialog,
      );
  }
  openEvidence(entry: SkillEvidence | null, dialog: HTMLDialogElement) {
    if (this.conflictDraft()) return;
    this.actionSkill = this.current();
    this.draftVersion = this.actionSkill?.editVersion;
    this.editingEvidence = entry;
    this.evidenceForm = {
      title: entry?.title ?? '',
      type: entry?.type ?? EvidenceType.Note,
      description: entry?.description ?? '',
      url: entry?.url ?? '',
    };
    this.conflictDraft.set('');
    this.latestRecord.set('');
    this.error.set('');
    this.openDialog(dialog);
  }
  saveEvidence(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    const body = {
      ...this.evidenceForm,
      ...(this.evidenceForm.type === EvidenceType.Note ? { url: null } : {}),
    };
    this.mutate(
      this.editingEvidence ? 'PATCH' : 'POST',
      this.actionSkill!.id +
        '/evidence' +
        (this.editingEvidence ? '/' + this.editingEvidence.id : ''),
      body,
      dialog,
    );
  }
  removeEvidence(entry: SkillEvidence, dialog: HTMLDialogElement) {
    const skillId = this.current()!.id;
    this.ask(
      'Remove evidence?',
      'This removes the evidence entry without changing proficiency or activity progress.',
      dialog,
      () => this.mutate('DELETE', skillId + '/evidence/' + entry.id, {}),
    );
  }
  archiveCategory(category: SkillCategory, dialog: HTMLDialogElement) {
    this.ask(
      'Archive ' + category.name + '?',
      'Its skills and history are preserved, excluded from active counts and available in archived views.',
      dialog,
      () => this.mutate('PATCH', 'categories/' + category.id + '/archive', {}),
    );
  }
  archiveSkill(skill: ResearchSkill, dialog: HTMLDialogElement) {
    this.ask(
      'Archive ' + skill.name + '?',
      'Evidence, prerequisites, links and proficiency history remain available as read-only history.',
      dialog,
      () => this.mutate('PATCH', skill.id + '/archive', {}),
    );
  }
  ask(title: string, text: string, dialog: HTMLDialogElement, work: () => void) {
    if (this.conflictDraft()) return;
    this.confirmTitle = title;
    this.confirmText = text;
    this.confirmWork = work;
    this.conflictDraft.set('');
    this.latestRecord.set('');
    this.error.set('');
    this.openDialog(dialog);
  }
  confirm(dialog: HTMLDialogElement) {
    this.closeDialog(dialog);
    this.confirmWork?.();
    this.confirmWork = null;
  }
  manageCategories(): void {
    this.openDialog(this.categoriesDialog().nativeElement);
  }
  editSkill(skill: ResearchSkill | null): void {
    this.openSkill(skill, this.skillEditor().nativeElement);
  }
  editCategory(category: SkillCategory | null): void {
    this.openCategory(category, this.categoryEditor().nativeElement);
  }
  confirmProficiency(): void {
    this.openProficiency(this.proficiencyDialog().nativeElement);
  }
  editEvidence(entry: SkillEvidence | null): void {
    this.openEvidence(entry, this.evidenceDialog().nativeElement);
  }
  confirmArchiveSkill(skill: ResearchSkill): void {
    this.archiveSkill(skill, this.confirmDialog().nativeElement);
  }
  confirmRemoveEvidence(entry: SkillEvidence): void {
    this.removeEvidence(entry, this.confirmDialog().nativeElement);
  }
  private openDialog(dialog: HTMLDialogElement): void {
    this.activeDialog = dialog;
    this.initialDraft = JSON.stringify(this.draft(dialog));
    this.dialogOpen.set(true);
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Editors are opened imperatively by a sibling presentation component.
    // Mark their local form fields for the default OnPush view.
    this.changeDetector.markForCheck();
    dialog.showModal();
  }
  private closeDialog(dialog?: HTMLDialogElement): void {
    if (!dialog) return;
    dialog.close();
    if (this.activeDialog === dialog) this.activeDialog = null;
    this.dialogOpen.set(!!this.element.nativeElement.querySelector('dialog[open]'));
    this.pendingFocus.set({ opener: this.opener });
  }
  private draft(dialog: HTMLDialogElement): unknown {
    switch (dialog.getAttribute('aria-labelledby')) {
      case 'category-editor-title':
        return { form: this.categoryForm, order: this.order };
      case 'skill-editor-title':
        return { form: this.skillForm, order: this.order };
      case 'proficiency-title':
        return { level: this.proficiency, reason: this.justification, confirmed: this.confirmed };
      case 'evidence-title':
        return this.evidenceForm;
      default:
        return null;
    }
  }
  hasUnsavedChanges(): boolean {
    return (
      !!this.activeDialog?.open &&
      JSON.stringify(this.draft(this.activeDialog)) !== this.initialDraft
    );
  }
  canLeave(): boolean {
    return (
      !this.busy() &&
      (!(this.hasUnsavedChanges() || this.conflictDraft()) ||
        window.confirm('Discard unsaved skill changes?'))
    );
  }
  requestClose(dialog: HTMLDialogElement): boolean {
    if (!this.canLeave()) return false;
    this.closeDialog(dialog);
    if (this.partialOrder()) this.state.load();
    this.partialOrder.set(false);
    this.feedback.reset();
    return true;
  }
  cancel(event: Event, dialog: HTMLDialogElement): void {
    event.preventDefault();
    this.requestClose(dialog);
  }
  inspectLatest(): void {
    this.feedback.inspectLatest();
  }
  discardDraft(): void {
    this.feedback.discardDraft();
  }
  private discardAll(): void {
    this.element.nativeElement
      .querySelectorAll<HTMLDialogElement>('dialog[open]')
      .forEach((dialog) => this.closeDialog(dialog));
    this.draftVersion = undefined;
    this.state.load();
  }
  private saveOrdered(
    method: 'POST' | 'PATCH',
    path: string,
    body: unknown,
    dialog: HTMLDialogElement,
  ) {
    if (this.partialOrder() || this.conflictDraft()) return;
    const version = this.draftVersion,
      id = this.orderId(),
      category = this.orderKind === 'category';
    const reordered =
      JSON.stringify(this.order) !== this.initialOrder ||
      (!category &&
        !!this.editingSkill &&
        this.editingSkill.categoryId !== this.skillForm.categoryId);
    const ranks = this.orderRows.map((row) => row.sortOrder);
    if (ranks.length < this.order.length) ranks.push((ranks.at(-1) ?? -1) + 1);
    const values =
      new Set(ranks).size === ranks.length ? ranks : ranks.map((_, index) => index * 10);
    const assigned = (key: string) => values[this.order.indexOf(key)];
    const changes = (reordered ? this.order : [])
      .map((key) => ({ row: this.orderRows.find((r) => r.id === key), sortOrder: assigned(key) }))
      .filter((item) => item.row && item.row.id !== id && item.row.sortOrder !== item.sortOrder);
    const payload = {
      ...(body as object),
      sortOrder:
        reordered || id === 'new' ? assigned(id) : (body as { sortOrder: number }).sortOrder,
    };
    let metadataSaved = false;
    this.feedback.save(
      () =>
        this.state.change(method, path, payload, version).pipe(
          tap(() => (metadataSaved = true)),
          concatMap((value) =>
            from(changes).pipe(
              concatMap(({ row, sortOrder }) =>
                this.state.change(
                  'PATCH',
                  (category ? 'categories/' : '') + row!.id,
                  { sortOrder },
                  row!.editVersion,
                ),
              ),
              toArray(),
              map(() => value),
            ),
          ),
          tap({
            error: () => {
              if (metadataSaved) {
                this.partialOrder.set(true);
                this.feedback.conflictDraft.set(JSON.stringify({ ...payload, order: this.order }));
              }
            },
          }),
        ),
      { ...payload, order: this.order },
      () => {
        this.closeDialog(dialog);
        this.state.load();
      },
      () => this.state.inspect(path),
      () => this.discardAll(),
    );
  }
  initialize(): void {
    this.mutate('POST', 'initialize', {});
  }
  private mutate(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body: unknown,
    dialog?: HTMLDialogElement,
  ): void {
    if (this.conflictDraft()) return;
    const parts = path.split('/');
    const version =
      parts[0] === 'categories'
        ? dialog
          ? this.draftVersion
          : this.tree().categories.find((c) => c.id === parts[1])?.editVersion
        : dialog
          ? this.draftVersion
          : this.tree().skills.find((c) => c.id === parts[0])?.editVersion;
    this.feedback.save(
      () => this.state.change(method, path, body, version),
      body,
      () => {
        this.closeDialog(dialog);
        this.state.load();
      },
      () => this.state.inspect(path),
      () => this.discardAll(),
    );
  }
}
