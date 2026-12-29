import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { ActiveFocusSession, FocusSession } from './focus-api';
import { FocusApi } from './focus-api';
import { researchError } from './research-api';
import { SyncDeferred, SyncRecovery } from './sync-recovery';
import { backgroundChannel, visibleSyncLeader } from './sync-leader';
import type { TimerSnapshot } from './focus-timer-engine';
import { parseTimer, timerText } from './focus-timer-engine';
import { displayedSeconds, elapsedSinceResponse } from './focus-timer-state';
import { FocusMode } from '../../shared/models/domain.enums';
import { AuthSession } from '../auth/auth-session';
import { ToastService } from './toast.service';

const LEGACY = 'phd-quest.focus.v1';
@Injectable({ providedIn: 'root' })
export class FocusTimer {
  private readonly auth = inject(AuthSession, { optional: true });
  private readonly accountGeneration = this.auth?.generation();
  private current() {
    return (
      !this.destroy.destroyed && (!this.auth || this.auth.generation() === this.accountGeneration)
    );
  }
  private readonly api = inject(FocusApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toasts = inject(ToastService, { optional: true });
  private readonly finalized = new Set<string>();
  private readonly notices = new Set<string>();
  readonly tabId = crypto.randomUUID();
  readonly snapshot = signal<ActiveFocusSession | null>(null);
  readonly lastSaved = signal<FocusSession | null>(null);
  readonly legacy = signal<TimerSnapshot | null>(null);
  readonly error = signal('');
  readonly legacyError = signal('');
  readonly busy = signal(false);
  readonly ready = signal(false);
  readonly supported = true; // Server persistence enforces timer concurrency; browser locks coordinate reads only.
  readonly now = signal(performance.now());
  readonly wallNow = signal(Date.now());
  private receivedAt = performance.now();
  private receivedWall = Date.now();
  private syncing = false;
  private readonly recovery = inject(SyncRecovery);
  private leader = false;
  private lastSync = 0;
  private syncError = false;
  private readonly channel = backgroundChannel('phd-quest.focus');
  readonly seconds = computed(() => {
    const row = this.snapshot();
    return row
      ? displayedSeconds(
          row,
          elapsedSinceResponse(this.now() - this.receivedAt, this.wallNow() - this.receivedWall),
        )
      : 0;
  });
  readonly break = computed(() => {
    const row = this.snapshot(),
      value = row?.break ?? row?.standaloneBreak;
    if (!value) return null;
    const delta = elapsedSinceResponse(
      this.now() - this.receivedAt,
      this.wallNow() - this.receivedWall,
    );
    const elapsedMilliseconds = Math.min(
      value.targetSeconds * 1000,
      value.elapsedMilliseconds + (value.state === 'running' ? delta : 0),
    );
    const expired = value.state === 'running' && elapsedMilliseconds >= value.targetSeconds * 1000;
    return {
      ...value,
      elapsedMilliseconds,
      state: expired ? ('stopped' as const) : value.state,
      needsFinalization: value.needsFinalization || expired,
    };
  });
  readonly onBreak = computed(() => {
    const row = this.snapshot(),
      value = this.break();
    return !!row && (row.kind === 'break' || (!!value && value.state !== 'stopped'));
  });
  readonly foreground = computed(() => {
    const row = this.snapshot(),
      value = this.break();
    return row && value && this.onBreak()
      ? {
          ...row,
          kind: 'break' as const,
          mode: FocusMode.Countdown,
          targetSeconds: value.targetSeconds,
          state: value.state,
          taskTitle: null,
          taskRef: null,
        }
      : row;
  });
  readonly foregroundSeconds = computed(() =>
    this.onBreak() && this.break()
      ? Math.floor(this.break()!.elapsedMilliseconds / 1000)
      : this.seconds(),
  );
  readonly canStartBreak = computed(
    () =>
      this.ready() &&
      !this.busy() &&
      !this.onBreak() &&
      !this.break()?.needsFinalization &&
      (!this.snapshot() || this.snapshot()!.kind === 'focus'),
  );
  readonly display = computed(() => {
    const row = this.foreground();
    return timerText(
      row?.mode === FocusMode.Countdown
        ? Math.max(0, row.targetSeconds! - this.foregroundSeconds())
        : this.foregroundSeconds(),
    );
  });
  readonly elapsedDisplay = computed(() => timerText(this.seconds()));
  readonly state = computed(() => this.foreground()?.state ?? 'idle');
  private scheduleBreak() {
    const row = this.snapshot(),
      value = this.break();
    if (!row || !value || this.busy()) return;
    if (value.needsFinalization && !this.finalized.has(row.editVersion)) {
      this.finalized.add(row.editVersion);
      queueMicrotask(() => {
        if (this.current()) void this.finalizeBreak();
      });
    } else if (
      value.state === 'stopped' &&
      !value.needsFinalization &&
      !value.notifiedAt &&
      !this.notices.has(row.editVersion)
    ) {
      queueMicrotask(() => {
        if (this.current())
          void this.action(async () => {
            const current = this.snapshot();
            if (current?.sessionId === row.sessionId && current.editVersion === row.editVersion)
              this.accept(await this.announceBreak(current));
          });
      });
    }
  }
  constructor() {
    try {
      if (!this.auth) this.legacy.set(parseTimer(localStorage.getItem(LEGACY)));
    } catch {
      this.legacyError.set('A legacy local timer is invalid. Saved server history is unaffected.');
    }
    const returned = () => {
      this.updateClocks();
      if (document.visibilityState === 'visible') void this.refresh();
    };
    const visibility = () => {
      if (document.visibilityState === 'visible') returned();
    };
    window.addEventListener('pageshow', returned);
    window.addEventListener('focus', returned);
    window.addEventListener('online', returned);
    document.addEventListener('visibilitychange', visibility);
    const changed = (event: MessageEvent<unknown>) => {
      const state = this.auth?.state();
      const scope =
        state?.kind === 'authenticated' ? state.user.id + ':' + state.workspace.id : 'local';
      if (event.data === 'changed' || event.data === 'sync:' + scope) {
        this.lastSync = 0;
        if (document.visibilityState === 'visible') void this.refresh();
      }
    };
    this.channel?.addEventListener('message', changed);
    const state = this.auth?.state();
    const scope =
      state?.kind === 'authenticated' ? state.user.id + ':' + state.workspace.id : 'local';
    const stopLeader = visibleSyncLeader('focus:' + scope, (leader) => {
      this.leader = leader;
      if (leader) void this.refresh();
    });
    const recovery = this.recovery.ready$.subscribe(() => {
      if (this.leader && document.visibilityState === 'visible') void this.refresh();
    });
    const display = setInterval(() => this.updateClocks(), 500);
    const sync = setInterval(() => {
      const interval = !this.snapshot()
        ? 120000
        : this.snapshot()?.state === 'running'
          ? 15000
          : 60000;
      if (
        this.leader &&
        document.visibilityState === 'visible' &&
        Date.now() - this.lastSync >= interval
      )
        void this.refresh();
    }, 5000);
    void this.refresh();
    this.destroy.onDestroy(() => {
      this.snapshot.set(null);
      this.lastSaved.set(null);
      this.legacy.set(null);
      this.error.set('');
      this.legacyError.set('');
      this.busy.set(false);
      this.ready.set(false);
      clearInterval(display);
      clearInterval(sync);
      recovery.unsubscribe();
      stopLeader();
      this.channel?.close();
      window.removeEventListener('pageshow', returned);
      window.removeEventListener('focus', returned);
      window.removeEventListener('online', returned);
      document.removeEventListener('visibilitychange', visibility);
    });
  }
  private updateClocks() {
    this.now.set(performance.now());
    this.wallNow.set(Date.now());
    this.scheduleBreak();
  }
  private accept(row: ActiveFocusSession | null) {
    if (!this.current()) return;
    if (row?.state === 'stopped') {
      if (row.kind !== 'break' && !row.discardedAt) this.lastSaved.set(row);
      row = null;
    }
    this.receivedAt = performance.now();
    this.receivedWall = Date.now();
    this.updateClocks();
    this.snapshot.set(row);
    this.scheduleBreak();
  }
  async refresh() {
    if (
      !this.current() ||
      this.syncing ||
      this.busy() ||
      document.visibilityState !== 'visible' ||
      Date.now() - this.lastSync < 1000 ||
      this.recovery.delay(['read'])
    )
      return;
    this.syncing = true;
    try {
      const before = this.snapshot();
      const row = await this.recovery.run('focus:' + this.accountGeneration, ['read'], () =>
        firstValueFrom(this.api.current()),
      );
      if (!this.current()) return;
      this.finalized.clear();
      this.notices.clear();
      this.accept(row);
      this.lastSync = Date.now();
      if (this.syncError) {
        this.error.set('');
        this.syncError = false;
      }
      if (
        this.leader &&
        this.ready() &&
        (before?.sessionId !== row?.sessionId ||
          before?.editVersion !== row?.editVersion ||
          before?.state !== row?.state)
      ) {
        const state = this.auth?.state();
        if (state?.kind === 'authenticated')
          this.channel?.postMessage('sync:' + state.user.id + ':' + state.workspace.id);
      }
      this.ready.set(true);
    } catch (error) {
      if (!this.current() || error instanceof SyncDeferred) return;
      this.syncError = true;
      this.error.set(
        researchError(error) + ' Running time continues. Reconnect to synchronize with the server.',
      );
    } finally {
      this.syncing = false;
    }
  }
  private async announceBreak(row: ActiveFocusSession): Promise<ActiveFocusSession> {
    const value = row.break ?? row.standaloneBreak;
    if (
      !value ||
      value.state !== 'stopped' ||
      value.needsFinalization ||
      value.notifiedAt ||
      this.notices.has(row.editVersion)
    )
      return row;
    this.notices.add(row.editVersion);
    try {
      const result = await firstValueFrom(this.api.claimBreakNotice(row, value.breakId));
      if (this.current() && result.announce) this.toasts?.show('Break finished.', 'success');
      return result.session;
    } catch {
      // A notice conflict or uncertain response must not overwrite a newer timer snapshot.
      return (await firstValueFrom(this.api.current()).catch(() => this.snapshot())) ?? row;
    }
  }
  private async finalizeBreak() {
    const intended = this.snapshot();
    if (!intended || !this.break()?.needsFinalization) return;
    await this.action(async () => {
      const row = this.snapshot();
      if (
        !row ||
        row.sessionId !== intended.sessionId ||
        row.editVersion !== intended.editVersion ||
        !this.break()?.needsFinalization
      )
        return;
      const saved = await firstValueFrom(
        row.break
          ? this.api.breakCommand(row, row.break.breakId, 'reconcile')
          : this.api.command(row, 'reconcile', undefined, true),
      );
      this.accept(await this.announceBreak(saved));
    }, true);
  }
  async startBreak(minutes: number) {
    if (!this.snapshot()) return this.start('countdown', minutes, null, 'break');
    const intended = this.snapshot()!;
    await this.action(async () => {
      const row = this.snapshot();
      if (!row || row.sessionId !== intended.sessionId || row.editVersion !== intended.editVersion)
        throw new Error('The timer changed. Review it before starting a break.');
      if (row.kind !== 'focus' || this.onBreak()) throw new Error('End the current break first.');
      this.accept(await firstValueFrom(this.api.startBreak(row, crypto.randomUUID(), minutes)));
    });
  }
  private async action(work: () => Promise<void>, quiet = false) {
    if (!this.current() || this.busy()) return;
    if (this.recovery.delay(['write'])) {
      if (!quiet)
        this.error.set(
          'Please wait for the request cooldown, then explicitly retry this action. It has not been retried.',
        );
      return;
    }
    this.syncError = false;
    this.busy.set(true);
    this.error.set('');
    try {
      while (this.syncing && this.current())
        await new Promise<void>((resolve) => setTimeout(resolve, 25));
      if (!this.current()) return;
      await work();
      this.channel?.postMessage('changed');
    } catch (error) {
      if (!this.current()) return;
      if (!quiet)
        this.error.set(
          error instanceof Error && !('status' in error) ? error.message : researchError(error),
        );
      this.accept(
        await this.recovery
          .run('focus:' + this.accountGeneration, ['read'], () =>
            firstValueFrom(this.api.current()),
          )
          .catch(() => this.snapshot()),
      );
    } finally {
      this.busy.set(false);
    }
  }
  async start(
    mode: 'countdown' | 'stopwatch',
    minutes: number,
    taskRef: string | null,
    kind: 'focus' | 'break' = 'focus',
  ) {
    await this.action(async () => {
      if (this.snapshot())
        throw new Error(
          'A running or paused timer already exists. Open Focus to resume or stop it.',
        );
      if (mode === 'countdown' && (!Number.isInteger(minutes) || minutes < 1 || minutes > 180))
        throw new Error('Choose 1 to 180 whole minutes.');
      this.accept(
        await firstValueFrom(
          this.api.start({
            sessionId: crypto.randomUUID(),
            ownerId: this.tabId,
            mode,
            targetSeconds: mode === 'countdown' ? minutes * 60 : null,
            taskRef,
            kind,
          }),
        ),
      );
      this.lastSaved.set(null);
    });
  }
  async change(action: 'pause' | 'resume' | 'finish' | 'discard') {
    const intended = this.snapshot();
    if (!intended) return;
    await this.action(async () => {
      const row = this.snapshot();
      if (!row || row.sessionId !== intended.sessionId || row.editVersion !== intended.editVersion)
        throw new Error(
          'The timer changed while synchronizing. Review the current session before trying again.',
        );
      const attached = this.onBreak() && !!row.break;
      if (attached && action === 'discard')
        throw new Error('End the break before discarding Focus.');
      const response = attached
        ? this.api.breakCommand(
            row,
            row.break!.breakId,
            action === 'finish' ? 'end' : (action as 'pause' | 'resume'),
          )
        : this.api.command(
            row,
            action === 'finish' ? 'stop' : action,
            action === 'discard' ? undefined : this.tabId,
          );
      const saved = await this.announceBreak(await firstValueFrom(response));
      if (saved.state === 'stopped') {
        this.accept(null);
        if (action === 'discard') this.lastSaved.set(null);
        else if (saved.kind !== 'break') this.lastSaved.set(saved);
      } else this.accept(saved);
    });
  }
  async saveLegacy() {
    await this.action(async () => {
      const row = this.legacy();
      if (!row || row.kind !== 'focus' || row.accumulatedSeconds < 1) return;
      const saved = await firstValueFrom(
        this.api.save({
          sessionId: row.sessionId,
          mode: row.mode,
          targetSeconds: row.targetSeconds,
          startedAt: new Date(row.startedAt * 1000).toISOString(),
          endedAt: new Date((row.endedAt ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
          focusedSeconds: row.accumulatedSeconds,
          taskRef: row.taskRef,
          completionType:
            row.mode === 'countdown' && row.accumulatedSeconds === row.targetSeconds
              ? 'target-reached'
              : 'stopped-early',
        }),
      );
      this.lastSaved.set(saved);
      this.clearInvalid();
    });
  }
  clearInvalid() {
    localStorage.removeItem(LEGACY);
    this.legacy.set(null);
    this.legacyError.set('');
  }
}
