import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createAndroidRestNotifications } from '../../src/utils/restNotificationsAndroid';
import type { RestAlarmNativeModule } from '../../modules/rest-alarm/RestAlarm.types';

const NOW = 1_700_000_000_000;

function fakeNative(overrides: Partial<RestAlarmNativeModule> = {}) {
  const calls: string[] = [];
  const scheduled: number[] = [];
  const sounds: boolean[] = [];
  const native: RestAlarmNativeModule = {
    canScheduleExactAlarms: () => true,
    openExactAlarmSettings: () => {
      calls.push('openExactAlarmSettings');
      return true;
    },
    schedule: async (endsAtMs, sound) => {
      calls.push('schedule');
      scheduled.push(endsAtMs);
      sounds.push(sound);
      return true;
    },
    cancel: async () => {
      calls.push('cancel');
    },
    canPostNotifications: () => {
      calls.push('canPostNotifications');
      return true;
    },
    requestPostNotifications: async () => {
      calls.push('requestPostNotifications');
      return true;
    },
    scheduleReminders: async () => {
      calls.push('scheduleReminders');
      return true;
    },
    cancelReminders: async () => {
      calls.push('cancelReminders');
    },
    ...overrides,
  };
  return { native, calls, scheduled, sounds };
}

describe('Android rest cue', () => {
  it('arms the native cue for the rest end without cancelling first, so a later cancel always wins', async () => {
    const { native, calls, scheduled } = fakeNative();
    const notifications = createAndroidRestNotifications(native, () => NOW);

    const id = await notifications.scheduleRestNotification(NOW + 90_000, 'Bench Press');

    assert.equal(id, 'rest-alarm');
    assert.deepEqual(calls, ['schedule']);
    assert.deepEqual(scheduled, [NOW + 90_000]);
  });

  it('passes the sound flag to the native schedule, off when no option is given', async () => {
    const { native, sounds } = fakeNative();
    const notifications = createAndroidRestNotifications(native, () => NOW);

    await notifications.scheduleRestNotification(NOW + 60_000, 'Bench', { sound: true });
    await notifications.scheduleRestNotification(NOW + 60_000, 'Bench', { sound: false });
    await notifications.scheduleRestNotification(NOW + 60_000, 'Bench');

    assert.deepEqual(sounds, [true, false, false]);
  });

  it('arms short rests too, so the end buzz still plays; skips rests already over', async () => {
    const { native, scheduled } = fakeNative();
    const notifications = createAndroidRestNotifications(native, () => NOW);

    assert.equal(await notifications.scheduleRestNotification(NOW + 1_000), 'rest-alarm');
    assert.equal(await notifications.scheduleRestNotification(NOW), null);
    assert.equal(await notifications.scheduleRestNotification(NOW - 5_000), null);
    assert.deepEqual(scheduled, [NOW + 1_000]);
  });

  it('never asks for notification permission', async () => {
    const { native, calls } = fakeNative();
    const notifications = createAndroidRestNotifications(native, () => NOW);
    await notifications.initRestNotifications();
    await notifications.scheduleRestNotification(NOW + 60_000);
    assert.deepEqual(calls, ['schedule']);
  });

  it('never rejects when the native module throws', async () => {
    const failing = fakeNative({
      schedule: async () => {
        throw new Error('boom');
      },
      cancel: async () => {
        throw new Error('boom');
      },
      canScheduleExactAlarms: () => {
        throw new Error('boom');
      },
    });
    const notifications = createAndroidRestNotifications(failing.native, () => NOW);
    const warn = console.warn;
    console.warn = () => {};
    try {
      assert.equal(await notifications.scheduleRestNotification(NOW + 60_000), null);
      await assert.doesNotReject(notifications.cancelRestNotification());
      assert.equal(notifications.getExactAlarmStatus(), 'unsupported');
    } finally {
      console.warn = warn;
    }
  });

  it('is a no-op without the native module (Expo Go)', async () => {
    const notifications = createAndroidRestNotifications(null, () => NOW);
    await assert.doesNotReject(notifications.initRestNotifications());
    assert.equal(await notifications.scheduleRestNotification(NOW + 60_000), null);
    await assert.doesNotReject(notifications.cancelRestNotification());
    assert.equal(notifications.getExactAlarmStatus(), 'unsupported');
    assert.equal(notifications.openExactAlarmSettings(), false);
  });

  it('reports exact-alarm permission and opens its settings page', () => {
    const granted = fakeNative();
    assert.equal(createAndroidRestNotifications(granted.native).getExactAlarmStatus(), 'granted');

    const denied = fakeNative({ canScheduleExactAlarms: () => false });
    const notifications = createAndroidRestNotifications(denied.native);
    assert.equal(notifications.getExactAlarmStatus(), 'denied');
    assert.equal(notifications.openExactAlarmSettings(), true);
    assert.deepEqual(denied.calls, ['openExactAlarmSettings']);
  });
});

describe('Rest alarm native bridge', () => {
  // The Kotlin module cannot be compiled in this repo's test run, so check that its schedule
  // parameters line up with the TypeScript signature the JS side calls.
  const root = join(__dirname, '../..');

  it('takes the same schedule arguments in Kotlin as in the TypeScript interface', () => {
    const kotlin = readFileSync(
      join(
        root,
        'modules/rest-alarm/android/src/main/java/expo/modules/restalarm/RestAlarmModule.kt',
      ),
      'utf8',
    );
    const types = readFileSync(join(root, 'modules/rest-alarm/RestAlarm.types.ts'), 'utf8');

    const kotlinParams = kotlin.match(/AsyncFunction\("schedule"\)\s*\{([^]*?)->/)?.[1] ?? '';
    const tsParams = types.match(/schedule\(([^)]*)\)\s*:\s*Promise/)?.[1] ?? '';
    const names = (params: string) => [...params.matchAll(/(\w+)\s*:/g)].map(m => m[1]);

    assert.ok(names(kotlinParams).length > 0, 'Kotlin schedule parameters not found');
    assert.deepEqual(names(kotlinParams).slice(1), names(tsParams).slice(1));
    assert.equal(names(kotlinParams).length, names(tsParams).length);
  });
});

describe('Workout reminder native bridge', () => {
  const root = join(__dirname, '../..');
  const moduleDir = 'modules/rest-alarm/android/src/main';
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  const kotlin = read(`${moduleDir}/java/expo/modules/restalarm/RestAlarmModule.kt`);
  const types = read('modules/rest-alarm/RestAlarm.types.ts');
  const names = (params: string) => [...params.matchAll(/(\w+)\s*:/g)].map(m => m[1]);

  it('takes the same arguments in Kotlin as in the TypeScript interface', () => {
    for (const [fn, kind] of [
      ['canPostNotifications', 'Function'],
      ['requestPostNotifications', 'AsyncFunction'],
      ['scheduleReminders', 'AsyncFunction'],
      ['cancelReminders', 'AsyncFunction'],
    ] as const) {
      const declaration = new RegExp(
        `(?<!\\w)${kind}\\("${fn}"\\)\\s*(?:Coroutine\\s*)?\\{([^]*?)(?:->|\\n)`,
      );
      assert.ok(declaration.test(kotlin), `${fn} is not declared as ${kind} in RestAlarmModule.kt`);
      const kotlinParams = kotlin.match(declaration)?.[1] ?? '';
      const tsParams = types.match(new RegExp(`${fn}\\(([^)]*)\\)\\s*:`))?.[1];
      assert.notEqual(tsParams, undefined, `${fn} is missing from RestAlarm.types.ts`);
      assert.deepEqual(names(kotlinParams).slice(1), names(tsParams ?? '').slice(1), fn);
      assert.equal(names(kotlinParams).length, names(tsParams ?? '').length, fn);
    }
  });

  it('declares both permissions and both receivers as not exported in the module manifest', () => {
    const manifest = read(`${moduleDir}/AndroidManifest.xml`);
    assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/);
    assert.match(manifest, /android\.permission\.RECEIVE_BOOT_COMPLETED/);
    for (const receiver of ['ReminderReceiver', 'BootReceiver']) {
      const tag = manifest.match(
        new RegExp(`<receiver[^>]*expo\\.modules\\.restalarm\\.${receiver}[^>]*/?>`),
      )?.[0];
      assert.ok(tag, `${receiver} is not declared`);
      assert.match(tag, /android:exported="false"/);
    }
    assert.match(manifest, /android\.intent\.action\.BOOT_COMPLETED/);
  });

  it('keeps reminder ids apart from the rest alarm and uses immutable pending intents', () => {
    const rest = read(`${moduleDir}/java/expo/modules/restalarm/RestAlarm.kt`);
    const reminder = read(`${moduleDir}/java/expo/modules/restalarm/WorkoutReminder.kt`);
    const number = (source: string, name: string) =>
      Number(source.match(new RegExp(`${name}\\s*=\\s*(\\d+)`))?.[1]);
    const alarmBase = number(reminder, 'ALARM_REQUEST_CODE_BASE');
    const max = number(reminder, 'MAX_REMINDERS');
    const taken = [number(rest, 'REQUEST_CODE'), 7301, 7302];
    const used = [
      number(reminder, 'NOTIFICATION_ID'),
      number(reminder, 'OPEN_REQUEST_CODE'),
      alarmBase,
      alarmBase + max - 1,
    ];
    assert.ok(used.every(Number.isInteger), 'reminder ids not found');
    for (const id of used) assert.ok(!taken.includes(id), `id ${id} collides with the rest alarm`);
    assert.ok(!(taken[0] >= alarmBase && taken[0] < alarmBase + max));
    assert.equal((reminder.match(/FLAG_IMMUTABLE/g) ?? []).length >= 2, true);
    assert.doesNotMatch(reminder, /FLAG_MUTABLE/);
  });

  it('has the channel name in English and German resources', () => {
    const en = read(`${moduleDir}/res/values/strings.xml`);
    const de = read(`${moduleDir}/res/values-de/strings.xml`);
    for (const xml of [en, de]) assert.match(xml, /name="workout_reminders_channel_name"/);
    assert.notEqual(
      en.match(/channel_name">([^<]*)</)?.[1],
      de.match(/channel_name">([^<]*)</)?.[1],
    );
  });

  it('keeps the stored reminder set under one lock', () => {
    const reminder = read(`${moduleDir}/java/expo/modules/restalarm/WorkoutReminder.kt`);
    assert.match(reminder, /private val lock = Any\(\)/);
    for (const fn of ['schedule', 'cancel', 'rearm', 'onFired']) {
      const start = reminder.indexOf(`  fun ${fn}(`);
      assert.ok(start >= 0, `${fn} not found`);
      const end = reminder.indexOf('\n  }\n', start);
      assert.match(reminder.slice(start, end), /synchronized\(lock\)/, fn);
    }
  });

  /** The body of `fun name(` up to the end of its top-level block. */
  const body = (source: string, name: string) => {
    const start = source.indexOf(`fun ${name}(`);
    assert.ok(start >= 0, `${name} not found`);
    return source.slice(start, source.indexOf('\n  }\n', start));
  };

  it('arms reminders exactly only when the system already allows it, inexactly otherwise', () => {
    const reminder = read(`${moduleDir}/java/expo/modules/restalarm/WorkoutReminder.kt`);
    const rest = read(`${moduleDir}/java/expo/modules/restalarm/RestAlarm.kt`);
    // The shared check: always true below Android 12, the system's answer from Android 12 on.
    const check = body(rest, 'canScheduleExactAlarms');
    assert.match(check, /Build\.VERSION\.SDK_INT < Build\.VERSION_CODES\.S\) return true/);
    assert.match(check, /\.canScheduleExactAlarms\(\)/);

    const arm = body(reminder, 'arm');
    assert.match(arm, /RestAlarm\.canScheduleExactAlarms\(context\)/);
    const exactAt = arm.indexOf('setExactAndAllowWhileIdle(');
    assert.ok(exactAt >= 0, 'no exact call');
    const before = arm.slice(0, exactAt);
    assert.match(before, /if \(exactAllowed\)/, 'the exact call runs only when allowed');
    assert.match(before, /try \{\s*alarmManager\.$/, 'the exact call is inside a try');
    const after = arm.slice(exactAt);
    assert.match(after, /catch \(\w+: SecurityException\)/);
    assert.match(after, /setAndAllowWhileIdle\(/, 'the inexact call remains as the fallback');
  });

  it('never asks for the exact-alarm permission from the reminder path', () => {
    const sources = [
      read(`${moduleDir}/java/expo/modules/restalarm/WorkoutReminder.kt`),
      read(`${moduleDir}/java/expo/modules/restalarm/ReminderReceiver.kt`),
      read(`${moduleDir}/java/expo/modules/restalarm/BootReceiver.kt`),
      read('src/utils/workoutRemindersAndroid.ts'),
      ...['scheduleReminders', 'cancelReminders', 'requestPostNotifications'].map(fn =>
        kotlin.slice(
          kotlin.indexOf(`"${fn}"`),
          kotlin.indexOf('\n    }', kotlin.indexOf(`"${fn}"`)),
        ),
      ),
    ];
    for (const source of sources) {
      assert.doesNotMatch(source, /ACTION_REQUEST_SCHEDULE_EXACT_ALARM/);
      assert.doesNotMatch(source, /openExactAlarmSettings/);
      assert.doesNotMatch(source, /SCHEDULE_EXACT_ALARM/);
    }
  });

  it('drops a late reminder only once its day has passed', () => {
    const reminder = read(`${moduleDir}/java/expo/modules/restalarm/WorkoutReminder.kt`);
    assert.doesNotMatch(reminder, /STALE_AFTER_MS/);
    assert.match(body(reminder, 'onFired'), /sameLocalDay\(triggerAtMillis, now\)/);
    assert.match(body(reminder, 'sameLocalDay'), /ZoneId\.systemDefault\(\)/);
    assert.match(body(reminder, 'sameLocalDay'), /toLocalDate\(\)/);
  });

  it('removes a delivered reminder from the shade whenever the reminders are scheduled again', () => {
    const reminder = read(`${moduleDir}/java/expo/modules/restalarm/WorkoutReminder.kt`);
    const schedule = body(reminder, 'schedule');
    const locked = schedule.slice(schedule.indexOf('synchronized(lock)'));
    assert.match(locked, /\.cancel\(NOTIFICATION_ID\)/);
  });

  it('re-arms only on boot completion', () => {
    const boot = read(`${moduleDir}/java/expo/modules/restalarm/BootReceiver.kt`);
    assert.match(boot, /Intent\.ACTION_BOOT_COMPLETED/);
    assert.doesNotMatch(read(`${moduleDir}/AndroidManifest.xml`), /MY_PACKAGE_REPLACED/);
  });
});

describe('Firebase-free Android build', () => {
  const root = join(__dirname, '../..');

  it('excludes expo-notifications from Android autolinking', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    assert.deepEqual(pkg.expo?.autolinking?.android?.exclude, ['expo-notifications']);
  });

  it('imports expo-notifications only from the iOS implementation', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name)) files.push(path);
      }
    };
    walk(join(root, 'src'));
    walk(join(root, 'modules'));
    files.push(join(root, 'App.tsx'));

    const importers = files
      .filter(file => /['"]expo-notifications['"]/.test(readFileSync(file, 'utf8')))
      .map(file => relative(root, file));
    assert.deepEqual(importers.sort(), [
      'src/utils/restNotifications.ios.ts',
      'src/utils/workoutReminders.ios.ts',
    ]);
  });

  it('never asks for notification permission from the rest cue path, only from the reminders', () => {
    const rest = readFileSync(join(root, 'src/utils/restNotificationsAndroid.ts'), 'utf8');
    assert.doesNotMatch(rest, /PostNotifications/);
    const reminders = readFileSync(join(root, 'src/utils/workoutRemindersAndroid.ts'), 'utf8');
    assert.match(reminders, /requestPostNotifications/);
  });
});
