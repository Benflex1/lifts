import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { I18nProvider, type Locale } from '../../src/i18n';
import type { Workout } from '../../src/types';
import type { SessionState } from '../../src/workout/session';

// Starts a workout through the real useWorkoutMutations hook and reads the name of the workout
// handed to the session controller. Only native modules and persistence are replaced.

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const noop = () => {};
mockModule('react-native', { Platform: { OS: 'web' } });
mockModule('expo-haptics', {});
mockModule('expo-crypto', { randomUUID: () => 'uuid-1234567890' });
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({ confirm: async () => false, notify: async () => {} }),
});
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({
    trackingTypesEnabled: false,
    trackingTypeOverrides: {},
    defaultRestSeconds: 90,
  }),
});
const gym = { id: 'gym', name: 'Gym', isDefault: true };
mockModule('../../src/database/db', {
  getStore: async () => ({ getGyms: async () => [gym], getDefaultGym: async () => gym }),
  getSetting: async () => null,
  setSetting: async () => {},
});
mockModule('../../src/utils/automaticBackup', { runAutomaticBackup: async () => {} });

async function startedName(locale: Locale, routineName?: string): Promise<string | undefined> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { useWorkoutMutations } = await import('../../src/context/workout/useWorkoutMutations');
  const idle = { phase: 'idle', workout: null } as unknown as SessionState;
  const started: Workout[] = [];
  const controllerRef = {
    current: {
      getState: () => idle,
      start: async (workout: Workout) => {
        started.push(workout);
      },
    },
  };
  let mutations!: ReturnType<typeof useWorkoutMutations>;
  function Harness() {
    mutations = useWorkoutMutations({
      controllerRef: controllerRef as never,
      sessionState: idle,
      restTimerEngine: { restTimer: null, startRestTimer: noop } as never,
      drafts: { availableDrafts: [], refreshDrafts: async () => {} } as never,
      gymSwitcher: { adoptGyms: noop } as never,
      accordion: { applyInitialState: noop } as never,
      health: {} as never,
      setMinimized: noop,
    });
    return null;
  }
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(I18nProvider, {
        initialLocale: locale,
        deviceTags: [],
        children: React.createElement(Harness),
      }),
    );
  });
  const routine = routineName ? { id: 'r1', name: routineName, exercises: [] } : undefined;
  await act(async () => {
    await mutations.startWorkout(routine as never);
  });
  act(() => renderer.unmount());
  return started[0]?.name;
}

test('a workout started under German gets the German default name', async () => {
  assert.equal(await startedName('de'), 'Schnelles Training');
});

test('a workout started under English gets Quick Workout', async () => {
  assert.equal(await startedName('en'), 'Quick Workout');
});

test('a routine keeps its own name under either language', async () => {
  assert.equal(await startedName('de', 'Push A'), 'Push A');
});
