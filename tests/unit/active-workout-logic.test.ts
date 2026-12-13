import assert from 'node:assert/strict';
import test from 'node:test';
import { ActiveExercise, Gym, WorkoutSet } from '../../src/types';
import {
  computeDropSetSuggestions,
  computeLiveSetStats,
  findPreviousWorkingSet,
  floatingBaseOffset,
  getCompletedSetIds,
  isMoveDownDisabled,
  isMoveUpDisabled,
  nextSubmitAction,
  resolveDisplayedActiveGym,
  setTableLayout,
  STOPWATCH_SLOT_WIDTH,
  undoToastOffset,
} from '../../src/screens/activeWorkout/activeWorkoutLogic';

function makeSet(id: string, overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    setNumber: 1,
    type: 'normal',
    weightKg: 100,
    reps: 5,
    isCompleted: false,
    ...overrides,
  };
}

function makeActiveExercise(id: string, sets: WorkoutSet[]): ActiveExercise {
  return {
    id,
    exerciseId: `ex-${id}`,
    exercise: {
      id: `ex-${id}`,
      name: `Exercise ${id}`,
      category: 'strength',
      equipment: 'barbell',
      primaryMuscles: ['chest'],
    },
    restTimerSeconds: 90,
    sets,
  };
}

function makeGym(id: string): Gym {
  return {
    id,
    name: id,
    isDefault: false,
    color: '#ff0000',
    createdAt: '2024-01-01T00:00:00.000Z',
  };
}

test('computeLiveSetStats sums completed volume and counts completed sets', () => {
  const exercises = [
    makeActiveExercise('a', [
      makeSet('a1', { weightKg: 100, reps: 5, isCompleted: true }),
      makeSet('a2', { weightKg: 80, reps: 10, isCompleted: false }),
    ]),
    makeActiveExercise('b', [makeSet('b1', { weightKg: 60, reps: 8, isCompleted: true })]),
  ];

  assert.deepEqual(computeLiveSetStats(exercises), {
    liveVolume: 100 * 5 + 60 * 8,
    completedSetsCount: 2,
    totalSetsCount: 3,
  });
  assert.deepEqual(computeLiveSetStats([]), {
    liveVolume: 0,
    completedSetsCount: 0,
    totalSetsCount: 0,
  });
});

test('getCompletedSetIds collects only completed set IDs', () => {
  const exercises = [
    makeActiveExercise('a', [
      makeSet('a1', { isCompleted: true }),
      makeSet('a2', { isCompleted: false }),
    ]),
    makeActiveExercise('b', [makeSet('b1', { isCompleted: true })]),
  ];

  assert.deepEqual([...getCompletedSetIds(exercises)].sort(), ['a1', 'b1']);
});

test('resolveDisplayedActiveGym prefers the active gym, then the workout gym', () => {
  const gyms = [makeGym('g1'), makeGym('g2')];
  const activeGym = makeGym('g2');

  assert.equal(resolveDisplayedActiveGym(activeGym, gyms, 'g1')?.id, 'g2');
  assert.equal(resolveDisplayedActiveGym(null, gyms, 'g1')?.id, 'g1');
  assert.equal(resolveDisplayedActiveGym(null, gyms, 'missing'), null);
  assert.equal(resolveDisplayedActiveGym(null, gyms, undefined), null);
});

test('findPreviousWorkingSet skips warmups, unweighted sets, and later sets', () => {
  const sets = [
    makeSet('s1', { setNumber: 1, type: 'warmup', weightKg: 50 }),
    makeSet('s2', { setNumber: 2, weightKg: 100 }),
    makeSet('s3', { setNumber: 3, weightKg: 0 }),
    makeSet('s4', { setNumber: 4, weightKg: 110 }),
  ];

  assert.equal(findPreviousWorkingSet(sets, 3)?.id, 's2');
  assert.equal(findPreviousWorkingSet(sets, 2)?.id, 's2');
  assert.equal(findPreviousWorkingSet(sets, 1), undefined);
  assert.equal(findPreviousWorkingSet(sets, 0), undefined);
});

test('computeDropSetSuggestions produces 20/25/30 percent reductions rounded to the increment', () => {
  assert.deepEqual(computeDropSetSuggestions(makeSet('s1', { weightKg: 100 }), 'kg'), [
    { pct: 20, kg: 80 },
    { pct: 25, kg: 75 },
    { pct: 30, kg: 70 },
  ]);
});

test('menu move guards reflect list boundaries', () => {
  assert.equal(isMoveUpDisabled(0), true);
  assert.equal(isMoveUpDisabled(-1), true);
  assert.equal(isMoveUpDisabled(1), false);

  assert.equal(isMoveDownDisabled(0, 3), false);
  assert.equal(isMoveDownDisabled(1, 3), false);
  assert.equal(isMoveDownDisabled(2, 3), true);
  assert.equal(isMoveDownDisabled(-1, 3), true);
  assert.equal(isMoveDownDisabled(0, 1), true);
});

test('nextSubmitAction moves on until the last field of the tracking type, then completes', () => {
  assert.equal(nextSubmitAction('weight', 'weight_reps', false), 'focus-next');
  assert.equal(nextSubmitAction('reps', 'weight_reps', false), 'complete');
  assert.equal(nextSubmitAction('reps', 'weight_reps', true), 'none');
  assert.equal(nextSubmitAction('reps', 'bodyweight_reps', false), 'complete');
  assert.equal(nextSubmitAction('weight', 'weighted_bodyweight', false), 'focus-next');
  assert.equal(nextSubmitAction('duration', 'duration', false), 'complete');
  assert.equal(nextSubmitAction('distance', 'distance_duration', false), 'focus-next');
  assert.equal(nextSubmitAction('duration', 'distance_duration', false), 'complete');
});

test('the undo toast sits at the base offset while no rest overlay is showing', () => {
  assert.equal(undoToastOffset(24, { visible: false, height: 72, gap: 12 }), 24);
  assert.equal(undoToastOffset(316, { visible: false, height: 72, gap: 12 }), 316);
});

test('the undo toast stacks above a visible rest overlay with a gap', () => {
  assert.equal(undoToastOffset(24, { visible: true, height: 72, gap: 12 }), 24 + 72 + 12);
  assert.equal(undoToastOffset(316, { visible: true, height: 110, gap: 12 }), 316 + 110 + 12);
});

test('floating overlays sit above the keyboard, or at the default inset without one', () => {
  assert.equal(floatingBaseOffset(0), 24);
  assert.equal(floatingBaseOffset(300), 316);
});

test('timed exercises reserve the stopwatch slot; weight and reps do not', () => {
  assert.equal(setTableLayout('duration', false).stopwatchSlot, true);
  assert.equal(setTableLayout('distance_duration', false).stopwatchSlot, true);
  assert.equal(setTableLayout('weight_reps', true).stopwatchSlot, false);
  assert.equal(setTableLayout('bodyweight_reps', true).stopwatchSlot, false);
});

test('the widest set table still leaves Previous about 56 dp on a 360 dp phone', () => {
  // 360 dp minus screen padding (2 × 12), card padding (2 × 10) and card borders (2 × 1).
  const rowWidth = 360 - 24 - 20 - 2;
  const setBadge = 38;
  const bead = 48;
  const rpe = 46;
  const previous = (type: 'duration' | 'distance_duration', showRpe: boolean) => {
    const layout = setTableLayout(type, showRpe);
    const inputs = type === 'distance_duration' ? 2 : 1;
    return (
      rowWidth -
      setBadge -
      bead -
      inputs * layout.timedInputWidth -
      (layout.stopwatchSlot ? STOPWATCH_SLOT_WIDTH : 0) -
      (layout.rpeColumn ? rpe : 0)
    );
  };
  assert.ok(
    previous('distance_duration', true) >= 56,
    `got ${previous('distance_duration', true)}`,
  );
  assert.ok(previous('distance_duration', false) >= 56);
  assert.ok(previous('duration', true) >= 56, `got ${previous('duration', true)}`);
  assert.equal(setTableLayout('distance_duration', true).rpeColumn, false);
  assert.equal(setTableLayout('duration', true).rpeColumn, true);
  assert.equal(setTableLayout('weight_reps', true).rpeColumn, true);
  assert.equal(setTableLayout('weight_reps', false).rpeColumn, false);
});
