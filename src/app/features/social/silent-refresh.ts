import { untracked } from '@angular/core';
import type { WritableSignal } from '@angular/core';
/** Query changes may load; transport ticks retain the current surface and DOM. */
export class RefreshSnapshot {
  private key = '';
  private ready = false;
  begin(key: string) {
    if (key !== this.key) {
      this.key = key;
      this.ready = false;
    }
    return !this.ready;
  }
  accept() {
    this.ready = true;
  }
}
export function setChanged<T>(target: WritableSignal<T>, value: T) {
  const stable = (v: T) =>
    JSON.stringify(v, (key, item: unknown) => (key === 'asOf' ? undefined : item));
  if (untracked(() => stable(target())) !== stable(value)) target.set(value);
}
export const accessRevoked = (e: unknown) =>
  !!e && typeof e === 'object' && 'status' in e && [401, 403, 404].includes(Number(e.status));
