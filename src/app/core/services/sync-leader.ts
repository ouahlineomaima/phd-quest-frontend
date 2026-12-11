export function backgroundChannel(name: string): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(name);
  } catch {
    return null;
  }
}

/** A visibility-bound browser lock. Fallback remains bounded per tab; no timer data is shared. */
export function visibleSyncLeader(key: string, changed: (leader: boolean) => void) {
  let controller: AbortController | null = null;
  let release: (() => void) | null = null;
  let closed = false;
  const update = () => {
    if (closed || document.visibilityState !== 'visible') {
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
      changed(true);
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
  update();
  return () => {
    closed = true;
    update();
    document.removeEventListener('visibilitychange', update);
  };
}
