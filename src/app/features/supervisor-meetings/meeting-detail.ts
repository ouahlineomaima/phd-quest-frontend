import { Component, computed, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Badge } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Tooltip } from '../../shared/components/tooltip';
import { ActionMenu } from '../../shared/components/action-menu';
import type { MenuAction } from '../../shared/components/action-menu';
import { SectionTabs } from '../../shared/components/section-tabs';
import { researchTimestamp } from '../../shared/formatting/research-format';
import { ActionCard } from './action-card';
import { MeetingConnections } from './meeting-connections';
import type { Meeting, MeetingAction } from './meeting.models';
@Component({
  selector: 'pq-meeting-detail',
  standalone: true,
  imports: [
    RouterLink,
    Badge,
    Icon,
    Tooltip,
    ActionMenu,
    SectionTabs,
    ActionCard,
    MeetingConnections,
  ],
  templateUrl: './meeting-detail.html',
  styleUrl: './supervisor-meetings.scss',
})
export class MeetingDetail {
  readonly meeting = input.required<Meeting>();
  readonly timezone = input.required<string>();
  readonly busy = input(false);
  readonly edit = output<void>();
  readonly editNote = output<'agenda' | 'discussion' | 'feedback' | 'decisions'>();
  readonly statusChanged = output<string>();
  readonly archive = output<void>();
  readonly addAction = output<string>();
  readonly editAction = output<MeetingAction>();
  readonly completeAction = output<MeetingAction>();
  readonly removeAction = output<MeetingAction>();
  private readonly connections = viewChild(MeetingConnections);
  readonly connectionDraft = computed(
    () => !!this.connections()?.dirty() || !!this.connections()?.saving(),
  );
  readonly tab = signal('notes');
  readonly tabs = [
    { id: 'notes', label: 'Notes' },
    { id: 'actions', label: 'Actions' },
    { id: 'connections', label: 'Connections' },
  ];
  readonly noteSections = [
    ['agenda', 'Agenda'],
    ['discussion', 'Discussion notes'],
    ['feedback', 'Supervisor feedback'],
    ['decisions', 'Decisions'],
  ] as const;
  readonly phases = ['pre_meeting', 'post_meeting'] as const;
  readonly timestamp = researchTimestamp;
  readonly menu = computed<MenuAction[]>(() => [
    {
      id: 'edit',
      label: 'Edit meeting',
      icon: 'edit',
      disabled: this.busy() || this.connectionDraft(),
    },
    ...['scheduled', 'cancelled']
      .filter((s) => s !== String(this.meeting().status))
      .map((s) => ({
        id: s,
        label: s === 'scheduled' ? 'Mark scheduled' : 'Cancel meeting',
        icon: s === 'scheduled' ? 'calendar' : 'close',
        disabled: this.busy() || this.connectionDraft(),
      })),
    {
      id: 'archive',
      label: 'Archive meeting',
      icon: 'archive',
      danger: true,
      disabled: this.busy() || this.connectionDraft(),
    },
  ]);
  chooseTab(tab: string) {
    if (this.busy() || this.connections()?.saving()) return;
    if (
      this.connectionDraft() &&
      tab !== this.tab() &&
      !window.confirm('Hide unsaved research connections? Your draft will be retained.')
    )
      return;
    this.tab.set(tab);
  }
  menuAction(action: string) {
    if (action === 'edit') this.edit.emit();
    else if (action === 'archive') this.archive.emit();
    else this.statusChanged.emit(action);
  }
  phaseActions(phase: string) {
    return this.meeting().actions.filter((a) => String(a.phase) === phase);
  }
  count(phase: string) {
    const rows = this.phaseActions(phase);
    return (
      rows.filter((a) => String(a.status) === 'completed').length +
      ' / ' +
      rows.length +
      ' manually completed'
    );
  }
  hasUnsavedChanges() {
    return this.connectionDraft();
  }
  canLeave() {
    return this.connections()?.canLeave() ?? true;
  }
}
