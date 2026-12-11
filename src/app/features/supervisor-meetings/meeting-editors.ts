import { privateCallbackActive } from '../../core/auth/research-scope';
import {
  Component,
  ChangeDetectorRef,
  DestroyRef,
  effect,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router } from '@angular/router';
import { StaleConflict } from '../../shared/components/stale-conflict';
import { Notification } from '../../shared/components/notification';
import { ReferenceStatusNotice } from '../../shared/components/reference-status';
import { Icon } from '../../shared/components/icon/icon';
import { FormValidation } from '../../shared/components/form-validation';
import { Disclosure } from '../../shared/components/disclosure';
import { Switch } from '../../shared/components/switch';
import { DurationInput } from '../weekly-plan/components/duration-input';
import { EditorFeedback } from '../../shared/state/editor-feedback';
import { TaskLinksPicker } from '../goals/task-links-picker';
import type { LinkedTask } from '../../core/services/research-api';
import type { Meeting, MeetingAction, Supervisor } from './meeting.models';
import { MeetingsFacade } from './meetings-facade';
export type NoteSection = 'agenda' | 'discussion' | 'feedback' | 'decisions';
const noteLabels: Record<NoteSection, string> = {
  agenda: 'Agenda',
  discussion: 'Discussion notes',
  feedback: 'Supervisor feedback',
  decisions: 'Decisions',
};
@Component({
  selector: 'pq-meeting-editors',
  standalone: true,
  imports: [
    StaleConflict,
    ReferenceStatusNotice,
    TaskLinksPicker,
    Notification,
    Icon,
    FormValidation,
    Disclosure,
    Switch,
    DurationInput,
  ],
  templateUrl: './meeting-editors.html',
  styleUrl: './supervisor-meetings.scss',
})
export class MeetingEditors {
  private readonly accountAlive = privateCallbackActive();
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly state = inject(MeetingsFacade);
  readonly feedback = inject(EditorFeedback);
  private readonly router = inject(Router);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly tab = input('upcoming');
  readonly current = this.state.current;
  readonly meetings = this.state.meetings;
  readonly supervisors = this.state.supervisors;
  readonly activeSupervisors = computed(() => this.supervisors().filter((s) => !s.archivedAt));
  readonly busy = this.feedback.busy;
  readonly error = this.feedback.error;
  readonly conflictDraft = this.feedback.conflictDraft;
  readonly latestRecord = this.feedback.latestRecord;
  readonly actionEditorOpen = signal(false);
  readonly dialogOpen = signal(false);
  readonly taskIds = signal<string[]>([]);
  readonly duration = signal(60);
  readonly durationEnabled = signal(false);
  private draftVersion?: string;
  private actionVersions: Record<string, string> = {};
  private opener: HTMLElement | null = null;
  private readonly pendingFocus = signal<HTMLElement | null>(null);
  private focusFrame = 0;
  private activeDialog: HTMLDialogElement | null = null;
  private initialDraft = '';
  private readonly validations = viewChildren(FormValidation);
  private readonly supervisorEditor =
    viewChild.required<ElementRef<HTMLDialogElement>>('supervisorEditor');
  private readonly meetingEditor =
    viewChild.required<ElementRef<HTMLDialogElement>>('meetingEditor');
  private readonly actionEditor = viewChild.required<ElementRef<HTMLDialogElement>>('actionEditor');
  private readonly noteEditor = viewChild.required<ElementRef<HTMLDialogElement>>('noteEditor');
  private readonly confirmDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');
  actionParentId = '';
  editingMeeting: Meeting | null = null;
  meetingForm = {
    title: '',
    scheduledLocal: '',
    type: 'online',
    location: '',
    supervisorIds: [] as string[],
  };
  editingSupervisor: Supervisor | null = null;
  supervisorForm = { name: '', role: 'primary', institution: '', email: '', notes: '' };
  editingAction: MeetingAction | null = null;
  actionForm = { title: '', description: '', phase: 'pre_meeting', dueDate: '', status: 'pending' };
  phaseLocked = false;
  noteSection: NoteSection = 'agenda';
  noteValue = '';
  noteMeetingId = '';
  confirmTitle = '';
  confirmMessage = '';
  confirmLabel = '';
  private confirmed: (() => void) | null = null;
  constructor() {
    effect(() => {
      const pending = this.pendingFocus();
      if (!pending || this.state.loading() || this.busy() || this.dialogOpen()) return;
      cancelAnimationFrame(this.focusFrame);
      this.focusFrame = requestAnimationFrame(() => {
        if (!this.accountAlive() || this.state.loading() || this.busy() || this.dialogOpen())
          return;
        const target =
          pending.isConnected && !pending.matches(':disabled') && pending.getClientRects().length
            ? pending
            : document.getElementById(this.current() ? 'meeting-title' : 'supervision-title');
        target?.focus({ preventScroll: true });
        this.pendingFocus.set(null);
      });
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.focusFrame));
  }
  noteLabel() {
    return noteLabels[this.noteSection];
  }
  actionTitle() {
    return this.editingAction
      ? 'Edit meeting action'
      : this.phaseLocked
        ? this.actionForm.phase === 'pre_meeting'
          ? 'Add preparation action'
          : 'Add follow-up action'
        : 'Add meeting action';
  }
  missingSupervisors() {
    return this.state.profiles.ready()
      ? this.meetingForm.supervisorIds.filter((id) => !this.supervisors().some((s) => s.id === id))
      : [];
  }
  editSupervisor(profile: Supervisor | null) {
    if (this.busy() || this.dialogOpen()) return;
    this.draftVersion = profile?.editVersion;
    this.editingSupervisor = profile;
    this.supervisorForm = {
      name: profile?.name ?? '',
      role: profile?.role ?? 'primary',
      institution: profile?.institution ?? '',
      email: profile?.email ?? '',
      notes: profile?.notes ?? '',
    };
    this.openDialog(this.supervisorEditor().nativeElement);
  }
  saveSupervisor(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    this.mutate(
      this.editingSupervisor ? 'PATCH' : 'POST',
      'supervisors' + (this.editingSupervisor ? '/' + this.editingSupervisor.id : ''),
      this.supervisorForm,
      dialog,
    );
  }
  editMeeting(meeting: Meeting | null) {
    if (this.busy() || this.dialogOpen()) return;
    this.draftVersion = meeting?.editVersion;
    this.editingMeeting = meeting;
    this.state.profiles.load();
    this.meetingForm = {
      title: meeting?.title ?? '',
      scheduledLocal: meeting?.scheduledLocal ?? '',
      type: meeting?.type ?? 'online',
      location: meeting?.location ?? '',
      supervisorIds: [...(meeting?.supervisorIds ?? [])],
    };
    this.duration.set(meeting?.plannedDurationMinutes ?? 60);
    this.durationEnabled.set(meeting?.plannedDurationMinutes != null);
    this.openDialog(this.meetingEditor().nativeElement);
  }
  saveMeeting(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    if (!this.state.profiles.ready() || !this.meetingForm.supervisorIds.length) {
      this.error.set('Choose at least one available supervisor.');
      return;
    }
    if (
      this.durationEnabled() &&
      (!Number.isInteger(this.duration()) || this.duration() < 1 || this.duration() > 1440)
    ) {
      this.error.set('Use 1-1440 whole minutes for the planned duration.');
      return;
    }
    this.mutate(
      this.editingMeeting ? 'PATCH' : 'POST',
      'supervisor-meetings' + (this.editingMeeting ? '/' + this.editingMeeting.id : ''),
      {
        ...this.meetingForm,
        plannedDurationMinutes: this.durationEnabled() ? this.duration() : null,
      },
      dialog,
      !this.editingMeeting,
    );
  }
  toggleSupervisor(id: string, checked: boolean) {
    this.meetingForm.supervisorIds = checked
      ? [...new Set([...this.meetingForm.supervisorIds, id])]
      : this.meetingForm.supervisorIds.filter((value) => value !== id);
  }
  editNote(section: NoteSection) {
    const meeting = this.current();
    if (!meeting || meeting.archivedAt || this.busy() || this.dialogOpen()) return;
    this.noteSection = section;
    this.noteValue = meeting.notes[section];
    this.noteMeetingId = meeting.id;
    this.draftVersion = meeting.editVersion;
    this.openDialog(this.noteEditor().nativeElement);
  }
  saveNote(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    this.mutate(
      'PATCH',
      'supervisor-meetings/' + this.noteMeetingId,
      { notes: { [this.noteSection]: this.noteValue } },
      dialog,
    );
  }
  editAction(action: MeetingAction | null, phase?: string) {
    if (this.busy() || this.dialogOpen()) return;
    this.draftVersion = action?.meetingVersion ?? this.current()?.editVersion;
    this.actionVersions = Object.fromEntries(this.meetings().map((m) => [m.id, m.editVersion]));
    this.editingAction = action;
    this.actionParentId = action?.meetingId ?? this.current()?.id ?? '';
    this.phaseLocked = !action && !!phase;
    this.actionForm = action
      ? {
          title: action.title,
          description: action.description,
          phase: action.phase,
          dueDate: action.dueDate ?? '',
          status: action.status,
        }
      : {
          title: '',
          description: '',
          phase: phase ?? 'pre_meeting',
          dueDate: '',
          status: 'pending',
        };
    this.taskIds.set([...(action?.linkedTaskIds ?? [])]);
    this.actionEditorOpen.set(true);
    this.openDialog(this.actionEditor().nativeElement);
  }
  existingTasks(): LinkedTask[] {
    return (this.editingAction?.linkedTasks ?? []).filter(
      (t): t is LinkedTask => t.status !== null,
    );
  }
  saveAction(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    const id = this.editingAction?.meetingId ?? this.current()?.id ?? this.actionParentId;
    if (!id) return;
    this.mutate(
      this.editingAction ? 'PATCH' : 'POST',
      'supervisor-meetings/' +
        id +
        '/actions' +
        (this.editingAction ? '/' + this.editingAction.id : ''),
      {
        ...this.actionForm,
        dueDate: this.actionForm.dueDate || null,
        linkedTaskIds: this.taskIds(),
      },
      dialog,
    );
  }
  completeAction(action: MeetingAction) {
    if (action.meetingArchived || String(action.status) === 'completed') return;
    this.mutate(
      'PATCH',
      'supervisor-meetings/' + action.meetingId + '/actions/' + action.id,
      { status: 'completed' },
      undefined,
      false,
      action.meetingVersion,
    );
  }
  changeStatus(status: string) {
    const meeting = this.current();
    if (meeting && !meeting.archivedAt)
      this.mutate('PATCH', 'supervisor-meetings/' + meeting.id + '/status', { status });
  }
  private ask(title: string, message: string, label: string, work: () => void) {
    if (this.busy() || this.dialogOpen()) return;
    this.confirmTitle = title;
    this.confirmMessage = message;
    this.confirmLabel = label;
    this.confirmed = work;
    this.openDialog(this.confirmDialog().nativeElement);
  }
  confirm(dialog: HTMLDialogElement) {
    this.closeDialog(dialog);
    this.confirmed?.();
    this.confirmed = null;
  }
  confirmArchiveSupervisor(profile: Supervisor) {
    this.ask(
      'Archive ' + profile.name + '?',
      'Historical meetings keep this supervisor. Archived profiles cannot be selected for new meetings.',
      'Archive supervisor',
      () =>
        this.mutate(
          'PATCH',
          'supervisors/' + profile.id + '/archive',
          {},
          undefined,
          false,
          profile.editVersion,
        ),
    );
  }
  confirmArchiveMeeting() {
    const meeting = this.current();
    if (meeting)
      this.ask(
        'Archive ' + meeting.title + '?',
        'Notes, decisions, supervisors and actions remain available in archived history.',
        'Archive meeting',
        () =>
          this.mutate(
            'PATCH',
            'supervisor-meetings/' + meeting.id + '/archive',
            {},
            undefined,
            false,
            meeting.editVersion,
          ),
      );
  }
  confirmRemoveAction(action: MeetingAction) {
    this.ask(
      'Remove ' + action.title + '?',
      'Only this meeting action is removed. Linked weekly tasks, research history and XP stay intact.',
      'Remove action',
      () =>
        this.mutate(
          'DELETE',
          'supervisor-meetings/' + action.meetingId + '/actions/' + action.id,
          {},
          undefined,
          false,
          action.meetingVersion,
        ),
    );
  }
  timezone() {
    return this.state.timezone();
  }
  private openDialog(dialog: HTMLDialogElement) {
    if (this.conflictDraft()) return;
    this.feedback.reset();
    this.validations().forEach((v) => v.reset());
    this.activeDialog = dialog;
    this.initialDraft = JSON.stringify(this.draft());
    this.dialogOpen.set(true);
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.changeDetector.markForCheck();
    dialog.showModal();
  }
  private draft() {
    if (!this.activeDialog) return null;
    switch (this.activeDialog.getAttribute('aria-labelledby')) {
      case 'supervisor-editor-title':
        return this.supervisorForm;
      case 'meeting-editor-title':
        return {
          ...this.meetingForm,
          durationEnabled: this.durationEnabled(),
          duration: this.duration(),
        };
      case 'action-editor-title':
        return { ...this.actionForm, parent: this.actionParentId, tasks: this.taskIds() };
      case 'note-editor-title':
        return { field: this.noteSection, value: this.noteValue };
      default:
        return null;
    }
  }
  hasUnsavedChanges() {
    return !!this.activeDialog?.open && JSON.stringify(this.draft()) !== this.initialDraft;
  }
  canLeave() {
    return (
      !this.busy() &&
      (!(this.hasUnsavedChanges() || this.conflictDraft()) ||
        window.confirm('Discard unsaved supervision changes?'))
    );
  }
  requestClose(dialog: HTMLDialogElement) {
    if (!this.canLeave()) return;
    const stale = !!this.conflictDraft();
    this.closeDialog(dialog);
    this.feedback.reset();
    this.actionEditorOpen.set(false);
    if (stale) this.state.reload();
  }
  cancel(event: Event, dialog: HTMLDialogElement) {
    event.preventDefault();
    this.requestClose(dialog);
  }
  private closeDialog(dialog?: HTMLDialogElement) {
    if (!dialog) return;
    dialog.close();
    if (this.activeDialog === dialog) this.activeDialog = null;
    this.dialogOpen.set(!!this.element.nativeElement.querySelector('dialog[open]'));
    this.pendingFocus.set(this.opener ?? document.getElementById('supervision-title'));
  }
  inspectLatest() {
    this.feedback.inspectLatest();
  }
  discardDraft() {
    this.feedback.discardDraft();
  }
  private discardAll() {
    this.element.nativeElement
      .querySelectorAll<HTMLDialogElement>('dialog[open]')
      .forEach((dialog) => this.closeDialog(dialog));
    this.actionEditorOpen.set(false);
    this.draftVersion = undefined;
    this.state.reload();
  }
  private mutate(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body: unknown,
    dialog?: HTMLDialogElement,
    navigate = false,
    override?: string,
  ) {
    if (this.feedback.conflictDraft()) return;
    const parts = path.split('/');
    const version =
      override ??
      (dialog
        ? parts[2] === 'actions' && !this.editingAction && !this.current()
          ? this.actionVersions[this.actionParentId]
          : this.draftVersion
        : parts[0] === 'supervisors'
          ? this.supervisors().find((s) => s.id === parts[1])?.editVersion
          : this.current()?.id === parts[1]
            ? this.current()!.editVersion
            : (this.meetings().find((m) => m.id === parts[1])?.editVersion ??
              this.state.actions().find((a) => a.meetingId === parts[1])?.meetingVersion));
    this.feedback.save(
      () => this.state.change(method, path, body, version),
      body,
      (result) => {
        this.closeDialog(dialog);
        this.actionEditorOpen.set(false);
        if (navigate)
          void this.router.navigate(['/app/supervisor-meetings', result.id], {
            queryParamsHandling: 'preserve',
          });
        else this.state.afterChange(path, this.tab());
      },
      () => this.state.inspect(path),
      () => this.discardAll(),
    );
  }
}
