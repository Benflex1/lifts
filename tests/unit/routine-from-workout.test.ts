import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveExercise, Exercise, SetType, Workout, WorkoutSet } from '../../src/types';
import {
  buildRoutineDraftFromWorkout,
  routineExercisesFromWorkout,
} from '../../src/workout/routine-from-workout';

const exercise = (id: string): Exercise => ({
  id,
  name: `Exercise ${id}`,
  category: 'Chest',
  equipment: 'Barbell',
  primaryMuscles: ['Chest'],
});

function set(reps: number, type: SetType = 'normal', extra: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id: `s-${Math.random()}`,
    setNumber: 1,
    type,
    weightKg: 50,
    reps,
    isCompleted: true,
    ...extra,
  };
}

function ex(id: string, sets: WorkoutSet[], extra: Partial<ActiveExercise> = {}): ActiveExercise {
  return {
    id: `ae-${id}`,
    exerciseId: id,
    exercise: exercise(id),
    sets,
    restTimerSeconds: 90,
    ...extra,
  };
}

function workout(exercises: ActiveExercise[]): Workout {
  return {
    id: 'w1',
    name: 'Push Day',
    gymId: 'g1',
    startTime: '2026-12-01T10:00:00.000Z',
    durationSeconds: 3600,
    totalVolumeKg: 0,
    exercises,
  };
}

const rowsOf = (exercises: ActiveExercise[]) => routineExercisesFromWorkout(workout(exercises));

test('targetSets counts non-warmup sets', () => {
  const rows = rowsOf([ex('a', [set(5, 'warmup'), set(8), set(8, 'drop'), set(8, 'failure')])]);
  assert.equal(rows[0].targetSets, 3);
});

test('targetSets is at least 1 with only warmups or no sets', () => {
  const rows = rowsOf([ex('a', [set(5, 'warmup'), set(5, 'warmup')]), ex('b', [])]);
  assert.deepEqual(
    rows.map(r => r.targetSets),
    [1, 1],
  );
});

test('an exercise target such as 8-12 is kept', () => {
  assert.equal(rowsOf([ex('a', [set(5)], { targetReps: '8-12' })])[0].targetReps, '8-12');
});

test('the first set target is used when the exercise has none', () => {
  assert.equal(rowsOf([ex('a', [set(5, 'normal', { targetReps: '6-8' })])])[0].targetReps, '6-8');
});

test('without a target the most common working reps are used', () => {
  assert.equal(rowsOf([ex('a', [set(8), set(8), set(6)])])[0].targetReps, '8');
});

test('ties in the most common reps go to the higher number', () => {
  assert.equal(rowsOf([ex('a', [set(8), set(8), set(10), set(10)])])[0].targetReps, '10');
});

test('warmup reps do not count toward the most common reps', () => {
  const rows = rowsOf([ex('a', [set(15, 'warmup'), set(15, 'warmup'), set(15, 'warmup'), set(5)])]);
  assert.equal(rows[0].targetReps, '5');
});

test('sets without a reps value do not count toward the most common reps', () => {
  const timed = [
    set(0, 'normal', { durationSeconds: 30 }),
    set(0, 'normal', { durationSeconds: 30 }),
    set(7),
  ];
  assert.equal(rowsOf([ex('a', timed)])[0].targetReps, '7');
});

test('no target and no reps falls back to 10', () => {
  assert.equal(rowsOf([ex('a', [set(0), set(0, 'warmup')])])[0].targetReps, '10');
  assert.equal(rowsOf([ex('b', [])])[0].targetReps, '10');
});

test('rest time and superset id are copied and order is kept', () => {
  const rows = rowsOf([
    ex('b', [set(8)], { restTimerSeconds: 60, supersetId: 'ss1' }),
    ex('a', [set(8)], { restTimerSeconds: 120 }),
  ]);
  assert.deepEqual(
    rows.map(r => [r.exerciseId, r.restTimerSeconds, r.supersetId]),
    [
      ['b', 60, 'ss1'],
      ['a', 120, undefined],
    ],
  );
});

test('the same exercise twice yields two rows', () => {
  assert.equal(rowsOf([ex('a', [set(8)]), ex('a', [set(5)])]).length, 2);
});

test('the draft carries the workout name and the exercise objects', () => {
  const draft = buildRoutineDraftFromWorkout(workout([ex('a', [set(8)]), ex('b', [set(5)])]));
  assert.equal(draft.name, 'Push Day');
  assert.deepEqual(
    draft.exercises.map(r => [r.exerciseId, r.exercise.id]),
    [
      ['a', 'a'],
      ['b', 'b'],
    ],
  );
});

test('rows whose exercise cannot be resolved are left out, the rest keep their data', () => {
  const broken = { ...ex('gone', [set(8)]), exercise: undefined } as unknown as ActiveExercise;
  const draft = buildRoutineDraftFromWorkout(
    workout([broken, ex('b', [set(5)], { supersetId: 's' })]),
  );
  assert.deepEqual(
    draft.exercises.map(r => [r.exerciseId, r.supersetId]),
    [['b', 's']],
  );
});

test('a draft with every row unresolved still has the name and no exercises', () => {
  const broken = { ...ex('gone', [set(8)]), exercise: undefined } as unknown as ActiveExercise;
  const draft = buildRoutineDraftFromWorkout(workout([broken]));
  assert.equal(draft.name, 'Push Day');
  assert.deepEqual(draft.exercises, []);
});
