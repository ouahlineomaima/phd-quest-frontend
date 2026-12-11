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
import { NotificationsState } from './notifications-state';
import type { Competition } from './social.models';
import { objective, scoreValue, competitionDates, reasonLabel } from './social.models';
import { SectionTabs } from '../../shared/components/section-tabs';
import { Badge, Loading, Progress } from '../../shared/components/ui';
import { Icon } from '../../shared/components/icon/icon';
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
  ],
  templateUrl: './competition-drawer.html',
  styleUrl: './social.scss',
})
export class CompetitionDrawer {
  readonly id = input.required<string>();
  readonly closed = output<void>();
  readonly data = inject(SocialData);
  private notices = inject(NotificationsState);
  private destroy = inject(DestroyRef);
  private toast = inject(ToastService);
  readonly record = signal<Competition | null>(null);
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
      this.notices.stamp();
      const epoch = this.data.epoch;
      const initial = this.snapshot.begin(this.id());
      this.loading.set(initial);
      const sub = this.data.competition(this.id()).subscribe({
        next: (r) => {
          if (epoch !== this.data.epoch) return;
          this.snapshot.accept();
          setChanged(this.record, r);
          this.error.set('');
          this.loading.set(false);
        },
        error: (e: unknown) => {
          if (accessRevoked(e)) this.record.set(null);
          if (initial || accessRevoked(e)) this.error.set(researchErrorDetails(e));
          this.loading.set(false);
        },
      });
      cleanup(() => sub.unsubscribe());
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
      .competitionAction(row, action)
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
