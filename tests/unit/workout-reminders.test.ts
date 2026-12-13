import assert from 'node:assert/strict';
import Module from 'node:module';
import { after, describe, it } from 'node:test';
import { translate } from '../../src/i18n';
import * as base from '../../src/utils/workoutReminders';
import * as web from '../../src/utils/workoutReminders.web';
import { createAndroidWorkoutReminders } from '../../src/utils/workoutRemindersAndroid';
import type { RestAlarmNativeModule } from '../../modules/rest-alarm/RestAlarm.types';
import type { ReminderSettings } from '../../src/workout/reminders';

const settings = (over: Partial<ReminderSettings> = {}): ReminderSettings => ({
  enabled: true,
  days: [1, 3, 5],
  hour: 18,
  minute: 0,
  ...over,
});
// Local wall-clock times, so the cases hold in every time zone.
const SUNDAY_MORNING = new Date(2026, 11, 13, 10, 0);

interface Request {
  identifier: string;
  content: { title: string; body: string; sound?: string };
  trigger: { type: string; date: Date };
}

function makeFake(permission: 'granted' | 'denied' = 'granted') {
  const log: string[] = [];
  const scheduled = new Map<string, Request>();
  let status = permission === 'granted' ? 'granted' : 'undetermined';
  const fake = {
    getPermissionsAsync: async () => ({ status }),
    requestPermissionsAsync: async () => {
      log.push('request-permission');
      status = permission;
      return { status };
    },
    getAllScheduledNotificationsAsync: async () =>
      [...scheduled.keys()].map(identifier => ({ identifier })),
    cancelScheduledNotificationAsync: async (id: string) => {
      log.push(`cancel:${id}`);
      scheduled.delete(id);
    },
    scheduleNotificationAsync: async (request: Request) => {
      log.push(`schedule:${request.identifier}`);
      scheduled.set(request.identifier, request);
      return request.identifier;
    },
    SchedulableTriggerInputTypes: { DATE: 'date' },
  };
  return { fake, log, scheduled };
}

// The iOS file requires expo-notifications on its first sync, so the stub stays installed for the
// whole file and answers with whichever fake the current test made.
let currentFake: unknown = null;
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const originalLoad = loader._load;
loader._load = function (request: string, ...rest: unknown[]) {
  if (request === 'expo-notifications') return currentFake;
  return originalLoad.call(this, request, ...rest);
};
after(() => {
  loader._load = originalLoad;
});

async function loadIos(fake: unknown) {
  currentFake = fake;
  // Fresh module instance: the iOS file caches the notifications module it loads.
  return import(`../../src/utils/workoutReminders.ios.ts?case=${Math.random()}`);
}

describe('workout reminders on iOS', () => {
  it('is supported and schedules one dated notification per upcoming reminder', async () => {
    const { fake, scheduled } = makeFake();
    const ios = await loadIos(fake);
    assert.equal(ios.workoutRemindersSupported(), true);
    const result = await ios.syncWorkoutReminders({
      settings: settings(),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
      nextRoutineName: 'Push Day',
    });
    assert.equal(result, 'scheduled');
    // Monday, Wednesday and Friday for four weeks.
    assert.equal(scheduled.size, 12);
    const first = scheduled.get('workout-reminder-2026-12-14')!;
    assert.deepEqual(first.content, {
      title: 'Time to train',
      body: 'Up next: Push Day',
      sound: 'default',
    });
    assert.equal(first.trigger.type, 'date');
    assert.deepEqual(first.trigger.date, new Date(2026, 11, 14, 18, 0));
  });

  it('cancels old reminders before it schedules new ones, and only reminders', async () => {
    const { fake, log, scheduled } = makeFake();
    scheduled.set('workout-reminder-2026-12-01', {} as Request);
    scheduled.set('rest-timer-notification', {} as Request);
    const ios = await loadIos(fake);
    await ios.syncWorkoutReminders({
      settings: settings(),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
    });
    assert.ok(log.indexOf('cancel:workout-reminder-2026-12-01') >= 0);
    assert.ok(
      log.indexOf('cancel:workout-reminder-2026-12-01') <
        log.findIndex(entry => entry.startsWith('schedule:')),
    );
    assert.ok(!log.includes('cancel:rest-timer-notification'));
    assert.ok(scheduled.has('rest-timer-notification'));
    assert.equal(scheduled.has('workout-reminder-2026-12-01'), false);
  });

  it('leaves out the day already trained and uses the fallback text without a routine', async () => {
    const { fake, scheduled } = makeFake();
    const ios = await loadIos(fake);
    await ios.syncWorkoutReminders({
      settings: settings(),
      now: SUNDAY_MORNING,
      trainedTodayKey: '2026-12-14',
    });
    assert.equal(scheduled.has('workout-reminder-2026-12-14'), false);
    assert.equal(scheduled.size, 11);
    assert.equal(
      scheduled.get('workout-reminder-2026-12-16')!.content.body,
      'Your workout is waiting.',
    );
  });

  it('words the notification with the translator it is given', async () => {
    const { fake, scheduled } = makeFake();
    const ios = await loadIos(fake);
    await ios.syncWorkoutReminders({
      settings: settings(),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
      nextRoutineName: 'Push',
      t: (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
        translate('de', key, params),
    });
    assert.deepEqual(
      [
        scheduled.get('workout-reminder-2026-12-14')!.content.title,
        scheduled.get('workout-reminder-2026-12-14')!.content.body,
      ],
      ['Zeit fürs Training', 'Als Nächstes: Push'],
    );
  });

  it('a denied permission returns denied and schedules nothing', async () => {
    const { fake, log, scheduled } = makeFake('denied');
    scheduled.set('workout-reminder-2026-12-01', {} as Request);
    const ios = await loadIos(fake);
    const result = await ios.syncWorkoutReminders({
      settings: settings(),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
      mayPrompt: true,
    });
    assert.equal(result, 'denied');
    assert.ok(log.includes('request-permission'));
    assert.equal(
      log.some(entry => entry.startsWith('schedule:')),
      false,
    );
    assert.equal(scheduled.size, 0);
  });

  it('asks for permission exactly once, on a settings change only', async () => {
    const { fake, log } = makeFake('denied');
    const ios = await loadIos(fake);
    const base = { settings: settings(), now: SUNDAY_MORNING, trainedTodayKey: null };
    assert.equal(await ios.syncWorkoutReminders({ ...base, mayPrompt: true }), 'denied');
    assert.equal(await ios.syncWorkoutReminders(base), 'denied');
    assert.equal(await ios.syncWorkoutReminders(base), 'denied');
    assert.equal(log.filter(entry => entry === 'request-permission').length, 1);
  });

  it('a sync that may not prompt only checks, returns denied and schedules nothing', async () => {
    const { fake, log, scheduled } = makeFake('denied');
    scheduled.set('workout-reminder-2026-12-01', {} as Request);
    const ios = await loadIos(fake);
    const result = await ios.syncWorkoutReminders({
      settings: settings(),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
    });
    assert.equal(result, 'denied');
    assert.equal(log.includes('request-permission'), false);
    assert.equal(scheduled.size, 0);
  });

  it('a disabled setting clears the reminders without asking for permission', async () => {
    const { fake, log, scheduled } = makeFake('denied');
    scheduled.set('workout-reminder-2026-12-14', {} as Request);
    const ios = await loadIos(fake);
    const result = await ios.syncWorkoutReminders({
      settings: settings({ enabled: false }),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
    });
    assert.equal(result, 'cleared');
    assert.equal(scheduled.size, 0);
    assert.equal(log.includes('request-permission'), false);
  });

  it('enabled with no days clears too and does not ask for permission', async () => {
    const { fake, log } = makeFake('denied');
    const ios = await loadIos(fake);
    const result = await ios.syncWorkoutReminders({
      settings: settings({ days: [] }),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
    });
    assert.equal(result, 'cleared');
    assert.equal(log.includes('request-permission'), false);
  });

  it('an already granted permission is not asked for again', async () => {
    const { fake, log } = makeFake('granted');
    const ios = await loadIos(fake);
    await ios.syncWorkoutReminders({
      settings: settings(),
      now: SUNDAY_MORNING,
      trainedTodayKey: null,
    });
    assert.equal(log.includes('request-permission'), false);
  });
});

describe('workout reminders without a platform implementation', () => {
  for (const [name, variant] of [
    ['base', base],
    ['web', web],
  ] as const) {
    it(`${name} reports unsupported without scheduling anything`, async () => {
      assert.equal(variant.workoutRemindersSupported(), false);
      assert.equal(
        await variant.syncWorkoutReminders({
          settings: settings(),
          now: SUNDAY_MORNING,
          trainedTodayKey: null,
        }),
        'unsupported',
      );
    });
  }
});

describe('workout reminders on Android', () => {
  function fakeNative(
    options: { canPost?: boolean; grantOnRequest?: boolean } = {},
    overrides: Partial<RestAlarmNativeModule> = {},
  ) {
    const calls: string[] = [];
    const scheduled: Array<{ times: number[]; title: string; body: string }> = [];
    const native: RestAlarmNativeModule = {
      canScheduleExactAlarms: () => true,
      openExactAlarmSettings: () => true,
      schedule: async () => true,
      cancel: async () => {},
      canPostNotifications: () => {
        calls.push('can');
        return options.canPost ?? false;
      },
      requestPostNotifications: async () => {
        calls.push('request');
        return options.grantOnRequest ?? true;
      },
      scheduleReminders: async (times, title, body) => {
        calls.push('schedule');
        scheduled.push({ times, title, body });
        return true;
      },
      cancelReminders: async () => {
        calls.push('cancel');
      },
      ...overrides,
    };
    return { native, calls, scheduled };
  }
  const input = (over: Partial<ReminderSettings> = {}, extra = {}) => ({
    settings: settings(over),
    now: SUNDAY_MORNING,
    trainedTodayKey: null,
    ...extra,
  });

  it('asks for permission first, then schedules the upcoming times in milliseconds with the text', async () => {
    const { native, calls, scheduled } = fakeNative();
    const result = await createAndroidWorkoutReminders(native).syncWorkoutReminders(
      input({}, { nextRoutineName: 'Push Day', mayPrompt: true }),
    );
    assert.equal(result, 'scheduled');
    assert.deepEqual(calls, ['can', 'request', 'schedule']);
    assert.equal(scheduled.length, 1);
    // Monday 14, Wednesday 16 and Friday 18 December at 18:00 local, then the next week.
    assert.deepEqual(
      scheduled[0].times.slice(0, 3),
      [new Date(2026, 11, 14, 18), new Date(2026, 11, 16, 18), new Date(2026, 11, 18, 18)].map(d =>
        d.getTime(),
      ),
    );
    assert.equal(scheduled[0].times.length, 12, 'four weeks of Monday, Wednesday and Friday');
    assert.equal(scheduled[0].title, 'Time to train');
    assert.equal(scheduled[0].body, 'Up next: Push Day');
  });

  it('uses the translator for the text', async () => {
    const { native, scheduled } = fakeNative({ canPost: true });
    await createAndroidWorkoutReminders(native).syncWorkoutReminders(
      input({}, { t: (key: string) => translate('de', key as never) }),
    );
    assert.equal(scheduled[0].title, 'Zeit fürs Training');
  });

  it('does not prompt again when notifications are already allowed', async () => {
    const { native, calls } = fakeNative({ canPost: true });
    await createAndroidWorkoutReminders(native).syncWorkoutReminders(input());
    assert.deepEqual(calls, ['can', 'schedule']);
  });

  it('returns denied without scheduling when the permission is refused', async () => {
    const { native, calls } = fakeNative({ grantOnRequest: false });
    const result = await createAndroidWorkoutReminders(native).syncWorkoutReminders(
      input({}, { mayPrompt: true }),
    );
    assert.equal(result, 'denied');
    // Earlier reminders are removed too, so none stays armed (or re-armed at boot) without permission.
    assert.deepEqual(calls, ['can', 'request', 'cancel']);
  });

  it('a sync that may not prompt only checks: denied, earlier reminders cancelled, no request', async () => {
    const { native, calls } = fakeNative();
    const result = await createAndroidWorkoutReminders(native).syncWorkoutReminders(input());
    assert.equal(result, 'denied');
    assert.deepEqual(calls, ['can', 'cancel']);
  });

  it('a refusal followed by a foreground sync prompts only once and schedules nothing', async () => {
    const { native, calls } = fakeNative({ grantOnRequest: false });
    const reminders = createAndroidWorkoutReminders(native);
    assert.equal(await reminders.syncWorkoutReminders(input({}, { mayPrompt: true })), 'denied');
    assert.equal(await reminders.syncWorkoutReminders(input()), 'denied');
    assert.equal(calls.filter(call => call === 'request').length, 1);
    assert.equal(calls.includes('schedule'), false);
  });

  it('does not report scheduled when the native side armed nothing', async () => {
    const { native } = fakeNative({ canPost: true }, { scheduleReminders: async () => false });
    const result = await createAndroidWorkoutReminders(native).syncWorkoutReminders(input());
    assert.equal(result, 'unsupported');
  });

  it('treats a permission dialog that never answers as denied after the timeout', async () => {
    const { native, calls } = fakeNative(
      {},
      { requestPostNotifications: () => new Promise(() => {}) },
    );
    let fire: () => void = () => {};
    const waited: number[] = [];
    const reminders = createAndroidWorkoutReminders(native, ms => {
      waited.push(ms);
      return {
        elapsed: new Promise<void>(resolve => {
          fire = resolve;
        }),
        cancel: () => {},
      };
    });
    const pending = reminders.syncWorkoutReminders(input({}, { mayPrompt: true }));
    await new Promise(resolve => setImmediate(resolve));
    fire();
    assert.equal(await pending, 'denied');
    assert.deepEqual(waited, [60_000]);
    assert.equal(calls.includes('schedule'), false);
    assert.equal(calls.at(-1), 'cancel');
  });

  it('clears the reminders without asking for permission when switched off or without days', async () => {
    for (const over of [{ enabled: false }, { days: [] }]) {
      const { native, calls } = fakeNative();
      const result = await createAndroidWorkoutReminders(native).syncWorkoutReminders(input(over));
      assert.equal(result, 'cleared');
      assert.deepEqual(calls, ['cancel']);
    }
  });

  it('leaves out today when a workout was already finished', async () => {
    const { native, scheduled } = fakeNative({ canPost: true });
    const monday = new Date(2026, 11, 14, 9, 0);
    await createAndroidWorkoutReminders(native).syncWorkoutReminders({
      settings: settings({ days: [1, 3] }),
      now: monday,
      trainedTodayKey: '2026-12-14',
    });
    assert.equal(scheduled[0].times[0], new Date(2026, 11, 16, 18).getTime());
  });

  it('is unsupported without the native module', async () => {
    const reminders = createAndroidWorkoutReminders(null);
    assert.equal(reminders.workoutRemindersSupported(), false);
    assert.equal(await reminders.syncWorkoutReminders(input()), 'unsupported');
  });

  it('is supported with the native module', () => {
    assert.equal(
      createAndroidWorkoutReminders(fakeNative().native).workoutRemindersSupported(),
      true,
    );
  });

  it('resolves unsupported instead of rejecting when a native call throws', async () => {
    const boom = () => {
      throw new Error('boom');
    };
    const cases: Array<[Partial<RestAlarmNativeModule>, Partial<ReminderSettings>]> = [
      [{ canPostNotifications: boom }, {}],
      [{ requestPostNotifications: boom }, {}],
      [{ scheduleReminders: boom }, {}],
      [{ cancelReminders: boom }, { enabled: false }],
    ];
    const warn = console.warn;
    console.warn = () => {};
    try {
      for (const [failing, over] of cases) {
        const { native } = fakeNative({}, failing);
        const result = await createAndroidWorkoutReminders(native).syncWorkoutReminders(
          input(over, { mayPrompt: true }),
        );
        assert.equal(result, 'unsupported', Object.keys(failing)[0]);
      }
    } finally {
      console.warn = warn;
    }
  });
});
