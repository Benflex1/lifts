import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import { setErrorSink } from '../../src/utils/errorReporting';
import type { WorkoutReminderSyncInput } from '../../src/utils/workoutReminders';

installReactNativeMock();

// Real syncer wiring against an in-memory database and a recording platform scheduler.
const settingsTable: Record<string, string> = {};
let history: unknown[] = [];
let routines: unknown[] = [];
let failHistory = false;
const synced: WorkoutReminderSyncInput[] = [];
let supported = true;
// What the platform has pending: each sync replaces it, as both platform files do.
let pending: string[] = [];

mockModule('../../src/database/db', {
  getSetting: async (key: string) => settingsTable[key] ?? null,
  getWorkoutHistory: async () => {
    if (failHistory) throw new Error('db down');
    return history;
  },
  getRoutines: async () => routines,
});
mockModule('../../src/utils/workoutReminders', {
  workoutRemindersSupported: () => supported,
  syncWorkoutReminders: async (input: WorkoutReminderSyncInput) => {
    synced.push(input);
    const { remindersToSchedule } =
      require('../../src/workout/reminders') as typeof import('../../src/workout/reminders');
    pending = remindersToSchedule(input.settings, input.now, input.trainedTodayKey).map(toDateKey);
    return 'scheduled';
  },
});

const { workoutReminderSyncer, setWorkoutRunning } =
  require('../../src/utils/workoutReminderSyncer') as typeof import('../../src/utils/workoutReminderSyncer');
const { toDateKey } =
  require('../../src/workout/body-weight') as typeof import('../../src/workout/body-weight');

function reset() {
  for (const key of Object.keys(settingsTable)) delete settingsTable[key];
  history = [];
  routines = [];
  failHistory = false;
  supported = true;
  synced.length = 0;
  pending = [];
}

const routine = (id: string, name: string) => ({
  id,
  name,
  folderName: 'PPL',
  createdAt: `2026-01-0${id}`,
  exercises: [],
});
const PROGRAMS = {
  PPL: { folderName: 'PPL', routineIds: ['1', '2'], startedAt: '2026-01-01T00:00:00.000Z' },
};

test('the syncer reads the stored settings, today from history and the up-next routine', async () => {
  reset();
  settingsTable.workout_reminders = JSON.stringify({
    enabled: true,
    days: [1],
    hour: 6,
    minute: 15,
  });
  settingsTable.routine_programs = JSON.stringify(PROGRAMS);
  routines = [routine('1', 'Push'), routine('2', 'Pull')];
  const now = new Date();
  history = [
    {
      id: 'w1',
      name: 'Push',
      routineId: '1',
      gymId: 'g',
      startTime: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 1).toISOString(),
      endTime: now.toISOString(),
      durationSeconds: 1,
      totalVolumeKg: 0,
      totalSets: 0,
      exerciseNames: [],
    },
  ];
  assert.equal(await workoutReminderSyncer.run(), 'scheduled');
  const input = synced[0];
  assert.deepEqual(input.settings, { enabled: true, days: [1], hour: 6, minute: 15 });
  const pad = (n: number) => String(n).padStart(2, '0');
  assert.equal(
    input.trainedTodayKey,
    `${input.now.getFullYear()}-${pad(input.now.getMonth() + 1)}-${pad(input.now.getDate())}`,
  );
  assert.equal(input.nextRoutineName, 'Pull');
});

test('programs handed in by the caller are used instead of the stored ones', async () => {
  reset();
  settingsTable.workout_reminders = JSON.stringify({
    enabled: true,
    days: [1],
    hour: 6,
    minute: 0,
  });
  routines = [routine('1', 'Push'), routine('2', 'Pull')];
  await workoutReminderSyncer.run({ programs: PROGRAMS });
  assert.equal(synced[0].nextRoutineName, 'Push');
  assert.equal(synced[0].trainedTodayKey, null);
});

test('a history failure is reported through error reporting and resolves to failed', async () => {
  reset();
  settingsTable.workout_reminders = JSON.stringify({
    enabled: true,
    days: [1],
    hour: 6,
    minute: 0,
  });
  failHistory = true;
  const reports: Array<[string, string]> = [];
  setErrorSink((error, context) => reports.push([error.message, context.scope]));
  try {
    assert.equal(await workoutReminderSyncer.run(), 'failed');
  } finally {
    setErrorSink(null);
  }
  assert.deepEqual(reports, [['db down', 'reminders.sync']]);
  assert.equal(synced.length, 0);
});

test('while a workout runs, today counts as trained even before it is in the history', async () => {
  reset();
  settingsTable.workout_reminders = JSON.stringify({
    enabled: true,
    days: [1],
    hour: 6,
    minute: 0,
  });
  setWorkoutRunning(true);
  try {
    await workoutReminderSyncer.run();
    const now = synced[0].now;
    assert.equal(synced[0].trainedTodayKey, toDateKey(now));
    setWorkoutRunning(false);
    await workoutReminderSyncer.run();
    assert.equal(synced[1].trainedTodayKey, null);
  } finally {
    setWorkoutRunning(false);
  }
});

test('an unsupported platform schedules nothing, whatever asks', async () => {
  reset();
  supported = false;
  settingsTable.workout_reminders = JSON.stringify({
    enabled: true,
    days: [1],
    hour: 6,
    minute: 0,
  });
  assert.equal(await workoutReminderSyncer.run(), 'unsupported');
  assert.equal(synced.length, 0);
});

test('finishing a workout ends with no reminder left for today, whichever sync runs last', async t => {
  // Monday 14 December 2026, 10:00 local, with a daily reminder at 18:00 still ahead today.
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 14, 10).getTime() });
  t.after(() => mock.timers.reset());
  const workoutToday = {
    id: 'w1',
    name: 'Push',
    gymId: 'g',
    startTime: new Date(2026, 11, 14, 9).toISOString(),
    endTime: new Date(2026, 11, 14, 9, 55).toISOString(),
    durationSeconds: 3300,
    totalVolumeKg: 0,
    totalSets: 0,
    exerciseNames: [],
  };
  const daily = JSON.stringify({ enabled: true, days: [0, 1, 2, 3, 4, 5, 6], hour: 18, minute: 0 });

  // The finish path: the plain sync (the workout has just ended), then the one with today's key.
  reset();
  settingsTable.workout_reminders = daily;
  await workoutReminderSyncer.run();
  assert.ok(pending.includes('2026-12-14'), 'today was pending before the finish');
  // The key alone drops today, even before the saved workout shows up in the history read.
  await workoutReminderSyncer.run({ trainedTodayKey: toDateKey(new Date()) });
  assert.equal(pending.includes('2026-12-14'), false);
  assert.equal(pending[0], '2026-12-15');

  // The other order: a plain sync after the finished workout is in the history keeps today out.
  reset();
  settingsTable.workout_reminders = daily;
  history = [workoutToday];
  await workoutReminderSyncer.run({ trainedTodayKey: toDateKey(new Date()) });
  await workoutReminderSyncer.run();
  assert.equal(pending.includes('2026-12-14'), false);
  assert.equal(synced.length, 2);
});
