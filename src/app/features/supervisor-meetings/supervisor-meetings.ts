import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthSession } from '../../core/auth/auth-session';
import { watchPlanningChanges } from '../weekly-plan/services/planning-api';
import { Notification } from '../../shared/components/notification';
import { Badge, EmptyState, Loading } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { ActionMenu } from '../../shared/components/action-menu';
import type { MenuAction } from '../../shared/components/action-menu';
import { SectionTabs } from '../../shared/components/section-tabs';
import { StatusChips } from '../../shared/components/status-chips';
import { Pagination } from '../../shared/components/pagination';
import { Disclosure } from '../../shared/components/disclosure';
import { StaleConflict } from '../../shared/components/stale-conflict';
import { ReferenceStatusNotice } from '../../shared/components/reference-status';
import { EditorFeedback } from '../../shared/state/editor-feedback';
import { ResearchReferences } from '../../shared/state/research-references';
import { researchDate, researchTimestamp } from '../../shared/formatting/research-format';
import { MeetingsFacade } from './meetings-facade';
import { MeetingClock } from './meeting-clock';
import { partitionMeetings } from './meeting-time-state';
import { MeetingDetail } from './meeting-detail';
import { MeetingEditors } from './meeting-editors';
import { ActionCard } from './action-card';
import type { Supervisor } from './meeting.models';
@Component({
  selector: 'pq-supervisor-meetings',
  standalone: true,
  providers: [MeetingsFacade, EditorFeedback, ResearchReferences, MeetingClock],
  imports: [
    Notification,
    RouterLink,
    Badge,
    EmptyState,
    Loading,
    Icon,
    ActionMenu,
    SectionTabs,
    StatusChips,
    Pagination,
    Disclosure,
    StaleConflict,
    ReferenceStatusNotice,
    ActionCard,
    MeetingDetail,
    MeetingEditors,
  ],
  templateUrl: './supervisor-meetings.html',
  styleUrl: './supervisor-meetings.scss',
  host: { '(window:beforeunload)': 'beforeUnload($event)', '(window:focus)': 'synchronize()' },
})
export class SupervisorMeetings {
  readonly state = inject(MeetingsFacade);
  readonly feedback = inject(EditorFeedback);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly clock = inject(MeetingClock);
  readonly accountGeneration = inject(AuthSession, { optional: true })?.generation();
  private readonly editors = viewChild(MeetingEditors);
  private readonly detail = viewChild(MeetingDetail);
  readonly detailId = signal(this.route.snapshot.paramMap.get('id'));
  readonly loading = this.state.loading;
  readonly busy = computed(() => this.feedback.busy() || this.loading());
  readonly error = computed(() => this.state.error() || this.feedback.error());
  readonly success = this.feedback.success;
  readonly conflictDraft = this.feedback.conflictDraft;
  readonly latestRecord = this.feedback.latestRecord;
  readonly supervisors = this.state.supervisors;
  readonly meetings = this.state.meetings;
  readonly current = this.state.current;
  readonly summary = this.state.summary;
  readonly tab = signal('upcoming');
  readonly search = signal('');
  readonly meetingStatus = signal('all');
  readonly supervisorId = signal('');
  readonly meetingPage = signal(1);
  readonly meetingSize = signal(10);
  readonly supervisorArchive = signal('active');
  readonly actionStatus = signal('open');
  readonly actionPhase = signal('');
  readonly actionDue = signal('all');
  readonly actionDueDate = signal('');
  readonly actionMeeting = signal('');
  readonly actionArchived = signal('active');
  readonly actionPage = signal(1);
  readonly actionSize = signal(10);
  readonly tabs = [
    { id: 'upcoming', label: 'Upcoming meetings' },
    { id: 'history', label: 'Meeting history' },
    { id: 'actions', label: 'All actions' },
    { id: 'supervisors', label: 'Supervisors' },
  ];
  readonly meetingStatuses = [
    { value: 'all', label: 'All' },
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'archived', label: 'Archived' },
  ];
  readonly actionStatuses = [
    { value: '', label: 'All' },
    { value: 'open', label: 'Open' },
    { value: 'pending', label: 'Pending' },
    { value: 'in_progress', label: 'In progress' },
    { value: 'completed', label: 'Completed' },
  ];
  readonly archiveOptions = [
    { value: 'active', label: 'Active' },
    { value: 'archived', label: 'Archived' },
    { value: 'all', label: 'All' },
  ];
  readonly activeMeeting = (meeting: { archivedAt: string | null }) => !meeting.archivedAt;
  readonly timestamp = researchTimestamp;
  readonly date = researchDate;
  readonly timeline = computed(() => {
    const value = partitionMeetings(
      this.meetings().filter((m) => !m.archivedAt),
      this.clock.now(),
    );
    return {
      upcoming: value.upcoming.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
      history: [...value.history, ...this.meetings().filter((m) => !!m.archivedAt)].sort((a, b) =>
        b.scheduledAt.localeCompare(a.scheduledAt),
      ),
    };
  });
  readonly filteredMeetings = computed(() => {
    const source = this.tab() === 'upcoming' ? this.timeline().upcoming : this.timeline().history;
    const query = this.search().trim().toLowerCase();
    return source.filter(
      (m) =>
        (this.meetingStatus() === 'all' ||
          (this.meetingStatus() === 'archived'
            ? !!m.archivedAt
            : !m.archivedAt && String(m.status) === this.meetingStatus())) &&
        (!this.supervisorId() || m.supervisorIds.includes(this.supervisorId())) &&
        (!query ||
          (m.title + ' ' + m.supervisors.map((s) => s.name).join(' '))
            .toLowerCase()
            .includes(query)),
    );
  });
  readonly currentMeetingPage = computed(() =>
    Math.min(
      this.meetingPage(),
      Math.max(1, Math.ceil(this.filteredMeetings().length / this.meetingSize())),
    ),
  );
  readonly pagedMeetings = computed(() =>
    this.tab() === 'upcoming'
      ? this.filteredMeetings()
      : this.filteredMeetings().slice(
          (this.currentMeetingPage() - 1) * this.meetingSize(),
          this.currentMeetingPage() * this.meetingSize(),
        ),
  );
  readonly shownSupervisors = computed(() =>
    this.supervisors().filter(
      (s) =>
        this.supervisorArchive() === 'all' ||
        (this.supervisorArchive() === 'archived' ? !!s.archivedAt : !s.archivedAt),
    ),
  );
  readonly actionMeetingOptions = computed(() =>
    [...this.meetings()].sort((a, b) => a.title.localeCompare(b.title)),
  );
  readonly filteredActions = computed(() =>
    this.state
      .actions()
      .filter(
        (a) =>
          (this.actionArchived() === 'all' ||
            (this.actionArchived() === 'archived' ? !!a.meetingArchived : !a.meetingArchived)) &&
          (!this.actionStatus() ||
            (this.actionStatus() === 'open'
              ? String(a.status) !== 'completed'
              : String(a.status) === this.actionStatus())) &&
          (!this.actionPhase() || String(a.phase) === this.actionPhase()) &&
          (!this.actionMeeting() || a.meetingId === this.actionMeeting()) &&
          (!this.actionDueDate() || a.dueDate === this.actionDueDate()) &&
          (this.actionDue() === 'all' ||
            (this.actionDue() === 'overdue'
              ? !!a.overdue
              : this.actionDue() === 'today'
                ? a.dueDate === this.state.today()
                : !a.dueDate)),
      )
      .sort(
        (a, b) =>
          (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
          a.title.localeCompare(b.title),
      ),
  );
  readonly currentActionPage = computed(() =>
    Math.min(
      this.actionPage(),
      Math.max(1, Math.ceil(this.filteredActions().length / this.actionSize())),
    ),
  );
  readonly pagedActions = computed(() =>
    this.filteredActions().slice(
      (this.currentActionPage() - 1) * this.actionSize(),
      this.currentActionPage() * this.actionSize(),
    ),
  );
  readonly activeActionFilters = computed(
    () =>
      [
        this.actionPhase(),
        this.actionMeeting(),
        this.actionDue() !== 'all',
        this.actionDueDate(),
        this.actionArchived() !== 'active',
      ].filter(Boolean).length,
  );
  constructor() {
    const p = this.route.snapshot.queryParamMap;
    const option = (key: string, values: readonly string[], fallback: string) => {
      const value = p.get(key);
      return value !== null && values.includes(value) ? value : fallback;
    };
    const number = (key: string, allowed?: number[]) => {
      const value = Number(p.get(key));
      return allowed
        ? allowed.includes(value)
          ? value
          : 10
        : Number.isSafeInteger(value) && value > 0
          ? value
          : 1;
    };
    this.tab.set(
      option(
        'view',
        this.tabs.map((t) => t.id),
        'upcoming',
      ),
    );
    this.meetingStatus.set(
      option(
        'status',
        this.meetingStatuses.map((s) => s.value),
        'all',
      ),
    );
    this.search.set(p.get('search') ?? '');
    this.supervisorId.set(
      /^[a-f0-9]{24}$/.test(p.get('supervisor') ?? '') ? p.get('supervisor')! : '',
    );
    this.meetingPage.set(number('page'));
    this.meetingSize.set(number('size', [10, 20, 50]));
    this.supervisorArchive.set(option('profiles', ['active', 'archived', 'all'], 'active'));
    this.actionStatus.set(
      option(
        'actionStatus',
        this.actionStatuses.map((s) => s.value),
        'open',
      ),
    );
    this.actionPhase.set(option('phase', ['', 'pre_meeting', 'post_meeting'], ''));
    this.actionDue.set(option('due', ['all', 'overdue', 'today', 'undated'], 'all'));
    this.actionDueDate.set(p.get('dueDate') ?? '');
    this.actionMeeting.set(p.get('parent') ?? '');
    this.actionArchived.set(option('actionArchive', ['active', 'archived', 'all'], 'active'));
    this.actionPage.set(number('actionPage'));
    this.actionSize.set(number('actionSize', [10, 20, 50]));
    watchPlanningChanges(() => this.load());
    this.clock.connect(this.meetings, () => this.state.loadSummary());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.detailId.set(params.get('id'));
      this.load();
    });
  }
  timezone() {
    return this.state.timezone();
  }
  load() {
    this.state.load(this.detailId(), { archived: 'all', status: '', supervisorId: '' });
    if (!this.state.profiles.loaded() || this.tab() === 'supervisors') this.state.profiles.load();
    if (this.tab() === 'actions') this.loadActions();
  }
  loadActions() {
    this.state.loadActions(new URLSearchParams({ archived: 'all' }));
  }
  synchronize() {
    if (!this.busy() && !this.editors()?.dialogOpen() && !this.detail()?.hasUnsavedChanges())
      this.load();
  }
  setTab(value: string) {
    this.tab.set(value);
    this.saveNavigation();
    if (value === 'actions') this.loadActions();
    if (value === 'supervisors') this.state.profiles.load();
  }
  filterMeeting(value: string) {
    this.meetingStatus.set(value);
    this.meetingPage.set(1);
    if (['archived', 'completed', 'cancelled'].includes(value)) this.tab.set('history');
    this.saveNavigation();
  }
  meetingFiltersChanged() {
    this.meetingPage.set(1);
    this.saveNavigation();
  }
  actionFiltersChanged() {
    this.actionPage.set(1);
    this.saveNavigation();
  }
  saveNavigation() {
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        view: this.tab(),
        status: this.meetingStatus(),
        search: this.search() || null,
        supervisor: this.supervisorId() || null,
        page: this.currentMeetingPage(),
        size: this.meetingSize(),
        profiles: this.supervisorArchive(),
        actionStatus: this.actionStatus(),
        phase: this.actionPhase() || null,
        due: this.actionDue(),
        dueDate: this.actionDueDate() || null,
        parent: this.actionMeeting() || null,
        actionArchive: this.actionArchived(),
        actionPage: this.currentActionPage(),
        actionSize: this.actionSize(),
      },
    });
  }
  initials(name: string) {
    const words = name.trim().split(/\s+/).filter(Boolean);
    const names = words.filter((word) => !/^(dr|prof|professor|mr|ms|mrs)\.?$/i.test(word));
    const parts = names.length ? names : words;
    return (parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
  }
  role(value: string) {
    return value === 'primary'
      ? 'Primary supervisor'
      : value === 'co_supervisor'
        ? 'Co-supervisor'
        : 'Other supervisor';
  }
  supervisorActions(_s: Supervisor): MenuAction[] {
    return [
      { id: 'edit', label: 'Edit supervisor', icon: 'edit', disabled: this.busy() },
      {
        id: 'archive',
        label: 'Archive supervisor',
        icon: 'archive',
        danger: true,
        disabled: this.busy(),
      },
    ];
  }
  month(date: string) {
    return researchDate(date.slice(0, 10)).split(' ')[1];
  }
  canLeave() {
    return (this.detail()?.canLeave() ?? true) && (this.editors()?.canLeave() ?? true);
  }
  beforeUnload(event: BeforeUnloadEvent) {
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
  inspectLatest() {
    this.feedback.inspectLatest();
  }
  discardDraft() {
    this.feedback.discardDraft();
  }
}
