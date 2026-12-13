import { describe, it } from 'node:test';
import Module from 'node:module';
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
      cancelAllScheduledNotificationsAsync: async () => {},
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

  it('plays a sound only when the option is on', async () => {
    assert.equal((await scheduleWith({ sound: true })).sound, true);
    assert.equal((await scheduleWith({ sound: false })).sound, false);
    assert.equal((await scheduleWith()).sound, false);
  });
});
