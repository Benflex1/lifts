import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';
import { createDialogRecorder, installDialogMock } from '../helpers/testDoubles';

// The language gate opens after a ceiling even when the settings read is still running (cf55f1b),
// so a person can change a setting before the stored values arrive. These tests drive the real
// SettingsProvider with a settings table whose reads take five (mocked) seconds and return the
// value stored when the read started, like a database read that began before the write.

installReactNativeMock({
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios ?? o.default },
});

const SLOW_READ_MS = 5_000;
const store: Record<string, string> = {};
let slow = false;

mockModule('../../src/database/db', {
  getSetting: async (key: string) => {
    const value = store[key] ?? null;
    if (slow) await new Promise(resolve => setTimeout(resolve, SLOW_READ_MS));
    return value;
  },
  setSetting: async (key: string, value: string) => {
    store[key] = value;
  },
});
mockModule('../../src/health', {
  getPlatformHealthProvider: async () => null,
  retryPendingHealthSyncs: async () => {},
});
mockModule('../../src/utils/haptics', { setHapticsEnabled: () => {} });
installDialogMock(createDialogRecorder());

const { SettingsProvider, useSettings } =
  require('../../src/context/SettingsContext') as typeof import('../../src/context/SettingsContext');
const { renderHook, act } = loadRNTL();

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(SettingsProvider, null, children);

function seed(values: Record<string, string>) {
  for (const k of Object.keys(store)) delete store[k];
  Object.assign(store, values);
}

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
  });

test('values changed while a slow settings load runs survive the load; untouched keys still hydrate', async t => {
  mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => mock.timers.reset());
  seed({
    unit: 'kg',
    gym_tracking_enabled: 'false',
    show_rpe_column: 'true',
    week_start: 'sunday',
    locale: 'de',
  });
  slow = true;
  const { result } = await renderHook(() => useSettings(), { wrapper });
  await flush();
  assert.equal(result.current.loading, true, 'the load is still running');

  // The app is open (the gate released); the person changes three settings.
  await act(async () => {
    await result.current.setUnit('lb');
    await result.current.setShowRpeColumn(false);
    await result.current.setWeekStart('monday');
  });

  // The load now resolves with the values stored before those changes.
  await act(async () => {
    mock.timers.tick(SLOW_READ_MS);
  });
  await flush();
  slow = false;

  const s = result.current;
  assert.equal(s.loading, false);
  assert.equal(s.unit, 'lb', 'the newer unit stands in memory');
  assert.equal(store.unit, 'lb', 'and in storage');
  assert.equal(s.showRpeColumn, false);
  assert.equal(store.show_rpe_column, 'false');
  assert.equal(s.weekStart, 'monday');
  assert.equal(store.week_start, 'monday');
  // Keys the person did not touch take their stored values.
  assert.equal(s.gymTrackingEnabled, false);
  assert.equal(s.localePreference, 'de');
});

test('a restore after launch still reaches a setting the person changed earlier', async () => {
  seed({ favorite_exercises: JSON.stringify(['a']) });
  slow = false;
  const { result } = await renderHook(() => useSettings(), { wrapper });
  await flush();
  assert.equal(result.current.loading, false);
  await act(async () => {
    await result.current.toggleFavouriteExercise('b');
  });
  assert.deepEqual(result.current.favouriteExerciseIds, ['a', 'b']);

  // A backup restore merges its favourites straight into the settings table.
  store.favorite_exercises = JSON.stringify(['a', 'b', 'restored']);
  await act(async () => {
    await result.current.toggleFavouriteExercise('c');
  });
  assert.deepEqual(
    [...result.current.favouriteExerciseIds].sort(),
    ['a', 'b', 'c', 'restored'],
    'the change starts from the restored list',
  );
});
