import assert from 'node:assert/strict';
import test from 'node:test';
import type { RestAlarmNativeModule } from '../../modules/rest-alarm/RestAlarm.types';
import { createAndroidWorkoutReminders } from '../../src/utils/workoutRemindersAndroid';
import { createReminderSyncer } from '../../src/workout/reminderSync';
import type { ReminderSettings } from '../../src/workout/reminders';

const NOW = new Date(2026, 11, 13, 10);
const A1: ReminderSettings = { enabled: true, days: [1, 3], hour: 18, minute: 0 };
const A2: ReminderSettings = { ...A1, hour: 19, minute: 30 };

// The real syncer and the real Android wrapper around a fake native module. `answer` settles the
// permission dialog; `releaseLoad` lets the first sync finish reading the history.
function setup() {
  const log: string[] = [];
  const scheduled: number[][] = [];
  let stored: ReminderSettings = A1;
  let notices = 0;
  let answer!: (granted: boolean) => void;
  let granted = false;
  let releaseLoad!: () => void;
  const loadGate = new Promise<void>(resolve => {
    releaseLoad = resolve;
  });
  let firstLoad = true;
  const native: RestAlarmNativeModule = {
    canScheduleExactAlarms: () => true,
    openExactAlarmSettings: () => true,
    schedule: async () => true,
    cancel: async () => {},
    canPostNotifications: () => granted,
    requestPostNotifications: () =>
      new Promise<boolean>(resolve => {
        log.push('request');
        answer = value => {
          granted = value;
          resolve(value);
        };
      }),
    scheduleReminders: async times => {
      log.push('schedule');
      scheduled.push(times);
      return true;
    },
    cancelReminders: async () => {
      log.push('cancel');
    },
  };
  const syncer = createReminderSyncer({
    supported: () => true,
    sync: createAndroidWorkoutReminders(native).syncWorkoutReminders,
    loadSettings: async () => stored,
    loadContext: async () => {
      if (firstLoad) {
        firstLoad = false;
        await loadGate;
      }
      return { trainedTodayKey: null };
    },
    now: () => NOW,
    report: () => {},
  });
  // What SettingsContext.setReminderSettings does around a sync.
  async function change(next: ReminderSettings) {
    stored = next;
    const outcome = await syncer.run({ settings: next, mayPrompt: true });
    if (outcome === 'denied' && stored.enabled) {
      stored = { ...stored, enabled: false };
      notices += 1;
    }
    return outcome;
  }
  const tick = () => new Promise(resolve => setImmediate(resolve));
  return {
    log,
    scheduled,
    syncer,
    change,
    tick,
    releaseLoad: () => releaseLoad(),
    answer: (value: boolean) => answer(value),
    stored: () => stored,
    notices: () => notices,
    requests: () => log.filter(entry => entry === 'request').length,
  };
}

test('a refusal also answers the change queued behind it: one dialog, one notice, nothing scheduled', async () => {
  const h = setup();
  const first = h.change(A1);
  await h.tick();
  const second = h.change(A2);
  h.releaseLoad();
  await h.tick();
  h.answer(false);
  const outcomes = await Promise.all([first, second]);
  assert.equal(h.requests(), 1);
  assert.equal(h.log.includes('schedule'), false);
  assert.equal(h.log.at(-1), 'cancel');
  assert.equal(h.notices(), 1);
  assert.deepEqual(h.stored(), { ...A2, enabled: false });
  assert.notEqual(h.syncer.lastOutcome(), 'scheduled');
  assert.equal(outcomes.includes('scheduled'), false);
});

test('when the first dialog is allowed, the queued change schedules with its own time', async () => {
  const h = setup();
  const first = h.change(A1);
  await h.tick();
  const second = h.change(A2);
  h.releaseLoad();
  await h.tick();
  h.answer(true);
  await Promise.all([first, second]);
  assert.equal(h.requests(), 1);
  assert.equal(h.scheduled.length, 2);
  assert.equal(h.scheduled[1][0], new Date(2026, 11, 14, 19, 30).getTime());
  assert.equal(h.stored().enabled, true);
  assert.equal(h.notices(), 0);
  assert.equal(h.syncer.lastOutcome(), 'scheduled');
});

test('after a refusal was delivered, switching on again prompts again', async () => {
  const h = setup();
  const first = h.change(A1);
  await h.tick();
  h.releaseLoad();
  await h.tick();
  h.answer(false);
  await first;
  const again = h.change(A2);
  await h.tick();
  assert.equal(h.requests(), 2);
  h.answer(true);
  assert.equal(await again, 'scheduled');
});
