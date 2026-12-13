import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActiveExercise, WorkoutSet } from '../../src/types';
import {
  elapsedSeconds,
  stopForCompletion,
  stopwatchTargetExists,
  toggleStopwatch,
  type SetStopwatch,
} from '../../src/workout/set-stopwatch';

function makeSet(id: string): WorkoutSet {
  return { id, setNumber: 1, type: 'normal', weightKg: 0, reps: 0, isCompleted: false };
}

function makeExercise(id: string, setIds: string[]): ActiveExercise {
  return {
    id,
    exerciseId: `lib-${id}`,
    restTimerSeconds: 90,
    sets: setIds.map(makeSet),
  } as ActiveExercise;
}

const watch: SetStopwatch = { exerciseId: 'e1', setId: 's1', startedAt: 1_000 };

test('elapsedSeconds floors to whole seconds and never goes negative', () => {
  assert.equal(elapsedSeconds(watch, 61_999), 60);
  assert.equal(elapsedSeconds(watch, 1_000), 0);
  assert.equal(elapsedSeconds(watch, 500), 0);
});

test('stopwatchTargetExists follows the set and the exercise', () => {
  const present = [makeExercise('e1', ['s1', 's2'])];
  assert.equal(stopwatchTargetExists(watch, present), true);
  assert.equal(stopwatchTargetExists(watch, [makeExercise('e1', ['s2'])]), false);
  assert.equal(stopwatchTargetExists(watch, [makeExercise('e2', ['s1'])]), false);
  assert.equal(stopwatchTargetExists(watch, []), false);
});

const exercises = [makeExercise('e1', ['s1', 's2']), makeExercise('e2', ['s3'])];

test('toggleStopwatch starts a stopwatch when none is running', () => {
  const result = toggleStopwatch(null, { exerciseId: 'e1', setId: 's1' }, 5_000, exercises);
  assert.deepEqual(result, {
    stopwatch: { exerciseId: 'e1', setId: 's1', startedAt: 5_000 },
    write: undefined,
  });
});

test('toggleStopwatch stops the running set and writes the elapsed seconds', () => {
  const result = toggleStopwatch(watch, { exerciseId: 'e1', setId: 's1' }, 46_500, exercises);
  assert.equal(result.stopwatch, null);
  assert.deepEqual(result.write, { exerciseId: 'e1', setId: 's1', durationSeconds: 45 });
});

test('toggleStopwatch writes at least one second', () => {
  const result = toggleStopwatch(watch, { exerciseId: 'e1', setId: 's1' }, 1_200, exercises);
  assert.equal(result.write?.durationSeconds, 1);
});

test('starting a second stopwatch stops and writes the first', () => {
  const result = toggleStopwatch(watch, { exerciseId: 'e2', setId: 's3' }, 11_000, exercises);
  assert.deepEqual(result.stopwatch, { exerciseId: 'e2', setId: 's3', startedAt: 11_000 });
  assert.deepEqual(result.write, { exerciseId: 'e1', setId: 's1', durationSeconds: 10 });
});

test('a stopwatch whose set is gone is cleared without writing', () => {
  const gone = [makeExercise('e1', ['s2'])];
  assert.deepEqual(toggleStopwatch(watch, { exerciseId: 'e1', setId: 's1' }, 9_000, gone), {
    stopwatch: null,
    write: undefined,
  });
  const other = toggleStopwatch(watch, { exerciseId: 'e1', setId: 's2' }, 9_000, gone);
  assert.deepEqual(other.stopwatch, { exerciseId: 'e1', setId: 's2', startedAt: 9_000 });
  assert.equal(other.write, undefined);
});

test('completing the running set stops the stopwatch and writes its time first', () => {
  const result = stopForCompletion(watch, 'e1', 's1', 61_999);
  assert.equal(result.stopwatch, null);
  assert.deepEqual(result.write, { exerciseId: 'e1', setId: 's1', durationSeconds: 60 });
});

test('completing a set under one second in writes one second', () => {
  assert.equal(stopForCompletion(watch, 'e1', 's1', 1_300).write?.durationSeconds, 1);
});

test('completing another set leaves the stopwatch alone', () => {
  assert.deepEqual(stopForCompletion(watch, 'e1', 's2', 9_000), { stopwatch: watch });
  assert.deepEqual(stopForCompletion(watch, 'e2', 's1', 9_000), { stopwatch: watch });
});

test('completing a set with no stopwatch running does nothing', () => {
  assert.deepEqual(stopForCompletion(null, 'e1', 's1', 9_000), { stopwatch: null });
});

test('a second start never writes into a set that is already completed', () => {
  const done = [makeExercise('e1', ['s1', 's2']), makeExercise('e2', ['s3'])];
  done[0].sets[0] = { ...done[0].sets[0], isCompleted: true };
  const result = toggleStopwatch(watch, { exerciseId: 'e2', setId: 's3' }, 11_000, done);
  assert.equal(result.write, undefined);
  assert.deepEqual(result.stopwatch, { exerciseId: 'e2', setId: 's3', startedAt: 11_000 });
  assert.equal(
    toggleStopwatch(watch, { exerciseId: 'e1', setId: 's1' }, 11_000, done).write,
    undefined,
  );
});
