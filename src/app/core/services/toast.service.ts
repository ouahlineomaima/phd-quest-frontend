import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';
export interface ToastMessage {
  reminder?: ReminderNotice;
  readiness?: boolean;
  id: number;
  message: string;
  tone: ToastTone;
  achievement?: AchievementNotice;
}
export interface ReminderNotice {
  id: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  route: string;
  action: string;
  sound: boolean;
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
  private nextGate = 0;
  private readonly feedbackGates = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly heldSuccess = new Map<number, string>();
  private actionCelebrated = false;
  /** Committed actions wait for their existing notification discovery, never for a guess/delay. */
  beginActionFeedback(): (settled: boolean) => void {
    const gate = ++this.nextGate;
    const finish = (settled: boolean) => {
      const timer = this.feedbackGates.get(gate);
      if (!timer) return;
      clearTimeout(timer);
      this.feedbackGates.delete(gate);
      // Uncertain discovery must not flash feedback before a possible late celebration.
      if (!settled) this.heldSuccess.clear();
      if (this.feedbackGates.size) return;
      const held = [...this.heldSuccess];
      this.heldSuccess.clear();
      if (settled && !this.actionCelebrated && !this.items().some((item) => item.achievement))
        for (const [id, message] of held) this.publish(id, message, 'success');
      this.actionCelebrated = false;
      if (settled) this.nextFeedback();
    };
    this.feedbackGates.set(
      gate,
      setTimeout(() => finish(false), 5000),
    );
    return finish;
  }
  private clearActionFeedback() {
    for (const timer of this.feedbackGates.values()) clearTimeout(timer);
    this.feedbackGates.clear();
    this.heldSuccess.clear();
    this.actionCelebrated = false;
  }
  private readonly pendingFeedback: {
    message: string;
    tone: ToastTone;
    reminder?: ReminderNotice;
  }[] = [];
  private readonly seenReminders = new Set<string>();
  showReminder(reminder: ReminderNotice) {
    if (this.seenReminders.has(reminder.id)) return null;
    this.seenReminders.add(reminder.id);
    if (this.seenReminders.size > 512)
      this.seenReminders.delete(this.seenReminders.values().next().value!);
    return this.renderReminder(reminder);
  }
  private renderReminder(reminder: ReminderNotice) {
    if (
      this.feedbackGates.size ||
      this.items().some((item) => item.achievement) ||
      this.achievementQueue.length
    ) {
      if (this.pendingFeedback.length < 20)
        this.pendingFeedback.push({ message: reminder.title, tone: 'info', reminder });
      return null;
    }
    const id = this.publish(++this.nextId, reminder.title, 'info');
    if (id !== null)
      this.messages.update((items) =>
        items.map((item) => (item.id === id ? { ...item, reminder } : item)),
      );
    return id;
  }
  showReadiness(message: string, tone: ToastTone = 'info') {
    if (
      this.feedbackGates.size ||
      this.items().some((item) => item.achievement) ||
      this.achievementQueue.length
    ) {
      if (
        !this.pendingFeedback.some((p) => p.message === message) &&
        this.pendingFeedback.length < 20
      )
        this.pendingFeedback.push({ message, tone });
      return null;
    }
    const id = this.show(message, tone, true);
    if (id !== null)
      this.messages.update((items) =>
        items.map((item) => (item.id === id ? { ...item, readiness: true } : item)),
      );
    return id;
  }
  private nextFeedback() {
    if (
      !this.items().some((item) => item.achievement) &&
      !this.feedbackGates.size &&
      !this.achievementQueue.length &&
      this.items().length < 4
    ) {
      const next = this.pendingFeedback.shift();
      if (next) {
        if (next.reminder) this.renderReminder(next.reminder);
        else this.showReadiness(next.message, next.tone);
      }
    }
  }
  private readonly achievementQueue: AchievementNotice[] = [];
  private readonly announced = new Set<string>();

  showAchievement(achievement: AchievementNotice): number | null {
    if (this.announced.has(achievement.code)) return null;
    if (this.feedbackGates.size) this.actionCelebrated = true;
    this.heldSuccess.clear();
    this.announced.add(achievement.code);
    if (this.achievementQueue.length >= 20) this.achievementQueue.shift();
    this.achievementQueue.push({ ...achievement });
    for (const item of this.items())
      if (!item.achievement && (item.tone === 'success' || item.tone === 'info')) {
        if (
          (item.readiness || item.reminder) &&
          !this.pendingFeedback.some((p) =>
            item.reminder ? p.reminder?.id === item.reminder.id : p.message === item.message,
          ) &&
          this.pendingFeedback.length < 20
        )
          this.pendingFeedback.push({
            message: item.message,
            tone: item.tone,
            reminder: item.reminder,
          });
        this.dismiss(item.id);
      }
    return this.nextAchievement();
  }
  private nextAchievement(): number | null {
    if (this.items().some((item) => item.achievement)) return null;
    const achievement = this.achievementQueue.shift();
    if (!achievement) return null;
    const id = this.show(
      (achievement.label ?? 'Achievement unlocked') + ': ' + achievement.title,
      'success',
      true,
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
    inject(DestroyRef).onDestroy(() => {
      this.clearActionFeedback();
      this.expiry.forEach((entry) => clearTimeout(entry.timer));
    });
  }

  show(message: string, tone: ToastTone = 'info', priority = false): number | null {
    if (
      !priority &&
      (tone === 'success' || tone === 'info') &&
      this.items().some((item) => item.achievement)
    )
      return null;
    message = message.trim();
    if (!message) return null;
    const existing = this.items().find((item) => item.message === message && item.tone === tone);
    if (existing) return existing.id;
    if (tone === 'success' && !priority && this.feedbackGates.size) {
      for (const [id, held] of this.heldSuccess) if (held === message) return id;
      if (this.heldSuccess.size >= 4)
        this.heldSuccess.delete(this.heldSuccess.keys().next().value!);
      const id = ++this.nextId;
      this.heldSuccess.set(id, message);
      return id;
    }
    return this.publish(++this.nextId, message, tone);
  }
  private publish(id: number, message: string, tone: ToastTone) {
    if (this.items().length >= 4) {
      const oldest = this.items().find((item) => !item.achievement);
      if (oldest) this.dismiss(oldest.id);
    }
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
    this.heldSuccess.delete(id);
    const achievement = this.items().find((item) => item.id === id)?.achievement;
    clearTimeout(this.expiry.get(id)?.timer);
    this.expiry.delete(id);
    this.messages.update((items) => items.filter((item) => item.id !== id));
    if (achievement) this.nextAchievement();
    this.nextFeedback();
  }
  clear(): void {
    this.seenReminders.clear();
    this.clearActionFeedback();
    this.pendingFeedback.length = 0;
    this.achievementQueue.length = 0;
    this.announced.clear();
    this.items().forEach((item) => this.dismiss(item.id));
  }
  clearTransient(): void {
    this.clearActionFeedback();
    this.pendingFeedback.length = 0;
    this.achievementQueue.length = 0;
    for (const item of this.items()) if (item.tone !== 'error') this.dismiss(item.id);
  }
  clearContext(): void {
    this.clearActionFeedback();
    this.pendingFeedback.length = 0;
    this.achievementQueue.length = 0;
    for (const item of this.items()) this.dismiss(item.id);
  }
  releasePauses(): void {
    for (const [id, entry] of this.expiry)
      if (entry.pauses.size) {
        entry.pauses.clear();
        this.schedule(id);
      }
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
