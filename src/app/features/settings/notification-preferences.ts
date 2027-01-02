import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SocialData } from '../social/social-data';
import { Switch } from '../../shared/components/switch';
import { Select } from '../../shared/components/select';
import type { SelectOption } from '../../shared/components/select';
import { SoundControls } from '../../shared/components/sound-controls';
import { reminderSoundDefaults } from '../../core/services/celebrations';
import type { ReminderSoundPreferences } from '../../core/services/celebrations';
import { TimeFields } from '../../shared/components/time-fields';
import { SocialConfirm } from '../social/social-confirm';
import { Celebrations, celebrationDefaults } from '../../core/services/celebrations';
import type { CelebrationPreferences } from '../../core/services/celebrations';
import { ToastService } from '../../core/services/toast.service';
import { researchError } from '../../core/services/research-api';
type Category = 'social' | 'readiness' | 'milestones' | 'reminders';
type Channel = 'inApp' | 'desktop' | 'email' | 'push';
type ReminderKind =
  'tasks' | 'streak' | 'goals' | 'weekly' | 'meetings' | 'competitions' | 'levels' | 'defense';
interface ReminderSettings {
  enabled: boolean;
  timezone: string;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  rules: Record<
    ReminderKind,
    { time: string; leadMinutes: number[]; channels: Record<Channel, boolean> }
  >;
}
export function defaultReminderSettings(timezone: string): ReminderSettings {
  return {
    enabled: true,
    timezone,
    quietEnabled: true,
    quietStart: '22:00',
    quietEnd: '08:00',
    rules: Object.fromEntries(
      ['tasks', 'streak', 'goals', 'weekly', 'meetings', 'competitions', 'levels', 'defense'].map(
        (kind) => [
          kind,
          {
            time: kind === 'streak' ? '21:00' : '18:00',
            leadMinutes:
              kind === 'defense'
                ? [43200, 10080]
                : kind === 'levels'
                  ? [10080, 1440]
                  : kind === 'meetings'
                    ? [1440, 60]
                    : ['goals', 'competitions'].includes(kind)
                      ? [1440]
                      : [],
            channels: { inApp: true, desktop: false, email: false, push: false },
          },
        ],
      ),
    ) as ReminderSettings['rules'],
  };
}

interface Preferences {
  reminderSound: ReminderSoundPreferences;
  celebrations: CelebrationPreferences;
  desktopDetails: boolean;
  notificationQuiet: { enabled: boolean; start: string; end: string };
  timezones?: string[];
  reminderSettings: ReminderSettings;
  reminderCapabilities?: { weeklyReviewCompletion: boolean; roadmapDeadlines: boolean };
  version: number;
  categories: Record<Category, Record<Channel, boolean>>;
  reminders: Record<string, boolean>;
  leadMinutes: number;
  dailyHour: number;
  quietStart: number;
  quietEnd: number;
  timezone: string;
  emailAvailable?: boolean;
  pushAvailable: boolean;
  vapidPublicKey: string | null;
  pushConnectedDeviceIds?: string[];
}
@Component({
  selector: 'pq-notification-preferences',
  imports: [Switch, Select, TimeFields, SocialConfirm, SoundControls],
  template: `<section id="notifications" aria-labelledby="notification-settings-title">
    <header class="pref-heading">
      <div>
        <h2 id="notification-settings-title">Notifications & reminders</h2>
        <p class="support">
          Choose your channels, celebrations and reminders. Save changes explicitly.
        </p>
      </div>
      <button class="button compact" [disabled]="busy()" (click)="requestReset('notifications')">
        Restore notification defaults
      </button>
    </header>
    @if (error()) {
      <p role="alert" class="field-error">{{ error() }}</p>
      <button class="button" (click)="load()">Reload preferences</button>
    }
    @if (prefs(); as p) {
      <details class="pq-disclosure" id="notification-channel-settings">
        <summary>
          Delivery channels <span class="disclosure-count">{{ channelSummary() }}</span>
        </summary>
        <div class="pq-disclosure-body">
          <dl class="channel-definitions">
            <dt>In-app</dt>
            <dd>Notification center and toasts inside PhD Quest.</dd>
            <dt>Desktop</dt>
            <dd>Operating-system notifications while PhD Quest is running in a browser tab.</dd>
            <dt>Email</dt>
            <dd>
              Messages delivered to your email address. Security and account emails are independent.
              @if (p.emailAvailable === false) {
                <span class="support"
                  >Delivery is currently paused by the service. Your choices are saved.</span
                >
              }
            </dd>
          </dl>
          @for (category of categories; track category.value) {
            <fieldset [id]="'notification-channels-' + category.value">
              <legend>{{ category.label }}</legend>
              <div class="channel-row">
                @for (channel of channels; track channel.value) {
                  <pq-switch
                    [compact]="true"
                    [label]="channel.label"
                    [checked]="p.categories[category.value][channel.value]"
                    [disabled]="busy()"
                    (changed)="setChannel(category.value, channel.value, $event)"
                  />
                }
              </div>
            </fieldset>
          }
        </div>
      </details>
      <details class="pq-disclosure">
        <summary>
          Browser permissions & privacy
          <span class="disclosure-count">Desktop: {{ permission() }}</span>
        </summary>
        <div class="pq-disclosure-body stack">
          <p class="support">
            Desktop requires your explicit browser permission and saved channel choices. It needs an
            open tab. A sleeping backend can delay reminders. Denied or unsupported permissions do
            not grant delivery.
          </p>
          <div class="permission-row" aria-label="Desktop permission">
            <div>
              <strong>Desktop</strong>
              @if (permission() === 'granted') {
                <span class="permission-positive" role="status">Allowed</span>
              } @else if (permission() === 'denied') {
                <span class="support"
                  >Blocked. Open this site's browser settings and allow notifications.</span
                >
              } @else if (!desktopSupported()) {
                <span class="support">Not supported by this browser.</span>
              } @else {
                <span class="support">Not requested</span>
              }
            </div>
            @if (desktopSupported() && permission() === 'default') {
              <button
                class="button compact"
                aria-label="Allow desktop notifications"
                [disabled]="busy() || permissionBusy()"
                (click)="allowDesktop()"
              >
                Allow
              </button>
            }
          </div>
          <pq-switch
            label="Show detailed desktop content"
            [checked]="p.desktopDetails"
            (changed)="setDesktopDetails($event)"
          />
          <p class="support">
            Off by default: useful category titles without entity names. Enable only on a trusted
            device to show concise names/context. Research notes and credentials are never included;
          </p>
        </div>
      </details>
      <details class="pq-disclosure">
        <summary>
          Other notification quiet hours
          <span class="disclosure-count">{{
            p.notificationQuiet.enabled
              ? p.notificationQuiet.start + ' - ' + p.notificationQuiet.end
              : 'Off'
          }}</span>
        </summary>
        <div class="pq-disclosure-body stack">
          <p class="support">
            Applies to Social, Readiness and Milestones: email is delayed and desktop delivery is
            suppressed during this window, using your research timezone ({{ p.timezone }}). In-app
            history and feedback remain available. Reminders have their own quiet hours.
          </p>
          <pq-switch
            label="Use other notification quiet hours"
            [checked]="p.notificationQuiet.enabled"
            (changed)="setNotificationQuiet('enabled', $event)"
          />
          <div class="two-columns">
            <pq-time-fields
              label="Other quiet start"
              [value]="p.notificationQuiet.start"
              [disabled]="!p.notificationQuiet.enabled"
              (changed)="setNotificationQuiet('start', $event)"
            /><pq-time-fields
              label="Other quiet end"
              [value]="p.notificationQuiet.end"
              [disabled]="!p.notificationQuiet.enabled"
              (changed)="setNotificationQuiet('end', $event)"
            />
          </div>
        </div>
      </details>
      <details class="pq-disclosure">
        <summary>
          Celebrations
          <span class="disclosure-count"
            >{{ p.celebrations.soundEnabled ? 'Sound on' : 'Sound off' }} /
            {{ p.celebrations.confettiEnabled ? 'Confetti on' : 'Confetti off' }}</span
          >
        </summary>
        <div class="pq-disclosure-body stack">
          <pq-switch
            label="Celebration sound"
            [checked]="p.celebrations.soundEnabled"
            (changed)="setCelebration('soundEnabled', $event)"
          />
          <pq-sound-controls
            label="Celebration"
            family="celebration"
            [options]="soundStyles"
            [selectedStyle]="p.celebrations.style"
            [volume]="p.celebrations.volume"
            [enabled]="p.celebrations.soundEnabled"
            [disabled]="busy()"
            (styleChanged)="setCelebration('style', $event)"
            (volumeChanged)="setCelebration('volume', $event)"
          />
          <pq-switch
            label="Celebration confetti"
            [checked]="p.celebrations.confettiEnabled"
            (changed)="setCelebration('confettiEnabled', $event)"
          />
        </div>
      </details>
      <details class="pq-disclosure" id="reminder-settings">
        <summary>
          Reminder preferences
          <span class="disclosure-count"
            >{{ p.reminderSettings.enabled ? 'Enabled' : 'Disabled' }} /
            {{ p.reminderSettings.timezone }}</span
          >
        </summary>
        <div class="pq-disclosure-body stack">
          <div class="pref-heading">
            <p class="support">
              Scheduling timezone changes reminders, not research calendar dates or streak
              eligibility.
            </p>
            <button class="button compact" [disabled]="busy()" (click)="requestReset('reminders')">
              Restore reminder defaults
            </button>
          </div>
          <pq-switch
            label="Enable all reminders"
            [checked]="p.reminderSettings.enabled"
            (changed)="setReminderSetting('enabled', $event)"
          />
          <details class="pq-disclosure reminder-sounds">
            <summary>
              Reminder sounds
              <span class="disclosure-count">{{
                p.reminderSound.enabled ? 'Sound on' : 'Sound off'
              }}</span>
            </summary>
            <div class="pq-disclosure-body stack">
              <pq-switch
                label="Reminder sound"
                [checked]="p.reminderSound.enabled"
                (changed)="setReminderSound('enabled', $event)"
              /><pq-sound-controls
                label="Reminder"
                family="reminder"
                [options]="reminderSoundStyles"
                [selectedStyle]="p.reminderSound.style"
                [volume]="p.reminderSound.volume"
                [enabled]="p.reminderSound.enabled"
                [disabled]="busy()"
                (styleChanged)="setReminderSound('style', $event)"
                (volumeChanged)="setReminderSound('volume', $event)"
              />
            </div>
          </details>
          <pq-select
            label="Reminder timezone"
            [searchable]="true"
            [value]="p.reminderSettings.timezone"
            [options]="zoneOptions()"
            (changed)="setReminderText('timezone', $event)"
          />
          <pq-switch
            label="Use reminder quiet hours"
            [checked]="p.reminderSettings.quietEnabled"
            (changed)="setReminderSetting('quietEnabled', $event)"
          />
          <div class="two-columns">
            <pq-time-fields
              label="Reminder quiet start"
              [value]="p.reminderSettings.quietStart"
              [disabled]="!p.reminderSettings.quietEnabled"
              (changed)="setReminderText('quietStart', $event)"
            /><pq-time-fields
              label="Reminder quiet end"
              [value]="p.reminderSettings.quietEnd"
              [disabled]="!p.reminderSettings.quietEnabled"
              (changed)="setReminderText('quietEnd', $event)"
            />
          </div>
          @for (kind of reminderKinds; track kind.value) {
            <details class="pq-disclosure reminder-rule">
              <summary>
                {{ kind.label }}
                <span class="disclosure-count">{{
                  p.reminders[kind.value] ? scheduleLabel(kind.value) : 'Off'
                }}</span>
              </summary>
              <div class="pq-disclosure-body stack">
                <pq-switch
                  [label]="'Enable ' + kind.label"
                  [checked]="p.reminders[kind.value]"
                  (changed)="setReminder(kind.value, $event)"
                />
                @if (isDaily(kind.value)) {
                  <pq-time-fields
                    [label]="kind.label + ' time'"
                    [value]="p.reminderSettings.rules[kind.value].time"
                    (changed)="setRuleTime(kind.value, $event)"
                  />
                } @else {
                  <div class="lead-times">
                    @for (lead of p.reminderSettings.rules[kind.value].leadMinutes; track $index) {
                      <div>
                        <pq-select
                          [label]="kind.label + ' lead ' + ($index + 1)"
                          [value]="'' + lead"
                          [options]="leadOptions(kind.value, $index)"
                          (changed)="setLead(kind.value, $index, +$event)"
                        /><button
                          class="button compact"
                          [disabled]="p.reminderSettings.rules[kind.value].leadMinutes.length === 1"
                          (click)="removeLead(kind.value, $index)"
                        >
                          Remove
                        </button>
                      </div>
                    }
                    <button
                      class="button compact"
                      [disabled]="p.reminderSettings.rules[kind.value].leadMinutes.length >= 3"
                      (click)="addLead(kind.value)"
                    >
                      Add lead time
                    </button>
                  </div>
                }
                <p class="support">
                  Each channel also needs its global Reminders permission. Disabled switches retain
                  your choice;
                  <a href="#notification-channels-reminders" (click)="openReminderChannels($event)"
                    >enable the parent channel here</a
                  >. Desktop additionally needs browser permission.
                </p>
                <div class="channel-row">
                  @for (channel of channels; track channel.value) {
                    <pq-switch
                      [compact]="true"
                      [label]="kind.label + ': ' + channel.label"
                      [checked]="p.reminderSettings.rules[kind.value].channels[channel.value]"
                      [disabled]="!p.categories.reminders[channel.value]"
                      (changed)="setReminderChannel(kind.value, channel.value, $event)"
                    />
                  }
                </div>
              </div>
            </details>
          }
          <p class="support">
            Quiet-hour delays stop when a reminder is no longer relevant. Sleeping servers can
            deliver late. See Help & Guide for source capabilities and delivery limits.
          </p>
        </div>
      </details>
      <div class="actions">
        <span class="support" aria-live="polite">{{
          dirty() ? 'Unsaved changes' : ''
        }}</span><button class="button" [disabled]="busy() || !dirty()" (click)="cancel()">
          Cancel</button
        ><button
          class="button primary"
          [disabled]="busy() || (!dirty() && p.version > 0)"
          (click)="save()"
        >
          Save preferences
        </button>
      </div>
    } @else if (!error()) {
      <p role="status">Loading notification preferences...</p>
    }
    @if (resetScope(); as scope) {
      <pq-social-confirm
        [danger]="false"
        [title]="
          scope === 'notifications' ? 'Restore notification defaults' : 'Restore reminder defaults'
        "
        [message]="resetMessage()"
        action="Restore defaults"
        [busy]="busy()"
        [error]="error()"
        (closed)="resetScope.set(null)"
        (confirmed)="confirmReset()"
      />
    }
  </section>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      h2 {
        font-size: var(--text-body);
        margin: 0;
      }
      .pref-heading,
      .permission-row,
      .actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-12);
        flex-wrap: wrap;
      }
      .support {
        font-size: var(--text-caption);
        color: var(--muted);
        line-height: 1.65;
      }
      .permission-row {
        padding: var(--space-8) 0;
      }
      .permission-row > div {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-8) var(--space-12);
        flex: 1;
        min-width: 0;
      }
      .permission-positive {
        color: var(--success);
        font-size: var(--text-caption);
        font-weight: 600;
      }
      .pq-disclosure {
        margin-top: var(--space-12);
      }
      .stack {
        display: grid;
        gap: var(--space-16);
      }
      .channel-row {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-8) var(--space-24);
      }
      fieldset {
        min-width: 0;
        border: 1px solid var(--border);
        border-radius: var(--radius-8);
        padding: var(--space-12);
        margin-top: var(--space-12);
      }
      legend {
        font-weight: 600;
        padding: 0 var(--space-8);
      }
      .two-columns {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--space-16);
      }
      .lead-times {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-12);
        align-items: flex-end;
      }
      .lead-times > div {
        display: grid;
        gap: var(--space-8);
        min-width: 10rem;
      }
      .volume {
        display: grid;
        gap: var(--space-8);
      }
      input[type='range'] {
        width: 100%;
        accent-color: var(--accent);
      }
      .actions {
        justify-content: flex-end;
        margin-top: var(--space-24);
      }
      .channel-definitions {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: var(--space-8) var(--space-16);
        font-size: var(--text-caption);
        line-height: 1.6;
      }
      .channel-definitions dt {
        font-weight: 600;
      }
      .channel-definitions dd {
        margin: 0;
        color: var(--muted);
      }
      @media (max-width: 560px) {
        .two-columns {
          grid-template-columns: 1fr;
        }
        .pref-heading {
          align-items: flex-start;
        }
        .channel-definitions {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class NotificationPreferences {
  private readonly data = inject(SocialData);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly effects = inject(Celebrations, { optional: true });
  readonly zoneOptions = signal<readonly SelectOption[]>([]);
  readonly resetScope = signal<'notifications' | 'reminders' | null>(null);
  readonly soundStyles = [
    { value: 'achievement', label: 'Achievement' },
    { value: 'chime', label: 'Gentle chime' },
    { value: 'level-up', label: 'Level up' },
    { value: 'triumph', label: 'Triumph' },
  ];
  readonly reminderSoundStyles = [
    { value: 'soft-bell', label: 'Soft bell' },
    { value: 'digital-pulse', label: 'Digital pulse' },
    { value: 'warm-chime', label: 'Warm chime' },
    { value: 'attention', label: 'Attention' },
  ];
  readonly prefs = signal<Preferences | null>(null);
  readonly dirty = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly permission = signal<string>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  readonly permissionBusy = signal(false);
  readonly pushConnected = signal(false);
  readonly pushChecking = signal(false);
  private saved: Preferences | null = null;
  readonly categories: { value: Category; label: string }[] = [
    { value: 'social', label: 'Friends & competitions' },
    { value: 'readiness', label: 'Ready for manual validation' },
    { value: 'milestones', label: 'Research milestones' },
    { value: 'reminders', label: 'Reminders' },
  ];
  readonly channels: { value: Channel; label: string }[] = [
    { value: 'inApp', label: 'In app' },
    { value: 'desktop', label: 'Desktop' },
    { value: 'email', label: 'Email' },
  ];
  readonly reminderKinds: { value: ReminderKind; label: string }[] = [
    { value: 'weekly', label: 'Weekly review' },
    { value: 'tasks', label: 'Pending daily tasks' },
    { value: 'streak', label: 'Streak at risk' },
    { value: 'goals', label: 'Goal deadlines' },
    { value: 'meetings', label: 'Supervisor meetings' },
    { value: 'competitions', label: 'Competition deadlines' },
    { value: 'levels', label: 'Level deadlines' },
    { value: 'defense', label: 'PhD Defense' },
  ];
  readonly leads = [
    { value: 15, label: '15 minutes' },
    { value: 30, label: '30 minutes' },
    { value: 60, label: '1 hour' },
    { value: 120, label: '2 hours' },
    { value: 1440, label: '1 day' },
  ];
  readonly hours = Array.from({ length: 24 }, (_, i) => i);
  constructor() {
    this.load();
    const before = (e: BeforeUnloadEvent) => {
      if (this.dirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', before);
    const refreshPermission = () => {
      this.permission.set(this.desktopSupported() ? Notification.permission : 'unsupported');
      // Web Push is deferred; no browser subscription probing.
    };
    window.addEventListener('focus', refreshPermission);
    this.destroy.onDestroy(() => {
      window.removeEventListener('beforeunload', before);
      window.removeEventListener('focus', refreshPermission);
    });
  }
  load() {
    this.data
      .get<Preferences>('notifications/preferences')
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (p) => {
          p.reminderSettings ??= defaultReminderSettings(p.timezone || 'UTC');
          if (p.version === 0)
            p.reminderSettings.timezone =
              Intl.DateTimeFormat().resolvedOptions().timeZone || p.timezone || 'UTC';
          p.celebrations ??= celebrationDefaults();
          p.reminderSound ??= reminderSoundDefaults();
          p.desktopDetails ??= false;
          p.notificationQuiet ??= {
            enabled: p.quietStart !== p.quietEnd,
            start: String(p.quietStart).padStart(2, '0') + ':00',
            end: String(p.quietEnd).padStart(2, '0') + ':00',
          };
          const zones = [
            ...new Set(['UTC', ...(p.timezones ?? this.timezones), p.reminderSettings.timezone]),
          ];
          this.zoneOptions.set(
            zones.map((value) => ({
              value,
              label: value.replaceAll('_', ' ').replaceAll('/', ' / '),
            })),
          );
          this.effects?.configure(p.celebrations);
          this.effects?.configureReminder(p.reminderSound);
          this.saved = structuredClone(p);
          this.prefs.set(p);
          // Web Push is deferred; no browser subscription probing.
          this.dirty.set(false);
          this.error.set('');
        },
        error: (e) => this.error.set(researchError(e)),
      });
  }
  setChannel(category: Category, channel: Channel, value: boolean) {
    this.prefs.update((p) =>
      p
        ? {
            ...p,
            categories: {
              ...p.categories,
              [category]: { ...p.categories[category], [channel]: value },
            },
          }
        : p,
    );
    this.dirty.set(true);
    if (value && channel === 'desktop' && this.permission() === 'default') void this.allowDesktop();
  }
  setReminder(kind: string, value: boolean) {
    this.prefs.update((p) => (p ? { ...p, reminders: { ...p.reminders, [kind]: value } } : p));
    this.dirty.set(true);
  }
  setNumber(field: 'leadMinutes' | 'dailyHour' | 'quietStart' | 'quietEnd', value: number) {
    this.prefs.update((p) => (p ? { ...p, [field]: Number(value) } : p));
    this.dirty.set(true);
  }
  selectNumber(field: 'leadMinutes' | 'dailyHour' | 'quietStart' | 'quietEnd', event: Event) {
    if (event.target instanceof HTMLSelectElement)
      this.setNumber(field, Number(event.target.value));
  }
  readonly timezones = [
    ...new Set([
      'UTC',
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      'Africa/Casablanca',
      'Europe/Paris',
      'Europe/London',
      'America/New_York',
      'Asia/Tokyo',
    ]),
  ];
  isDaily(kind: ReminderKind) {
    return ['tasks', 'streak', 'weekly'].includes(kind);
  }
  scheduleLabel(kind: ReminderKind) {
    const rule = this.prefs()?.reminderSettings.rules[kind];
    return kind === 'weekly'
      ? 'Saturday - ' + (rule?.time ?? '18:00')
      : this.isDaily(kind)
        ? rule?.time
        : rule?.leadMinutes
            .map((v) =>
              v >= 1440 && v % 1440 === 0
                ? v / 1440 + 'd'
                : v >= 60 && v % 60 === 0
                  ? v / 60 + 'h'
                  : v + 'm',
            )
            .join(', ') + ' before';
  }
  private editReminder(work: (settings: ReminderSettings) => void) {
    this.prefs.update((p) => {
      if (!p) return p;
      const next = structuredClone(p);
      work(next.reminderSettings);
      return next;
    });
    this.dirty.set(true);
  }
  setReminderSetting(field: 'enabled' | 'quietEnabled', value: boolean) {
    this.editReminder((s) => (s[field] = value));
  }
  textSetting(field: 'timezone' | 'quietStart' | 'quietEnd', event: Event) {
    if (event.target instanceof HTMLInputElement) {
      const value = event.target.value;
      this.editReminder((s) => (s[field] = value));
    }
  }
  ruleTime(kind: ReminderKind, event: Event) {
    if (event.target instanceof HTMLInputElement) {
      const value = event.target.value;
      this.editReminder((s) => (s.rules[kind].time = value));
    }
  }
  leadTime(kind: ReminderKind, index: number, event: Event) {
    if (event.target instanceof HTMLInputElement) {
      const value = Number(event.target.value);
      this.editReminder((s) => (s.rules[kind].leadMinutes[index] = value));
    }
  }
  setReminderChannel(kind: ReminderKind, channel: Channel, value: boolean) {
    this.editReminder((s) => (s.rules[kind].channels[channel] = value));
    if (value && channel === 'desktop' && this.permission() === 'default') void this.allowDesktop();
  }
  addLead(kind: ReminderKind) {
    this.editReminder((s) => {
      const values = s.rules[kind].leadMinutes;
      if (values.length < 3) values.push([60, 1440, 10080].find((v) => !values.includes(v)) ?? 120);
    });
  }
  removeLead(kind: ReminderKind, index: number) {
    this.editReminder((s) => {
      if (s.rules[kind].leadMinutes.length > 1) s.rules[kind].leadMinutes.splice(index, 1);
    });
  }
  restoreReminderDefaults() {
    this.requestReset('reminders');
  }
  requestReset(scope: 'notifications' | 'reminders') {
    this.error.set('');
    this.resetScope.set(scope);
  }
  resetMessage() {
    const scope = this.resetScope();
    return (
      (scope === 'notifications'
        ? 'Restore saved notification channels, other quiet hours, desktop privacy and celebration defaults? Reminder schedules remain unchanged.'
        : 'Restore saved reminder categories, times, lead times, channels, quiet hours and browser timezone? Other notification preferences remain unchanged.') +
      ' Confirmation saves immediately. Unsaved edits in this scope are replaced; unrelated drafts are retained. History and browser permissions/subscriptions are preserved.'
    );
  }
  confirmReset() {
    const scope = this.resetScope(),
      draft = this.prefs(),
      before = this.saved;
    if (!scope || !draft || !before || this.busy()) return;
    this.busy.set(true);
    this.data
      .change<Preferences>('notifications/preferences/reset', {
        scope,
        version: draft.version,
        ...(scope === 'reminders'
          ? { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || draft.timezone }
          : {}),
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (saved) => {
          const selected =
            scope === 'notifications'
              ? [
                  'categories',
                  'quietStart',
                  'quietEnd',
                  'celebrations',
                  'desktopDetails',
                  'notificationQuiet',
                ]
              : ['reminders', 'reminderSettings', 'reminderSound', 'leadMinutes', 'dailyHour'];
          const merged = structuredClone(saved);
          for (const key of [
            'categories',
            'quietStart',
            'quietEnd',
            'celebrations',
            'desktopDetails',
            'notificationQuiet',
            'reminders',
            'reminderSettings',
            'reminderSound',
            'leadMinutes',
            'dailyHour',
          ] as const)
            if (
              !selected.includes(key) &&
              JSON.stringify(draft[key]) !== JSON.stringify(before[key])
            )
              Object.assign(merged, { [key]: structuredClone(draft[key]) });
          this.saved = structuredClone(saved);
          this.prefs.set(merged);
          this.effects?.configure(saved.celebrations);
          this.effects?.configureReminder(saved.reminderSound);
          this.dirty.set(JSON.stringify(merged) !== JSON.stringify(saved));
          this.busy.set(false);
          this.resetScope.set(null);
          this.error.set('');
          this.toast.show('Defaults restored.', 'success');
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(researchError(e));
        },
      });
  }
  channelSummary() {
    return this.channels.length + ' delivery channels';
  }
  setDesktopDetails(value: boolean) {
    this.prefs.update((p) => (p ? { ...p, desktopDetails: value } : p));
    this.dirty.set(true);
  }
  setReminderSound(field: keyof ReminderSoundPreferences, value: unknown) {
    this.prefs.update((p) =>
      p ? { ...p, reminderSound: { ...p.reminderSound, [field]: value } } : p,
    );
    this.dirty.set(true);
  }
  setCelebration(field: keyof CelebrationPreferences, value: unknown) {
    this.prefs.update((p) =>
      p ? { ...p, celebrations: { ...p.celebrations, [field]: value } } : p,
    );
    this.dirty.set(true);
  }
  previewSound() {
    const p = this.prefs()?.celebrations;
    if (p?.soundEnabled && p.volume > 0) this.effects?.preview(p.style, p.volume);
  }
  setNotificationQuiet(field: 'enabled' | 'start' | 'end', value: string | boolean) {
    this.prefs.update((p) =>
      p ? { ...p, notificationQuiet: { ...p.notificationQuiet, [field]: value } } : p,
    );
    this.dirty.set(true);
  }
  setReminderText(field: 'timezone' | 'quietStart' | 'quietEnd', value: string) {
    this.editReminder((s) => (s[field] = value));
  }
  setRuleTime(kind: ReminderKind, value: string) {
    this.editReminder((s) => (s.rules[kind].time = value));
  }
  setLead(kind: ReminderKind, index: number, value: number) {
    this.editReminder((s) => (s.rules[kind].leadMinutes[index] = value));
  }
  openReminderChannels(event: Event) {
    event.preventDefault();
    const details = document.getElementById(
      'notification-channel-settings',
    ) as HTMLDetailsElement | null;
    if (details) details.open = true;
    const field = document.getElementById('notification-channels-reminders');
    field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    field?.querySelector<HTMLButtonElement>('button')?.focus();
  }
  leadOptions(kind: ReminderKind, index: number): SelectOption[] {
    const values = [
        15,
        30,
        60,
        120,
        360,
        720,
        1440,
        2880,
        4320,
        10080,
        ...(['levels', 'defense'].includes(kind) ? [20160, 43200] : []),
      ],
      rule = this.prefs()?.reminderSettings.rules[kind];
    if (!rule) return [];
    const selected = rule.leadMinutes[index];
    if (!values.includes(selected)) values.push(selected);
    return values
      .sort((a, b) => a - b)
      .map((v) => ({
        value: String(v),
        label:
          v === 10080
            ? '1 week'
            : v % 1440 === 0
              ? v / 1440 + ' ' + (v === 1440 ? 'day' : 'days')
              : v % 60 === 0
                ? v / 60 + ' ' + (v === 60 ? 'hour' : 'hours')
                : v < 60
                  ? v + ' minutes'
                  : Math.floor(v / 60) + 'h ' + (v % 60) + 'm (saved custom)',
        disabled: rule.leadMinutes.some((lead, i) => i !== index && lead === v),
      }));
  }
  cancel() {
    this.prefs.set(structuredClone(this.saved));
    this.dirty.set(false);
  }
  save() {
    const p = this.prefs();
    if (!p || this.busy()) return;
    const {
      version,
      categories,
      reminders,
      leadMinutes,
      dailyHour,
      quietStart,
      quietEnd,
      reminderSettings,
      reminderSound,
      celebrations,
      desktopDetails,
      notificationQuiet,
    } = p;
    this.busy.set(true);
    this.data
      .change<{ version: number }>('notifications/preferences', {
        version,
        categories,
        reminders,
        leadMinutes,
        dailyHour,
        quietStart,
        quietEnd,
        reminderSettings,
        reminderSound,
        celebrations,
        desktopDetails,
        notificationQuiet,
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          const saved = { ...p, version: r.version };
          this.effects?.configure(saved.celebrations);
          this.effects?.configureReminder(saved.reminderSound);
          this.saved = structuredClone(saved);
          this.prefs.set(saved);
          this.dirty.set(false);
          this.busy.set(false);
          this.error.set('');
          this.toast.show('Notification preferences saved.', 'success');
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(researchError(e));
        },
      });
  }
  desktopSupported() {
    return typeof Notification !== 'undefined';
  }
  pushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && this.desktopSupported();
  }
  private current(generation: number) {
    return !this.destroy.destroyed && this.data.auth.generation() === generation;
  }
  async allowDesktop() {
    if (!this.desktopSupported() || this.permissionBusy() || Notification.permission !== 'default')
      return;
    const generation = this.data.auth.generation();
    this.permissionBusy.set(true);
    try {
      if (this.desktopSupported()) {
        const permission = await Notification.requestPermission();
        if (this.current(generation)) this.permission.set(permission);
      }
    } catch {
      if (this.current(generation))
        this.error.set('This browser does not support desktop notifications.');
    } finally {
      this.permissionBusy.set(false);
    }
  }
  private async inspectPush() {
    this.pushConnected.set(false);
    if (!this.prefs()?.pushAvailable) return;
    if (!this.pushSupported() || !navigator.serviceWorker.getRegistration) return;
    const generation = this.data.auth.generation();
    this.pushChecking.set(true);
    try {
      const device = localStorage.getItem('phdq.push.device');
      if (!device || !this.prefs()?.pushConnectedDeviceIds?.includes(device)) return;
      const registration = await navigator.serviceWorker.getRegistration('/');
      const subscription = await registration?.pushManager.getSubscription();
      if (this.current(generation))
        this.pushConnected.set(!!subscription && Notification.permission === 'granted');
    } catch {
      /* No enrollment or permission requests during a status check. */
    } finally {
      if (this.current(generation)) this.pushChecking.set(false);
    }
  }
  private deviceId() {
    const key = 'phdq.push.device',
      existing = localStorage.getItem(key);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(key, id);
    return id;
  }
  async connectPush() {
    if (!this.pushSupported() || !this.prefs()?.vapidPublicKey || this.busy()) return;
    this.busy.set(true);
    const generation = this.data.auth.generation();
    try {
      const permission =
        Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (!this.current(generation)) return;
      this.permission.set(permission);
      if (this.permission() !== 'granted')
        throw Error('Browser notification permission was not granted.');
      const registration = await navigator.serviceWorker.register('/notification-worker.js', {
        scope: '/',
      });
      if (!this.current(generation)) return;
      await navigator.serviceWorker.ready;
      if (!this.current(generation)) return;
      const key = this.prefs()!.vapidPublicKey!,
        decoded = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) =>
          c.charCodeAt(0),
        );
      const existing = await registration.pushManager.getSubscription();
      if (!this.current(generation)) return;
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decoded,
        }));
      if (!this.current(generation)) return;
      const json = subscription.toJSON();
      const { firstValueFrom } = await import('rxjs');
      if (!this.current(generation)) return;
      await firstValueFrom(
        this.data.change('notifications/push/subscribe', {
          deviceId: this.deviceId(),
          endpoint: json.endpoint,
          p256dh: json.keys?.['p256dh'],
          auth: json.keys?.['auth'],
        }),
      );
      if (!this.current(generation)) return;
      this.pushConnected.set(true);
      this.prefs.update((p) =>
        p
          ? {
              ...p,
              pushConnectedDeviceIds: [
                ...new Set([...(p.pushConnectedDeviceIds ?? []), this.deviceId()]),
              ],
            }
          : p,
      );
      if (this.saved)
        this.saved.pushConnectedDeviceIds = [...(this.prefs()?.pushConnectedDeviceIds ?? [])];
      this.toast.show(
        'Browser connected. Select Web Push categories and save preferences.',
        'success',
      );
    } catch (e) {
      if (this.current(generation))
        this.error.set(e instanceof Error ? e.message : 'Web Push could not be enabled.');
    } finally {
      this.busy.set(false);
    }
  }
  async disconnectPush() {
    if (!this.pushSupported() || this.busy()) return;
    this.busy.set(true);
    const generation = this.data.auth.generation();
    try {
      const { firstValueFrom } = await import('rxjs');
      if (!this.current(generation)) return;
      await firstValueFrom(
        this.data.change('notifications/push/unsubscribe', { deviceId: this.deviceId() }),
      );
      if (!this.current(generation)) return;
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (!this.current(generation)) return;
      const subscription = await registration?.pushManager.getSubscription();
      if (!this.current(generation)) return;
      await subscription?.unsubscribe();
      if (!this.current(generation)) return;
      this.pushConnected.set(false);
      this.prefs.update((p) =>
        p
          ? {
              ...p,
              pushConnectedDeviceIds: p.pushConnectedDeviceIds?.filter(
                (id) => id !== this.deviceId(),
              ),
            }
          : p,
      );
      if (this.saved)
        this.saved.pushConnectedDeviceIds = [...(this.prefs()?.pushConnectedDeviceIds ?? [])];
      this.toast.show('Web Push disconnected on this browser.', 'success');
    } catch (e) {
      if (this.current(generation)) this.error.set(researchError(e));
    } finally {
      this.busy.set(false);
    }
  }
}
