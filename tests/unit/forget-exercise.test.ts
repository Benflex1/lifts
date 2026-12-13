import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';

installReactNativeMock();

const store: Record<string, string> = {};
const writes: [string, string][] = [];
let failKey: string | null = null;

mockModule('../../src/database/db', {
  getSetting: async (key: string) => store[key] ?? null,
  setSetting: async (key: string, value: string) => {
    if (key === failKey) throw new Error(`cannot write ${key}`);
    writes.push([key, value]);
    store[key] = value;
  },
});
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({ notify: async () => {}, confirm: async () => false }),
});
mockModule('../../src/health', {
  getPlatformHealthProvider: async () => null,
  retryPendingHealthSyncs: async () => {},
});
mockModule('../../src/utils/haptics', { setHapticsEnabled: () => {} });

const { SettingsProvider, useSettings } =
  require('../../src/context/SettingsContext') as typeof import('../../src/context/SettingsContext');
const { renderHook, act } = loadRNTL();

function seed() {
  for (const k of Object.keys(store)) delete store[k];
  writes.length = 0;
  failKey = null;
  store.exercise_sticky_notes = JSON.stringify({ gone: 'seat 4', kept: 'pin 2' });
  store.favorite_exercises = JSON.stringify(['gone', 'kept']);
  store.exercise_units = JSON.stringify({ gone: 'lb', kept: 'kg' });
  store.exercise_goals = JSON.stringify({
    gone: { targetKg: 100, metric: 'weight', createdAt: '2026-12-13T10:00:00.000Z' },
    kept: { targetKg: 60, metric: '1rm', createdAt: '2026-12-13T10:00:00.000Z' },
  });
  store.exercise_tracking_types = JSON.stringify({ gone: 'duration', kept: 'distance_duration' });
}

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(SettingsProvider, null, children);

async function provider() {
  const hook = await renderHook(() => useSettings(), { wrapper });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  return hook;
}

test('forgetExercise removes the id from every per-exercise setting and keeps the others', async () => {
  seed();
  const { result } = await provider();
  assert.deepEqual(result.current.favouriteExerciseIds, ['gone', 'kept']);

  await act(async () => {
    await result.current.forgetExercise('gone');
  });

  assert.deepEqual(JSON.parse(store.exercise_sticky_notes), { kept: 'pin 2' });
  assert.deepEqual(JSON.parse(store.favorite_exercises), ['kept']);
  assert.deepEqual(JSON.parse(store.exercise_units), { kept: 'kg' });
  assert.deepEqual(Object.keys(JSON.parse(store.exercise_goals)), ['kept']);
  assert.deepEqual(Object.keys(result.current.exerciseGoals), ['kept']);
  assert.deepEqual(JSON.parse(store.exercise_tracking_types), { kept: 'distance_duration' });
  assert.deepEqual(result.current.favouriteExerciseIds, ['kept']);
  assert.deepEqual(result.current.exerciseUnits, { kept: 'kg' });
  assert.deepEqual(result.current.trackingTypeOverrides, { kept: 'distance_duration' });
});

test('forgetExercise still clears the other settings when one write fails, then rejects', async () => {
  seed();
  const { result } = await provider();
  failKey = 'favorite_exercises';

  await act(async () => {
    await assert.rejects(result.current.forgetExercise('gone'), /cannot write favorite_exercises/);
  });

  assert.deepEqual(JSON.parse(store.exercise_sticky_notes), { kept: 'pin 2' });
  assert.deepEqual(JSON.parse(store.exercise_units), { kept: 'kg' });
  assert.deepEqual(JSON.parse(store.exercise_tracking_types), { kept: 'distance_duration' });
  assert.deepEqual(JSON.parse(store.favorite_exercises), ['gone', 'kept']);
});

test('forgetExercise does not write the tracking-type setting when the id has no override', async () => {
  seed();
  const { result } = await provider();
  await act(async () => {
    await result.current.forgetExercise('never-overridden');
  });
  assert.ok(!writes.some(([key]) => key === 'exercise_tracking_types'));
});
