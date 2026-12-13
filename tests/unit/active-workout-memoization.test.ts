import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ActiveExercise, Exercise, Workout, WorkoutSet } from '../../src/types';
import type { OverloadSuggestion } from '../../src/workout/overload';
import { PRAchievement, SetPRResult, WorkoutPRSummary } from '../../src/workout/pr';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = {
    id: filename,
    filename,
    loaded: true,
    exports,
  } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

const platform = { OS: 'ios' as string };

mockModule('react-native', {
  Platform: platform,
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  StyleSheet: { create: (styles: unknown) => styles },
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
let mockExerciseUnits: Record<string, 'kg' | 'lb'> = {};
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ unit: 'kg', exerciseUnits: mockExerciseUnits }),
});
mockModule('../../src/components/TrackedValueInput', {
  DistanceInput: 'DistanceInput',
  DurationInput: 'DurationInput',
});

const noop = () => {};

const STABLE_CALLBACKS = {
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
  onApplyPrevious: noop,
  onOpenSetOptions: noop,
  onInputFocus: noop,
};

function makeExerciseDef(id: string, name: string): Exercise {
  return {
    id,
    name,
    category: 'chest',
    equipment: 'barbell',
    primaryMuscles: ['chest'],
  };
}

function makeSet(id: string, setNumber: number): WorkoutSet {
  return { id, setNumber, type: 'normal', weightKg: 100, reps: 5, isCompleted: false };
}

function makeActiveExercise(id: string): ActiveExercise {
  return {
    id: `we-${id}`,
    exerciseId: id,
    exercise: makeExerciseDef(id, `Exercise ${id}`),
    restTimerSeconds: 90,
    sets: [makeSet(`${id}-s1`, 1), makeSet(`${id}-s2`, 2)],
  };
}

function toggleSet(exercise: ActiveExercise, setId: string): ActiveExercise {
  return {
    ...exercise,
    sets: exercise.sets.map(set => (set.id === setId ? { ...set, isCompleted: true } : set)),
  };
}

function makeAchievement(value: number): PRAchievement {
  return { rank: 1, metric: 'weight', scope: 'gym', value, previousRecord: value - 10 };
}

function makeSummary(entries: Array<[string, number]>): WorkoutPRSummary {
  const setPRs = new Map<string, SetPRResult>();
  for (const [setId, value] of entries) {
    setPRs.set(setId, {
      setId,
      primary: makeAchievement(value),
      achievements: [makeAchievement(value)],
    });
  }
  return {
    workoutId: 'workout-1',
    setPRs,
    achievements: [],
    goldCount: entries.length,
    silverCount: 0,
    bronzeCount: 0,
    totalCount: entries.length,
  };
}

function cardProps(exercise: ActiveExercise, overrides: Record<string, unknown> = {}) {
  return {
    exercise,
    supersetMeta: undefined,
    isExpanded: true,
    isNoteEditing: false,
    unit: 'kg',
    showRpeColumn: false,
    gymTrackingEnabled: false,
    prSummary: null,
    ...STABLE_CALLBACKS,
    ...overrides,
  };
}

function rowProps(set: WorkoutSet, exerciseId: string, overrides: Record<string, unknown> = {}) {
  return {
    set,
    exerciseId,
    exerciseName: `Exercise ${exerciseId}`,
    targetReps: undefined,
    unit: 'kg',
    showRpeColumn: false,
    gymTrackingEnabled: false,
    setPR: undefined,
    ...STABLE_CALLBACKS,
    ...overrides,
  };
}

const cardRenders: string[] = [];
const rowRenders: string[] = [];

let CountedCard: React.ComponentType<any>;
let CountedRow: React.ComponentType<any>;

function CardHarness({
  exercises,
  prSummary,
}: {
  exercises: ActiveExercise[];
  prSummary?: WorkoutPRSummary | null;
}) {
  return React.createElement(
    React.Fragment,
    null,
    exercises.map(exercise =>
      React.createElement(CountedCard, {
        key: exercise.id,
        ...cardProps(exercise, prSummary !== undefined ? { prSummary } : {}),
      }),
    ),
  );
}

function RowHarness({
  sets,
  exerciseId,
  setPR,
}: {
  sets: WorkoutSet[];
  exerciseId: string;
  setPR?: SetPRResult;
}) {
  return React.createElement(
    React.Fragment,
    null,
    sets.map(set =>
      React.createElement(CountedRow, {
        key: set.id,
        ...rowProps(set, exerciseId, setPR !== undefined ? { setPR } : {}),
      }),
    ),
  );
}

async function loadCard() {
  const module = await import('../../src/components/ActiveExerciseCard');
  const compare = module.areCardPropsEqual as (prev: any, next: any) => boolean;
  CountedCard = React.memo(function CountedCard(props: any) {
    cardRenders.push(props.exercise.id);
    return React.createElement(module.ActiveExerciseCard, props);
  }, compare);
  return module;
}

async function loadRow() {
  const module = await import('../../src/components/ActiveSetRow');
  const compare = module.areRowPropsEqual as (prev: any, next: any) => boolean;
  CountedRow = React.memo(function CountedRow(props: any) {
    rowRenders.push(props.set.id);
    return React.createElement(module.ActiveSetRow, props);
  }, compare);
  return module;
}

test('exercise card is memoized with the exported comparator', async () => {
  const module = await loadCard();
  assert.equal((module.ActiveExerciseCard as any).compare, module.areCardPropsEqual);
  const rowModule = await loadRow();
  assert.equal((rowModule.ActiveSetRow as any).compare, rowModule.areRowPropsEqual);
});

test('set table column headers stay on one line on narrow screens', async () => {
  // On a 320 pt screen the Previous column has ~36 pt for a ~48 pt label.
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const module = await loadCard();
  const { styles } = await import('../../src/screens/activeWorkoutStyles');

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(module.ActiveExerciseCard, cardProps(makeActiveExercise('h')) as any),
    );
  });
  const header = renderer.root.find(
    node => (node.type as unknown) === 'View' && node.props.style === styles.tableHeader,
  );
  const labels = header.findAll(node => (node.type as unknown) === 'Text');
  assert.ok(labels.length >= 3, 'the header renders its column labels');
  for (const label of labels) {
    assert.equal(label.props.numberOfLines, 1, `"${label.props.children}" can wrap`);
  }
});

test('toggling a set re-renders only the affected card', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await loadCard();

  const exerciseA = makeActiveExercise('a');
  const exerciseB = makeActiveExercise('b');

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(CardHarness, { exercises: [exerciseA, exerciseB] }),
    );
  });
  assert.deepEqual(cardRenders, ['we-a', 'we-b']);

  cardRenders.length = 0;
  const toggledA = toggleSet(exerciseA, 'a-s1');
  act(() => {
    renderer.update(React.createElement(CardHarness, { exercises: [toggledA, exerciseB] }));
  });

  assert.deepEqual(cardRenders, ['we-a'], 'only the card owning the toggled set re-rendered');

  cardRenders.length = 0;
  act(() => {
    renderer.update(React.createElement(CardHarness, { exercises: [toggledA, exerciseB] }));
  });
  assert.deepEqual(cardRenders, [], 'an identical parent render re-renders no cards');
});

test('the pinned note shows above the session note and only when set', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const module = await loadCard();
  const exercise = makeActiveExercise('p');
  const render = (overrides: Record<string, unknown>) => {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        React.createElement(module.ActiveExerciseCard, cardProps(exercise, overrides) as any),
      );
    });
    return renderer;
  };
  const pinned = (renderer: TestRenderer.ReactTestRenderer) =>
    renderer.root.findAll(node => node.props?.accessibilityLabel === 'Pinned note: seat 4');

  const withNote = render({ stickyNote: 'seat 4', isNoteEditing: true });
  const rows = pinned(withNote);
  assert.ok(rows.length > 0, 'the pinned row has its accessibility label');
  const texts = withNote.root.findAllByType('Text' as any).map(node => node.props.children);
  assert.ok(texts.includes('seat 4'), 'shows the note text');
  const order = withNote.root
    .findAll(
      node =>
        node.props?.accessibilityLabel === 'Pinned note: seat 4' ||
        (node.type as unknown) === 'ExerciseNoteInput',
    )
    .map(node => String(node.type));
  assert.notEqual(order[0], 'ExerciseNoteInput', 'the pinned row comes first');

  assert.equal(pinned(render({})).length, 0, 'no pinned row without a note');
  assert.equal(pinned(render({ stickyNote: '' })).length, 0, 'no pinned row for an empty note');
});

test('changing only the pinned note re-renders the card', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const module = await loadCard();
  const compare = module.areCardPropsEqual as (prev: any, next: any) => boolean;
  const exercise = makeActiveExercise('p');
  assert.equal(compare(cardProps(exercise), cardProps(exercise)), true);
  assert.equal(compare(cardProps(exercise), cardProps(exercise, { stickyNote: 'seat 4' })), false);
  assert.equal(
    compare(
      cardProps(exercise, { stickyNote: 'seat 4' }),
      cardProps(exercise, { stickyNote: 'seat 5' }),
    ),
    false,
  );
});

test('committing a note re-renders only that card', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await loadCard();

  const exerciseA = makeActiveExercise('a');
  const exerciseB = makeActiveExercise('b');

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(CardHarness, { exercises: [exerciseA, exerciseB] }),
    );
  });

  cardRenders.length = 0;
  const notedA: ActiveExercise = { ...exerciseA, notes: 'seat pin 4' };
  act(() => {
    renderer.update(React.createElement(CardHarness, { exercises: [notedA, exerciseB] }));
  });

  assert.deepEqual(cardRenders, ['we-a'], 'typing/committing a note never touches other cards');
});

test('rebuilding PR summaries does not re-render cards whose badges are unchanged', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await loadCard();

  const exerciseA = makeActiveExercise('a');
  const exerciseB = makeActiveExercise('b');
  const prBefore = makeSummary([
    ['a-s1', 100],
    ['b-s1', 80],
  ]);

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(CardHarness, { exercises: [exerciseA, exerciseB], prSummary: prBefore }),
    );
  });

  cardRenders.length = 0;
  // A fresh evaluation object with identical badge content for both cards.
  const prRebuilt = makeSummary([
    ['a-s1', 100],
    ['b-s1', 80],
  ]);
  act(() => {
    renderer.update(
      React.createElement(CardHarness, { exercises: [exerciseA, exerciseB], prSummary: prRebuilt }),
    );
  });
  assert.deepEqual(cardRenders, [], 'structurally equal badges are not a render change');

  cardRenders.length = 0;
  // A's badge changed magnitude; B's did not.
  const prChanged = makeSummary([
    ['a-s1', 120],
    ['b-s1', 80],
  ]);
  act(() => {
    renderer.update(
      React.createElement(CardHarness, { exercises: [exerciseA, exerciseB], prSummary: prChanged }),
    );
  });
  assert.deepEqual(cardRenders, ['we-a'], 'only the card with a changed badge re-rendered');
});

test('toggling a set re-renders only that set row', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await loadRow();

  const sets = [makeSet('s1', 1), makeSet('s2', 2), makeSet('s3', 3)];

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(React.createElement(RowHarness, { sets, exerciseId: 'a' }));
  });
  assert.deepEqual(rowRenders, ['s1', 's2', 's3']);

  rowRenders.length = 0;
  const toggled = sets.map(set => (set.id === 's2' ? { ...set, isCompleted: true } : set));
  act(() => {
    renderer.update(React.createElement(RowHarness, { sets: toggled, exerciseId: 'a' }));
  });

  assert.deepEqual(rowRenders, ['s2'], 'only the affected row re-rendered');
});

test('a rebuilt PR object with equal content does not re-render the row', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await loadRow();

  const set = makeSet('s1', 1);
  const before: SetPRResult = {
    setId: 's1',
    primary: makeAchievement(100),
    achievements: [makeAchievement(100)],
  };
  const after: SetPRResult = {
    setId: 's1',
    primary: makeAchievement(100),
    achievements: [makeAchievement(100)],
  };

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(RowHarness, { sets: [set], exerciseId: 'a', setPR: before }),
    );
  });

  rowRenders.length = 0;
  act(() => {
    renderer.update(
      React.createElement(RowHarness, { sets: [set], exerciseId: 'a', setPR: after }),
    );
  });

  assert.deepEqual(rowRenders, [], 'equal badge content skips the row render');

  rowRenders.length = 0;
  const changed: SetPRResult = {
    setId: 's1',
    primary: makeAchievement(130),
    achievements: [makeAchievement(130)],
  };
  act(() => {
    renderer.update(
      React.createElement(RowHarness, { sets: [set], exerciseId: 'a', setPR: changed }),
    );
  });

  assert.deepEqual(rowRenders, ['s1'], 'a changed badge re-renders the row');
});

test('controller isolates card renders and protects session lifecycle', async t => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  await loadCard();
  // Replace native subscriptions and persistence at the controller boundary; keep the real
  // controller, exercise card, PR calculation, and memo comparator under test.
  mockModule('react-native', {
    Platform: { OS: 'web' },
    BackHandler: { addEventListener: () => ({ remove: noop }) },
    Keyboard: { addListener: () => ({ remove: noop }) },
  });
  mockModule('expo-haptics', {});
  mockModule('expo-keep-awake', { useKeepAwake: noop });
  mockModule('react-native-safe-area-context', {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  });
  mockModule('../../src/database/db', {
    getCompletedWorkoutsForExercises: async () => ({ a: [], b: [] }),
    getExerciseGymScope: async () => undefined,
  });
  const exerciseA = makeActiveExercise('a');
  const exerciseB = makeActiveExercise('b');
  let workout: Workout = {
    id: 'active',
    name: 'Workout',
    gymId: 'gym',
    startTime: '2026-01-01T12:00:00Z',
    durationSeconds: 0,
    totalVolumeKg: 0,
    exercises: [exerciseA, exerciseB],
  };
  const updates: unknown[][] = [];
  const notices: unknown[] = [];
  const confirmations: unknown[] = [];
  const finishAttempts: Array<number | undefined> = [];
  const finishedSummaries: Workout[] = [];
  const movedSets: unknown[][] = [];
  const removedSets: unknown[][] = [];
  const restoredSets: unknown[] = [];
  let finishResult: Workout | null = null;
  let finishError: Error | null = null;
  let confirmResult = true;
  let discarded = 0;
  const workoutActions = {
    gyms: [],
    expandedExercises: new Set(['we-a', 'we-b']),
    toggleExerciseExpanded: noop,
    updateExerciseNotes: noop,
    updateSet: (...args: unknown[]) => updates.push(args),
    removeSet: (...args: unknown[]) => {
      removedSets.push(args);
      return {
        activeExerciseId: args[0],
        index: 1,
        set: { ...changedA.sets[1], setNumber: 2 },
      };
    },
    restoreSet: (removed: unknown) => restoredSets.push(removed),
    moveSet: (...args: unknown[]) => movedSets.push(args),
    addSet: noop,
    toggleSetComplete: noop,
    setExerciseExpanded: noop,
    minimizeWorkout: noop,
    finishWorkout: async (durationOverride?: number) => {
      finishAttempts.push(durationOverride);
      if (finishError) throw finishError;
      return finishResult;
    },
    cancelWorkout: () => {
      discarded += 1;
    },
    activeStopwatch: null,
    setActiveStopwatch: noop,
  };
  mockModule('../../src/context/WorkoutContext', {
    useWorkout: () => ({ ...workoutActions, activeWorkout: workout }),
    useIsRestTimerActive: () => false,
  });
  mockModule('../../src/context/DialogContext', {
    useDialog: () => ({
      confirm: async (options: unknown) => {
        confirmations.push(options);
        return confirmResult;
      },
      notify,
    }),
  });
  function notify(options: unknown) {
    notices.push(options);
    return Promise.resolve();
  }
  const { useActiveWorkoutController } =
    await import('../../src/screens/activeWorkout/useActiveWorkoutController');
  let controller!: ReturnType<typeof useActiveWorkoutController>;
  function ControllerHarness() {
    controller = useActiveWorkoutController({
      onFinish: summary => finishedSummaries.push(summary),
    });
    const stream = controller.stream;
    return React.createElement(
      React.Fragment,
      null,
      stream.exercises.map(exercise =>
        React.createElement(CountedCard, {
          key: exercise.id,
          ...cardProps(exercise),
          ...stream.cardHandlers,
          prSummary: stream.prSummary,
          supersetMeta: stream.supersetMetaMap.get(exercise.id),
          overloadEnabled: stream.overloadEnabled,
          isDeload: stream.isDeload,
          onApplyOverload: stream.onApplyOverload,
          onExplainOverload: stream.onExplainOverload,
        }),
      ),
    );
  }

  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(ControllerHarness));
  });
  const { onApplyOverload, onExplainOverload } = controller.stream;
  cardRenders.length = 0;
  const changedA = toggleSet(exerciseA, 'a-s1');
  workout = { ...workout, exercises: [changedA, exerciseB] };
  await act(async () => {
    renderer.update(React.createElement(ControllerHarness));
  });
  assert.deepEqual(cardRenders, ['we-a'], 'controller changes must not redraw untouched cards');
  assert.equal(controller.stream.onApplyOverload, onApplyOverload);
  assert.equal(controller.stream.onExplainOverload, onExplainOverload);

  const suggestion: OverloadSuggestion = {
    kind: 'add_weight',
    weightKg: 105,
    reps: 6,
    reason: 'All working sets met the rep goal.',
  };
  onApplyOverload(changedA, suggestion);
  onExplainOverload('105 kg × 6', suggestion);
  assert.deepEqual(
    updates,
    [['we-a', 'a-s2', { weightKg: 105, reps: 6, isWeightEdited: true }]],
    'the retained handler skips the now completed set and applies the current suggestion',
  );
  assert.deepEqual(notices, [
    { title: 'Next target: 105 kg × 6', message: 'All working sets met the rep goal.' },
  ]);

  async function setWorkout(next: Workout) {
    workout = next;
    await act(async () => renderer.update(React.createElement(ControllerHarness)));
  }

  await t.test(
    'finishing a saved session forwards its summary and clears the saving state',
    async () => {
      await setWorkout({ ...workout, startTime: new Date().toISOString() });
      finishResult = { ...workout, endTime: new Date().toISOString(), durationSeconds: 600 };
      await act(async () => controller.header.onFinish());
      assert.deepEqual(finishAttempts, [undefined]);
      assert.deepEqual(finishedSummaries, [finishResult]);
      assert.equal(controller.header.isFinishing, false);
      assert.deepEqual(confirmations, [], 'completed sets do not need the empty-session prompt');
    },
  );

  await t.test(
    'failed saves explain the error, keep the session open, and allow a retry',
    async () => {
      notices.length = 0;
      finishResult = null;
      await act(async () => controller.header.onFinish());
      assert.deepEqual(notices, [
        {
          title: 'Save Failed',
          message: 'Could not save the workout session. Your session remains open.',
        },
      ]);
      assert.equal(controller.header.isFinishing, false);
      assert.equal(controller.activeWorkout, workout);
      assert.equal(finishedSummaries.length, 1);

      notices.length = 0;
      finishError = new Error('Storage unavailable');
      await act(async () => controller.header.onFinish());
      assert.deepEqual(notices, [
        {
          title: 'Save Error',
          message: 'An unexpected error occurred while saving.\nStorage unavailable',
        },
      ]);
      assert.equal(controller.header.isFinishing, false);
      assert.equal(finishedSummaries.length, 1);

      finishError = null;
      finishResult = { ...workout, endTime: new Date().toISOString() };
      await act(async () => controller.header.onFinish());
      assert.equal(finishedSummaries.length, 2, 'a failed attempt does not lock out a later save');
      assert.equal(discarded, 0);
    },
  );

  await t.test(
    'declining the empty-session confirmation leaves the workout untouched',
    async () => {
      await setWorkout({ ...workout, exercises: [exerciseA, exerciseB] });
      confirmations.length = 0;
      confirmResult = false;
      const attemptsBefore = finishAttempts.length;
      await act(async () => controller.header.onFinish());
      assert.deepEqual(confirmations, [
        {
          title: 'Finish Workout?',
          message: 'You have not completed any sets. Do you still want to finish?',
          confirmLabel: 'Finish',
          cancelLabel: 'Keep Lifting',
        },
      ]);
      assert.equal(finishAttempts.length, attemptsBefore);
      assert.equal(controller.activeWorkout, workout);
      assert.equal(controller.modals.duration.visible, false);
    },
  );

  await t.test(
    'an excessive session duration must be corrected before the workout is saved',
    async () => {
      await setWorkout({
        ...workout,
        startTime: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
        exercises: [changedA, exerciseB],
      });
      const attemptsBefore = finishAttempts.length;
      await act(async () => controller.header.onFinish());
      assert.equal(controller.modals.duration.visible, true);
      assert.equal(controller.modals.duration.showSafetyPrompt, true);
      assert.equal(finishAttempts.length, attemptsBefore, 'opening the correction does not save');

      act(() => controller.modals.duration.onClose());
      assert.equal(controller.modals.duration.visible, false);
      assert.equal(controller.modals.duration.showSafetyPrompt, false);
      assert.equal(finishAttempts.length, attemptsBefore, 'closing the correction keeps lifting');

      await act(async () => controller.header.onFinish());
      finishResult = { ...workout, durationSeconds: 1800, endTime: new Date().toISOString() };
      await act(async () => controller.modals.duration.onSave(1800));
      assert.equal(finishAttempts.length, attemptsBefore + 1);
      assert.equal(finishAttempts.at(-1), 1800);
      assert.equal(finishedSummaries.at(-1), finishResult);
      assert.equal(controller.modals.duration.visible, false);
      assert.equal(controller.header.isFinishing, false);
    },
  );

  await t.test(
    'discard closes the menu but requires destructive confirmation to cancel',
    async () => {
      confirmations.length = 0;
      confirmResult = false;
      act(() => controller.header.onOpenMenu());
      assert.equal(controller.modals.workoutMenu.visible, true);
      await act(async () => controller.modals.workoutMenu.onDiscard());
      assert.equal(controller.modals.workoutMenu.visible, false);
      assert.equal(discarded, 0);
      assert.deepEqual(confirmations, [
        {
          title: 'Discard Workout?',
          message: 'Are you sure you want to discard this session? All logged sets will be lost.',
          confirmLabel: 'Discard',
          cancelLabel: 'Keep Lifting',
          destructive: true,
        },
      ]);

      confirmResult = true;
      await act(async () => controller.modals.workoutMenu.onDiscard());
      assert.equal(discarded, 1);
    },
  );
  await t.test(
    'set options apply drop weight, edit RPE, move, and delete the selected row',
    async () => {
      updates.length = 0;
      act(() =>
        controller.stream.cardHandlers.onOpenSetOptions('we-a', 'Exercise a', changedA.sets[1]),
      );
      assert.equal(controller.modals.setOptions.target?.set.id, 'a-s2');

      act(() => controller.modals.setOptions.onSelectType('drop'));
      assert.deepEqual(updates.at(-1), [
        'we-a',
        'a-s2',
        { type: 'drop', weightKg: 80, isWeightEdited: true },
      ]);
      assert.equal(controller.modals.setOptions.target?.set.type, 'drop');
      assert.equal(controller.modals.setOptions.target?.set.weightKg, 80);

      act(() => controller.modals.setOptions.onSelectRpe(8));
      assert.deepEqual(updates.at(-1), ['we-a', 'a-s2', { rpe: 8 }]);
      assert.equal(controller.modals.setOptions.target?.set.rpe, 8);
      act(() => controller.modals.setOptions.onSelectRpe(null));
      assert.deepEqual(updates.at(-1), ['we-a', 'a-s2', { rpe: undefined }]);
      assert.equal(controller.modals.setOptions.target?.set.rpe, undefined);

      act(() => controller.modals.setOptions.onMoveSet(-1));
      assert.deepEqual(movedSets, [['we-a', 'a-s2', -1]]);
      act(() => controller.modals.setOptions.onDeleteSet());
      assert.deepEqual(removedSets, [['we-a', 'a-s2']]);
      assert.equal(controller.modals.setOptions.target, null);
      assert.equal(controller.overlays.setUndo.visible, true);
      assert.equal(controller.overlays.setUndo.message, 'Set 2 deleted');
      act(() => controller.overlays.setUndo.onUndo());
      assert.equal(restoredSets.length, 1);
      assert.equal(controller.overlays.setUndo.visible, false);
    },
  );

  await t.test(
    'a set options plate calculator keeps the selected row as its apply target',
    async () => {
      updates.length = 0;
      act(() =>
        controller.stream.cardHandlers.onOpenSetOptions('we-a', 'Exercise a', changedA.sets[1]),
      );
      act(() => controller.modals.setOptions.onOpenPlateCalculator());
      assert.equal(controller.modals.setOptions.target, null);
      assert.equal(controller.modals.plateCalculator.visible, true);
      assert.equal(controller.modals.plateCalculator.initialWeight, 100);

      act(() => controller.modals.plateCalculator.onApply(95));
      assert.deepEqual(updates, [['we-a', 'a-s2', { weightKg: 95, isWeightEdited: true }]]);
      act(() => controller.modals.plateCalculator.onClose());
      assert.equal(controller.modals.plateCalculator.visible, false);
    },
  );
  await t.test('an exercise override drives every unit the controller hands out', async () => {
    mockExerciseUnits = { a: 'lb' };
    await act(async () => {
      renderer.update(React.createElement(ControllerHarness));
    });
    assert.deepEqual(controller.stream.exerciseUnits, { a: 'lb' });
    assert.equal(controller.stream.unit, 'kg', 'the app unit is still handed down');

    act(() =>
      controller.stream.cardHandlers.onOpenSetOptions('we-a', 'Exercise a', changedA.sets[1]),
    );
    assert.equal(controller.modals.setOptions.unit, 'lb');
    act(() => controller.modals.setOptions.onOpenPlateCalculator());
    assert.equal(controller.modals.plateCalculator.unit, 'lb');
    act(() => controller.modals.plateCalculator.onClose());

    act(() =>
      controller.stream.cardHandlers.onOpenSetOptions('we-b', 'Exercise b', exerciseB.sets[0]),
    );
    assert.equal(controller.modals.setOptions.unit, 'kg', 'other exercises follow the app unit');
    act(() => controller.modals.setOptions.onClose());

    act(() => controller.stream.cardHandlers.onOpenMenu(changedA));
    assert.equal(controller.modals.exerciseMenu.weightUnit, 'lb');
    act(() => controller.modals.exerciseMenu.onWarmupCalculator());
    assert.equal(controller.modals.warmup.unit, 'lb');
    act(() => controller.modals.warmup.onClose());

    act(() => controller.stream.cardHandlers.onOpenMenu(changedA));
    act(() => controller.modals.exerciseMenu.onChangeWeightUnit());
    assert.equal(controller.modals.exerciseUnit.visible, true);
    assert.equal(controller.modals.exerciseUnit.exerciseId, 'a');
    mockExerciseUnits = {};
  });
  act(() => renderer.unmount());
});

function durationSet(id: string, overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return { ...makeSet(id, 1), ...overrides };
}

function renderRow(props: Record<string, unknown>): TestRenderer.ReactTestRenderer {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(CountedRow, { ...rowProps(durationSet('d1'), 'we-d'), ...props }),
    );
  });
  return renderer;
}

function timerButtons(renderer: TestRenderer.ReactTestRenderer, label: string) {
  return renderer.root.findAll(
    node => node.type === ('TouchableOpacity' as any) && node.props.accessibilityLabel === label,
  );
}

test('a duration row offers a start button that reports the exercise and set ids', async () => {
  await loadRow();
  const calls: string[][] = [];
  const renderer = renderRow({
    trackingType: 'duration',
    onToggleStopwatch: (exerciseId: string, setId: string) => calls.push([exerciseId, setId]),
  });
  const buttons = timerButtons(renderer, 'Start timer for set 1');
  assert.equal(buttons.length, 1);
  act(() => {
    buttons[0].props.onPress();
  });
  assert.deepEqual(calls, [['we-d', 'd1']]);
});

test('a running stopwatch shows the stop label and the live time', async () => {
  await loadRow();
  const realNow = Date.now;
  Date.now = () => 100_000 + 75_000;
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  try {
    renderer = renderRow({
      trackingType: 'duration',
      stopwatchStartedAt: 100_000,
      onToggleStopwatch: noop,
    });
    assert.equal(timerButtons(renderer, 'Stop timer for set 1').length, 1);
    assert.equal(timerButtons(renderer, 'Start timer for set 1').length, 0);
    const texts = renderer.root.findAllByType('Text' as any).map(n => String(n.props.children));
    assert.ok(texts.includes('1:15'), `live time shown, got ${texts.join('|')}`);
  } finally {
    Date.now = realNow;
    if (renderer) act(() => renderer!.unmount());
  }
});

test('completed and weight by reps rows show no timer button', async () => {
  await loadRow();
  const completed = renderRow({
    set: durationSet('d1', { isCompleted: true }),
    trackingType: 'duration',
    onToggleStopwatch: noop,
  });
  assert.equal(timerButtons(completed, 'Start timer for set 1').length, 0);
  const lifting = renderRow({ trackingType: 'weight_reps', onToggleStopwatch: noop });
  assert.equal(timerButtons(lifting, 'Start timer for set 1').length, 0);
});

test('only a change of the stopwatch start re-renders a row', async () => {
  await loadRow();
  const set = durationSet('d1');
  const base = rowProps(set, 'we-d', { trackingType: 'duration' });
  const compare = (await import('../../src/components/ActiveSetRow')).areRowPropsEqual as any;
  assert.equal(compare(base, { ...base }), true);
  assert.equal(compare(base, { ...base, stopwatchStartedAt: 5 }), false);
  assert.equal(compare(base, { ...base, onToggleStopwatch: () => {} }), false);
});

test('the card passes the running stopwatch only to its own set row', async () => {
  await loadCard();
  const exercise = makeActiveExercise('t');
  const compare = (await import('../../src/components/ActiveExerciseCard'))
    .areCardPropsEqual as any;
  const base = cardProps(exercise);
  assert.equal(compare(base, { ...base, stopwatch: null }), true);
  assert.equal(
    compare(base, { ...base, stopwatch: { exerciseId: 'we-t', setId: 't-s1', startedAt: 1 } }),
    false,
  );
});

function renderRowWithFocusSpies(props: Record<string, unknown>) {
  const focused: string[] = [];
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(CountedRow, { ...rowProps(durationSet('d1'), 'we-d'), ...props }),
      {
        createNodeMock: element => ({
          focus: () => focused.push(String((element.props as any).accessibilityLabel)),
        }),
      },
    );
  });
  return { renderer, focused };
}

function inputNamed(renderer: TestRenderer.ReactTestRenderer, type: string) {
  return renderer.root.findAll(node => (node.type as unknown) === type)[0];
}

test('on web Enter moves to the next field and completes the set from the last one', async () => {
  await loadRow();
  platform.OS = 'web';
  try {
    const toggles: string[][] = [];
    const { renderer, focused } = renderRowWithFocusSpies({
      trackingType: 'weight_reps',
      onToggleSet: (exerciseId: string, setId: string) => toggles.push([exerciseId, setId]),
    });
    act(() => inputNamed(renderer, 'WeightInput').props.onSubmit());
    assert.deepEqual(focused, ['Reps for set 1']);
    assert.deepEqual(toggles, []);
    act(() => inputNamed(renderer, 'RepsInput').props.onSubmit());
    assert.deepEqual(toggles, [['we-d', 'd1']]);
  } finally {
    platform.OS = 'ios';
  }
});

test('on web Enter in the last field of a finished set does nothing', async () => {
  await loadRow();
  platform.OS = 'web';
  try {
    const toggles: string[][] = [];
    const renderer = renderRow({
      trackingType: 'weight_reps',
      set: durationSet('d1', { isCompleted: true }),
      onToggleSet: (exerciseId: string, setId: string) => toggles.push([exerciseId, setId]),
    });
    act(() => inputNamed(renderer, 'RepsInput').props.onSubmit());
    assert.deepEqual(toggles, []);
  } finally {
    platform.OS = 'ios';
  }
});

test('on web Enter walks distance then time and completes from the time field', async () => {
  await loadRow();
  platform.OS = 'web';
  try {
    const toggles: string[][] = [];
    const { renderer, focused } = renderRowWithFocusSpies({
      trackingType: 'distance_duration',
      onToggleSet: (exerciseId: string, setId: string) => toggles.push([exerciseId, setId]),
    });
    act(() => inputNamed(renderer, 'DistanceInput').props.onSubmit());
    assert.deepEqual(focused, ['Set 1 time']);
    act(() => inputNamed(renderer, 'DurationInput').props.onSubmit());
    assert.deepEqual(toggles, [['we-d', 'd1']]);
  } finally {
    platform.OS = 'ios';
  }
});

test('on native the inputs get no submit handler so Done only closes the keyboard', async () => {
  await loadRow();
  const renderer = renderRow({ trackingType: 'weight_reps' });
  assert.equal(inputNamed(renderer, 'WeightInput').props.onSubmit, undefined);
  assert.equal(inputNamed(renderer, 'RepsInput').props.onSubmit, undefined);
});

test('a distance and time row shows last session values only while both fields are empty', async () => {
  await loadRow();
  const previous = { previousDistanceM: 2000, previousDurationSeconds: 600 };
  const placeholders = (over: Partial<WorkoutSet>) => {
    const renderer = renderRow({
      trackingType: 'distance_duration',
      set: durationSet('d1', { ...previous, ...over }),
    });
    return [
      inputNamed(renderer, 'DistanceInput').props.placeholder,
      inputNamed(renderer, 'DurationInput').props.placeholder,
    ];
  };
  assert.deepEqual(placeholders({}), ['2', '10:00']);
  assert.equal(placeholders({ distanceM: 5000 })[1], '0:00', 'typed distance: no time shown');
  assert.equal(placeholders({ durationSeconds: 900 })[0], '-', 'typed time: no distance shown');
});

async function slotStyles() {
  const { styles } = await import('../../src/screens/activeWorkoutStyles');
  return styles as Record<string, unknown>;
}

test('a completed timed row keeps an empty stopwatch slot so its columns stay aligned', async () => {
  await loadRow();
  const styles = await slotStyles();
  const slots = (renderer: TestRenderer.ReactTestRenderer) =>
    renderer.root.findAll(
      node => (node.type as unknown) === 'View' && node.props.style === styles.stopwatchSlot,
    );
  const completed = renderRow({
    set: durationSet('d1', { isCompleted: true }),
    trackingType: 'duration',
    onToggleStopwatch: noop,
  });
  assert.equal(slots(completed).length, 1, 'the completed row renders the placeholder');
  const open = renderRow({ trackingType: 'duration', onToggleStopwatch: noop });
  const button = timerButtons(open, 'Start timer for set 1');
  assert.equal(button[0].props.style, styles.stopwatchSlot, 'the button has the same width');
  const lifting = renderRow({
    set: durationSet('d1', { isCompleted: true }),
    trackingType: 'weight_reps',
    onToggleStopwatch: noop,
  });
  assert.equal(slots(lifting).length, 0, 'weight × reps rows have no slot');
});

test('the header of a timed exercise has a stopwatch spacer; weight × reps has none', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const module = await loadCard();
  const styles = await slotStyles();
  const spacers = (exercise: ActiveExercise, overrides: Record<string, unknown> = {}) => {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        React.createElement(module.ActiveExerciseCard, {
          ...cardProps(exercise, overrides),
          onToggleStopwatch: noop,
        } as any),
      );
    });
    const header = renderer.root.find(
      node => (node.type as unknown) === 'View' && node.props.style === styles.tableHeader,
    );
    return header.findAll(
      node =>
        (node.type as unknown) === 'View' && node.props.style === styles.stopwatchHeaderSpacer,
    ).length;
  };
  const timed: ActiveExercise = { ...makeActiveExercise('t'), trackingType: 'duration' };
  const cardio: ActiveExercise = { ...makeActiveExercise('c'), trackingType: 'distance_duration' };
  assert.equal(spacers(timed), 1);
  assert.equal(spacers(cardio, { showRpeColumn: true }), 1);
  assert.equal(spacers(makeActiveExercise('w')), 0);
});

test('a card follows its exercise unit: header, weight input unit and ghost values, live', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const module = await loadCard();
  const exercise = makeActiveExercise('u');
  exercise.sets = exercise.sets.map(set => ({ ...set, previousWeightKg: 45.3592 }));

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(module.ActiveExerciseCard, cardProps(exercise, { unit: 'lb' }) as any),
    );
  });
  const headerTexts = () =>
    renderer.root.findAll(node => (node.type as unknown) === 'Text').map(n => n.props.children);
  const inputs = () => renderer.root.findAll(node => (node.type as unknown) === 'WeightInput');

  assert.ok(headerTexts().includes('lb'), 'weight column label is lb');
  assert.ok(!headerTexts().includes('kg'));
  assert.equal(inputs().length, 2);
  for (const input of inputs()) {
    assert.equal(input.props.unit, 'lb');
    assert.equal(input.props.placeholder, '100', 'ghost 45.3592 kg shows as 100 lb');
    assert.equal(input.props.value, 100, 'the stored kg value is passed through unchanged');
  }

  act(() => {
    renderer.update(
      React.createElement(module.ActiveExerciseCard, cardProps(exercise, { unit: 'kg' }) as any),
    );
  });
  assert.ok(headerTexts().includes('kg'), 'switching the unit mid-workout relabels the column');
  for (const input of inputs()) {
    assert.equal(input.props.unit, 'kg');
    assert.equal(input.props.placeholder, '45.3592');
    assert.equal(input.props.value, 100);
  }
});
