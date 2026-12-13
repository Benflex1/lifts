import assert from 'node:assert/strict';
import test, { afterEach, mock, type TestContext } from 'node:test';
import React from 'react';
import { act } from 'react-test-renderer';
import { I18nProvider, useI18n } from '../../src/i18n';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import { render } from '../helpers/rendererHelpers';

let appStateListener: ((state: string) => void) | null = null;
let subscriptions = 0;
installReactNativeMock({
  AppState: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      appStateListener = listener;
      subscriptions++;
      return {
        remove: () => {
          subscriptions--;
          appStateListener = null;
        },
      };
    },
  },
});

type Request = {
  settings?: unknown;
  mayPrompt?: boolean;
  programs: unknown;
  t: unknown;
  trainedTodayKey?: string;
};
const runs: Request[] = [];
const running: boolean[] = [];
const hookSettings = {
  loading: true,
  routinePrograms: {} as Record<string, unknown>,
  reminderSettings: { enabled: true, days: [2], hour: 8, minute: 0 },
};
let workingOut = false;
mockModule('../../src/context/SettingsContext', { useSettings: () => hookSettings });
mockModule('../../src/context/WorkoutContext', { useIsWorkingOut: () => workingOut });
mockModule('../../src/utils/workoutReminderSyncer', {
  setWorkoutRunning: (value: boolean) => running.push(value),
  workoutReminderSyncer: {
    run: async (request: Request) => {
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
const element = () =>
  React.createElement(I18nProvider, {
    initialLocale: 'en',
    children: React.createElement(Harness),
  });

const mounted: Array<{ unmount: () => void }> = [];
afterEach(() => {
  for (const tree of mounted.splice(0)) act(() => tree.unmount());
});
function mount() {
  const tree = render(element());
  mounted.push(tree);
  return tree;
}

function reset() {
  runs.length = 0;
  running.length = 0;
  hookSettings.loading = true;
  hookSettings.routinePrograms = {};
  workingOut = false;
}

test('the hook waits for settings, syncs at start, and again for a new language or program', () => {
  reset();
  const r = mount();
  assert.equal(runs.length, 0, 'no sync while settings are loading');

  hookSettings.loading = false;
  act(() => r.update(element()));
  assert.equal(runs.length, 1);
  assert.equal(runs[0].settings, undefined, 'the stored settings are read when the sync runs');
  assert.equal(runs[0].mayPrompt, undefined, 'only a settings change may ask for permission');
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

test('returning to the foreground syncs exactly once; other app states do not', () => {
  reset();
  hookSettings.loading = false;
  const r = mount();
  assert.equal(runs.length, 1);
  assert.equal(subscriptions, 1);
  act(() => appStateListener!('background'));
  act(() => appStateListener!('inactive'));
  assert.equal(runs.length, 1);
  act(() => appStateListener!('active'));
  assert.equal(runs.length, 2);
  assert.equal(runs[1].settings, undefined);
  assert.equal(runs[1].mayPrompt, undefined);
  act(() => r.unmount());
  mounted.length = 0;
  assert.equal(subscriptions, 0, 'the listener is removed on unmount');
});

test('a foreground event while settings are still loading does not sync', () => {
  reset();
  mount();
  act(() => appStateListener!('active'));
  assert.equal(runs.length, 0);
});

/** Freezes the clock just before midnight, so a test cannot see two different days. */
function freezeClock(t: TestContext) {
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 14, 23, 59, 59, 999).getTime() });
  t.after(() => mock.timers.reset());
}

test('starting a workout drops today, discarding it brings today back', t => {
  freezeClock(t);
  reset();
  hookSettings.loading = false;
  const r = mount();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].trainedTodayKey, undefined);

  workingOut = true;
  act(() => r.update(element()));
  assert.equal(runs.length, 2);
  assert.equal(runs[1].trainedTodayKey, '2026-12-14');
  assert.deepEqual(running, [false, true]);

  workingOut = false;
  act(() => r.update(element()));
  assert.equal(runs.length, 3);
  assert.equal(runs[2].trainedTodayKey, undefined);
  assert.deepEqual(running, [false, true, false]);
});

test('a foreground sync during a workout keeps today dropped', t => {
  freezeClock(t);
  reset();
  hookSettings.loading = false;
  workingOut = true;
  mount();
  act(() => appStateListener!('active'));
  assert.equal(runs[runs.length - 1].trainedTodayKey, '2026-12-14');
});
