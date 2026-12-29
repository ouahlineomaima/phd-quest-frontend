import { backgroundChannel, visibleSyncLeader } from './sync-leader';
import {
  invalidation,
  readCursor,
  REALTIME_RESOURCES,
  SseParser,
  RealtimeProtocolError,
} from './realtime-protocol';
import type { Invalidation, RealtimeResource, RealtimeScope, SseFrame } from './realtime-protocol';

export interface RealtimeConsumer {
  key: string;
  resources: readonly RealtimeResource[];
  reconcile: (signal: AbortSignal) => Promise<void>;
  invalidate: (events: readonly Invalidation[], signal: AbortSignal) => Promise<void>;
}
export interface RealtimeRecovery {
  delay: (scopes: readonly string[]) => number;
  failed: (status: number, retryAfter: string | null, scope: string) => void;
}
export interface RealtimeOptions {
  scope: RealtimeScope;
  current: () => boolean;
  recovery: RealtimeRecovery;
  accessLost: () => void;
  fetch?: typeof fetch;
}

/** Opt-in, context-owned transport. Consumers perform guarded GET reconciliation only. */
export class RealtimeConnection {
  private readonly consumers = new Map<string, RealtimeConsumer>();
  private readonly channel = backgroundChannel('phd-quest.events');
  private readonly source = crypto.randomUUID();
  private readonly scopeKey: string;
  private readonly rateScope: string;
  private readonly seen = new Set<string>();
  private cursor?: string;
  private controller?: AbortController;
  private stopLeader?: () => void;
  private task?: ReturnType<typeof setTimeout>;
  private fallback?: ReturnType<typeof setInterval>;
  private reconcileTask?: ReturnType<typeof setTimeout>;
  private leader = false;
  private closed = false;
  private blocked = false;
  private attempts = 0;
  private connecting = false;
  private revision = 0;
  private reconciliation?: Promise<void>;
  private reconciliationController?: AbortController;
  private queuedReconcile = false;
  constructor(private readonly options: RealtimeOptions) {
    this.scopeKey = options.scope.user + ':' + options.scope.workspace;
    this.rateScope = 'events:' + this.scopeKey;
    if (this.channel)
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        const m = event.data as { scope?: unknown; source?: unknown; resources?: unknown } | null;
        if (
          !this.valid() ||
          !m ||
          m.scope !== this.scopeKey ||
          m.source === this.source ||
          !Array.isArray(m.resources) ||
          m.resources.length > REALTIME_RESOURCES.length ||
          !m.resources.every(
            (r: unknown) =>
              typeof r === 'string' && (REALTIME_RESOURCES as readonly string[]).includes(r),
          )
        )
          return;
        this.scheduleReconciliation(); // Signals contain no records, IDs, credentials or cursor.
      };
  }
  register(consumer: RealtimeConsumer): () => void {
    if (
      this.closed ||
      this.consumers.has(consumer.key) ||
      this.consumers.size >= 16 ||
      !consumer.resources.length ||
      consumer.resources.some((r) => !REALTIME_RESOURCES.includes(r))
    )
      throw new Error('Invalid or duplicate real-time consumer.');
    this.consumers.set(consumer.key, consumer);
    if (!this.stopLeader) {
      this.stopLeader = visibleSyncLeader(
        'events:' + this.scopeKey,
        (value) => {
          this.leader = value;
          if (!value) this.disconnect();
          else this.schedule();
        },
        { leaseFallback: true },
      );
      document.addEventListener('visibilitychange', this.returned);
      window.addEventListener('online', this.returned);
      window.addEventListener('pagehide', this.departed);
      window.addEventListener('pageshow', this.returned);
      this.fallback = setInterval(() => {
        if (!this.controller || !this.leader) this.scheduleReconciliation();
      }, 60000);
    }
    this.scheduleReconciliation(!this.controller);
    return () => {
      if (this.consumers.get(consumer.key) !== consumer) return;
      this.consumers.delete(consumer.key);
      if (!this.consumers.size) this.close();
    };
  }
  private valid() {
    return !this.closed && !this.blocked && this.options.current() && !!this.consumers.size;
  }
  private visible() {
    return document.visibilityState === 'visible';
  }
  private readonly departed = () => {
    this.disconnect();
    this.reconciliationController?.abort();
  };
  private readonly returned = () => {
    if (this.visible()) {
      this.schedule();
      this.scheduleReconciliation();
    }
  };
  private disconnect() {
    this.revision++;
    clearTimeout(this.task);
    this.controller?.abort();
    this.controller = undefined;
    this.reconciliationController?.abort();
  }
  private schedule() {
    if (!this.valid() || !this.leader || !this.visible() || this.connecting || this.controller)
      return;
    clearTimeout(this.task);
    this.task = setTimeout(
      () => {
        void this.connect();
      },
      Math.max(100, this.options.recovery.delay([this.rateScope])),
    );
  }
  private async hook(work: (signal: AbortSignal) => Promise<void>, parent?: AbortSignal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    parent?.addEventListener('abort', abort, { once: true });
    if (parent?.aborted || !this.valid()) controller.abort();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        Promise.resolve().then(() => {
          if (controller.signal.aborted) throw new Error('Stale event work.');
          return work(controller.signal);
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new RealtimeProtocolError('Consumer deadline.'));
          }, 10000);
          controller.signal.addEventListener(
            'abort',
            () => reject(new RealtimeProtocolError('Cancelled consumer.')),
            { once: true },
          );
        }),
      ]);
      if (controller.signal.aborted || !this.valid())
        throw new RealtimeProtocolError('Stale consumer.');
    } finally {
      clearTimeout(timer);
      parent?.removeEventListener('abort', abort);
    }
  }
  private reconcile() {
    if (this.reconciliation) {
      this.queuedReconcile = true;
      return this.reconciliation;
    }
    const control = new AbortController();
    this.reconciliationController = control;
    const work = (async () => {
      do {
        this.queuedReconcile = false;
        for (const c of [...this.consumers.values()]) {
          if (this.consumers.get(c.key) === c) await this.hook(c.reconcile, control.signal);
        }
      } while (this.queuedReconcile && this.valid() && !control.signal.aborted);
    })();
    this.reconciliation = work;
    void work
      .finally(() => {
        if (this.reconciliation === work) {
          this.reconciliation = undefined;
          this.reconciliationController = undefined;
        }
      })
      .catch(() => {});
    return work;
  }
  private scheduleReconciliation(followerOnly = false) {
    if (!this.valid() || !this.visible()) return;
    clearTimeout(this.reconcileTask);
    this.reconcileTask = setTimeout(() => {
      if (!this.valid() || !this.visible()) return;
      if (followerOnly && this.leader) return; // Leader's ready frame owns first reconciliation.
      if (this.options.recovery.delay(['read'])) return;
      void this.reconcile().catch(() => {
        if (this.valid() && this.visible()) this.options.recovery.failed(0, null, this.rateScope);
      });
    }, 100);
  }
  private async connect() {
    if (!this.valid() || !this.leader || !this.visible() || this.connecting || this.controller)
      return;
    if (this.options.recovery.delay([this.rateScope])) {
      this.schedule();
      return;
    }
    this.connecting = true;
    const controller = new AbortController(),
      revision = this.revision;
    this.controller = controller;
    const current = () => this.valid() && revision === this.revision && !controller.signal.aborted;
    const started = Date.now();
    let headerTimer: ReturnType<typeof setTimeout> | undefined,
      idle: ReturnType<typeof setTimeout> | undefined;
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let drain: Promise<void> | undefined,
      drainError: unknown,
      handled = false;
    const queued = new Map<string, Invalidation>();
    let queuedCursor: string | undefined,
      ready = false,
      epoch = '',
      received = 0;
    const pendingIds = new Set<string>();
    const flush = () => {
      if (drain) return;
      drain = (async () => {
        // REST reconciliation may overlap incoming frames; bounded pending invalidations coalesce.
        if (!this.cursor) await this.reconcile();
        while (queued.size || queuedCursor) {
          if (!current()) throw new RealtimeProtocolError('Stale stream.');
          const batch = [...queued.values()],
            cursor = queuedCursor;
          queued.clear();
          queuedCursor = undefined;
          for (const consumer of [...this.consumers.values()]) {
            const matching = batch.filter((e) => consumer.resources.includes(e.aggregate.type));
            if (matching.length && this.consumers.get(consumer.key) === consumer)
              await this.hook((signal) => consumer.invalidate(matching, signal), controller.signal);
          }
          if (!current()) throw new RealtimeProtocolError('Stale stream.');
          if (cursor) this.cursor = cursor;
          for (const event of batch) {
            this.seen.add(event.eventId);
            if (this.seen.size > 256) this.seen.delete(this.seen.values().next().value!);
          }
          pendingIds.clear();
          for (const event of queued.values()) pendingIds.add(event.eventId);
          if (batch.length)
            this.channel?.postMessage({
              scope: this.scopeKey,
              source: this.source,
              resources: [...new Set(batch.map((e) => e.aggregate.type))],
            });
        }
      })()
        .catch((error: unknown) => {
          drainError = error;
          controller.abort();
        })
        .finally(() => {
          drain = undefined;
          if (!drainError && current() && (queued.size || queuedCursor)) flush();
        });
    };
    try {
      this.attempts++;
      headerTimer = setTimeout(() => controller.abort(), 75000);
      const response = await (this.options.fetch ?? fetch)('/api/events/stream', {
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        headers: {
          Accept: 'text/event-stream',
          ...(this.cursor ? { 'Last-Event-ID': this.cursor } : {}),
        },
        signal: controller.signal,
      });
      clearTimeout(headerTimer);
      if (!current()) return;
      if (response.status === 401 || response.status === 403) {
        this.blocked = true;
        this.cursor = undefined;
        this.seen.clear();
        this.options.accessLost();
        return;
      }
      if (response.status === 409) {
        this.cursor = undefined;
        this.seen.clear();
        throw new RealtimeProtocolError('Replay gap.');
      }
      if (response.status !== 200) {
        this.options.recovery.failed(
          response.status,
          response.headers.get('Retry-After'),
          this.rateScope,
        );
        handled = true;
        throw new Error('Event stream unavailable.');
      }
      const s = this.options.scope;
      if (
        !response.headers.get('content-type')?.startsWith('text/event-stream') ||
        !response.body ||
        response.headers.get('x-phdq-user') !== s.user ||
        response.headers.get('x-phdq-workspace') !== s.workspace ||
        response.headers.get('x-phdq-session') !== s.session
      )
        throw new RealtimeProtocolError('Stream context changed.');
      reader = response.body.getReader();
      const parser = new SseParser();
      const receivedFrame = (frame: SseFrame) => {
        if (frame.event === 'ready') {
          const body: unknown = JSON.parse(frame.data);
          if (
            ready ||
            !body ||
            typeof body !== 'object' ||
            !('protocol' in body) ||
            body.protocol !== 1 ||
            !('resync' in body) ||
            typeof body.resync !== 'boolean'
          )
            throw new RealtimeProtocolError('Unsupported ready.');
          const c = readCursor(frame.id, s);
          if (this.cursor && (body.resync || frame.id !== this.cursor))
            throw new RealtimeProtocolError('Changed resume point.');
          if (!this.cursor && !body.resync)
            throw new RealtimeProtocolError('Missing resynchronization.');
          ready = true;
          epoch = c.epoch;
          received = c.sequence;
          queuedCursor = frame.id;
          flush();
        } else if (frame.event === 'resync-required') {
          this.cursor = undefined;
          this.seen.clear();
          throw new RealtimeProtocolError('Replay gap.');
        } else if (frame.event === 'invalidated') {
          if (!ready) throw new RealtimeProtocolError('Event before ready.');
          const e = invalidation(frame, s),
            c = readCursor(frame.id, s);
          if (c.epoch !== epoch) throw new RealtimeProtocolError('Changed event generation.');
          if (c.sequence <= received) {
            if (this.seen.has(e.eventId) || pendingIds.has(e.eventId)) return;
            throw new RealtimeProtocolError('Changed event identity.');
          }
          if (c.sequence !== received + 1 || this.seen.has(e.eventId) || pendingIds.has(e.eventId))
            throw new RealtimeProtocolError('Event sequence gap.');
          received = c.sequence;
          queued.set(e.aggregate.type + ':' + e.aggregate.id, e);
          pendingIds.add(e.eventId);
          if (queued.size > 25 || pendingIds.size > 25)
            throw new RealtimeProtocolError('Consumer queue exceeded.');
          queuedCursor = frame.id;
          flush();
        } else throw new RealtimeProtocolError('Unsupported event.');
      };
      for (;;) {
        clearTimeout(idle);
        idle = setTimeout(() => controller.abort(), 45000);
        const chunk = await reader.read();
        if (!current()) break;
        if (chunk.done) {
          parser.finish();
          break;
        }
        for (const frame of parser.feed(chunk.value)) receivedFrame(frame);
      }
      if (drain) await drain;
      if (drainError) throw new RealtimeProtocolError('Consumer processing failed.');
      if (current()) throw new Error('Event stream ended.');
    } catch (error) {
      if (!handled && this.valid() && revision === this.revision) {
        if (error instanceof RealtimeProtocolError) {
          this.cursor = undefined;
          this.seen.clear();
        }
        this.options.recovery.failed(
          error instanceof RealtimeProtocolError ? 429 : 0,
          error instanceof RealtimeProtocolError ? '2' : null,
          this.rateScope,
        );
      }
    } finally {
      clearTimeout(headerTimer);
      clearTimeout(idle);
      controller.abort(); // Never await cancel before aborting an in-flight read.
      void reader?.cancel().catch(() => {});
      if (drain) await drain;
      if (this.controller === controller) this.controller = undefined;
      this.connecting = false;
      if (this.valid() && revision === this.revision) {
        if (Date.now() - started >= 30000) this.attempts = 0;
        if (this.attempts >= 3) {
          this.attempts = 0;
          this.options.recovery.failed(429, '60', this.rateScope);
        }
      }
      this.schedule();
    }
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.disconnect();
    this.reconciliationController?.abort();
    clearTimeout(this.reconcileTask);
    clearInterval(this.fallback);
    this.stopLeader?.();
    this.channel?.close();
    document.removeEventListener('visibilitychange', this.returned);
    window.removeEventListener('online', this.returned);
    window.removeEventListener('pagehide', this.departed);
    window.removeEventListener('pageshow', this.returned);
    this.consumers.clear();
    this.seen.clear();
    this.cursor = undefined;
  }
}
