import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  computeCsvImportPlan,
  createImportGymResolver,
} from '../../src/utils/importer/import-planner';
import { buildWorkoutsCsv } from '../../src/utils/csvExport';
import { DataSnapshot } from '../../src/database/contract';
import { getDefaultExercises } from '../../src/database/seedData';
import type { Gym, Workout } from '../../src/types';

const gym = (id: string, name: string, isDefault = false): Gym => ({
  id,
  name,
  isDefault,
  color: '#3B82F6',
  createdAt: '2026-01-01T00:00:00.000Z',
});

const library = getDefaultExercises();
const pushdown = library.find(e => e.id === 'Triceps_Pushdown')!;

function workout(id: string, gymId: string, startTime: string, weightKg: number): Workout {
  return {
    id,
    name: 'Push A',
    gymId,
    startTime,
    endTime: new Date(Date.parse(startTime) + 3600_000).toISOString(),
    durationSeconds: 3600,
    totalVolumeKg: 0,
    exercises: [
      {
        id: `${id}-ae`,
        exerciseId: pushdown.id,
        exercise: pushdown,
        restTimerSeconds: 90,
        sets: [
          { id: `${id}-s1`, setNumber: 1, type: 'normal', weightKg, reps: 12, isCompleted: true },
        ],
      },
    ],
  };
}

const emptySnapshot = (gyms: Gym[]): DataSnapshot => ({
  workouts: [],
  routines: [],
  exercises: library,
  drafts: [],
  settings: {},
  gyms,
  exerciseGymScopes: [],
});

describe('CSV gym column', () => {
  it('keeps each workout at its own gym through an export and re-import', () => {
    const sourceGyms = [gym('g-uni', 'Uni Gym', true), gym('g-home', 'Home Gym')];
    const csv = buildWorkoutsCsv(
      [
        workout('w1', 'g-uni', '2026-12-17T01:53:19.000Z', 70),
        workout('w2', 'g-home', '2026-12-07T19:49:36.000Z', 27),
      ],
      'kg',
      sourceGyms,
    );

    // The destination knows the uni gym under another ID and has never seen the home gym.
    const destination = emptySnapshot([
      gym('gym-default', 'Default Gym', true),
      gym('x', 'uni gym'),
    ]);
    const preview = computeCsvImportPlan(csv, destination, { targetGymId: 'gym-default' });

    const byWeight = new Map(
      preview.snapshotToMerge.workouts.map(w => [w.exercises[0].sets[0].weightKg, w.gymId]),
    );
    assert.equal(byWeight.get(70), 'x', 'a gym name matches case-insensitively');
    const homeId = byWeight.get(27)!;
    assert.notEqual(homeId, 'gym-default');
    assert.notEqual(homeId, 'x');
    assert.deepEqual(preview.newGymNames, ['Home Gym']);
    assert.equal(preview.snapshotToMerge.gyms.length, 1);
    assert.equal(preview.snapshotToMerge.gyms[0].id, homeId);
    assert.equal(preview.snapshotToMerge.gyms[0].isDefault, false);
  });

  it('puts workouts from a file without a gym column at the picked gym', () => {
    const csv = [
      'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Weight Unit,Reps,RPE,Distance,Distance Unit,Seconds,Notes,Workout Notes,Set Type',
      '2026-12-17 01:53:19,Push A,56m,Triceps Pushdown,1,70,kg,13,null,,,,,,normal',
    ].join('\r\n');
    const destination = emptySnapshot([
      gym('gym-default', 'Default Gym', true),
      gym('g2', 'Second'),
    ]);
    const preview = computeCsvImportPlan(csv, destination, { targetGymId: 'g2' });
    assert.equal(preview.snapshotToMerge.workouts[0].gymId, 'g2');
    assert.deepEqual(preview.newGymNames, []);
    assert.equal(preview.snapshotToMerge.workouts[0].exercises[0].sets[0].rpe, undefined);
  });

  it('creates one gym per new name and reuses it', () => {
    const resolve = createImportGymResolver([gym('a', 'A', true)], 'a');
    const first = resolve(' Studio B ');
    assert.equal(resolve('studio b'), first);
    assert.equal(resolve(''), 'a');
    assert.equal(resolve(undefined), 'a');
    assert.equal(resolve('a'), 'a');
    assert.deepEqual(
      resolve.newGyms().map(g => g.name),
      ['Studio B'],
    );
  });
});
