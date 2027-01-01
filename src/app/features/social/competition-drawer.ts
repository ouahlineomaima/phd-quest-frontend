import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SocialData } from './social-data';
import { SocialDialog } from './social-dialog';
import { SocialConfirm } from './social-confirm';
import { CompetitionEditor } from './competition-editor';
import type { Competition } from './social.models';
import { objective, scoreValue, competitionDates, reasonLabel } from './social.models';
import { SectionTabs } from '../../shared/components/section-tabs';
import { Badge, Loading, Progress } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
import { Pagination } from '../../shared/components/pagination';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../core/services/toast.service';
import { researchErrorDetails } from '../../core/services/research-api';
import { RefreshSnapshot, setChanged, accessRevoked } from './silent-refresh';
@Component({
  selector: 'pq-competition-drawer',
  imports: [
    SocialDialog,
    SocialConfirm,
    CompetitionEditor,
    SectionTabs,
    Badge,
    Loading,
    Progress,
    Icon,
    Pagination,
    RouterLink,
  ],
  templateUrl: './competition-drawer.html',
  styleUrl: './social.scss',
})
export class CompetitionDrawer {
  readonly id = input.required<string>();
  readonly closed = output<void>();
  readonly data = inject(SocialData);
  private destroy = inject(DestroyRef);
  private toast = inject(ToastService);
  readonly record = signal<Competition | null>(null);
  readonly participantPage = signal(1);
  readonly participantSize = signal(20);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly tab = signal('overview');
  readonly editor = signal<'edit' | 'invite' | null>(null);
  readonly editorView = viewChild(CompetitionEditor);
  readonly confirm = signal('');
  readonly busy = signal(false);
  readonly actionError = signal('');
  readonly objective = objective;
  readonly value = scoreValue;
  readonly dates = competitionDates;
  readonly reason = reasonLabel;
  private snapshot = new RefreshSnapshot();
  readonly tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'participants', label: 'Participants' },
  ];
  constructor() {
    effect((cleanup) => {
      this.data.revision();
      const participantPage = this.participantPage(),
        participantSize = this.participantSize();
      const epoch = this.data.epoch;
      let initial = this.snapshot.begin(this.id());
      this.loading.set(initial);
      const id = this.id();
      const polling = this.data.watch(
        'competition:' + id,
        () => this.data.competition(id, participantPage, participantSize),
        (r) => {
          if (epoch !== this.data.epoch) return;
          this.snapshot.accept();
          initial = false;
          setChanged(this.record, r);
          this.error.set('');
          this.loading.set(false);
        },
        (e: unknown) => {
          if (accessRevoked(e)) this.record.set(null);
          if (initial || accessRevoked(e)) this.error.set(researchErrorDetails(e));
          this.loading.set(false);
        },
      );
      cleanup(() => polling.destroy());
    });
  }
  me() {
    const s = this.data.auth.state();
    return s.kind === 'authenticated' ? s.user.id : '';
  }
  act() {
    const row = this.record(),
      action = this.confirm();
    if (!row || !action || this.busy()) return;
    this.busy.set(true);
    this.data
      .competitionAction(row, action, action === 'accept' && row.mode === 'high-stakes')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.confirm.set('');
          this.toast.show(
            'Competition ' +
              ({
                accept: 'invitation accepted',
                decline: 'invitation declined',
                withdraw: 'left successfully',
                cancel: 'cancelled',
              }[action] ?? 'updated') +
              '.',
            'success',
          );
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.actionError.set(researchErrorDetails(e));
          this.data.refresh();
        },
      });
  }
  confirmationMessage() {
    const c = this.record();
    if (!c) return '';
    const action = this.confirm();
    if (action === 'accept' && c.mode === 'high-stakes')
      return c.rewardPolicy?.lastPlacePenalty
        ? 'Accept High Stakes? Last place costs one Streak Freeze, or 100 XP if none is available. Unpaid XP is deducted from future earnings.'
        : 'Accept this High Stakes competition and its declared rewards?';
    if (action === 'withdraw')
      return c.mode === 'high-stakes' && c.state === 'active'
        ? 'Leave this competition? You remain eligible for the final High Stakes penalty.'
        : c.state === 'scheduled' && c.permittedActions.edit
          ? 'Leaving cancels this competition for everyone.'
          : 'Leave this competition and forfeit eligibility to win?';
    return action === 'cancel'
      ? 'Cancel this scheduled competition for everyone?'
      : 'Confirm your response to this invitation.';
  }
  reconcile() {
    const row = this.record();
    if (!row || this.busy()) return;
    this.busy.set(true);
    this.data
      .change('competitions/' + row.id + '/reconcile')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => this.busy.set(false),
        error: (e: unknown) => {
          this.busy.set(false);
          this.error.set(researchErrorDetails(e));
        },
      });
  }
  request(action: string) {
    this.actionError.set('');
    this.confirm.set(action);
  }
  actionLabel(action: string) {
    if (action === 'accept' && this.record()?.mode === 'high-stakes') return 'Accept High Stakes';
    return (
      {
        accept: 'Accept invitation',
        decline: 'Decline invitation',
        withdraw: 'Leave competition',
        cancel: 'Cancel competition',
      }[action] ?? action
    );
  }
  canLeave() {
    return !this.busy() && (!this.editorView() || this.editorView()!.canLeave());
  }
}
