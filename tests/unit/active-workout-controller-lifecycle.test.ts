import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { ActiveExercise, Exercise, Workout, WorkoutSet } from '../../src/types';
import { removeSetAt, restoreSetAt, type RemovedSet } from '../../src/workout/sets';

// Drives the real logger controller, the real exercise cards and rows, and the provider's real
// stopwatch hook against a small in-memory workout store standing in for WorkoutProvider.

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = {
    id: filename,
    filename,
    loaded: true,
    exports,
  } as NodeJS.Module;
}

const noop = () => {};
const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;
const haptics: string[] = [];

mockModule('react-native', {
  Platform: { OS: 'web' },
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  StyleSheet: { create: (styles: unknown) => styles },
  BackHandler: { addEventListener: () => ({ remove: noop }) },
  Keyboard: { addListener: () => ({ remove: noop }) },
});
mockModule('expo-haptics', {
  NotificationFeedbackType: { Success: 'success' },
  notificationAsync: (kind: string) => {
    haptics.push(kind);
    return Promise.resolve();
  },
});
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
    gymTrackingEnabled: false,
    showRpeColumn: false,
    stickyNotes: {},
    exerciseUnits: {},
  }),
});
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({ confirm: async () => true, notify: async () => {} }),
});

function exerciseDef(id: string): Exercise {
  return {
    id,
    name: `Exercise ${id}`,
    category: 'chest',
    equipment: 'barbell',
    primaryMuscles: [],
  };
}

function set(id: string, setNumber: number, overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    setNumber,
    type: 'normal',
    weightKg: 100,
    reps: 5,
    isCompleted: false,
    ...overrides,
  };
}

// A past 80 kg × 5 makes today's 100 kg × 5 a rank-1 record.
const pastWorkout: Workout = {
  id: 'past',
  name: 'Past',
  gymId: 'gym',
  startTime: '2026-01-01T10:00:00Z',
  durationSeconds: 3600,
  totalVolumeKg: 400,
  exercises: [
    {
      id: 'past-a',
      exerciseId: 'a',
      exercise: exerciseDef('a'),
      restTimerSeconds: 90,
      sets: [set('p1', 1, { weightKg: 80, isCompleted: true })],
    },
  ],
};
mockModule('../../src/database/db', {
  getCompletedWorkoutsForExercises: async () => ({ a: [pastWorkout], t: [] }),
  getExerciseGymScope: async () => undefined,
});

function freshWorkout(): Workout {
  const lifting: ActiveExercise = {
    id: 'we-a',
    exerciseId: 'a',
    exercise: exerciseDef('a'),
    restTimerSeconds: 90,
    sets: [set('a-s1', 1), set('a-s2', 2)],
  };
  const timed: ActiveExercise = {
    id: 'we-t',
    exerciseId: 't',
    exercise: exerciseDef('t'),
    restTimerSeconds: 90,
    trackingType: 'duration',
    sets: [set('t-s1', 1, { weightKg: 0, reps: 0 })],
  };
  return {
    id: 'active',
    name: 'Workout',
    gymId: 'gym',
    startTime: '2026-02-01T10:00:00Z',
    durationSeconds: 0,
    totalVolumeKg: 0,
    exercises: [lifting, timed],
  };
}

const FakeWorkoutContext = React.createContext<any>(null);
mockModule('../../src/context/WorkoutContext', {
  useWorkout: () => React.useContext(FakeWorkoutContext),
  useIsRestTimerActive: () => false,
});

const realNow = Date.now;
let now = 1_000_000;

async function setup() {
  const { useActiveWorkoutController } =
    await import('../../src/screens/activeWorkout/useActiveWorkoutController');
  const { useSetStopwatch } = await import('../../src/context/workout/useSetStopwatch');
  const { ActiveExerciseCard } = await import('../../src/components/ActiveExerciseCard');

  let controller!: ReturnType<typeof useActiveWorkoutController>;
  let store!: { workout: Workout | null; replace: (next: Workout | null) => void };

  function Logger() {
    controller = useActiveWorkoutController({ onFinish: noop });
    const { stream } = controller;
    return React.createElement(
      React.Fragment,
      null,
      stream.exercises.map(exercise =>
        React.createElement(ActiveExerciseCard as any, {
          key: exercise.id,
          exercise,
          isExpanded: true,
          isNoteEditing: false,
          unit: 'kg',
          showRpeColumn: false,
          gymTrackingEnabled: false,
          prSummary: stream.prSummary,
          stopwatch:
            stream.activeStopwatch?.exerciseId === exercise.id ? stream.activeStopwatch : null,
          ...stream.cardHandlers,
        }),
      ),
    );
  }

  function Provider({ showLogger }: { showLogger: boolean }) {
    const [workout, setWorkout] = React.useState<Workout | null>(freshWorkout);
    const ref = React.useRef(workout);
    ref.current = workout;
    const replace = (next: Workout | null) => {
      ref.current = next;
      setWorkout(next);
    };
    const mapExercises = (fn: (exercises: ActiveExercise[]) => ActiveExercise[]) =>
      ref.current && replace({ ...ref.current, exercises: fn(ref.current.exercises) });
    const mapSet = (exerciseId: string, setId: string, fn: (s: WorkoutSet) => WorkoutSet) =>
      mapExercises(exercises =>
        exercises.map(ex =>
          ex.id === exerciseId
            ? { ...ex, sets: ex.sets.map(s => (s.id === setId ? fn(s) : s)) }
            : ex,
        ),
      );
    const slot = useSetStopwatch(workout);
    store = { workout, replace };
    const value = {
      activeWorkout: workout,
      gyms: [],
      expandedExercises: {},
      minimizeWorkout: noop,
      toggleExerciseExpanded: noop,
      setExerciseExpanded: noop,
      updateExerciseNotes: noop,
      addSet: noop,
      removeSet: (exerciseId: string, setId: string): RemovedSet | null => {
        if (!ref.current) return null;
        const result = removeSetAt(ref.current.exercises, exerciseId, setId);
        replace({ ...ref.current, exercises: result.exercises });
        return result.removed;
      },
      restoreSet: (removed: RemovedSet) =>
        mapExercises(exercises => restoreSetAt(exercises, removed)),
      updateSet: (exerciseId: string, setId: string, updates: Partial<WorkoutSet>) =>
        mapSet(exerciseId, setId, s => ({ ...s, ...updates })),
      toggleSetComplete: (exerciseId: string, setId: string) =>
        mapSet(exerciseId, setId, s => ({ ...s, isCompleted: !s.isCompleted })),
      activeStopwatch: slot.activeStopwatch,
      setActiveStopwatch: slot.setActiveStopwatch,
    };
    return React.createElement(
      FakeWorkoutContext.Provider,
      { value },
      showLogger ? React.createElement(Logger) : null,
    );
  }

  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(Provider, { showLogger: true }));
  });
  // Let the PR history load land.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  const exercise = (id: string) => store.workout?.exercises.find(ex => ex.id === id);
  const swipeRows = () =>
    renderer.root.findAll(node => (node.type as unknown) === 'SwipeableSetRow');

  return {
    get controller() {
      return controller;
    },
    get store() {
      return store;
    },
    exercise,
    swipeRows,
    showLogger: async (show: boolean) =>
      act(async () => renderer.update(React.createElement(Provider, { showLogger: show }))),
    unmount: () => act(() => renderer.unmount()),
  };
}

test('set stopwatch and undo through the real controller', async t => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Date.now = () => now;
  const app = await setup();
  try {
    await t.test(
      'a stopwatch started before minimizing still runs after the logger returns',
      async () => {
        now = 1_000_000;
        act(() => app.controller.stream.cardHandlers.onToggleStopwatch('we-t', 't-s1'));
        assert.deepEqual(app.controller.stream.activeStopwatch, {
          exerciseId: 'we-t',
          setId: 't-s1',
          startedAt: 1_000_000,
        });

        await app.showLogger(false); // minimize: the logger unmounts
        await app.showLogger(true); // restore: a fresh controller instance
        assert.deepEqual(app.controller.stream.activeStopwatch, {
          exerciseId: 'we-t',
          setId: 't-s1',
          startedAt: 1_000_000,
        });

        now = 1_000_000 + 42_500;
        act(() => app.controller.stream.cardHandlers.onToggleStopwatch('we-t', 't-s1'));
        assert.equal(app.controller.stream.activeStopwatch, null);
        assert.equal(app.exercise('we-t')?.sets[0].durationSeconds, 42);
      },
    );

    await t.test('stopping right after a remount writes at least one second', async () => {
      now = 2_000_000;
      act(() => app.controller.stream.cardHandlers.onToggleStopwatch('we-t', 't-s1'));
      await app.showLogger(false);
      await app.showLogger(true);
      now = 2_000_300;
      act(() => app.controller.stream.cardHandlers.onToggleStopwatch('we-t', 't-s1'));
      assert.equal(app.exercise('we-t')?.sets[0].durationSeconds, 1);
    });

    await t.test('discarding the workout drops the stopwatch without writing', async () => {
      now = 3_000_000;
      act(() => app.controller.stream.cardHandlers.onToggleStopwatch('we-t', 't-s1'));
      const before = app.store.workout!;
      await act(async () => app.store.replace(null));
      assert.equal(app.controller.stream.activeStopwatch, null);
      await act(async () => app.store.replace(before));
      assert.equal(app.controller.stream.activeStopwatch, null, 'it does not come back');
      assert.equal(app.exercise('we-t')?.sets[0].durationSeconds, 1, 'nothing was written');
    });

    await t.test('completing a record set celebrates it once', async () => {
      act(() => app.controller.stream.cardHandlers.onToggleSet('we-a', 'a-s1'));
      assert.equal(app.controller.overlays.prCelebrationEvent?.exerciseName, 'Exercise a');
      assert.deepEqual(haptics, ['success']);
      act(() => app.controller.overlays.onDismissPR());
      haptics.length = 0;
    });

    await t.test('a swipe delete arms the undo toast', async () => {
      const firstRow = app.swipeRows()[0];
      assert.equal(firstRow.props.isCompleted, true, 'the first row is the completed record set');
      act(() => firstRow.props.onDelete());
      assert.deepEqual(
        app.exercise('we-a')?.sets.map(s => s.id),
        ['a-s2'],
      );
      assert.equal(app.controller.overlays.setUndo.visible, true);
      assert.equal(app.controller.overlays.setUndo.message, 'Set 1 deleted');
    });

    await t.test(
      'undoing the delete of a completed record set does not celebrate again',
      async () => {
        act(() => app.controller.overlays.setUndo.onUndo());
        const restored = app.exercise('we-a')?.sets[0];
        assert.equal(restored?.id, 'a-s1');
        assert.equal(restored?.isCompleted, true);
        assert.equal(app.controller.overlays.prCelebrationEvent, null);
        assert.deepEqual(haptics, []);
        assert.equal(app.controller.overlays.setUndo.visible, false);
      },
    );

    await t.test('a second delete replaces the pending undo', async () => {
      act(() => app.swipeRows()[1].props.onDelete()); // a-s2, "Set 2"
      const firstKey = app.controller.overlays.setUndo.toastKey;
      assert.equal(app.controller.overlays.setUndo.message, 'Set 2 deleted');
      act(() => app.swipeRows()[0].props.onDelete()); // a-s1, "Set 1"
      assert.equal(app.controller.overlays.setUndo.message, 'Set 1 deleted');
      assert.notEqual(app.controller.overlays.setUndo.toastKey, firstKey);
      act(() => app.controller.overlays.setUndo.onUndo());
      assert.deepEqual(
        app.exercise('we-a')?.sets.map(s => s.id),
        ['a-s1'],
        'only the latest delete comes back',
      );
      assert.deepEqual(haptics, []);
    });
  } finally {
    app.unmount();
    Date.now = realNow;
  }
});
