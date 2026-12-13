import assert from 'node:assert/strict';
import Module from 'node:module';
import { after, describe, it } from 'node:test';
import { translate } from '../../src/i18n';
import * as base from '../../src/utils/workoutReminders';
import * as web from '../../src/utils/workoutReminders.web';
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
    assert.equal(scheduled.size, 7);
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
    assert.equal(scheduled.size, 7);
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
    });
    assert.equal(result, 'denied');
    assert.ok(log.includes('request-permission'));
    assert.equal(
      log.some(entry => entry.startsWith('schedule:')),
      false,
    );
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
