import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { act } from 'react-test-renderer';
import { I18nProvider, useI18n } from '../../src/i18n';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import { setErrorSink } from '../../src/utils/errorReporting';
import { render } from '../helpers/rendererHelpers';
import type { WorkoutReminderSyncInput } from '../../src/utils/workoutReminders';

installReactNativeMock();

// Real syncer wiring against an in-memory database and a recording platform scheduler.
const settingsTable: Record<string, string> = {};
let history: unknown[] = [];
let routines: unknown[] = [];
let failHistory = false;
const synced: WorkoutReminderSyncInput[] = [];
let supported = true;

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
    return 'scheduled';
  },
});

const { workoutReminderSyncer } =
  require('../../src/utils/workoutReminderSyncer') as typeof import('../../src/utils/workoutReminderSyncer');

function reset() {
  for (const key of Object.keys(settingsTable)) delete settingsTable[key];
  history = [];
  routines = [];
  failHistory = false;
  supported = true;
  synced.length = 0;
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

// --- the app-level hook ---------------------------------------------------------------------

const runs: Array<{ settings: unknown; programs: unknown; t: unknown }> = [];
const hookSettings = {
  loading: true,
  routinePrograms: {} as Record<string, unknown>,
  reminderSettings: { enabled: true, days: [2], hour: 8, minute: 0 },
};
mockModule('../../src/context/SettingsContext', { useSettings: () => hookSettings });
mockModule('../../src/utils/workoutReminderSyncer', {
  workoutReminderSyncer: {
    run: async (request: { settings: unknown; programs: unknown; t: unknown }) => {
      runs.push(request);
      return 'scheduled';
    },
  },
});

const { useWorkoutReminderSync } =
  require('../../src/hooks/useWorkoutReminderSync') as typeof import('../../src/hooks/useWorkoutReminderSync');

let setLocale: (locale: 'en' | 'de') => void = () => {};
function Harness() {
  setLocale = useI18n().setLocale;
  useWorkoutReminderSync();
  return null;
}

test('the hook waits for settings, syncs at start, and again for a new language or program', async () => {
  runs.length = 0;
  hookSettings.loading = true;
  hookSettings.routinePrograms = {};
  const element = () =>
    React.createElement(I18nProvider, {
      initialLocale: 'en',
      children: React.createElement(Harness),
    });
  const r = render(element());
  assert.equal(runs.length, 0, 'no sync while settings are loading');

  hookSettings.loading = false;
  act(() => r.update(element()));
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0].settings, hookSettings.reminderSettings);
  assert.equal(runs[0].programs, hookSettings.routinePrograms);
  assert.equal((runs[0].t as (key: string) => string)('reminders.title'), 'Time to train');

  act(() => r.update(element()));
  assert.equal(runs.length, 1, 'an unrelated re-render does not sync again');

  act(() => setLocale('de'));
  assert.equal(runs.length, 2);
  assert.equal((runs[1].t as (key: string) => string)('reminders.title'), 'Zeit fürs Training');

  hookSettings.routinePrograms = { PPL: {} };
  act(() => r.update(element()));
  assert.equal(runs.length, 3);
  assert.equal(runs[2].programs, hookSettings.routinePrograms);
});
