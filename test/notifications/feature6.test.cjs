const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  vm = require('node:vm'),
  ts = require('typescript');
require('@angular/compiler');
const { createEnvironmentInjector, Injector, runInInjectionContext } = require('@angular/core');
const { of, throwError } = require('rxjs');
Module._extensions['.ts'] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    file,
  );
const { ToastService } = require('../../src/app/core/services/toast.service.ts');
const createToast = (t) => {
  const injector = createEnvironmentInjector([ToastService], Injector.NULL);
  t.after(() => injector.destroy());
  return runInInjectionContext(injector, () => injector.get(ToastService));
};
test('deferred Push has no visible channel or browser probing while saved legacy flags survive editing', (t) => {
  const { SocialData } = require('../../src/app/features/social/social-data.ts');
  const {
    NotificationPreferences,
  } = require('../../src/app/features/settings/notification-preferences.ts');
  const oldNavigator = Object.getOwnPropertyDescriptor(global, 'navigator'),
    oldNotification = global.Notification;
  let probes = 0,
    saved;
  const listeners = {};
  global.window = {
    PushManager: function () {},
    addEventListener: (name, fn) => (listeners[name] = fn),
    removeEventListener() {},
  };
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: {
      serviceWorker: {
        getRegistration: async () => {
          probes++;
        },
        register: async () => {
          probes++;
        },
      },
    },
  });
  global.Notification = { permission: 'granted' };
  const p = {
    version: 1,
    timezone: 'UTC',
    pushAvailable: false,
    vapidPublicKey: null,
    categories: Object.fromEntries(
      ['social', 'readiness', 'milestones', 'reminders'].map((k) => [
        k,
        { inApp: true, desktop: false, email: false, push: true },
      ]),
    ),
    reminders: Object.fromEntries(
      ['tasks', 'streak', 'goals', 'weekly', 'meetings', 'competitions'].map((k) => [k, true]),
    ),
    leadMinutes: 60,
    dailyHour: 18,
    quietStart: 22,
    quietEnd: 8,
  };
  const injector = createEnvironmentInjector(
    [
      {
        provide: SocialData,
        useValue: {
          auth: { generation: () => 0 },
          get: () => of(structuredClone(p)),
          change: (_, body) => {
            saved = body;
            return of({ version: 2 });
          },
        },
      },
      { provide: ToastService, useValue: { show() {} } },
    ],
    Injector.NULL,
  );
  t.after(() => {
    injector.destroy();
    delete global.window;
    if (oldNavigator) Object.defineProperty(global, 'navigator', oldNavigator);
    else delete global.navigator;
    if (oldNotification === undefined) delete global.Notification;
    else global.Notification = oldNotification;
  });
  const component = runInInjectionContext(injector, () => new NotificationPreferences());
  assert.deepEqual(
    component.channels.map((c) => c.value),
    ['inApp', 'desktop', 'email'],
  );
  listeners.focus();
  assert.equal(probes, 0);
  component.setChannel('social', 'email', true);
  component.save();
  assert.equal(saved.categories.social.push, true);
  assert.equal(component.prefs().categories.social.push, true);
  assert.equal(probes, 0);
});
test('reminder cards queue behind celebrations, keep context, deduplicate and never gain confetti metadata', (t) => {
  const toast = createToast(t);
  const notice = {
    id: 'reminder-one',
    title: '2 unfinished tasks today',
    description: 'A small step still counts.',
    category: 'Daily tasks',
    icon: 'check',
    route: '/app/weekly-plan',
    action: "View today's tasks",
    sound: true,
  };
  const celebration = toast.showAchievement({
    code: 'first',
    title: 'Milestone',
    description: '',
    icon: 'trophy',
  });
  assert.equal(toast.showReminder(notice), null);
  assert.equal(toast.items().length, 1);
  assert.equal(toast.showReminder(notice), null);
  toast.dismiss(celebration);
  assert.deepEqual(toast.items()[0].reminder, notice);
  assert.equal(toast.items()[0].achievement, undefined);
  toast.showReminder({ ...notice, id: 'other-context', route: '/app/goals' });
  assert.equal(toast.items().length, 2);
  assert.equal(toast.items()[1].reminder.route, '/app/goals');
  toast.dismiss(toast.items()[1].id);
  toast.dismiss(toast.items()[0].id);
  assert.equal(toast.showReminder(notice), null);
});
test('four short reminder cues, mute, quiet suppression, preview stop and celebration priority share one audio engine', async (t) => {
  const {
    Celebrations,
    REMINDER_VOICES,
    reminderSoundDefaults,
    celebrationDefaults,
  } = require('../../src/app/core/services/celebrations.ts');
  let starts = 0,
    stops = 0,
    ends = [],
    reduced = false;
  class Audio {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume() {
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
    createOscillator() {
      return {
        frequency: { setValueAtTime() {} },
        connect() {},
        disconnect() {},
        start() {
          starts++;
        },
        stop(at) {
          if (at) ends.push(at);
          else stops++;
        },
      };
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() {},
      };
    }
  }
  global.window = { AudioContext: Audio, matchMedia: () => ({ matches: reduced }) };
  const injector = createEnvironmentInjector([Celebrations], Injector.NULL);
  t.after(() => {
    injector.destroy();
    delete global.window;
  });
  const fx = runInInjectionContext(injector, () => injector.get(Celebrations));
  fx.configure(celebrationDefaults());
  fx.configureReminder(reminderSoundDefaults());
  for (const style of Object.keys(REMINDER_VOICES)) {
    ends = [];
    fx.previewReminder(style, 50);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(fx.previewing(), 'reminder');
    assert.ok(Math.max(...ends) >= 0.5 && Math.max(...ends) <= 1.5);
    fx.stop();
    assert.equal(fx.previewing(), null);
  }
  assert.ok(stops > 0);
  let before = starts;
  fx.remind('quiet', false);
  await Promise.resolve();
  assert.equal(starts, before);
  fx.configureReminder({ ...reminderSoundDefaults(), enabled: false });
  fx.remind('muted', true);
  await Promise.resolve();
  assert.equal(starts, before);
  fx.configureReminder(reminderSoundDefaults());
  fx.remind('one', true);
  await Promise.resolve();
  assert.ok(starts > before);
  before = starts;
  fx.remind('one', true);
  await Promise.resolve();
  assert.equal(starts, before);
  fx.celebrate('important');
  await Promise.resolve();
  before = starts;
  fx.remind('during-celebration', true);
  await Promise.resolve();
  assert.equal(starts, before);
  fx.preview('achievement', 60);
  await Promise.resolve();
  assert.equal(fx.previewing(), 'celebration');
  fx.previewReminder('soft-bell', 50);
  await Promise.resolve();
  assert.equal(fx.previewing(), 'reminder');
  before = starts;
  fx.previewReminder('attention', 0);
  await Promise.resolve();
  assert.equal(starts, before);
  assert.equal(fx.previewing(), null);
});
test(
  'toast expiry survives independent focus/pointer pause and manual dismissal',
  { concurrency: false },
  (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
    const toast = createToast(t),
      id = toast.show('Synthetic toast', 'success');
    t.mock.timers.tick(2000);
    toast.pause(id, 'pointer');
    toast.pause(id, 'focus');
    t.mock.timers.tick(20000);
    toast.resume(id, 'pointer');
    assert.equal(toast.items().length, 1);
    toast.resume(id, 'focus');
    t.mock.timers.tick(3999);
    assert.equal(toast.items().length, 1);
    t.mock.timers.tick(1);
    assert.equal(toast.items().length, 0);
    const second = toast.show('Dismiss me');
    toast.dismiss(second);
    t.mock.timers.tick(10000);
    assert.equal(toast.items().length, 0);
  },
);
test('navigation clears transient queue without reviving milestones; errors remain dismissible', (t) => {
  const toast = createToast(t);
  const notice = {
    code: 'one',
    title: 'Synthetic milestone',
    description: 'No reward',
    icon: 'trophy',
  };
  toast.showAchievement(notice);
  toast.showAchievement({ ...notice, code: 'two' });
  toast.show('Action failed', 'error');
  toast.clearTransient();
  assert.deepEqual(
    toast.items().map((r) => r.tone),
    ['error'],
  );
  assert.equal(toast.showAchievement(notice), null);
  toast.clear();
  assert.equal(toast.items().length, 0);
});
test(
  'top-layer reparenting can release stale interaction pauses without cancelling expiry',
  { concurrency: false },
  (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
    const toast = createToast(t),
      id = toast.show('Info');
    toast.pause(id, 'pointer');
    t.mock.timers.tick(50000);
    toast.releasePauses();
    t.mock.timers.tick(10000);
    assert.equal(toast.items().length, 0);
  },
);
test('preferences keep edits local until explicit save and retain drafts on failure', (t) => {
  const { SocialData } = require('../../src/app/features/social/social-data.ts');
  const {
    NotificationPreferences,
  } = require('../../src/app/features/settings/notification-preferences.ts');
  let calls = 0,
    fail = false,
    payload;
  const preferences = {
    version: 0,
    categories: Object.fromEntries(
      ['social', 'readiness', 'milestones', 'reminders'].map((c) => [
        c,
        { inApp: true, desktop: false, email: false, push: false },
      ]),
    ),
    reminders: {
      tasks: true,
      streak: true,
      goals: true,
      weekly: true,
      meetings: true,
      competitions: true,
    },
    leadMinutes: 60,
    dailyHour: 18,
    quietStart: 22,
    quietEnd: 8,
    timezone: 'UTC',
    pushAvailable: false,
    vapidPublicKey: null,
  };
  global.window = { addEventListener() {}, removeEventListener() {} };
  const injector = createEnvironmentInjector(
    [
      {
        provide: SocialData,
        useValue: {
          get: () => of(structuredClone(preferences)),
          change: (_url, body) => {
            calls++;
            payload = body;
            return fail ? throwError(() => Error('synthetic failure')) : of({ version: 1 });
          },
        },
      },
      { provide: ToastService, useValue: { show() {} } },
    ],
    Injector.NULL,
  );
  t.after(() => {
    injector.destroy();
    delete global.window;
  });
  const component = runInInjectionContext(injector, () => new NotificationPreferences());
  component.setChannel('readiness', 'email', true);
  assert.equal(calls, 0);
  assert.equal(component.dirty(), true);
  fail = true;
  component.save();
  assert.equal(component.dirty(), true);
  assert.equal(component.prefs().categories.readiness.email, true);
  fail = false;
  component.save();
  assert.equal(component.dirty(), false);
  assert.equal(component.prefs().version, 1);
  assert.equal(payload.timezone, undefined);
  assert.equal(payload.vapidPublicKey, undefined);
  component.setNumber('dailyHour', 10);
  component.cancel();
  assert.equal(component.prefs().dailyHour, 18);
});
test('push service worker rejects malformed input and never presents private payload or arbitrary navigation', async () => {
  const handlers = {},
    shown = [],
    opened = [];
  const self = {
    location: { origin: 'https://synthetic.example' },
    addEventListener: (name, handler) => (handlers[name] = handler),
    registration: { showNotification: async (title, options) => shown.push({ title, ...options }) },
    clients: { matchAll: async () => [], openWindow: async (url) => opened.push(url) },
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '../../public/notification-worker.js'), 'utf8'),
    { self, URL },
  );
  let task;
  handlers.push({ data: { json: () => ({ id: 'invalid' }) }, waitUntil: (p) => (task = p) });
  assert.equal(shown.length, 0);
  handlers.push({
    data: {
      json: () => ({
        id: 'a'.repeat(64),
        title: 'private research',
        body: 'secret',
        route: 'https://attacker.test',
      }),
    },
    waitUntil: (p) => (task = p),
  });
  await task;
  assert.equal(shown[0].title, 'PhD Quest');
  assert.equal(shown[0].body, 'You have a research update.');
  assert.equal(JSON.stringify(shown).includes('secret'), false);
  handlers.notificationclick({
    notification: { close() {}, data: { route: 'https://attacker.test' } },
    waitUntil: (p) => (task = p),
  });
  await task;
  assert.deepEqual(opened, ['/app/notifications']);
});

test('account transition during permission consent cannot enroll a browser or mutate the next account', async (t) => {
  const { SocialData } = require('../../src/app/features/social/social-data.ts'),
    {
      NotificationPreferences,
    } = require('../../src/app/features/settings/notification-preferences.ts');
  const oldNavigator = Object.getOwnPropertyDescriptor(global, 'navigator'),
    oldNotification = global.Notification;
  let generation = 0,
    finishPermission,
    registrations = 0,
    commands = 0;
  global.window = { PushManager: function () {}, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: {
      serviceWorker: {
        register() {
          registrations++;
          throw Error('Unexpected enrollment');
        },
      },
    },
  });
  global.Notification = {
    permission: 'default',
    requestPermission: () => new Promise((resolve) => (finishPermission = resolve)),
  };
  const injector = createEnvironmentInjector(
    [
      {
        provide: SocialData,
        useValue: {
          auth: { generation: () => generation },
          get: () => of({ version: 0, pushAvailable: true, vapidPublicKey: 'A'.repeat(87) }),
          change: () => {
            commands++;
            return of({ saved: true });
          },
        },
      },
      { provide: ToastService, useValue: { show() {} } },
    ],
    Injector.NULL,
  );
  t.after(() => {
    injector.destroy();
    delete global.window;
    if (oldNavigator) Object.defineProperty(global, 'navigator', oldNavigator);
    else delete global.navigator;
    if (oldNotification === undefined) delete global.Notification;
    else global.Notification = oldNotification;
  });
  const component = runInInjectionContext(injector, () => new NotificationPreferences()),
    pending = component.connectPush();
  generation++;
  finishPermission('granted');
  await pending;
  assert.equal(registrations, 0);
  assert.equal(commands, 0);
  assert.equal(component.busy(), false);
  assert.equal(component.permission(), 'default');
});

test('reminder defaults, independent channels, explicit persistence and reset/cancel stay local', (t) => {
  const { SocialData } = require('../../src/app/features/social/social-data.ts'),
    {
      NotificationPreferences,
      defaultReminderSettings,
    } = require('../../src/app/features/settings/notification-preferences.ts');
  const settings = defaultReminderSettings('Asia/Kathmandu');
  assert.equal(settings.rules.tasks.time, '18:00');
  assert.equal(settings.rules.streak.time, '21:00');
  assert.deepEqual(settings.rules.meetings.leadMinutes, [1440, 60]);
  const base = {
    version: 1,
    categories: Object.fromEntries(
      ['social', 'readiness', 'milestones', 'reminders'].map((c) => [
        c,
        { inApp: true, email: false, desktop: false, push: false },
      ]),
    ),
    reminders: Object.fromEntries(
      ['tasks', 'streak', 'goals', 'weekly', 'meetings', 'competitions'].map((k) => [k, true]),
    ),
    reminderSettings: settings,
    leadMinutes: 60,
    dailyHour: 18,
    quietStart: 22,
    quietEnd: 8,
    timezone: 'UTC',
    pushAvailable: false,
    vapidPublicKey: null,
  };
  let calls = 0,
    payload;
  global.window = { addEventListener() {}, removeEventListener() {} };
  const injector = createEnvironmentInjector(
    [
      {
        provide: SocialData,
        useValue: {
          get: () => of(structuredClone(base)),
          change: (_url, body) => {
            calls++;
            payload = body;
            return of({ version: 2 });
          },
        },
      },
      { provide: ToastService, useValue: { show() {} } },
    ],
    Injector.NULL,
  );
  t.after(() => {
    injector.destroy();
    delete global.window;
  });
  const component = runInInjectionContext(injector, () => new NotificationPreferences());
  assert.equal(component.prefs().reminderSettings.timezone, 'Asia/Kathmandu');
  component.setReminderSetting('enabled', false);
  component.addLead('meetings');
  component.addLead('meetings');
  assert.equal(component.prefs().reminderSettings.rules.meetings.leadMinutes.length, 3);
  component.setChannel('reminders', 'email', true);
  component.setReminderChannel('goals', 'email', true);
  assert.equal(component.prefs().reminderSettings.rules.meetings.channels.email, false);
  assert.equal(calls, 0);
  component.save();
  assert.equal(calls, 1);
  assert.equal(payload.reminderSettings.enabled, false);
  assert.equal(payload.reminderSettings.rules.goals.channels.email, true);
  component.restoreReminderDefaults();
  assert.equal(calls, 1);
  assert.equal(component.resetScope(), 'reminders');
  assert.equal(component.prefs().reminderSettings.enabled, false);
  component.resetScope.set(null);
  component.cancel();
  assert.equal(component.prefs().reminderSettings.enabled, false);
  assert.equal(component.dirty(), false);
});

test('milestones take priority and queued readiness remains visible afterward', (t) => {
  const toast = createToast(t);
  toast.show('Saved', 'success');
  const id = toast.showAchievement({
    code: 'milestone-priority',
    title: 'Checkpoint validated',
    description: 'First validation',
    icon: 'trophy',
  });
  assert.equal(toast.items().length, 1);
  toast.showReadiness('Level ready for validation');
  assert.equal(toast.items().length, 1);
  assert.equal(toast.show('Ordinary success', 'success'), null);
  toast.dismiss(id);
  assert.equal(toast.items()[0].message, 'Level ready for validation');
  assert.equal(
    toast.showAchievement({
      code: 'milestone-priority',
      title: 'Again',
      description: '',
      icon: 'trophy',
    }),
    null,
  );
  toast.clearContext();
  assert.equal(toast.items().length, 0);
  toast.showReadiness('Already visible readiness');
  const late = toast.showAchievement({
    code: 'late-milestone',
    title: 'Goal validated',
    description: '',
    icon: 'trophy',
  });
  assert.equal(toast.items().length, 1);
  assert.ok(toast.items()[0].achievement);
  toast.dismiss(late);
  assert.equal(toast.items()[0].message, 'Already visible readiness');
});
test('all four original sound previews, volume, dedup, reduced motion and audio failures are bounded', async (t) => {
  const {
    Celebrations,
    celebrationDefaults,
    CELEBRATION_VOICES,
  } = require('../../src/app/core/services/celebrations.ts');
  let starts = 0,
    peak = 0,
    stopAt = [],
    reduced = true;
  class Audio {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume() {
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
    createOscillator() {
      return {
        frequency: { setValueAtTime() {} },
        connect() {},
        disconnect() {},
        start() {
          starts++;
        },
        stop(at) {
          if (at) stopAt.push(at);
        },
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime(v) {
            peak = Math.max(peak, v);
          },
        },
        connect() {},
        disconnect() {},
      };
    }
  }
  global.window = { AudioContext: Audio, matchMedia: () => ({ matches: reduced }) };
  const injector = createEnvironmentInjector([Celebrations], Injector.NULL);
  t.after(() => {
    injector.destroy();
    delete global.window;
  });
  const effects = runInInjectionContext(injector, () => injector.get(Celebrations));
  effects.configure(celebrationDefaults());
  assert.equal(effects.confetti(), false);
  for (const style of Object.keys(CELEBRATION_VOICES)) {
    const before = starts;
    stopAt = [];
    effects.preview(style, 60);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(
      starts - before,
      CELEBRATION_VOICES[style].frequencies.length * (CELEBRATION_VOICES[style].brass ? 2 : 1),
    );
    assert.ok(Math.max(...stopAt) >= 1 && Math.max(...stopAt) <= 2);
    assert.ok(stopAt.every((v) => v > 0 && v <= 2));
  }
  assert.deepEqual(CELEBRATION_VOICES.achievement, {
    frequencies: [523.25, 659.25, 783.99],
    wave: 'sine',
    spacing: 0.09,
    duration: 1.35,
  });
  assert.deepEqual(CELEBRATION_VOICES.chime, {
    frequencies: [880, 1320, 1760],
    wave: 'sine',
    spacing: 0.035,
    duration: 1.55,
  });
  assert.equal(CELEBRATION_VOICES['level-up'].wave, 'square');
  assert.equal(CELEBRATION_VOICES.triumph.wave, 'sawtooth');
  assert.notDeepEqual(CELEBRATION_VOICES['level-up'].rhythm, CELEBRATION_VOICES.triumph.rhythm);
  assert.ok(peak <= 0.065);
  const before = starts;
  effects.preview('achievement', 0);
  await Promise.resolve();
  assert.equal(starts, before);
  effects.configure({ ...celebrationDefaults(), soundEnabled: false });
  effects.celebrate('muted');
  await Promise.resolve();
  assert.equal(starts, before);
  reduced = false;
  effects.configure(celebrationDefaults());
  assert.equal(effects.confetti(), true);
  effects.celebrate('once');
  await Promise.resolve();
  const after = starts;
  effects.celebrate('once');
  await Promise.resolve();
  assert.equal(starts, after);
  effects.configure({ ...celebrationDefaults(), confettiEnabled: false });
  assert.equal(effects.confetti(), false);
  effects.reset();
  global.window.AudioContext = class {
    constructor() {
      throw Error('Audio blocked');
    }
  };
  assert.doesNotThrow(() => effects.preview('triumph', 60));
});

test('committed feedback never renders success before celebration discovery; ordinary actions retain success', (t) => {
  const toast = createToast(t);
  const finish = toast.beginActionFeedback();
  const id = toast.show('Checkpoint validated.', 'success');
  toast.showReadiness('Level ready for validation');
  assert.deepEqual(toast.items(), []);
  const milestone = toast.showAchievement({
    code: 'atomic',
    title: 'Checkpoint validated',
    description: '',
    icon: 'trophy',
  });
  finish(true);
  assert.equal(toast.items().length, 1);
  assert.ok(toast.items()[0].achievement);
  assert.ok(!toast.items().some((item) => item.id === id));
  toast.dismiss(milestone);
  assert.equal(toast.items()[0].message, 'Level ready for validation');
  toast.clearContext();
  const normal = toast.beginActionFeedback();
  const saved = toast.show('Description saved.', 'success');
  assert.equal(toast.items().length, 0);
  normal(true);
  assert.equal(toast.items()[0].id, saved);
  assert.equal(toast.items()[0].message, 'Description saved.');
  toast.clearContext();
  const failed = toast.beginActionFeedback();
  toast.show('Uncertain presentation', 'success');
  failed(false);
  assert.equal(toast.items().length, 0);
  failed(true);
  assert.equal(toast.items().length, 0);
  const canceled = toast.beginActionFeedback();
  toast.show('Old account', 'success');
  toast.clearContext();
  canceled(true);
  assert.equal(toast.items().length, 0);
});

test('achievement collection discovery shares the committed success barrier', (t) => {
  const { Subject } = require('rxjs');
  const { ResearchApi } = require('../../src/app/core/services/research-api.ts');
  const { AchievementsState } = require('../../src/app/core/services/achievements.service.ts');
  const response = new Subject();
  let reads = 0;
  global.window = { addEventListener() {}, removeEventListener() {} };
  global.document = { addEventListener() {}, removeEventListener() {} };
  const injector = createEnvironmentInjector(
    [
      ToastService,
      AchievementsState,
      {
        provide: ResearchApi,
        useValue: {
          get: () => (++reads === 1 ? of([{ code: 'new', unlockedAt: null }]) : response),
        },
      },
    ],
    Injector.NULL,
  );
  t.after(() => {
    injector.destroy();
    delete global.window;
    delete global.document;
  });
  const state = runInInjectionContext(injector, () => injector.get(AchievementsState));
  const toast = injector.get(ToastService);
  state.changed(false);
  toast.show('Saved', 'success');
  assert.equal(toast.items().length, 0);
  state.load(true);
  response.next([
    {
      code: 'new',
      title: 'Unlocked',
      icon: 'trophy',
      description: '',
      unlockedAt: new Date().toISOString(),
    },
  ]);
  response.complete();
  assert.equal(toast.items().length, 1);
  assert.ok(toast.items()[0].achievement);
  assert.equal(reads, 2);
});

test('explicit Desktop toggles request permission synchronously once; Push status stays session-scoped and opt-in', async (t) => {
  const { SocialData } = require('../../src/app/features/social/social-data.ts');
  const {
    NotificationPreferences,
  } = require('../../src/app/features/settings/notification-preferences.ts');
  const oldNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');
  const oldNotification = global.Notification,
    oldStorage = global.localStorage;
  let requests = 0,
    enrollments = 0,
    registrationReads = 0,
    subscription = null;
  const store = new Map();
  global.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  global.window = { PushManager: function () {}, addEventListener() {}, removeEventListener() {} };
  global.Notification = {
    permission: 'default',
    requestPermission() {
      requests++;
      this.permission = 'granted';
      return Promise.resolve('granted');
    },
  };
  const registration = {
    pushManager: {
      getSubscription: async () => subscription,
      subscribe: async () => {
        enrollments++;
        return (subscription = {
          toJSON: () => ({
            endpoint: 'https://synthetic.test',
            keys: { p256dh: 'public', auth: 'synthetic' },
          }),
          unsubscribe: async () => {
            subscription = null;
            return true;
          },
        });
      },
    },
  };
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    value: {
      serviceWorker: {
        register: async () => registration,
        ready: Promise.resolve(registration),
        getRegistration: async () => {
          registrationReads++;
          return registration;
        },
      },
    },
  });
  const p = {
    version: 1,
    timezone: 'UTC',
    pushAvailable: true,
    vapidPublicKey: 'A'.repeat(87),
    pushConnectedDeviceIds: [],
    categories: Object.fromEntries(
      ['social', 'readiness', 'milestones', 'reminders'].map((c) => [
        c,
        { inApp: true, desktop: false, email: false, push: false },
      ]),
    ),
  };
  const commands = [];
  const injector = createEnvironmentInjector(
    [
      {
        provide: SocialData,
        useValue: {
          auth: { generation: () => 0 },
          get: () => of(structuredClone(p)),
          change: (route) => {
            commands.push(route);
            return of({ saved: true });
          },
        },
      },
      { provide: ToastService, useValue: { show() {} } },
    ],
    Injector.NULL,
  );
  t.after(() => {
    injector.destroy();
    delete global.window;
    if (oldNavigator) Object.defineProperty(global, 'navigator', oldNavigator);
    else delete global.navigator;
    if (oldNotification === undefined) delete global.Notification;
    else global.Notification = oldNotification;
    if (oldStorage === undefined) delete global.localStorage;
    else global.localStorage = oldStorage;
  });
  const component = runInInjectionContext(injector, () => new NotificationPreferences());
  assert.equal(requests, 0);
  assert.equal(enrollments, 0);
  component.setChannel('milestones', 'desktop', true);
  assert.equal(requests, 1); // Still inside the explicit toggle stack, before any await.
  await Promise.resolve();
  assert.equal(component.permission(), 'granted');
  component.setChannel('social', 'desktop', true);
  assert.equal(requests, 1);
  assert.equal(commands.length, 0);
  await component.connectPush();
  assert.equal(component.pushConnected(), true);
  assert.equal(enrollments, 1);
  assert.equal(requests, 1);
  component.cancel();
  await component.inspectPush();
  assert.equal(component.pushConnected(), true);
  component.prefs.update((p) => ({ ...p, pushConnectedDeviceIds: [] }));
  const before = registrationReads;
  await component.inspectPush();
  assert.equal(component.pushConnected(), false);
  assert.equal(registrationReads, before);
  await component.disconnectPush();
  assert.equal(component.pushConnected(), false);
  assert.deepEqual(commands, ['notifications/push/subscribe', 'notifications/push/unsubscribe']);
  global.Notification.permission = 'denied';
  await component.allowDesktop();
  assert.equal(requests, 1);
});

test('desktop summaries are useful but exclude entity context unless opted in and never use notes', () => {
  const { desktopContent } = require('../../src/app/features/social/notification-delivery.ts');
  const notice = {
    id: 'one',
    title: 'Private synthetic goal',
    description: 'NEVER_INCLUDE_NOTES_OR_CREDENTIALS',
    desktopTitle: 'Goal ready for validation',
    milestone: false,
    route: '/app/goals',
    toast: true,
    desktop: true,
  };
  const safe = desktopContent(notice);
  assert.equal(safe.title, 'Goal ready for validation');
  assert.ok(!safe.body.includes('Private'));
  const detailed = desktopContent(notice, true);
  assert.ok(detailed.body.includes('Private synthetic goal'));
  assert.ok(!detailed.body.includes('NEVER_INCLUDE'));
  assert.ok(detailed.body.length <= 220);
});
test('scope confirmation persists immediately, preserves unrelated drafts and cancellation performs no request', (t) => {
  const { SocialData } = require('../../src/app/features/social/social-data.ts'),
    {
      NotificationPreferences,
      defaultReminderSettings,
    } = require('../../src/app/features/settings/notification-preferences.ts'),
    { celebrationDefaults } = require('../../src/app/core/services/celebrations.ts');
  let server = {
    version: 1,
    categories: Object.fromEntries(
      ['social', 'readiness', 'milestones', 'reminders'].map((c) => [
        c,
        { inApp: true, email: false, desktop: false, push: false },
      ]),
    ),
    reminders: Object.fromEntries(
      ['tasks', 'streak', 'goals', 'weekly', 'meetings', 'competitions'].map((k) => [k, true]),
    ),
    reminderSettings: defaultReminderSettings('UTC'),
    celebrations: celebrationDefaults(),
    desktopDetails: false,
    notificationQuiet: { enabled: true, start: '22:00', end: '08:00' },
    leadMinutes: 60,
    dailyHour: 18,
    quietStart: 22,
    quietEnd: 8,
    timezone: 'UTC',
    pushAvailable: false,
    vapidPublicKey: null,
  };
  let requests = 0;
  global.window = { addEventListener() {}, removeEventListener() {} };
  const injector = createEnvironmentInjector(
    [
      {
        provide: SocialData,
        useValue: {
          get: () => of(structuredClone(server)),
          change: (url, body) => {
            requests++;
            assert.equal(url, 'notifications/preferences/reset');
            assert.equal(body.version, server.version);
            server = {
              ...server,
              version: server.version + 1,
              reminderSettings: defaultReminderSettings('UTC'),
            };
            return of(structuredClone(server));
          },
        },
      },
      { provide: ToastService, useValue: { show() {} } },
    ],
    Injector.NULL,
  );
  t.after(() => {
    injector.destroy();
    delete global.window;
  });
  const c = runInInjectionContext(injector, () => new NotificationPreferences());
  c.setCelebration('volume', 37);
  c.setRuleTime('tasks', '19:17');
  c.requestReset('reminders');
  c.resetScope.set(null);
  assert.equal(requests, 0);
  assert.equal(c.prefs().reminderSettings.rules.tasks.time, '19:17');
  c.requestReset('reminders');
  c.confirmReset();
  assert.equal(requests, 1);
  assert.equal(c.prefs().reminderSettings.rules.tasks.time, '18:00');
  assert.equal(server.celebrations.volume, 60);
  assert.equal(c.prefs().celebrations.volume, 37);
  assert.equal(c.prefs().version, 2);
  assert.equal(c.dirty(), true);
  c.cancel();
  assert.equal(c.prefs().celebrations.volume, 60);
});
test('only successful committed private responses trigger originating-tab refresh across direct HTTP services', (t) => {
  const { HttpRequest, HttpResponse, HttpErrorResponse } = require('@angular/common/http'),
    { Subject } = require('rxjs'),
    { authInterceptor } = require('../../src/app/core/auth/auth.interceptor.ts'),
    { AuthSession } = require('../../src/app/core/auth/auth-session.ts'),
    { SyncRecovery } = require('../../src/app/core/services/sync-recovery.ts'),
    { PresentationContext } = require('../../src/app/core/services/presentation-context.ts');
  let pending,
    seen,
    calls = 0;
  const context = new PresentationContext();
  assert.notEqual(context.tab, new PresentationContext().tab);
  const events = [];
  context.committed.subscribe((v) => events.push(v));
  const injector = createEnvironmentInjector(
    [
      { provide: PresentationContext, useValue: context },
      {
        provide: AuthSession,
        useValue: {
          generation: () => 1,
          state: () => ({ kind: 'authenticated' }),
          csrf: () => 'synthetic',
        },
      },
      { provide: ToastService, useValue: { show() {} } },
      { provide: SyncRecovery, useValue: { scopes: () => [], failed() {} } },
    ],
    Injector.NULL,
  );
  t.after(() => injector.destroy());
  const invoke = (path) =>
    runInInjectionContext(injector, () =>
      authInterceptor(new HttpRequest('PATCH', '/api/' + path, {}), (request) => {
        calls++;
        seen = request.headers;
        pending = new Subject();
        return pending;
      }),
    ).subscribe({ error() {} });
  invoke('weekly-plans/one/tasks/task/complete');
  pending.next({ type: 0 });
  assert.equal(events.length, 0);
  assert.equal(seen.get('X-PhDQ-Presentation-Tab'), context.tab);
  pending.next(new HttpResponse({ status: 200, body: { saved: true } }));
  pending.complete();
  assert.equal(events.length, 1);
  invoke('weekly-plans/preview');
  pending.next(new HttpResponse({ status: 200, body: { preview: true } }));
  pending.complete();
  assert.equal(events.length, 1);
  invoke('goals/one/complete');
  pending.error(new HttpErrorResponse({ status: 409, error: { message: 'Rejected' } }));
  assert.equal(events.length, 1);
  assert.equal(calls, 3);
});
