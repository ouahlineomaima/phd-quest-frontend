import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
export type CelebrationStyle = 'achievement' | 'chime' | 'level-up' | 'triumph';
export type ReminderSoundStyle = 'soft-bell' | 'digital-pulse' | 'warm-chime' | 'attention';
export interface ReminderSoundPreferences {
  enabled: boolean;
  style: ReminderSoundStyle;
  volume: number;
}
export const reminderSoundDefaults = (): ReminderSoundPreferences => ({
  enabled: true,
  style: 'soft-bell',
  volume: 50,
});
export interface CelebrationPreferences {
  soundEnabled: boolean;
  style: CelebrationStyle;
  volume: number;
  confettiEnabled: boolean;
}
export const celebrationDefaults = (): CelebrationPreferences => ({
  soundEnabled: true,
  style: 'achievement',
  volume: 60,
  confettiEnabled: true,
});
// Original procedural UI sound effects, authored for PhD Quest. No sampled music,
// licensed recordings, assets, downloads or third-party audio service are used.
export const CELEBRATION_VOICES: Record<
  CelebrationStyle,
  {
    frequencies: number[];
    wave: OscillatorType;
    spacing: number;
    duration: number;
    rhythm?: number[];
    lengths?: number[];
    strength?: number;
    brass?: boolean;
  }
> = {
  achievement: {
    frequencies: [523.25, 659.25, 783.99],
    wave: 'sine',
    spacing: 0.09,
    duration: 1.35,
  },
  chime: { frequencies: [880, 1320, 1760], wave: 'sine', spacing: 0.035, duration: 1.55 },
  'level-up': {
    // Original staccato electronic ascent with a longer final sparkle.
    frequencies: [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98],
    wave: 'square',
    spacing: 0,
    duration: 0.12,
    rhythm: [0, 0.14, 0.32, 0.46, 0.66, 0.91],
    lengths: [0.1, 0.12, 0.1, 0.15, 0.15, 0.52],
    strength: 0.55,
  },
  triumph: {
    // Original brass-like chord calls, a rest, then a sustained victory resolution.
    frequencies: [
      233.08, 293.66, 349.23, 233.08, 293.66, 349.23, 261.63, 329.63, 392, 311.13, 392, 466.16,
      622.25,
    ],
    wave: 'sawtooth',
    spacing: 0,
    duration: 0.16,
    rhythm: [0, 0, 0, 0.24, 0.24, 0.24, 0.52, 0.52, 0.52, 0.86, 0.86, 0.86, 0.86],
    lengths: [0.16, 0.16, 0.16, 0.16, 0.16, 0.16, 0.22, 0.22, 0.22, 0.8, 0.8, 0.8, 0.8],
    strength: 0.3,
    brass: true,
  },
};
@Injectable({ providedIn: 'root' })
export class Celebrations {
  readonly reminderPreferences = signal<ReminderSoundPreferences>(reminderSoundDefaults());
  readonly previewing = signal<'celebration' | 'reminder' | null>(null);
  private reminderReady = false;
  private activeKind: 'celebration' | 'reminder' | null = null;
  private lastReminder = 0;
  readonly preferences = signal<CelebrationPreferences>(celebrationDefaults());
  readonly ready = signal(false);
  readonly confetti = computed(
    () =>
      this.ready() &&
      this.preferences().confettiEnabled &&
      !(
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ),
  );
  private context: AudioContext | null = null;
  private nodes: OscillatorNode[] = [];
  private readonly played = new Set<string>();
  private last = 0;
  private playback = 0;
  constructor() {
    inject(DestroyRef).onDestroy(() => this.reset());
  }
  configure(value?: CelebrationPreferences) {
    if (value) {
      if ((!value.soundEnabled || value.volume === 0) && this.activeKind === 'celebration')
        this.stop();
      this.preferences.set({ ...value });
      this.ready.set(true);
    }
  }
  configureReminder(value?: ReminderSoundPreferences) {
    if (!value) return;
    this.reminderPreferences.set({ ...value });
    this.reminderReady = true;
    if ((!value.enabled || value.volume === 0) && this.activeKind === 'reminder') this.stop();
  }
  remind(code: string, allowed: boolean) {
    if (!this.reminderReady || this.played.has('reminder:' + code)) return;
    this.played.add('reminder:' + code);
    if (this.played.size > 512) this.played.delete(this.played.values().next().value!);
    const p = this.reminderPreferences();
    if (
      !allowed ||
      !p.enabled ||
      this.activeKind === 'celebration' ||
      Date.now() - this.lastReminder < 2000
    )
      return;
    this.lastReminder = Date.now();
    this.play(p.style, p.volume, null, true);
  }
  reset() {
    this.stop();
    void this.context?.close().catch(() => {});
    this.context = null;
    this.ready.set(false);
    this.preferences.set(celebrationDefaults());
    this.played.clear();
    this.last = 0;
    this.lastReminder = 0;
    this.reminderReady = false;
    this.reminderPreferences.set(reminderSoundDefaults());
  }
  celebrate(code: string) {
    if (!this.ready() || this.played.has(code)) return;
    this.played.add(code);
    if (this.played.size > 512) this.played.delete(this.played.values().next().value!);
    const p = this.preferences();
    if (Date.now() - this.last < 2000) return;
    this.last = Date.now();
    if (p.soundEnabled) this.play(p.style, p.volume);
  }
  stop() {
    this.playback++;
    this.previewing.set(null);
    this.activeKind = null;
    for (const node of this.nodes)
      try {
        node.stop();
        node.disconnect();
      } catch {
        /* Already ended. */
      }
    this.nodes = [];
  }
  preview(style: CelebrationStyle, volume: number) {
    this.play(style, volume, 'celebration');
  }
  previewReminder(style: ReminderSoundStyle, volume: number) {
    if (this.activeKind === 'celebration' && this.previewing() === null) return;
    this.play(style, volume, 'reminder', true);
  }
  private finished(node: OscillatorNode, playback: number) {
    this.nodes = this.nodes.filter((n) => n !== node);
    if (!this.nodes.length && this.playback === playback) {
      this.previewing.set(null);
      this.activeKind = null;
    }
  }
  private play(
    style: CelebrationStyle | ReminderSoundStyle,
    volume: number,
    preview: 'celebration' | 'reminder' | null = null,
    reminder = false,
  ) {
    this.stop();
    const playback = this.playback;
    if (volume <= 0 || typeof window === 'undefined') return;
    try {
      const Constructor = window.AudioContext;
      if (!Constructor) return;
      this.context ??= new Constructor();
      const context = this.context;
      this.previewing.set(preview);
      this.activeKind = reminder ? 'reminder' : 'celebration';
      void context
        .resume()
        .then(() => {
          if (playback !== this.playback || this.context !== context || context.state !== 'running')
            return;
          const voice = reminder
            ? REMINDER_VOICES[style as ReminderSoundStyle]
            : CELEBRATION_VOICES[style as CelebrationStyle];
          const at = context.currentTime + 0.015;
          for (const [i, frequency] of voice.frequencies.entries()) {
            const oscillator = context.createOscillator(),
              gain = context.createGain(),
              start = at + (voice.rhythm?.[i] ?? i * voice.spacing),
              duration = voice.lengths?.[i] ?? voice.duration,
              end = start + duration;
            oscillator.type = voice.wave;
            oscillator.frequency.setValueAtTime(frequency, start);
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(
              Math.max(0.0002, (Math.min(100, volume) / 100) * 0.065 * (voice.strength ?? 1)),
              start + (voice.brass ? 0.045 : voice.rhythm ? 0.008 : 0.025),
            );
            gain.gain.exponentialRampToValueAtTime(0.0001, end);
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.onended = () => {
              oscillator.disconnect();
              gain.disconnect();
              this.finished(oscillator, playback);
            };
            this.nodes.push(oscillator);
            oscillator.start(start);
            oscillator.stop(end + 0.01);
            if (voice.brass) {
              const overtone = context.createOscillator(),
                body = context.createGain();
              overtone.type = 'triangle';
              overtone.frequency.setValueAtTime(frequency * 2, start);
              body.gain.setValueAtTime(0.0001, start);
              body.gain.exponentialRampToValueAtTime(
                Math.max(0.0002, (Math.min(100, volume) / 100) * 0.008),
                start + 0.04,
              );
              body.gain.exponentialRampToValueAtTime(0.0001, end);
              overtone.connect(body);
              body.connect(context.destination);
              overtone.onended = () => {
                overtone.disconnect();
                body.disconnect();
                this.finished(overtone, playback);
              };
              this.nodes.push(overtone);
              overtone.start(start);
              overtone.stop(end + 0.01);
            }
          }
        })
        .catch(() => {
          if (this.playback === playback) this.stop();
        });
    } catch {
      this.stop();
      /* Autoplay/unsupported audio never blocks visual feedback or the command. */
    }
  }
}

// Original short procedural reminder cues; no recordings or external assets.
export const REMINDER_VOICES: Record<
  ReminderSoundStyle,
  (typeof CELEBRATION_VOICES)['achievement']
> = {
  'soft-bell': {
    frequencies: [1046.5, 1567.98],
    wave: 'sine',
    spacing: 0.08,
    duration: 0.75,
    strength: 0.7,
  },
  'digital-pulse': {
    frequencies: [880, 1108.73, 880],
    wave: 'square',
    spacing: 0,
    duration: 0.1,
    rhythm: [0, 0.24, 0.48],
    lengths: [0.1, 0.1, 0.18],
    strength: 0.4,
  },
  'warm-chime': {
    frequencies: [659.25, 830.61, 987.77],
    wave: 'triangle',
    spacing: 0.11,
    duration: 0.65,
    strength: 0.6,
  },
  attention: {
    frequencies: [698.46, 1046.5, 698.46],
    wave: 'sine',
    spacing: 0,
    duration: 0.12,
    rhythm: [0, 0.18, 0.4],
    lengths: [0.12, 0.12, 0.35],
    strength: 0.8,
  },
};
