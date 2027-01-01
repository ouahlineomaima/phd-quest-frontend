import {
  afterNextRender,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, from, last, of } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { SocialData } from './social-data';
import { SocialDialog } from './social-dialog';
import { FriendPicker } from './friend-picker';
import type { Competition, CompetitionFields } from './social.models';
import { METRICS, objective } from './social.models';
import { Select } from '../../shared/components/select';
import { FormValidation } from '../../shared/components/form-validation';
import { Icon } from '../../shared/components/icon/icon';
import { ToastService } from '../../core/services/toast.service';
import { researchErrorDetails } from '../../core/services/research-api';
@Component({
  selector: 'pq-competition-editor',
  imports: [SocialDialog, FriendPicker, Select, FormValidation, Icon],
  templateUrl: './competition-editor.html',
  styleUrl: './social.scss',
})
export class CompetitionEditor {
  readonly competition = input<Competition | null>(null);
  readonly inviteOnly = input(false);
  readonly closed = output<void>();
  readonly saved = output<string>();
  readonly data = inject(SocialData);
  private destroy = inject(DestroyRef);
  private toast = inject(ToastService);
  readonly dialog = viewChild<SocialDialog>('editorDialog');
  readonly fields = signal<CompetitionFields>({
    title: '',
    description: '',
    type: 'race',
    metric: 'tasks',
    target: 20,
    mode: 'classic',
    rewards: [3, 2, 1],
    lastPlacePenalty: false,
    acceptHighStakes: false,
    startDate: '',
    endDate: '',
    timezone: 'UTC',
  });
  readonly selected = signal<string[]>([]);
  readonly excluded = signal<string[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly review = signal(false);
  readonly persisted = signal<Competition | null>(null);
  readonly uncertain = signal(false);
  readonly metrics = METRICS;
  readonly condition = computed(() =>
    objective({ ...this.fields(), target: this.fields().target ?? null }),
  );
  private initial = '';
  private readonly original = signal<Competition | null>(null);
  readonly rulesLocked = computed(() => !!this.original()?.rulesLocked);
  readonly minimumPerformance = computed(
    () =>
      ({
        tasks: '20 completed tasks',
        focus: '10 measured Focus hours',
        xp: '200 earned XP',
        streak: '14 consecutive active days',
        goals: '5 validated goals',
      })[this.fields().metric],
  );
  readonly rewardTotal = computed(() =>
    (this.fields().rewards ?? [3, 2, 1]).reduce((a, b) => a + b, 0),
  );
  readonly dirty = computed(
    () => JSON.stringify(this.fields()) !== this.initial || !!this.selected().length,
  );
  readonly rulesChanged = computed(() => {
    const c = this.original(),
      f = this.fields();
    return (
      !!c &&
      [
        c.type !== f.type,
        c.metric !== f.metric,
        c.target !== (f.type === 'race' ? f.target : null),
        c.startDate !== f.startDate,
        c.endDate !== f.endDate,
      ].some(Boolean)
    );
  });
  constructor() {
    afterNextRender(() => {
      const c = this.competition(),
        state = this.data.auth.state();
      this.original.set(c);
      const zone = c?.timezone ?? (state.kind === 'authenticated' ? state.user.timezone : 'UTC');
      const today = new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(new Date());
      const tomorrow = new Date(Date.parse(today + 'T12:00:00Z') + 86400000)
        .toISOString()
        .slice(0, 10);
      this.fields.set(
        c
          ? {
              title: c.title,
              description: c.description,
              type: c.type,
              metric: c.metric,
              ...(c.type === 'race' ? { target: c.target! } : {}),
              startDate: c.startDate,
              endDate: c.endDate,
              timezone: c.timezone,
              mode: c.mode ?? 'classic',
              rewards: c.rewardPolicy?.allocations ?? [0, 0, 0],
              lastPlacePenalty: c.rewardPolicy?.lastPlacePenalty ?? false,
              acceptHighStakes: true,
            }
          : { ...this.fields(), startDate: tomorrow, endDate: tomorrow, timezone: zone },
      );
      this.initial = JSON.stringify(this.fields());
      this.excluded.set(c?.participants?.map((m) => m.userId) ?? []);
    });
  }
  field(key: keyof CompetitionFields, value: string) {
    this.review.set(false);
    this.error.set('');
    this.fields.update((f) => ({
      ...f,
      [key]: key === 'target' ? Number(value) : value,
      ...(key === 'mode'
        ? { lastPlacePenalty: value === 'high-stakes', acceptHighStakes: false }
        : {}),
      ...(key === 'type' && value === 'challenge'
        ? { target: undefined }
        : key === 'type' && value === 'race'
          ? { target: f.target ?? 3 }
          : {}),
    }));
  }
  allocation(index: number, value: string) {
    this.fields.update((f) => ({
      ...f,
      rewards: (f.rewards ?? [3, 2, 1]).map((n, i) => (i === index ? Number(value) : n)),
    }));
    this.error.set('');
  }
  consent(checked: boolean) {
    this.fields.update((f) => ({ ...f, acceptHighStakes: checked }));
  }
  metric(value: string) {
    this.field('metric', value);
  }
  submit() {
    if (this.competition() && !this.inviteOnly() && !this.persisted()) this.review.set(true);
    else this.confirm();
  }
  confirm() {
    if (this.busy() || this.uncertain()) return;
    if (!this.inviteOnly() && this.rewardTotal() > 6) {
      this.error.set('Allocate at most six Streak Freezes.');
      return;
    }
    if (
      !this.competition() &&
      this.fields().mode === 'high-stakes' &&
      !this.fields().acceptHighStakes
    ) {
      this.error.set('Accept the High Stakes consequences before creating.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const existing = this.persisted() ?? (this.inviteOnly() ? this.original() : null);
    if (existing) {
      this.sendInvitations(existing);
      return;
    }
    const f = this.fields(),
      input = { ...f, ...(f.type === 'challenge' ? { target: undefined } : {}) };
    this.data
      .saveCompetition(input, this.original()?.id, this.original()?.version)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (c) => {
          this.persisted.set(c);
          this.initial = JSON.stringify(this.fields());
          this.sendInvitations(c);
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.error.set(researchErrorDetails(e));
          if (e instanceof HttpErrorResponse && (e.status === 0 || e.status >= 500))
            this.uncertain.set(true);
        },
      });
  }
  private sendInvitations(c: Competition) {
    const pending = [...this.selected()];
    const requests = pending.length
      ? from(pending).pipe(
          concatMap((id) =>
            this.data.invite(c, id).pipe(
              concatMap(() => {
                this.selected.update((all) => all.filter((v) => v !== id));
                this.excluded.update((all) => [...all, id]);
                return of(null);
              }),
            ),
          ),
          last(),
        )
      : of(null);
    requests.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.show(
          this.inviteOnly()
            ? 'Invitations sent.'
            : this.competition()
              ? 'Competition updated.'
              : 'Competition created.',
          'success',
        );
        this.saved.emit(c.id);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(
          'Competition saved. ' +
            researchErrorDetails(e) +
            ' Inspect the latest participants before sending remaining invitations.',
        );
        this.uncertain.set(true);
      },
    });
  }
  inspect() {
    const c = this.persisted() ?? this.competition();
    if (!c) return;
    this.busy.set(true);
    this.data
      .competition(c.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (latest) => {
          this.persisted.set(latest);
          const ids = latest.participants.map((m) => m.userId);
          this.excluded.set(ids);
          this.selected.update((all) => all.filter((id) => !ids.includes(id)));
          this.busy.set(false);
          this.uncertain.set(false);
          this.error.set(
            'Latest invitations loaded. Review remaining selections before confirming.',
          );
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.error.set(researchErrorDetails(e));
        },
      });
  }
  canLeave() {
    return !!this.dialog()?.canLeave();
  }
}
