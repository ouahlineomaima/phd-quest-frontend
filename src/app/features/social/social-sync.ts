import type { Observable, Subscription } from 'rxjs';
import type { SyncRecovery } from '../../core/services/sync-recovery';
import { backgroundChannel, visibleSyncLeader } from '../../core/services/sync-leader';

export function socialFingerprint(value: unknown): string {
  return JSON.stringify(value, (key, item: unknown) => (key === 'asOf' ? undefined : item)) ?? '';
}

/** Non-secret query identity. Payloads and search text never cross the channel. */
function queryKey(value: string) {
  let a = 2166136261,
    b = 5381;
  for (const c of value) {
    a = Math.imul(a ^ c.charCodeAt(0), 16777619);
    b = Math.imul(b, 33) ^ c.charCodeAt(0);
  }
  return (a >>> 0).toString(16) + ':' + (b >>> 0).toString(16) + ':' + value.length;
}

/** Visible/query-scoped polling. Only semantic invalidations are broadcast, never DTOs. */
export function watchSocial<T>(
  key: string,
  scope: string,
  recovery: SyncRecovery,
  current: () => boolean,
  load: () => Observable<T>,
  accept: (value: T) => void,
  fail: (error: unknown) => void,
) {
  const id = queryKey(key),
    source = crypto.randomUUID();
  const channel = backgroundChannel('phd-quest.social-reads');
  let leader = false,
    closed = false,
    busy = false,
    queued = false,
    last = 0;
  let requested = false,
    deferred = false;
  let previous = '',
    task: ReturnType<typeof setTimeout> | undefined;
  let request: Subscription | undefined;
  const eligible = () => !closed && current() && document.visibilityState === 'visible';
  const finish = () => {
    busy = false;
    if (queued) {
      queued = false;
      schedule(true);
    }
  };
  const run = (force: boolean) => {
    if (!eligible()) return;
    if (busy) {
      if (force) queued = true;
      return;
    }
    if (!force && Date.now() - last < 5000) return;
    if (recovery.delay(['read'])) {
      deferred = true;
      requested ||= force;
      return;
    }
    deferred = false;
    busy = true;
    request = load().subscribe({
      next: (value) => {
        if (!current() || closed) return;
        const fingerprint = socialFingerprint(value);
        accept(value);
        last = Date.now();
        if (leader && fingerprint !== previous) channel?.postMessage({ scope, key: id, source });
        previous = fingerprint;
      },
      error: (error) => {
        if (current() && !closed) fail(error);
        finish();
      },
      complete: finish,
    });
  };
  const schedule = (force = false) => {
    if (!eligible()) return;
    if (busy) {
      if (force) queued = true;
      return;
    }
    requested ||= force;
    clearTimeout(task);
    task = setTimeout(() => {
      const urgent = requested;
      requested = false;
      run(urgent);
    }, 75);
  };
  if (channel)
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const m = event.data as { scope?: unknown; key?: unknown; source?: unknown } | null;
      if (m && m.scope === scope && m.key === id && m.source !== source) schedule(true);
    };
  // Without invalidation delivery, followers must retain bounded per-tab polling.
  if (!channel) leader = true;
  const stopLeader = channel
    ? visibleSyncLeader('social:' + scope + ':' + id, (value) => {
        leader = value;
        if (leader) schedule();
      })
    : () => {};
  const returned = () => schedule();
  document.addEventListener('visibilitychange', returned);
  window.addEventListener('online', returned);
  window.addEventListener('focus', returned);
  const timer = setInterval(() => {
    if (leader) schedule();
  }, 30000);
  const resumed = recovery.ready$.subscribe(() => {
    if (leader || !last || deferred) schedule();
  });
  schedule(true); // Every view confirms its own private snapshot once, including followers.
  return {
    isLeader: () => leader,
    refresh: () => schedule(true),
    destroy: () => {
      closed = true;
      clearTimeout(task);
      clearInterval(timer);
      request?.unsubscribe();
      resumed.unsubscribe();
      stopLeader();
      channel?.close();
      document.removeEventListener('visibilitychange', returned);
      window.removeEventListener('online', returned);
      window.removeEventListener('focus', returned);
    },
  };
}
