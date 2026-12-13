import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createReminderSyncer,
  type ReminderSyncContext,
  type ReminderSyncDeps,
} from '../../src/workout/reminderSync';
import type { WorkoutReminderSyncInput } from '../../src/utils/workoutReminders';
import type { ReminderSettings } from '../../src/workout/reminders';
import type { RoutinePrograms } from '../../src/workout/programs';

const ON: ReminderSettings = { enabled: true, days: [1], hour: 18, minute: 0 };
const NOW = new Date(2026, 11, 13, 10);

function harness(over: Partial<ReminderSyncDeps> = {}) {
  const events: string[] = [];
  const syncs: WorkoutReminderSyncInput[] = [];
  const reported: Array<[unknown, string]> = [];
  const contextCalls: Array<RoutinePrograms | undefined> = [];
  let stored = ON;
  let context: ReminderSyncContext = { trainedTodayKey: null, nextRoutineName: 'Push' };
  const deps: ReminderSyncDeps = {
    supported: () => true,
    sync: async input => {
      events.push('sync-start');
      syncs.push(input);
      await new Promise(resolve => setTimeout(resolve, 5));
      events.push('sync-end');
      return 'scheduled';
    },
    loadSettings: async () => stored,
    loadContext: async (_now, programs) => {
      contextCalls.push(programs);
      return context;
    },
    now: () => NOW,
    report: (error, scope) => reported.push([error, scope]),
    ...over,
  };
  return {
    syncer: createReminderSyncer(deps),
    events,
    syncs,
    reported,
    contextCalls,
    setStored: (next: ReminderSettings) => (stored = next),
    setContext: (next: ReminderSyncContext) => (context = next),
  };
}

test('a sync passes settings, time, trained-today and the up-next name to the platform', async () => {
  const h = harness();
  assert.equal(await h.syncer.run(), 'scheduled');
  assert.deepEqual(h.syncs, [
    {
      settings: ON,
      now: NOW,
      trainedTodayKey: null,
      nextRoutineName: 'Push',
      t: undefined,
      mayPrompt: undefined,
    },
  ]);
});

test('settings given by the caller win over the stored ones, and programs are handed on', async () => {
  const h = harness();
  const chosen = { ...ON, hour: 7 };
  const programs: RoutinePrograms = {};
  await h.syncer.run({ settings: chosen, programs });
  assert.equal(h.syncs[0].settings, chosen);
  assert.equal(h.contextCalls[0], programs);
});

test('after a finished workout, the key passed in replaces the one read from history', async () => {
  const h = harness();
  h.setContext({ trainedTodayKey: null, nextRoutineName: 'Pull' });
  await h.syncer.run({ trainedTodayKey: '2026-12-13' });
  assert.equal(h.syncs[0].trainedTodayKey, '2026-12-13');
  assert.equal(h.syncs[0].nextRoutineName, 'Pull');
});

test('a workout found in the history today skips today without any caller key', async () => {
  const h = harness();
  h.setContext({ trainedTodayKey: '2026-12-13' });
  await h.syncer.run();
  assert.equal(h.syncs[0].trainedTodayKey, '2026-12-13');
});

test('the translator is handed to the platform', async () => {
  const h = harness();
  const t = ((key: string) => key) as never;
  await h.syncer.run({ t });
  assert.equal(h.syncs[0].t, t);
});

test('with reminders off nothing is read from the history', async () => {
  const h = harness();
  h.setStored({ ...ON, enabled: false });
  await h.syncer.run();
  assert.equal(h.contextCalls.length, 0);
  assert.equal(h.syncs[0].trainedTodayKey, null);
  assert.equal(h.syncs[0].nextRoutineName, undefined);
});

test('an unsupported platform is answered before anything is read or scheduled', async () => {
  let loads = 0;
  const h = harness({
    supported: () => false,
    loadSettings: async () => {
      loads++;
      return ON;
    },
  });
  assert.equal(await h.syncer.run(), 'unsupported');
  assert.equal(loads, 0);
  assert.equal(h.syncs.length, 0);
});

test('overlapping syncs never interleave', async () => {
  const h = harness();
  const results = await Promise.all([h.syncer.run(), h.syncer.run(), h.syncer.run()]);
  assert.deepEqual(results, ['scheduled', 'scheduled', 'scheduled']);
  assert.deepEqual(h.events, ['sync-start', 'sync-end', 'sync-start', 'sync-end']);
});

test('a failing sync resolves to failed, is reported and does not stall the next one', async () => {
  let calls = 0;
  const boom = new Error('native failure');
  const h = harness({
    sync: async () => {
      calls++;
      if (calls === 1) throw boom;
      return 'cleared';
    },
  });
  const first = h.syncer.run();
  const second = h.syncer.run();
  assert.equal(await first, 'failed');
  assert.equal(await second, 'cleared');
  assert.deepEqual(h.reported, [[boom, 'reminders.sync']]);
});

test('a failing read of the history is reported as a failed sync, not thrown', async () => {
  const boom = new Error('db');
  const h = harness({
    loadContext: async () => {
      throw boom;
    },
  });
  assert.equal(await h.syncer.run(), 'failed');
  assert.deepEqual(h.reported, [[boom, 'reminders.sync']]);
  assert.equal(h.syncs.length, 0);
});

test('five rapid requests make two syncs, the second with the last request', async () => {
  const h = harness();
  const chosen = [7, 8, 9, 10, 11].map(hour => ({ ...ON, hour }));
  const results = await Promise.all(chosen.map(settings => h.syncer.run({ settings })));
  assert.deepEqual(results, Array(5).fill('scheduled'));
  assert.equal(h.syncs.length, 2);
  assert.equal(h.syncs[0].settings.hour, 7);
  assert.equal(h.syncs[1].settings.hour, 11);
  assert.deepEqual(h.events, ['sync-start', 'sync-end', 'sync-start', 'sync-end']);
});

test('a request made after the queue drained starts a fresh sync', async () => {
  const h = harness();
  await h.syncer.run();
  await h.syncer.run();
  assert.equal(h.syncs.length, 2);
});

test('the last outcome is remembered and listeners hear every change', async () => {
  let outcome: 'denied' | 'scheduled' = 'denied';
  const h = harness({ sync: async () => outcome });
  assert.equal(h.syncer.lastOutcome(), null);
  const heard: unknown[] = [];
  const unsubscribe = h.syncer.subscribe(value => heard.push(value));
  await h.syncer.run();
  assert.equal(h.syncer.lastOutcome(), 'denied');
  outcome = 'scheduled';
  await h.syncer.run();
  assert.deepEqual(heard, ['denied', 'scheduled']);
  unsubscribe();
  await h.syncer.run();
  assert.equal(heard.length, 2);
});

test('a throwing listener is reported and stops neither the other listeners nor later syncs', async () => {
  let outcome: 'denied' | 'scheduled' = 'denied';
  const h = harness({ sync: async () => outcome });
  const failure = new Error('listener broke');
  h.syncer.subscribe(() => {
    throw failure;
  });
  const heard: unknown[] = [];
  h.syncer.subscribe(value => heard.push(value));
  assert.equal(await h.syncer.run(), 'denied');
  outcome = 'scheduled';
  const second = await Promise.race([
    h.syncer.run(),
    new Promise(resolve => setImmediate(() => setImmediate(() => resolve('stalled')))),
  ]);
  assert.equal(second, 'scheduled', 'the second run still resolves');
  assert.deepEqual(heard, ['denied', 'scheduled']);
  assert.deepEqual(h.reported, [
    [failure, 'reminders.listener'],
    [failure, 'reminders.listener'],
  ]);
});

test('an unsupported platform leaves no outcome behind', async () => {
  const h = harness({ supported: () => false });
  await h.syncer.run();
  assert.equal(h.syncer.lastOutcome(), null);
});

test('a request without settings reads the stored ones when it runs, not when it was made', async () => {
  const h = harness();
  const first = h.syncer.run();
  const second = h.syncer.run();
  h.setStored({ ...ON, enabled: false });
  await Promise.all([first, second]);
  assert.equal(h.syncs.at(-1)!.settings.enabled, false);
});

test('mayPrompt is passed on, and a later plain request cannot take it from a waiting one', async () => {
  const h = harness();
  const chosen = { ...ON, hour: 7 };
  const running = h.syncer.run();
  const asked = h.syncer.run({ settings: chosen, mayPrompt: true });
  const foreground = h.syncer.run();
  await Promise.all([running, asked, foreground]);
  assert.equal(h.syncs[0].mayPrompt, undefined);
  assert.equal(h.syncs[1].mayPrompt, true);
  assert.equal(h.syncs[1].settings, chosen);
});

test('a plain request alone never asks for permission', async () => {
  const h = harness();
  await h.syncer.run({ settings: ON });
  assert.notEqual(h.syncs[0].mayPrompt, true);
});
