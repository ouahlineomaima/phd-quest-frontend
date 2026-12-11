import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';
export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
  achievement?: AchievementNotice;
}
interface AchievementNotice {
  code: string;
  title: string;
  description: string;
  icon: string;
  label?: string;
  route?: string;
  competitionId?: string;
}
interface Expiry {
  remaining: number;
  started: number;
  timer?: ReturnType<typeof setTimeout>;
  pauses: Set<string>;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly messages = signal<ToastMessage[]>([]);
  readonly items = this.messages.asReadonly();
  private readonly expiry = new Map<number, Expiry>();
  private nextId = 0;
  private readonly achievementQueue: AchievementNotice[] = [];
  private readonly announced = new Set<string>();

  showAchievement(achievement: AchievementNotice): number | null {
    if (this.announced.has(achievement.code)) return null;
    this.announced.add(achievement.code);
    this.achievementQueue.push({ ...achievement });
    return this.nextAchievement();
  }
  private nextAchievement(): number | null {
    if (this.items().some((item) => item.achievement)) return null;
    const achievement = this.achievementQueue.shift();
    if (!achievement) return null;
    const id = this.show(
      (achievement.label ?? 'Achievement unlocked') + ': ' + achievement.title,
      'success',
    );
    if (id !== null)
      this.messages.update((items) =>
        items.map((item) => (item.id === id ? { ...item, achievement } : item)),
      );
    return id;
  }
  clearAchievements(): void {
    this.achievementQueue.length = 0;
    this.announced.clear();
    this.items()
      .filter((item) => item.achievement)
      .forEach((item) => this.dismiss(item.id));
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.expiry.forEach((entry) => clearTimeout(entry.timer)));
  }

  show(message: string, tone: ToastTone = 'info'): number | null {
    message = message.trim();
    if (!message) return null;
    const existing = this.items().find((item) => item.message === message && item.tone === tone);
    if (existing) return existing.id;
    if (this.items().length >= 4) {
      const oldest = this.items().find((item) => !item.achievement);
      if (oldest) this.dismiss(oldest.id);
    }
    const id = ++this.nextId;
    this.messages.update((items) => [...items, { id, message, tone }]);
    // Errors require explicit dismissal; recovery controls remain in their original forms.
    if (tone !== 'error') {
      this.expiry.set(id, {
        remaining: tone === 'success' ? 6000 : 10000,
        started: Date.now(),
        pauses: new Set(),
      });
      this.schedule(id);
    }
    return id;
  }

  dismiss(id: number): void {
    const achievement = this.items().find((item) => item.id === id)?.achievement;
    clearTimeout(this.expiry.get(id)?.timer);
    this.expiry.delete(id);
    this.messages.update((items) => items.filter((item) => item.id !== id));
    if (achievement) this.nextAchievement();
  }
  clear(): void {
    this.achievementQueue.length = 0;
    this.announced.clear();
    this.items().forEach((item) => this.dismiss(item.id));
  }

  pause(id: number, reason: 'pointer' | 'focus'): void {
    const entry = this.expiry.get(id);
    if (!entry || entry.pauses.has(reason)) return;
    if (!entry.pauses.size) {
      clearTimeout(entry.timer);
      entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.started));
    }
    entry.pauses.add(reason);
  }

  resume(id: number, reason: 'pointer' | 'focus'): void {
    const entry = this.expiry.get(id);
    if (entry?.pauses.delete(reason) && !entry.pauses.size) this.schedule(id);
  }

  private schedule(id: number): void {
    const entry = this.expiry.get(id);
    if (!entry) return;
    entry.started = Date.now();
    entry.timer = setTimeout(() => this.dismiss(id), entry.remaining);
  }
}
