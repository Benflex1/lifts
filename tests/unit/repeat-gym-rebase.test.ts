import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import type { ActiveExercise, WorkoutSet } from '../../src/types';
import { rebaseRepeatedExerciseOnGym } from '../../src/workout/gym-session';

function repeatedSet(n: number, weightKg: number, overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id: `s${n}`,
    setNumber: n,
    type: 'normal',
    weightKg,
    reps: 12,
    isCompleted: false,
    previousWeightKg: weightKg,
    previousReps: 12,
    previousGymId: 'g-uni',
    previousGymName: 'Uni Gym',
    ...overrides,
  };
}

const exercise = (sets: WorkoutSet[]): ActiveExercise => ({
  id: 'ae',
  exerciseId: 'Triceps_Pushdown',
  exercise: {
    id: 'Triceps_Pushdown',
    name: 'Triceps Pushdown',
    category: 'strength',
    equipment: 'cable',
    primaryMuscles: ['triceps'],
  },
  sets,
  restTimerSeconds: 90,
});

describe('rebaseRepeatedExerciseOnGym', () => {
  it("replaces another gym's numbers with this gym's history", () => {
    const repeated = exercise([repeatedSet(1, 70), repeatedSet(2, 75)]);
    const rebased = rebaseRepeatedExerciseOnGym(repeated, new Set(['g-home']), [
      { weightKg: 27, reps: 15 },
      { weightKg: 32, reps: 10 },
      { weightKg: 41, reps: 5 },
    ]);
    assert.deepEqual(
      rebased.sets.map(s => [
        s.weightKg,
        s.reps,
        s.previousWeightKg,
        s.previousReps,
        s.previousGymId,
      ]),
      [
        [0, 0, 27, 15, undefined],
        [0, 0, 32, 10, undefined],
      ],
    );
    assert.ok(rebased.sets.every(s => s.isWeightEdited === false));
  });

  it('keeps the source numbers when this gym has no history of its own', () => {
    const repeated = exercise([repeatedSet(1, 70)]);
    assert.equal(rebaseRepeatedExerciseOnGym(repeated, new Set(['g-home']), []), repeated);
    const foreign = [{ weightKg: 70, reps: 12, sourceGymId: 'g-uni', sourceGymName: 'Uni Gym' }];
    assert.equal(rebaseRepeatedExerciseOnGym(repeated, new Set(['g-home']), foreign), repeated);
  });

  it('leaves global exercises, same-gym repeats and linked gyms alone', () => {
    const repeated = exercise([repeatedSet(1, 70)]);
    const local = [{ weightKg: 27, reps: 15 }];
    assert.equal(rebaseRepeatedExerciseOnGym(repeated, null, local), repeated);
    assert.equal(
      rebaseRepeatedExerciseOnGym(repeated, new Set(['g-home', 'g-uni']), local),
      repeated,
    );
    const sameGym = exercise([repeatedSet(1, 70, { previousGymId: undefined })]);
    assert.equal(rebaseRepeatedExerciseOnGym(sameGym, new Set(['g-home']), local), sameGym);
  });

  it('keeps completed sets as they are', () => {
    const done = repeatedSet(1, 70, { isCompleted: true });
    const rebased = rebaseRepeatedExerciseOnGym(
      exercise([done, repeatedSet(2, 75)]),
      new Set(['g-home']),
      [{ weightKg: 27, reps: 15 }],
    );
    assert.equal(rebased.sets[0], done);
    assert.equal(rebased.sets[1].previousWeightKg, 27);
  });
});
