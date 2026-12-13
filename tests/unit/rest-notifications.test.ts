import { describe, it } from 'node:test';
import Module from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { restAlarmForAppState, restArmingPolicy } from '../../src/utils/restTimer';
import * as assert from 'node:assert/strict';
import {
  initRestNotifications,
  scheduleRestNotification,
  cancelRestNotification,
  isExpoGoAndroid,
} from '../../src/utils/restNotifications';

describe('restNotifications', () => {
  it('initializes safely without throwing in node test environment', async () => {
    await assert.doesNotReject(async () => {
      await initRestNotifications();
    });
  });

  it('cancels safely without throwing when no notification is active', async () => {
    await assert.doesNotReject(async () => {
      await cancelRestNotification();
    });
  });

  it('returns null when scheduling a notification in test environment or past time', async () => {
    const pastTimestamp = Date.now() - 5000;
    const res = await scheduleRestNotification(pastTimestamp, 'Bench Press');
    assert.equal(res, null);
  });

  it('detects isExpoGoAndroid as false in standard Node/test environments', () => {
    assert.equal(isExpoGoAndroid(), false);
  });

  it('does not reject when scheduling with future timestamp in non-native environment', async () => {
    const futureTimestamp = Date.now() + 60000;
    const res = await scheduleRestNotification(futureTimestamp, 'Squat');
    assert.equal(res, null);
  });
});

describe('iOS rest notification sound', () => {
  type Content = { title: string; body: string; sound: unknown };

  async function scheduleWith(options?: { sound: boolean }): Promise<Content> {
    const contents: Content[] = [];
    const fake = {
      setNotificationHandler: () => {},
      getPermissionsAsync: async () => ({ status: 'granted' }),
      requestPermissionsAsync: async () => ({ status: 'granted' }),
      scheduleNotificationAsync: async (request: { content: Content }) => {
        contents.push(request.content);
        return 'id-1';
      },
      cancelScheduledNotificationAsync: async () => {},
      getAllScheduledNotificationsAsync: async () => [],
      dismissAllNotificationsAsync: async () => {},
      SchedulableTriggerInputTypes: { DATE: 'date' },
    };
    const loader = Module as unknown as {
      _load: (request: string, ...rest: unknown[]) => unknown;
    };
    const original = loader._load;
    loader._load = function (request: string, ...rest: unknown[]) {
      if (request === 'expo-notifications') return fake;
      return original.call(this, request, ...rest);
    };
    try {
      // Fresh module instance: the iOS file caches the notifications module it loads.
      const ios = await import(`../../src/utils/restNotifications.ios.ts?sound=${Math.random()}`);
      await ios.scheduleRestNotification(Date.now() + 60_000, 'Bench', options);
    } finally {
      loader._load = original;
    }
    assert.equal(contents.length, 1);
    return contents[0];
  }

  it('keeps the default notification sound whether or not the option is on', async () => {
    assert.equal((await scheduleWith({ sound: true })).sound, 'default');
    assert.equal((await scheduleWith({ sound: false })).sound, 'default');
    assert.equal((await scheduleWith()).sound, 'default');
  });
});

describe('iOS rest alarm arming follows the sound option', () => {
  const rest = { endsAt: 1_700_000_090_000, totalSeconds: 90 };
  const now = 1_700_000_010_000;
  const ios = (soundEnabled: boolean) =>
    restArmingPolicy({ cueNative: false, soundEnabled, os: 'ios' });

  it('with the option on, arms at rest start and survives foregrounding', () => {
    const policy = ios(true);
    assert.equal(policy.armAtRestStart, true);
    assert.deepEqual(restAlarmForAppState('active', rest, now, policy), { kind: 'none' });
  });

  it('with the option off, arms only on backgrounding and cancels on return, as before', () => {
    const policy = ios(false);
    assert.equal(policy.armAtRestStart, false);
    assert.equal(restAlarmForAppState('background', rest, now, policy).kind, 'arm');
    assert.deepEqual(restAlarmForAppState('active', rest, now, policy), { kind: 'cancel' });
  });
});

describe('iOS rest notifications run in call order', () => {
  // A fake that keeps the set of scheduled ids and yields on every call, like the native bridge.
  function makeFake() {
    const scheduled = new Map<string, number>();
    let nextId = 0;
    const tick = () => new Promise<void>(resolve => setTimeout(resolve, 1));
    const fake = {
      setNotificationHandler: () => {},
      getPermissionsAsync: async () => {
        await tick();
        return { status: 'granted' };
      },
      requestPermissionsAsync: async () => ({ status: 'granted' }),
      scheduleNotificationAsync: async (request: {
        identifier?: string;
        trigger: { date: Date };
      }) => {
        await tick();
        const id = request.identifier ?? `id-${++nextId}`;
        scheduled.set(id, request.trigger.date.getTime());
        return id;
      },
      cancelScheduledNotificationAsync: async (id: string) => {
        await tick();
        scheduled.delete(id);
      },
      getAllScheduledNotificationsAsync: async () => {
        await tick();
        return [...scheduled.keys()].map(identifier => ({ identifier }));
      },
      dismissAllNotificationsAsync: async () => {
        await tick();
      },
      SchedulableTriggerInputTypes: { DATE: 'date' },
    };
    return { fake, scheduled };
  }

  async function loadIos(fake: unknown) {
    const loader = Module as unknown as {
      _load: (request: string, ...rest: unknown[]) => unknown;
    };
    const original = loader._load;
    loader._load = function (request: string, ...rest: unknown[]) {
      if (request === 'expo-notifications') return fake;
      return original.call(this, request, ...rest);
    };
    const ios = await import(`../../src/utils/restNotifications.ios.ts?order=${Math.random()}`);
    return { ios, restore: () => (loader._load = original) };
  }

  it('two quick schedules then a cancel leave nothing scheduled', async () => {
    const { fake, scheduled } = makeFake();
    const { ios, restore } = await loadIos(fake);
    try {
      const a = ios.scheduleRestNotification(Date.now() + 60_000, 'Bench');
      const b = ios.scheduleRestNotification(Date.now() + 90_000, 'Bench');
      const cancel = ios.cancelRestNotification();
      await Promise.all([a, b, cancel]);
      assert.deepEqual([...scheduled.keys()], []);
    } finally {
      restore();
    }
  });

  it('rest cancels and schedules leave workout reminders scheduled', async () => {
    const { fake, scheduled } = makeFake();
    scheduled.set('workout-reminder-2026-12-14', 1);
    const { ios, restore } = await loadIos(fake);
    try {
      await ios.scheduleRestNotification(Date.now() + 60_000, 'Bench');
      await ios.cancelRestNotification();
      assert.deepEqual([...scheduled.keys()], ['workout-reminder-2026-12-14']);
    } finally {
      restore();
    }
  });

  it('schedule A then schedule B leaves only B', async () => {
    const { fake, scheduled } = makeFake();
    const { ios, restore } = await loadIos(fake);
    try {
      const endsB = Date.now() + 90_000;
      const a = ios.scheduleRestNotification(Date.now() + 60_000, 'Bench');
      const b = ios.scheduleRestNotification(endsB, 'Bench');
      const [, idB] = await Promise.all([a, b]);
      assert.deepEqual([...scheduled.entries()], [[idB, endsB]]);
    } finally {
      restore();
    }
  });
});

describe('iOS rest notifications keep narrow dependencies', () => {
  it('shares only the reminder id constant, not the reminder logic', () => {
    const source = readFileSync(
      join(__dirname, '../../src/utils/restNotifications.ios.ts'),
      'utf8',
    );
    assert.doesNotMatch(source, /workout\/reminders['"]/);
    assert.match(source, /reminderConstants/);
  });
});
