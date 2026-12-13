import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';
import { createDialogRecorder, en, installDialogMock } from '../helpers/testDoubles';
import type { SettingsContextType } from '../../src/context/SettingsContext';

// Drives the real SettingsProvider. Only the settings table, the dialogs, the health bridge and
// the haptics module are replaced, so assertions are about what was stored, what the context
// exposes afterwards and which error dialog was raised.

installReactNativeMock({
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios ?? o.default },
});

const store: Record<string, string> = {};
const writes: [string, string][] = [];
const dialogs = createDialogRecorder();
const notices = dialogs.notices;
installDialogMock(dialogs);
let failKey: string | null = null;
const hapticsApplied: boolean[] = [];
let retryCalls = 0;
let healthProvider: unknown = null;

mockModule('../../src/database/db', {
  getSetting: async (key: string) => store[key] ?? null,
  setSetting: async (key: string, value: string) => {
    if (key === failKey) throw new Error('disk full');
    writes.push([key, value]);
    store[key] = value;
  },
});
mockModule('../../src/health', {
  getPlatformHealthProvider: async () => healthProvider,
  retryPendingHealthSyncs: async () => {
    retryCalls++;
  },
});
mockModule('../../src/utils/haptics', {
  setHapticsEnabled: (value: boolean) => {
    hapticsApplied.push(value);
  },
});

const syncRequests: unknown[] = [];
let syncOutcome: string = 'scheduled';
let syncGate: Promise<void> | null = null;
let lastOutcome: string | null = null;
const outcomeListeners = new Set<(outcome: string | null) => void>();
mockModule('../../src/utils/workoutReminderSyncer', {
  workoutReminderSyncer: {
    run: async (request: unknown) => {
      syncRequests.push(request);
      if (syncGate) await syncGate;
      return syncOutcome;
    },
    lastOutcome: () => lastOutcome,
    subscribe: (listener: (outcome: string | null) => void) => {
      outcomeListeners.add(listener);
      return () => outcomeListeners.delete(listener);
    },
  },
});

const { SettingsProvider, useSettings } =
  require('../../src/context/SettingsContext') as typeof import('../../src/context/SettingsContext');
const { currentOneRmFormula } =
  require('../../src/utils/calculator') as typeof import('../../src/utils/calculator');
const { renderHook, act } = loadRNTL();

function reset(seed: Record<string, string> = {}) {
  for (const k of Object.keys(store)) delete store[k];
  Object.assign(store, seed);
  writes.length = 0;
  dialogs.reset();
  hapticsApplied.length = 0;
  failKey = null;
  retryCalls = 0;
  healthProvider = null;
  syncRequests.length = 0;
  syncOutcome = 'scheduled';
  syncGate = null;
  lastOutcome = null;
  outcomeListeners.clear();
}

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(SettingsProvider, null, children);

async function provider() {
  const hook = await renderHook(() => useSettings(), { wrapper });
  // The mocked settings table answers from memory, so a few turns of the event loop hydrate it.
  for (let turn = 0; turn < 20 && hook.result.current.loading; turn++) {
    await act(async () => {
      await new Promise(resolve => setImmediate(resolve));
    });
  }
  assert.equal(hook.result.current.loading, false, 'settings did not finish hydrating');
  return hook;
}

test('with nothing stored the settings take their defaults and loading ends', async () => {
  reset();
  const { result } = await provider();
  const s = result.current;
  assert.equal(s.loading, false);
  assert.equal(s.unit, 'kg');
  assert.equal(s.gymTrackingEnabled, true);
  assert.equal(s.healthSyncEnabled, false);
  assert.equal(s.remoteImagesEnabled, true);
  assert.equal(s.trackingTypesEnabled, false);
  assert.deepEqual(s.trackingTypeOverrides, {});
  assert.equal(s.overloadEnabled, true);
  assert.deepEqual(s.routinePrograms, {});
  assert.equal(s.bodyWeightEnabled, false);
  assert.equal(s.showRpeColumn, false);
  assert.equal(s.defaultRestSeconds, 0);
  assert.equal(s.hapticsEnabled, true);
  assert.equal(s.oneRmFormula, 'average');
  assert.equal(s.weekStart, 'monday');
  assert.equal(s.localePreference, 'system');
  assert.equal(s.restSoundEnabled, false);
  assert.deepEqual(s.stickyNotes, {});
  assert.deepEqual(s.favouriteExerciseIds, []);
  assert.deepEqual(s.exerciseUnits, {});
  assert.deepEqual(s.exerciseGoals, {});
  assert.deepEqual(s.customBars, []);
  assert.equal(retryCalls, 0);
});

test('stored values are read back, and a stored health sync retries pending syncs', async () => {
  reset({
    unit: 'lb',
    gym_tracking_enabled: 'false',
    health_sync_enabled: 'true',
    remote_exercise_images: 'false',
    tracking_types_enabled: 'true',
    exercise_tracking_types: JSON.stringify({ plank: 'duration' }),
    progressive_overload_enabled: 'false',
    routine_programs: JSON.stringify({
      PPL: { routineIds: ['a', 'b'], startedAt: '2026-12-01T00:00:00.000Z' },
    }),
    body_weight_enabled: 'true',
    show_rpe_column: 'true',
    default_rest_seconds: '90',
    haptics_enabled: 'false',
    one_rm_formula: 'epley',
    locale: 'de',
    week_start: 'sunday',
    rest_sound_enabled: 'true',
    exercise_sticky_notes: JSON.stringify({ squat: 'seat 4' }),
    favorite_exercises: JSON.stringify(['squat']),
    exercise_units: JSON.stringify({ squat: 'kg' }),
  });
  const { result } = await provider();
  const s = result.current;
  assert.equal(s.unit, 'lb');
  assert.equal(s.gymTrackingEnabled, false);
  assert.equal(s.healthSyncEnabled, true);
  assert.equal(s.remoteImagesEnabled, false);
  assert.equal(s.trackingTypesEnabled, true);
  assert.deepEqual(s.trackingTypeOverrides, { plank: 'duration' });
  assert.equal(s.overloadEnabled, false);
  assert.deepEqual(s.routinePrograms.PPL.routineIds, ['a', 'b']);
  assert.equal(s.bodyWeightEnabled, true);
  assert.equal(s.showRpeColumn, true);
  assert.equal(s.defaultRestSeconds, 90);
  assert.equal(s.hapticsEnabled, false);
  assert.equal(s.oneRmFormula, 'epley');
  assert.equal(s.localePreference, 'de');
  assert.equal(s.weekStart, 'sunday');
  assert.equal(s.restSoundEnabled, true);
  assert.deepEqual(s.stickyNotes, { squat: 'seat 4' });
  assert.deepEqual(s.favouriteExerciseIds, ['squat']);
  assert.deepEqual(s.exerciseUnits, { squat: 'kg' });
  assert.equal(retryCalls, 1);
  assert.equal(currentOneRmFormula(), 'epley');
  assert.equal(hapticsApplied.at(-1), false);
});

test('corrupt stored values fall back to the defaults instead of failing', async () => {
  reset({
    unit: 'stone',
    default_rest_seconds: '99999',
    one_rm_formula: 'magic',
    locale: 'fr',
    week_start: 'friday',
    routine_programs: '{not json',
    exercise_tracking_types: '[1,2',
    favorite_exercises: '"x"',
    exercise_sticky_notes: 'null',
    exercise_units: '7',
    exercise_goals: '{',
    custom_bars: 'oops',
  });
  const { result } = await provider();
  const s = result.current;
  assert.equal(s.loading, false);
  assert.equal(s.unit, 'kg');
  assert.equal(s.defaultRestSeconds, 0);
  assert.equal(s.oneRmFormula, 'average');
  assert.equal(s.localePreference, 'system');
  assert.equal(s.weekStart, 'monday');
  assert.deepEqual(s.routinePrograms, {});
  assert.deepEqual(s.trackingTypeOverrides, {});
  assert.deepEqual(s.favouriteExerciseIds, []);
  assert.deepEqual(s.stickyNotes, {});
  assert.deepEqual(s.exerciseUnits, {});
  assert.deepEqual(s.exerciseGoals, {});
  assert.deepEqual(s.customBars, []);
});

test('a failing settings read ends loading and keeps the defaults', async () => {
  reset();
  const original = require('../../src/database/db') as { getSetting: unknown };
  const real = original.getSetting;
  original.getSetting = async () => {
    throw new Error('db unavailable');
  };
  try {
    const { result } = await provider();
    assert.equal(result.current.loading, false);
    assert.equal(result.current.unit, 'kg');
    assert.equal(result.current.gymTrackingEnabled, true);
  } finally {
    original.getSetting = real;
  }
});

type Setter = {
  name: string;
  key: string;
  call: (s: SettingsContextType) => Promise<void>;
  stored: string;
  read: (s: SettingsContextType) => unknown;
  expected: unknown;
  initial: unknown;
  failure: string;
};

const SETTERS: Setter[] = [
  {
    name: 'unit',
    key: 'unit',
    call: s => s.setUnit('lb'),
    stored: 'lb',
    read: s => s.unit,
    expected: 'lb',
    initial: 'kg',
    failure: 'Failed to save weight unit setting.',
  },
  {
    name: 'gym tracking',
    key: 'gym_tracking_enabled',
    call: s => s.setGymTrackingEnabled(false),
    stored: 'false',
    read: s => s.gymTrackingEnabled,
    expected: false,
    initial: true,
    failure: 'Failed to save gym tracking setting.',
  },
  {
    name: 'remote images',
    key: 'remote_exercise_images',
    call: s => s.setRemoteImagesEnabled(false),
    stored: 'false',
    read: s => s.remoteImagesEnabled,
    expected: false,
    initial: true,
    failure: 'Failed to save exercise photo setting.',
  },
  {
    name: 'tracking types',
    key: 'tracking_types_enabled',
    call: s => s.setTrackingTypesEnabled(true),
    stored: 'true',
    read: s => s.trackingTypesEnabled,
    expected: true,
    initial: false,
    failure: 'Failed to save exercise tracking setting.',
  },
  {
    name: 'progressive overload',
    key: 'progressive_overload_enabled',
    call: s => s.setOverloadEnabled(false),
    stored: 'false',
    read: s => s.overloadEnabled,
    expected: false,
    initial: true,
    failure: 'Failed to save next-target setting.',
  },
  {
    name: 'body weight',
    key: 'body_weight_enabled',
    call: s => s.setBodyWeightEnabled(true),
    stored: 'true',
    read: s => s.bodyWeightEnabled,
    expected: true,
    initial: false,
    failure: 'Failed to save body weight setting.',
  },
  {
    name: 'RPE column',
    key: 'show_rpe_column',
    call: s => s.setShowRpeColumn(true),
    stored: 'true',
    read: s => s.showRpeColumn,
    expected: true,
    initial: false,
    failure: 'Failed to save the RPE column setting.',
  },
  {
    name: 'default rest',
    key: 'default_rest_seconds',
    call: s => s.setDefaultRestSeconds(120),
    stored: '120',
    read: s => s.defaultRestSeconds,
    expected: 120,
    initial: 0,
    failure: 'Failed to save the default rest timer.',
  },
  {
    name: 'haptics',
    key: 'haptics_enabled',
    call: s => s.setHapticsEnabled(false),
    stored: 'false',
    read: s => s.hapticsEnabled,
    expected: false,
    initial: true,
    failure: 'Failed to save the haptic feedback setting.',
  },
  {
    name: '1RM formula',
    key: 'one_rm_formula',
    call: s => s.setOneRmFormula('brzycki'),
    stored: 'brzycki',
    read: s => s.oneRmFormula,
    expected: 'brzycki',
    initial: 'average',
    failure: 'Failed to save the 1RM formula.',
  },
  {
    name: 'week start',
    key: 'week_start',
    call: s => s.setWeekStart('sunday'),
    stored: 'sunday',
    read: s => s.weekStart,
    expected: 'sunday',
    initial: 'monday',
    failure: 'Failed to save the first day of the week.',
  },
  {
    name: 'language',
    key: 'locale',
    call: s => s.setLocalePreference('de'),
    stored: 'de',
    read: s => s.localePreference,
    expected: 'de',
    initial: 'system',
    failure: 'Failed to save the language.',
  },
  {
    name: 'rest sound',
    key: 'rest_sound_enabled',
    call: s => s.setRestSoundEnabled(true),
    stored: 'true',
    read: s => s.restSoundEnabled,
    expected: true,
    initial: false,
    failure: 'Failed to save the rest end sound setting.',
  },
];

for (const spec of SETTERS) {
  test(`${spec.name}: the setter stores ${spec.key} and the context follows`, async () => {
    reset();
    const { result } = await provider();
    assert.deepEqual(spec.read(result.current), spec.initial);
    await act(async () => {
      await spec.call(result.current);
    });
    assert.deepEqual(writes, [[spec.key, spec.stored]]);
    assert.deepEqual(spec.read(result.current), spec.expected);
    assert.equal(notices.length, 0);
  });

  test(`${spec.name}: a failed save restores the value, raises the error dialog and rejects`, async () => {
    reset();
    const { result } = await provider();
    failKey = spec.key;
    await act(async () => {
      await assert.rejects(spec.call(result.current), /disk full/);
    });
    assert.deepEqual(spec.read(result.current), spec.initial);
    assert.equal(writes.length, 0);
    assert.deepEqual(notices, [{ title: 'Settings Error', message: `${spec.failure}\ndisk full` }]);
  });
}

test('turning haptics off and picking a formula reach the modules that use them', async () => {
  reset();
  const { result } = await provider();
  await act(async () => {
    await result.current.setHapticsEnabled(false);
    await result.current.setOneRmFormula('brzycki');
  });
  assert.equal(hapticsApplied.at(-1), false);
  assert.equal(currentOneRmFormula(), 'brzycki');
});

test('per-exercise setters store sorted records and toggling a favourite twice removes it', async () => {
  reset();
  const { result } = await provider();
  await act(async () => {
    await result.current.setStickyNote('squat', '  seat 4  ');
    await result.current.toggleFavouriteExercise('squat');
    await result.current.toggleFavouriteExercise('curl');
    await result.current.toggleFavouriteExercise('squat');
    await result.current.setExerciseUnit('squat', 'lb');
    await result.current.setExerciseGoal('squat', {
      targetKg: 150,
      metric: 'weight',
      createdAt: '2026-12-13T10:00:00.000Z',
    } as never);
  });
  assert.deepEqual(result.current.stickyNotes, { squat: 'seat 4' });
  assert.deepEqual(result.current.favouriteExerciseIds, ['curl']);
  assert.deepEqual(result.current.exerciseUnits, { squat: 'lb' });
  assert.equal(result.current.exerciseGoals.squat.targetKg, 150);
  assert.equal(store.exercise_sticky_notes, JSON.stringify({ squat: 'seat 4' }));
  assert.equal(store.favorite_exercises, JSON.stringify(['curl']));
  await act(async () => {
    await result.current.setExerciseUnit('squat', null);
    await result.current.setExerciseGoal('squat', null);
    await result.current.setStickyNote('squat', '   ');
  });
  assert.deepEqual(result.current.exerciseUnits, {});
  assert.deepEqual(result.current.exerciseGoals, {});
  assert.deepEqual(result.current.stickyNotes, {});
  assert.equal(store.exercise_units, '{}');
});

test('custom bars are changed against the stored list', async () => {
  reset();
  const { result } = await provider();
  await act(async () => {
    await result.current.updateCustomBars(() => [{ id: 'b1', name: 'Safety squat', weightKg: 25 }]);
  });
  assert.deepEqual(JSON.parse(store.custom_bars), [
    { id: 'b1', name: 'Safety squat', weightKg: 25 },
  ]);
  assert.equal(result.current.customBars.length, 1);
  store.custom_bars = JSON.stringify([
    { id: 'b1', name: 'Safety squat', weightKg: 25 },
    { id: 'b2', name: 'Trap bar', weightKg: 20 },
  ]);
  await act(async () => {
    await result.current.updateCustomBars(bars => bars.filter(bar => bar.id !== 'b1'));
  });
  assert.deepEqual(
    JSON.parse(store.custom_bars).map((bar: { id: string }) => bar.id),
    ['b2'],
    'a bar merged in by a restore is kept',
  );
});

test('updateRoutinePrograms applies the change to the stored programs and saves them', async () => {
  reset({
    routine_programs: JSON.stringify({
      PPL: { routineIds: ['a'], startedAt: '2026-12-01T00:00:00.000Z' },
    }),
  });
  const { result } = await provider();
  store.routine_programs = JSON.stringify({
    PPL: { routineIds: ['a'], startedAt: '2026-12-01T00:00:00.000Z' },
    Upper: { routineIds: ['z'], startedAt: '2026-12-02T00:00:00.000Z' },
  });
  await act(async () => {
    await result.current.updateRoutinePrograms(programs => ({
      ...programs,
      PPL: { ...programs.PPL, routineIds: ['a', 'b'] },
    }));
  });
  const saved = JSON.parse(store.routine_programs);
  assert.deepEqual(saved.PPL.routineIds, ['a', 'b']);
  assert.deepEqual(saved.Upper.routineIds, ['z'], 'a program restored since launch is kept');
  assert.deepEqual(result.current.routinePrograms.PPL.routineIds, ['a', 'b']);
});

test('a failed rotation save restores the programs and raises the error dialog', async () => {
  reset();
  const { result } = await provider();
  failKey = 'routine_programs';
  await act(async () => {
    await assert.rejects(
      result.current.updateRoutinePrograms(() => ({
        PPL: { folderName: 'PPL', routineIds: ['a'], startedAt: '2026-12-01T00:00:00.000Z' },
      })),
      /disk full/,
    );
  });
  assert.deepEqual(result.current.routinePrograms, {});
  assert.deepEqual(notices, [
    { title: 'Settings Error', message: 'Failed to save the rotation.\ndisk full' },
  ]);
});

test('choosing a tracking type for an exercise keeps overrides stored by a restore', async () => {
  reset();
  const { result } = await provider();
  store.exercise_tracking_types = JSON.stringify({ plank: 'duration' });
  await act(async () => {
    await result.current.setExerciseTrackingType('run', 'distance_duration');
  });
  assert.deepEqual(JSON.parse(store.exercise_tracking_types), {
    plank: 'duration',
    run: 'distance_duration',
  });
  assert.deepEqual(result.current.trackingTypeOverrides, {
    plank: 'duration',
    run: 'distance_duration',
  });
});

test('a failed tracking type save restores the overrides and raises the error dialog', async () => {
  reset({ exercise_tracking_types: JSON.stringify({ plank: 'duration' }) });
  const { result } = await provider();
  failKey = 'exercise_tracking_types';
  await act(async () => {
    await assert.rejects(result.current.setExerciseTrackingType('run', 'duration'), /disk full/);
  });
  assert.deepEqual(result.current.trackingTypeOverrides, { plank: 'duration' });
  assert.equal(notices[0].message, 'Failed to save how this exercise is tracked.\ndisk full');
});

test('enabling health sync asks the provider for permission, saves, and retries pending syncs', async () => {
  reset();
  healthProvider = {
    id: 'healthkit',
    isAvailable: async () => true,
    requestWriteAuthorization: async () => 'granted',
  };
  const { result } = await provider();
  await act(async () => {
    await result.current.setHealthSyncEnabled(true);
  });
  assert.equal(result.current.healthSyncEnabled, true);
  assert.deepEqual(writes, [['health_sync_enabled', 'true']]);
  assert.equal(retryCalls, 1);
  await act(async () => {
    await result.current.setHealthSyncEnabled(false);
  });
  assert.equal(result.current.healthSyncEnabled, false);
  assert.deepEqual(writes.at(-1), ['health_sync_enabled', 'false']);
});

test('denied health permission leaves sync off and offers to open the system settings', async () => {
  reset();
  let opened = 0;
  healthProvider = {
    id: 'healthkit',
    isAvailable: async () => true,
    requestWriteAuthorization: async () => 'denied',
    openPermissionSettings: () => {
      opened++;
    },
  };
  const { result } = await provider();
  await act(async () => {
    await assert.rejects(result.current.setHealthSyncEnabled(true));
  });
  assert.equal(result.current.healthSyncEnabled, false);
  assert.equal(writes.length, 0);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].message, 'Health sync permission was denied or is unavailable.');
  assert.equal(notices[0].action?.label, 'Open Settings');
  (notices[0].action as unknown as { onPress: () => void }).onPress();
  assert.equal(opened, 1);
});

const REMINDERS_ON = { enabled: true, days: [1, 3], hour: 7, minute: 30 };

test('reminders default to off and read back what is stored', async () => {
  reset();
  assert.deepEqual((await provider()).result.current.reminderSettings, {
    enabled: false,
    days: [],
    hour: 18,
    minute: 0,
  });
  reset({ workout_reminders: JSON.stringify(REMINDERS_ON) });
  assert.deepEqual((await provider()).result.current.reminderSettings, REMINDERS_ON);
});

test('saving reminders stores them, then schedules with those settings and the translator', async () => {
  reset();
  const { result } = await provider();
  await act(async () => {
    await result.current.setReminderSettings(REMINDERS_ON);
  });
  assert.deepEqual(JSON.parse(store.workout_reminders), REMINDERS_ON);
  assert.deepEqual(result.current.reminderSettings, REMINDERS_ON);
  assert.equal(syncRequests.length, 1);
  const request = syncRequests[0] as {
    settings: unknown;
    mayPrompt?: boolean;
    t: (key: string) => string;
  };
  assert.deepEqual(request.settings, REMINDERS_ON);
  assert.equal(request.mayPrompt, true, 'a settings change may ask for permission');
  assert.equal(request.t('reminders.title'), 'Time to train');
  assert.equal(notices.length, 0);
});

test('when notifications are denied, reminders are saved as off and the person is told', async () => {
  reset();
  syncOutcome = 'denied';
  const { result } = await provider();
  await act(async () => {
    await result.current.setReminderSettings(REMINDERS_ON);
  });
  assert.deepEqual(JSON.parse(store.workout_reminders), { ...REMINDERS_ON, enabled: false });
  assert.equal(result.current.reminderSettings.enabled, false);
  assert.deepEqual(result.current.reminderSettings.days, [1, 3]);
  assert.deepEqual(notices, [
    { title: en('reminders.deniedTitle'), message: en('reminders.deniedMessage') },
  ]);
});

test('a failed save raises the error dialog and schedules nothing', async () => {
  reset();
  failKey = 'workout_reminders';
  const { result } = await provider();
  await act(async () => {
    await assert.rejects(result.current.setReminderSettings(REMINDERS_ON), /disk full/);
  });
  assert.equal(syncRequests.length, 0);
  assert.equal(result.current.reminderSettings.enabled, false);
  assert.equal(notices.length, 1);
  assert.match(notices[0].message ?? '', /Could not save the workout reminders/);
});

test('a denial switches reminders off from the newest stored choice, and says so once', async () => {
  reset();
  syncOutcome = 'denied';
  let release!: () => void;
  syncGate = new Promise<void>(resolve => {
    release = resolve;
  });
  const { result } = await provider();
  const newer = { enabled: true, days: [2, 4], hour: 9, minute: 45 };
  let first!: Promise<void>;
  let second!: Promise<void>;
  await act(async () => {
    first = result.current.setReminderSettings(REMINDERS_ON);
    await new Promise(resolve => setImmediate(resolve));
    second = result.current.setReminderSettings(newer);
    await new Promise(resolve => setImmediate(resolve));
    release();
    await Promise.all([first, second]);
  });
  assert.deepEqual(JSON.parse(store.workout_reminders), { ...newer, enabled: false });
  assert.deepEqual(result.current.reminderSettings, { ...newer, enabled: false });
  assert.equal(notices.length, 1, 'one notice for two denied syncs');
});

test('the last sync outcome reaches the settings, and a denial leaves the switch as it is', async () => {
  reset({ workout_reminders: JSON.stringify(REMINDERS_ON) });
  const { result } = await provider();
  assert.equal(result.current.reminderSyncOutcome, null);
  await act(async () => {
    lastOutcome = 'denied';
    outcomeListeners.forEach(listener => listener('denied'));
  });
  assert.equal(result.current.reminderSyncOutcome, 'denied');
  assert.equal(result.current.reminderSettings.enabled, true);
  assert.equal(notices.length, 0);
});
