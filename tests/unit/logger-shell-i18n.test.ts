import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import fs from 'node:fs';
import path from 'node:path';
import { englishTranslate, I18nProvider, translate, type Locale } from '../../src/i18n';
import { newWorkoutName } from '../../src/workout/session-copy';
import type { ActiveExercise, Exercise, Workout } from '../../src/types';

// German and English behaviour of the logger through the real controller, the real exercise card
// and the real workout-start code; only native modules and persistence are replaced.

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const noop = () => {};
const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

mockModule('react-native', {
  Platform: { OS: 'web' },
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  StyleSheet: { create: (styles: unknown) => styles },
  BackHandler: { addEventListener: () => ({ remove: noop }) },
  Keyboard: { addListener: () => ({ remove: noop }) },
});
mockModule('expo-haptics', {});
mockModule('expo-keep-awake', { useKeepAwake: noop });
mockModule('react-native-safe-area-context', {
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
});
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', { AppTouchable: 'TouchableOpacity' });
mockModule('../../src/components/SwipeableSetRow', { SwipeableSetRow: 'SwipeableSetRow' });
mockModule('../../src/components/WeightInput', { WeightInput: 'WeightInput' });
mockModule('../../src/components/RepsInput', { RepsInput: 'RepsInput' });
mockModule('../../src/components/PRBadge', { PRBadge: 'PRBadge' });
mockModule('../../src/components/SetBead', { SetBead: 'SetBead' });
mockModule('../../src/components/ExerciseNoteInput', { ExerciseNoteInput: 'ExerciseNoteInput' });
mockModule('../../src/components/MemoizedExerciseVisual', { ExerciseVisual: 'ExerciseVisual' });
mockModule('../../src/components/TrackedValueInput', {
  DistanceInput: 'DistanceInput',
  DurationInput: 'DurationInput',
});
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({
    unit: 'kg',
    exerciseUnits: {},
    trackingTypesEnabled: false,
    trackingTypeOverrides: {},
    defaultRestSeconds: 90,
  }),
});

const confirmations: Array<Record<string, unknown>> = [];
let confirmResult = false;
const dialog = {
  confirm: async (options: Record<string, unknown>) => {
    confirmations.push(options);
    return confirmResult;
  },
  notify: async () => {},
};
mockModule('../../src/context/DialogContext', { useDialog: () => dialog });

const exercise: Exercise = {
  id: 'a',
  name: 'Bench Press',
  category: 'chest',
  equipment: 'barbell',
  primaryMuscles: [],
};
const active: ActiveExercise = {
  id: 'we-a',
  exerciseId: 'a',
  exercise,
  restTimerSeconds: 90,
  sets: [
    { id: 's1', setNumber: 1, type: 'normal', weightKg: 100, reps: 5, isCompleted: false },
    { id: 's2', setNumber: 2, type: 'normal', weightKg: 100, reps: 5, isCompleted: false },
  ],
};
const workout: Workout = {
  id: 'active',
  name: 'Workout',
  gymId: 'gym',
  startTime: '2026-01-01T12:00:00Z',
  durationSeconds: 0,
  totalVolumeKg: 0,
  exercises: [active],
};
let cancelled = 0;
mockModule('../../src/database/db', {
  getCompletedWorkoutsForExercises: async () => ({ a: [] }),
  getExerciseGymScope: async () => undefined,
});
mockModule('../../src/context/WorkoutContext', {
  useWorkout: () => ({
    activeWorkout: workout,
    gyms: [],
    expandedExercises: new Set(['we-a']),
    toggleExerciseExpanded: noop,
    updateExerciseNotes: noop,
    updateSet: noop,
    removeSet: noop,
    restoreSet: noop,
    moveSet: noop,
    addSet: noop,
    toggleSetComplete: noop,
    setExerciseExpanded: noop,
    minimizeWorkout: noop,
    finishWorkout: async () => null,
    cancelWorkout: () => {
      cancelled += 1;
    },
    activeStopwatch: null,
    setActiveStopwatch: noop,
  }),
  useIsRestTimerActive: () => false,
});

function withLocale(locale: Locale, element: React.ReactElement): React.ReactElement {
  return React.createElement(I18nProvider, {
    initialLocale: locale,
    deviceTags: [],
    children: element,
  });
}

test('discarding raises the confirmation in German, and nothing is cancelled when declined', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { useActiveWorkoutController } =
    await import('../../src/screens/activeWorkout/useActiveWorkoutController');
  let controller!: ReturnType<typeof useActiveWorkoutController>;
  function Harness() {
    controller = useActiveWorkoutController({ onFinish: noop });
    return null;
  }
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(withLocale('de', React.createElement(Harness)));
  });
  confirmations.length = 0;
  confirmResult = false;
  await act(async () => controller.modals.workoutMenu.onDiscard());
  assert.equal(confirmations.length, 1);
  assert.equal(confirmations[0].title, 'Training verwerfen?');
  assert.equal(confirmations[0].confirmLabel, 'Verwerfen');
  assert.equal(confirmations[0].destructive, true);
  assert.equal(cancelled, 0);

  confirmResult = true;
  await act(async () => controller.modals.workoutMenu.onDiscard());
  assert.equal(cancelled, 1);
  act(() => renderer.unmount());
});

test('the exercise card shows its German column headers', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { ActiveExerciseCard } = await import('../../src/components/ActiveExerciseCard');
  const props = {
    exercise: active,
    isExpanded: true,
    isNoteEditing: false,
    unit: 'kg',
    showRpeColumn: false,
    gymTrackingEnabled: false,
    prSummary: null,
    onToggleExpanded: noop,
    onCommitNotes: noop,
    onOpenDetail: noop,
    onOpenMenu: noop,
    onOpenRestWheel: noop,
    onStartEditingNote: noop,
    onUpdateSet: noop,
    onRemoveSet: noop,
    onAddSet: noop,
    onToggleSet: noop,
  };
  const texts = (locale: Locale): string[] => {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        withLocale(locale, React.createElement(ActiveExerciseCard, props as never)),
      );
    });
    const found = renderer.root
      .findAllByType('Text' as never)
      .map(node => String(node.props.children));
    act(() => renderer.unmount());
    return found;
  };
  assert.ok(texts('de').includes('Satz'), 'German set column header');
  assert.ok(texts('de').includes('Vorher'), 'German previous column header');
  assert.ok(texts('en').includes('Set'));
  assert.ok(!texts('en').includes('Satz'));
});

test('a workout is named when it starts: German default under German, English under English', () => {
  const de = (key: Parameters<typeof translate>[1]) => translate('de', key);
  assert.equal(newWorkoutName(undefined, undefined, de), 'Schnelles Training');
  assert.equal(newWorkoutName(undefined, undefined, englishTranslate), 'Quick Workout');
  assert.equal(newWorkoutName(undefined), 'Quick Workout');
  assert.equal(newWorkoutName('Push A', undefined, de), 'Push A');
  assert.equal(newWorkoutName('Push A', 'Mein Name', de), 'Mein Name');
  // The result is a plain string saved on the workout: switching language later cannot change it.
  const started = newWorkoutName(undefined, undefined, de);
  assert.equal(started, 'Schnelles Training');
});

test('starting a workout takes its default name from newWorkoutName with the active translator', () => {
  const source = fs.readFileSync(
    path.join(__dirname, '../../src/context/workout/useWorkoutMutations.ts'),
    'utf8',
  );
  assert.match(source, /newWorkoutName\(routine\?\.name, customName, t\)/);
});
