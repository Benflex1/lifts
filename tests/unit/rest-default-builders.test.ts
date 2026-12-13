import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { Exercise, RoutineExercise } from '../../src/types';
import {
  buildAddedActiveExercise,
  buildRoutineActiveExercise,
} from '../../src/workout/gym-session';

const exercise = { id: 'bench', name: 'Bench Press' } as Exercise;

function added(defaultRestSeconds: number) {
  return buildAddedActiveExercise({
    id: 'ae-1',
    exercise,
    sets: [],
    defaultRestSeconds,
    trackingType: 'weight_reps',
  });
}

function fromRoutine(restTimerSeconds: number) {
  const item = {
    id: 'r-1',
    exerciseId: 'bench',
    exercise,
    targetSets: 3,
    targetReps: '8-12',
    restTimerSeconds,
  } as RoutineExercise;
  return buildRoutineActiveExercise({
    id: 'ae-2',
    item,
    sets: [],
    trackingType: 'weight_reps',
  });
}

describe('default rest timer in built exercises', () => {
  it('gives an exercise added mid-workout the default rest time', () => {
    assert.equal(added(120).restTimerSeconds, 120);
  });

  it('keeps an added exercise off when the default is 0', () => {
    assert.equal(added(0).restTimerSeconds, 0);
  });

  it('keeps a routine row that stores 0 off', () => {
    assert.equal(fromRoutine(0).restTimerSeconds, 0);
  });

  it('keeps the routine row rest time', () => {
    assert.equal(fromRoutine(90).restTimerSeconds, 90);
  });
});
