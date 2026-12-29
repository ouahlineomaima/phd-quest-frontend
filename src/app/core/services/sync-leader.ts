export function backgroundChannel(name: string): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name);
  } catch {
    return null;
  }
}

/** A visibility-bound browser lock. Fallback remains bounded per tab; no timer data is shared. */
export function visibleSyncLeader(
  key: string,
  changed: (leader: boolean) => void,
  options: { leaseFallback?: boolean } = {},
) {
  let controller: AbortController | null = null;
  let release: (() => void) | null = null;
  let closed = false;
  let departed = false;
  const update = () => {
    if (closed || departed || document.visibilityState !== 'visible') {
      const old = controller;
      controller = null;
      old?.abort();
      release?.();
      release = null;
      changed(false);
      return;
    }
    if (controller) return;
    const current = new AbortController();
    controller = current;
    if (!navigator.locks) {
      if (options.leaseFallback) leaseLeader(key, current.signal, changed);
      else changed(true);
      return;
    }
    void navigator.locks
      .request('phd-quest.sync.' + key, { signal: current.signal }, async () => {
        if (closed || current.signal.aborted) return;
        changed(true);
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        if (controller === current) changed(false);
      })
      .catch(() => {
        if (!closed && !current.signal.aborted && controller === current) changed(true);
      });
  };
  document.addEventListener('visibilitychange', update);
  const hide = () => {
    departed = true;
    update();
  };
  const show = () => {
    departed = false;
    update();
  };
  if (options.leaseFallback) {
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
  }
  update();
  return () => {
    closed = true;
    update();
    document.removeEventListener('visibilitychange', update);
    if (options.leaseFallback) {
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
    }
  };
}

/** Opt-in best-effort lease for stream leadership only; existing pollers are unchanged. */
function leaseLeader(key: string, signal: AbortSignal, changed: (leader: boolean) => void) {
  const name = 'phd-quest.sync-lease.' + key,
    owner = crypto.randomUUID();
  let candidate: ReturnType<typeof setTimeout> | undefined,
    leader = false;
  const report = (value: boolean) => {
    if (value !== leader) {
      leader = value;
      changed(value);
    }
  };
  const read = (): { owner: string; until: number } | null => {
    const raw: unknown = JSON.parse(localStorage.getItem(name) ?? 'null');
    return raw &&
      typeof raw === 'object' &&
      'owner' in raw &&
      typeof raw.owner === 'string' &&
      'until' in raw &&
      typeof raw.until === 'number' &&
      raw.until <= Date.now() + 15000
      ? { owner: raw.owner, until: raw.until }
      : null;
  };
  const tick = () => {
    if (signal.aborted) return;
    try {
      const lease = read();
      if (lease && lease.until > Date.now() && lease.owner !== owner) {
        report(false);
        return;
      }
      localStorage.setItem(name, JSON.stringify({ owner, until: Date.now() + 12000 }));
      clearTimeout(candidate);
      candidate = setTimeout(
        () => {
          try {
            report(!signal.aborted && read()?.owner === owner);
          } catch {
            report(false);
          }
        },
        100 + Math.random() * 100,
      );
    } catch {
      report(true);
    } // Storage denied: bounded per-tab fallback; server admission still applies.
  };
  const timer = setInterval(tick, 4000);
  const storage = (event: StorageEvent) => {
    if (event.key === name) tick();
  };
  window.addEventListener('storage', storage);
  signal.addEventListener(
    'abort',
    () => {
      clearInterval(timer);
      clearTimeout(candidate);
      window.removeEventListener('storage', storage);
      try {
        if (read()?.owner === owner) localStorage.removeItem(name);
      } catch {
        /* Optional storage. */
      }
      report(false);
    },
    { once: true },
  );
  tick();
}
