import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  ActiveExercise,
  Exercise,
  Routine,
  RoutineExercise,
  SetType,
  Workout,
  WorkoutSet,
} from '../../src/types';
import {
  applyWorkoutToRoutine,
  buildRoutineDraftFromWorkout,
  routineDiffersFromWorkout,
  shouldOfferRoutineUpdate,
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

function row(id: string, sets: number, extra: Partial<RoutineExercise> = {}): RoutineExercise {
  return {
    id: `re-${id}-${Math.random()}`,
    exerciseId: id,
    exercise: exercise(id),
    orderIndex: 0,
    targetSets: sets,
    targetReps: '8-12',
    restTimerSeconds: 120,
    ...extra,
  };
}

function routineOf(exercises: RoutineExercise[]): Routine {
  return { id: 'r1', name: 'Push', exercises, createdAt: '2026-01-01T00:00:00.000Z' };
}

const threeSets = () => [set(8), set(8), set(8)];

test('same structure is not different; weights, reps and warmups are ignored', () => {
  const routine = routineOf([row('a', 3), row('b', 3)]);
  const w = workout([
    ex('a', [set(5, 'warmup'), ...threeSets().map(s => ({ ...s, weightKg: 99, reps: 3 }))]),
    ex('b', threeSets()),
  ]);
  assert.equal(routineDiffersFromWorkout(routine, w), false);
});

test('an added or removed exercise differs', () => {
  const routine = routineOf([row('a', 3)]);
  assert.equal(
    routineDiffersFromWorkout(routine, workout([ex('a', threeSets()), ex('b', threeSets())])),
    true,
  );
  assert.equal(
    routineDiffersFromWorkout(
      routineOf([row('a', 3), row('b', 3)]),
      workout([ex('a', threeSets())]),
    ),
    true,
  );
});

test('one working set fewer differs', () => {
  assert.equal(
    routineDiffersFromWorkout(routineOf([row('a', 3)]), workout([ex('a', [set(8), set(8)])])),
    true,
  );
});

test('reordered exercises differ', () => {
  const routine = routineOf([row('a', 3), row('b', 3)]);
  assert.equal(
    routineDiffersFromWorkout(routine, workout([ex('b', threeSets()), ex('a', threeSets())])),
    true,
  );
});

test('superset ids that differ but group the same positions are not different', () => {
  const routine = routineOf([
    row('a', 3, { supersetId: 'old' }),
    row('b', 3, { supersetId: 'old' }),
    row('c', 3),
  ]);
  const w = workout([
    ex('a', threeSets(), { supersetId: 'new' }),
    ex('b', threeSets(), { supersetId: 'new' }),
    ex('c', threeSets()),
  ]);
  assert.equal(routineDiffersFromWorkout(routine, w), false);
});

test('different superset grouping differs', () => {
  const routine = routineOf([
    row('a', 3, { supersetId: 'x' }),
    row('b', 3, { supersetId: 'x' }),
    row('c', 3),
  ]);
  const w = workout([
    ex('a', threeSets()),
    ex('b', threeSets(), { supersetId: 'y' }),
    ex('c', threeSets(), { supersetId: 'y' }),
  ]);
  assert.equal(routineDiffersFromWorkout(routine, w), true);
  const none = workout([ex('a', threeSets()), ex('b', threeSets()), ex('c', threeSets())]);
  assert.equal(routineDiffersFromWorkout(routine, none), true);
});

test('apply keeps target reps and rest of existing exercises and takes sets from the workout', () => {
  const routine = routineOf([row('a', 3)]);
  const rows = applyWorkoutToRoutine(
    routine,
    workout([ex('a', [set(5), set(5), set(5), set(5)], { restTimerSeconds: 45 })]),
  );
  assert.deepEqual(rows, [
    { exerciseId: 'a', targetSets: 4, targetReps: '8-12', restTimerSeconds: 120 },
  ]);
});

test('apply drops removed exercises and derives values for new ones', () => {
  const routine = routineOf([row('a', 3), row('gone', 3)]);
  const rows = applyWorkoutToRoutine(
    routine,
    workout([ex('a', threeSets()), ex('new', [set(6), set(6)], { restTimerSeconds: 60 })]),
  );
  assert.deepEqual(
    rows.map(r => r.exerciseId),
    ['a', 'new'],
  );
  assert.deepEqual(rows[1], {
    exerciseId: 'new',
    targetSets: 2,
    targetReps: '6',
    restTimerSeconds: 60,
  });
});

test('apply matches an exercise that appears twice by occurrence', () => {
  const routine = routineOf([
    row('a', 3, { targetReps: '5', restTimerSeconds: 180 }),
    row('b', 3),
    row('a', 3, { targetReps: '12-15', restTimerSeconds: 60 }),
  ]);
  const rows = applyWorkoutToRoutine(
    routine,
    workout([ex('a', threeSets()), ex('b', threeSets()), ex('a', threeSets())]),
  );
  assert.deepEqual(
    rows.map(r => [r.targetReps, r.restTimerSeconds]),
    [
      ['5', 180],
      ['8-12', 120],
      ['12-15', 60],
    ],
  );
  const swapped = applyWorkoutToRoutine(
    routine,
    workout([ex('b', threeSets()), ex('a', threeSets())]),
  );
  assert.deepEqual(swapped[1].targetReps, '5');
});

test('apply writes the workout superset ids', () => {
  const routine = routineOf([
    row('a', 3, { supersetId: 'old' }),
    row('b', 3, { supersetId: 'old' }),
  ]);
  const rows = applyWorkoutToRoutine(
    routine,
    workout([ex('a', threeSets(), { supersetId: 'new' }), ex('b', threeSets())]),
  );
  assert.equal(rows[0].supersetId, 'new');
  assert.equal('supersetId' in rows[1], false);
});

test('the card is offered only for a linked, found, differing routine that is not yet updated', () => {
  const routine = routineOf([row('a', 3)]);
  const changed = { ...workout([ex('a', [set(8)])]), routineId: 'r1' };
  assert.equal(shouldOfferRoutineUpdate(changed, routine, false), true);
  assert.equal(shouldOfferRoutineUpdate(changed, routine, true), false);
  assert.equal(shouldOfferRoutineUpdate(changed, null, false), false);
  assert.equal(
    shouldOfferRoutineUpdate({ ...changed, routineId: undefined }, routine, false),
    false,
  );
  assert.equal(shouldOfferRoutineUpdate({ ...changed, routineId: 'other' }, routine, false), false);
  assert.equal(shouldOfferRoutineUpdate(null, routine, false), false);
  const same = { ...workout([ex('a', threeSets())]), routineId: 'r1' };
  assert.equal(shouldOfferRoutineUpdate(same, routine, false), false);
});

const done = (reps: number, type: SetType = 'normal') => set(reps, type);
const open = (reps: number, type: SetType = 'normal') => set(reps, type, { isCompleted: false });

test('uncompleted sets are not counted: 4 rows with 3 completed match a 3-set routine', () => {
  const routine = routineOf([row('a', 3)]);
  const w = workout([ex('a', [done(8), done(8), done(8), open(8)])]);
  assert.equal(routineDiffersFromWorkout(routine, w), false);
  assert.equal(applyWorkoutToRoutine(routine, w)[0].targetSets, 3);
  assert.equal(rowsOf([ex('a', [done(8), done(8), done(8), open(8)])])[0].targetSets, 3);
});

test('most common reps look only at completed working sets', () => {
  assert.equal(rowsOf([ex('a', [done(5), open(12), open(12)])])[0].targetReps, '5');
});

test('save as routine keeps a skipped exercise with one set', () => {
  const rows = rowsOf([ex('a', [done(8)]), ex('b', [open(8), open(8)]), ex('c', [])]);
  assert.deepEqual(
    rows.map(r => [r.exerciseId, r.targetSets]),
    [
      ['a', 1],
      ['b', 1],
      ['c', 1],
    ],
  );
});

test('a warmup-only exercise counts as one working set', () => {
  assert.equal(rowsOf([ex('a', [done(5, 'warmup'), done(5, 'warmup')])])[0].targetSets, 1);
});

test('a skipped routine exercise is unchanged and its row is kept on apply', () => {
  const routine = routineOf([row('a', 3), row('b', 4, { targetReps: '5', restTimerSeconds: 200 })]);
  const w = workout([
    ex('a', threeSets()),
    ex('b', [open(8), open(8)], { restTimerSeconds: 30, targetReps: '20' }),
  ]);
  assert.equal(routineDiffersFromWorkout(routine, w), false);
  assert.deepEqual(applyWorkoutToRoutine(routine, w)[1], {
    exerciseId: 'b',
    targetSets: 4,
    targetReps: '5',
    restTimerSeconds: 200,
  });
});

test('a routine exercise with only completed warmups counts as skipped', () => {
  const routine = routineOf([row('a', 3)]);
  const w = workout([ex('a', [done(5, 'warmup'), open(8)])]);
  assert.equal(routineDiffersFromWorkout(routine, w), false);
  assert.equal(applyWorkoutToRoutine(routine, w)[0].targetSets, 3);
});

test('an added exercise without completed sets is ignored by diff and apply', () => {
  const routine = routineOf([row('a', 3)]);
  const w = workout([ex('a', threeSets()), ex('new', [open(8), open(8)]), ex('empty', [])]);
  assert.equal(routineDiffersFromWorkout(routine, w), false);
  assert.deepEqual(
    applyWorkoutToRoutine(routine, w).map(r => r.exerciseId),
    ['a'],
  );
});

test('an added exercise with completed sets differs and is added', () => {
  const routine = routineOf([row('a', 3)]);
  const w = workout([ex('a', threeSets()), ex('new', [done(6), done(6), open(6)])]);
  assert.equal(routineDiffersFromWorkout(routine, w), true);
  assert.deepEqual(
    applyWorkoutToRoutine(routine, w).map(r => [r.exerciseId, r.targetSets]),
    [
      ['a', 3],
      ['new', 2],
    ],
  );
});

test('an extra untouched occurrence of a routine exercise is ignored', () => {
  const routine = routineOf([row('a', 3)]);
  const w = workout([ex('a', threeSets()), ex('a', [open(8)])]);
  assert.equal(routineDiffersFromWorkout(routine, w), false);
  assert.equal(applyWorkoutToRoutine(routine, w).length, 1);
});
