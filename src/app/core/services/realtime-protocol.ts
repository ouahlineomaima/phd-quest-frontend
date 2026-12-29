export const REALTIME_RESOURCES = [
  'weekly-plans',
  'goals',
  'roadmap',
  'skills',
  'supervision',
  'focus',
  'achievements',
  'activity',
  'resources',
  'friends',
  'competitions',
  'notifications',
] as const;
export type RealtimeResource = (typeof REALTIME_RESOURCES)[number];
export interface RealtimeScope {
  user: string;
  workspace: string;
  session: string;
  generation: number;
}
export interface Invalidation {
  eventId: string;
  schemaVersion: 1;
  type: 'sync.invalidated';
  sequence: number;
  aggregate: { type: RealtimeResource; id: string; version: number | string };
  payload: { reason: 'created' | 'updated' | 'deleted' | 'restored' };
  createdAt: string;
}
export interface SseFrame {
  event: string;
  id?: string;
  data: string;
}
export class RealtimeProtocolError extends Error {}
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const encoder = new TextEncoder();
function reject(): never {
  throw new RealtimeProtocolError('Invalid or unsupported event stream.');
}
export function readCursor(value: unknown, scope: RealtimeScope) {
  if (typeof value !== 'string' || value.length > 180) return reject();
  const parts = value.split('.');
  if (
    parts.length !== 5 ||
    parts[0] !== 'v1' ||
    parts[1] !== scope.workspace ||
    parts[2] !== scope.user ||
    !uuid.test(parts[3]) ||
    !/^(0|[1-9][0-9]{0,15})$/.test(parts[4]) ||
    !Number.isSafeInteger(Number(parts[4]))
  )
    return reject();
  return { epoch: parts[3], sequence: Number(parts[4]) };
}
export function invalidation(frame: SseFrame, scope: RealtimeScope): Invalidation {
  const item: unknown = JSON.parse(frame.data);
  if (!item || typeof item !== 'object') return reject();
  const v = item as Partial<Invalidation>;
  const c = readCursor(frame.id, scope),
    a = v.aggregate;
  if (
    v.schemaVersion !== 1 ||
    v.type !== 'sync.invalidated' ||
    typeof v.eventId !== 'string' ||
    !uuid.test(v.eventId) ||
    v.sequence !== c.sequence ||
    !a ||
    !REALTIME_RESOURCES.includes(a.type) ||
    typeof a.id !== 'string' ||
    !/^[A-Za-z0-9:_./-]{1,160}$/.test(a.id) ||
    !(typeof a.version === 'number'
      ? Number.isSafeInteger(a.version) && a.version >= 0
      : typeof a.version === 'string' && uuid.test(a.version)) ||
    !v.payload ||
    !['created', 'updated', 'deleted', 'restored'].includes(v.payload.reason) ||
    typeof v.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(v.createdAt)) ||
    Object.keys(v).some(
      (k) =>
        ![
          'eventId',
          'schemaVersion',
          'type',
          'sequence',
          'aggregate',
          'payload',
          'createdAt',
        ].includes(k),
    ) ||
    Object.keys(a).some((k) => !['type', 'id', 'version'].includes(k)) ||
    Object.keys(v.payload).length !== 1
  )
    return reject();
  return v as Invalidation;
}

/** At most one bounded frame plus a 4 KiB decoding slice; never buffers the body. */
export class SseParser {
  private readonly decoder = new TextDecoder('utf-8', { fatal: true });
  private line = '';
  private cr = false;
  private size = 0;
  private event = '';
  private id?: string;
  private data: string[] = [];
  *feed(bytes: Uint8Array): Generator<SseFrame> {
    if (bytes.byteLength > 81920) return reject();
    for (let at = 0; at < bytes.byteLength; at += 4096) {
      const text = this.decoder.decode(bytes.subarray(at, at + 4096), { stream: true });
      for (const char of text) {
        if (char === '\n' && this.cr) {
          this.cr = false;
          continue;
        }
        this.cr = char === '\r';
        if (char !== '\r' && char !== '\n') {
          this.line += char;
          if (this.line.length > 16384) reject();
          continue;
        }
        const line = this.line;
        this.line = '';
        this.size += encoder.encode(line).byteLength + 1;
        if (this.size > 16384) reject();
        if (!line) {
          if (this.data.length)
            yield { event: this.event || 'message', id: this.id, data: this.data.join('\n') };
          this.event = '';
          this.id = undefined;
          this.data = [];
          this.size = 0;
        } else if (!line.startsWith(':')) {
          const i = line.indexOf(':'),
            key = i < 0 ? line : line.slice(0, i);
          const raw = i < 0 ? '' : line.slice(i + 1),
            value = raw.startsWith(' ') ? raw.slice(1) : raw;
          if (key === 'event') this.event = value;
          if (key === 'id') {
            if (value.includes('\0')) reject();
            this.id = value;
          }
          if (key === 'data') this.data.push(value);
        }
      }
    }
  }
  finish() {
    if (this.decoder.decode() || this.line || this.data.length || this.event || this.id) reject();
  }
}
