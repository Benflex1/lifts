import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { createStoreFixture } from '../helpers/storeFixture';
import { computeCsvImportPlan } from '../../src/utils/importer/import-planner';
import { getBundledExercise } from '../../src/database/seedData';
import { buildWorkoutsCsv } from '../../src/utils/csvExport';
import { parseWorkoutCsv } from '../../src/utils/importer/csv-parser';
import type { Workout } from '../../src/types';

const PLATFORMS = ['native', 'web'] as const;

describe('CSV Importer End-to-End Integration', () => {
  for (const platform of PLATFORMS) {
    it(`[${platform}] imports workout history, creates custom exercises, updates history and PR stats`, async () => {
      const fixture = await createStoreFixture(platform);
      const store = fixture.store;

      try {
        const defaultGym = await store.getDefaultGym();
        const initialSnapshot = await store.readSnapshot();

        // Realistic Hevy/Strong CSV containing a bundled exercise (Bench Press) and a custom movement
        const csv = `"title","start_time","end_time","description","exercise_title","set_index","set_type","weight_kg","reps","rpe"
"Heavy Push Day","2024-04-10T17:00:00.000Z","2024-04-10T18:15:00.000Z","Great workout","Bench Press (Barbell)",1,"warmup",60,10,
"Heavy Push Day","2024-04-10T17:00:00.000Z","2024-04-10T18:15:00.000Z","Great workout","Bench Press (Barbell)",2,"normal",100,8,8.5
"Heavy Push Day","2024-04-10T17:00:00.000Z","2024-04-10T18:15:00.000Z","Great workout","Bench Press (Barbell)",3,"normal",105,6,9.5
"Heavy Push Day","2024-04-10T17:00:00.000Z","2024-04-10T18:15:00.000Z","Great workout","Custom Belt Squat Machine",1,"normal",120,10,8
"Heavy Push Day","2024-04-10T17:00:00.000Z","2024-04-10T18:15:00.000Z","Great workout","Custom Belt Squat Machine",2,"normal",140,8,9`;

        // 1. Compute Plan
        const plan = computeCsvImportPlan(csv, initialSnapshot, {
          targetGymId: defaultGym.id,
          skipExistingWorkouts: true,
        });

        assert.equal(plan.detectedFormat, 'hevy');
        assert.equal(plan.totalWorkouts, 1);
        assert.equal(plan.totalSets, 5);
        assert.equal(plan.newWorkoutsCount, 1);
        assert.equal(plan.newCustomExercisesCount, 1);
        assert.equal(plan.snapshotToMerge.exercises[0].name, 'Custom Belt Squat Machine');

        // 2. Commit merge
        await store.mergeSnapshot(plan.snapshotToMerge);

        // 3. Verify history
        const history = await store.getWorkoutHistory();
        assert.equal(history.length, 1);
        assert.equal(history[0].name, 'Heavy Push Day');
        assert.equal(history[0].totalSets, 5);
        // Total Volume: (60*10) + (100*8) + (105*6) + (120*10) + (140*8) = 600 + 800 + 630 + 1200 + 1120 = 4350 kg
        assert.equal(history[0].totalVolumeKg, 4350);

        // 4. Verify workout details
        const detail = await store.getWorkoutDetail(history[0].id);
        assert.ok(detail);
        assert.equal(detail?.exercises.length, 2);

        const benchExercise = detail?.exercises[0];
        assert.equal(benchExercise?.exercise.id, 'Barbell_Bench_Press_-_Medium_Grip');
        assert.equal(benchExercise?.sets.length, 3);
        assert.equal(benchExercise?.sets[0].type, 'warmup');
        assert.equal(benchExercise?.sets[1].weightKg, 100);
        assert.equal(benchExercise?.sets[2].weightKg, 105);
        assert.equal(benchExercise?.sets[2].rpe, 9.5);

        const customExercise = detail?.exercises[1];
        assert.equal(customExercise?.exercise.name, 'Custom Belt Squat Machine');
        assert.equal(customExercise?.exercise.isCustom, true);
        assert.equal(customExercise?.sets.length, 2);
        assert.equal(customExercise?.sets[1].weightKg, 140);

        // 5. Verify PR / Stats calculation reflects imported workouts
        const benchStats = await store.getExerciseStats('Barbell_Bench_Press_-_Medium_Grip');
        assert.equal(benchStats.global.maxWeightKg, 105);
        assert.equal(benchStats.global.sessionCount, 1);

        // 6. Test duplicate prevention on re-import
        const secondSnapshot = await store.readSnapshot();
        const reimportPlan = computeCsvImportPlan(csv, secondSnapshot, {
          targetGymId: defaultGym.id,
          skipExistingWorkouts: true,
        });

        assert.equal(reimportPlan.totalWorkouts, 1);
        assert.equal(reimportPlan.duplicateWorkoutsCount, 1);
        assert.equal(reimportPlan.newWorkoutsCount, 0);
        assert.equal(reimportPlan.snapshotToMerge.workouts.length, 0);
      } finally {
        await fixture.dispose();
      }
    });

    it(`[${platform}] allows manual exercise reassignments during import planning and skips unnecessary custom exercise creation`, async () => {
      const fixture = await createStoreFixture(platform);
      const store = fixture.store;

      try {
        const defaultGym = await store.getDefaultGym();
        const initialSnapshot = await store.readSnapshot();

        const csv = `"title","start_time","end_time","description","exercise_title","set_index","set_type","weight_kg","reps","rpe"
"Leg Day","2024-06-15T10:00:00.000Z","2024-06-15T11:00:00.000Z","Quad focus","Custom Belt Squat Machine",1,"normal",150,10,8
"Leg Day","2024-06-15T10:00:00.000Z","2024-06-15T11:00:00.000Z","Quad focus","Custom Belt Squat Machine",2,"normal",170,8,9`;

        // User chooses to assign "Custom Belt Squat Machine" to standard "Leg Press"
        const legPress = getBundledExercise('Leg_Press');

        const plan = computeCsvImportPlan(csv, initialSnapshot, {
          targetGymId: defaultGym.id,
          exerciseOverrides: {
            'custom belt squat machine': legPress,
          },
        });

        assert.equal(plan.totalWorkouts, 1);
        assert.equal(plan.newWorkoutsCount, 1);
        assert.equal(plan.matchedExercisesCount, 1);
        assert.equal(plan.newCustomExercisesCount, 0);
        assert.equal(plan.snapshotToMerge.exercises.length, 0);

        const assignment = plan.exerciseAssignments.find(
          ea => ea.rawName === 'Custom Belt Squat Machine',
        );
        assert.ok(assignment);
        assert.equal(assignment?.isCustom, false);
        assert.equal(assignment?.confidence, 'manual');
        assert.equal(assignment?.assignedExercise.id, 'Leg_Press');

        // Merge snapshot
        await store.mergeSnapshot(plan.snapshotToMerge);

        // Verify imported workout links to Leg Press
        const history = await store.getWorkoutHistory();
        assert.equal(history.length, 1);
        const detail = await store.getWorkoutDetail(history[0].id);
        assert.ok(detail);
        assert.equal(detail?.exercises.length, 1);
        assert.equal(detail?.exercises[0].exercise.id, 'Leg_Press');
        assert.equal(detail?.exercises[0].sets.length, 2);

        // Verify store has 0 custom exercises created
        const updatedSnapshot = await store.readSnapshot();
        const customCount = updatedSnapshot.exercises.filter(e => e.isCustom).length;
        assert.equal(customCount, 0);

        // Verify Leg Press exercise stats updated
        const stats = await store.getExerciseStats('Leg_Press');
        assert.equal(stats.global.maxWeightKg, 170);
        assert.equal(stats.global.sessionCount, 1);
      } finally {
        await fixture.dispose();
      }
    });
  }
});

describe('CSV export round trip', () => {
  it('re-imports what buildWorkoutsCsv wrote', () => {
    const exercise = (name: string) =>
      ({ id: name, name }) as unknown as Workout['exercises'][number]['exercise'];
    const normal = { type: 'normal' as const, isCompleted: true };
    const fixture: Workout[] = [
      {
        id: 'w1',
        name: 'Beinübung, schwer',
        gymId: 'g',
        startTime: new Date(2024, 4, 20, 18, 5, 40).toISOString(),
        endTime: new Date(2024, 4, 20, 19, 15, 40).toISOString(),
        durationSeconds: 4200,
        totalVolumeKg: 0,
        exercises: [
          {
            id: 'a1',
            exerciseId: 'Bench',
            exercise: exercise('Bench Press (Barbell)'),
            restTimerSeconds: 90,
            sets: [
              { ...normal, id: 's1', setNumber: 1, weightKg: 100, reps: 5 },
              { ...normal, id: 's2', setNumber: 2, weightKg: 102.5, reps: 3, rpe: 9 },
            ],
          },
          {
            id: 'a2',
            exerciseId: 'Press',
            exercise: exercise('Schulterdrücken'),
            restTimerSeconds: 90,
            sets: [{ ...normal, id: 's3', setNumber: 1, weightKg: 40, reps: 8 }],
          },
        ],
      },
      {
        id: 'w2',
        name: 'Pull',
        gymId: 'g',
        startTime: new Date(2024, 4, 18, 7, 30, 0).toISOString(),
        endTime: new Date(2024, 4, 18, 8, 0, 0).toISOString(),
        durationSeconds: 1800,
        totalVolumeKg: 0,
        exercises: [
          {
            id: 'a3',
            exerciseId: 'Row',
            exercise: exercise('Barbell Row'),
            restTimerSeconds: 90,
            sets: [{ ...normal, id: 's4', setNumber: 1, weightKg: 70, reps: 10 }],
          },
        ],
      },
    ];

    const { sessions, detectedFormat } = parseWorkoutCsv(buildWorkoutsCsv(fixture, 'kg'));

    assert.equal(detectedFormat, 'strong');
    assert.deepEqual(
      sessions.map(s => s.name),
      ['Beinübung, schwer', 'Pull'],
    );
    assert.ok(
      sessions.every(s => s.legacyStartTime === undefined),
      'an exported file carries no legacy start time',
    );
    const minute = (iso: string) => Math.floor(Date.parse(iso) / 60000);
    assert.deepEqual(
      sessions.map(s => minute(s.startTime)),
      fixture.map(w => minute(w.startTime)),
    );
    assert.deepEqual(
      sessions.map(s => s.durationSeconds),
      [4200, 1800],
    );
    assert.deepEqual(
      sessions[0].exerciseGroups.map(g => g.rawName),
      ['Bench Press (Barbell)', 'Schulterdrücken'],
    );
    assert.deepEqual(
      sessions[0].exerciseGroups[0].sets.map(s => [s.weightKg, s.reps, s.rpe]),
      [
        [100, 5, undefined],
        [102.5, 3, 9],
      ],
    );
    assert.equal(sessions[0].exerciseGroups[1].sets[0].weightKg, 40);
    assert.equal(sessions[1].exerciseGroups[0].sets[0].reps, 10);
  });

  it('keeps set types, notes, pounds, distance and timed sets', () => {
    const exercise = (name: string) =>
      ({ id: name, name }) as unknown as Workout['exercises'][number]['exercise'];
    const done = { isCompleted: true };
    const fixture: Workout[] = [
      {
        id: 'w1',
        name: 'Mixed',
        gymId: 'g',
        startTime: new Date(2024, 4, 20, 18, 0, 0).toISOString(),
        endTime: new Date(2024, 4, 20, 19, 0, 0).toISOString(),
        durationSeconds: 3600,
        totalVolumeKg: 0,
        notes: 'Workout, felt "great"',
        exercises: [
          {
            id: 'a1',
            exerciseId: 'Bench',
            exercise: exercise('Bench Press (Barbell)'),
            restTimerSeconds: 90,
            notes: 'pause reps',
            sets: [
              { ...done, id: 's1', setNumber: 1, type: 'warmup', weightKg: 45.359237, reps: 10 },
              { ...done, id: 's2', setNumber: 2, type: 'normal', weightKg: 90.718474, reps: 5 },
              { ...done, id: 's3', setNumber: 3, type: 'drop', weightKg: 68.0388555, reps: 8 },
              { ...done, id: 's4', setNumber: 4, type: 'failure', weightKg: 45.359237, reps: 12 },
            ],
          },
          {
            id: 'a2',
            exerciseId: 'Squat',
            exercise: exercise('Squat (Barbell)'),
            restTimerSeconds: 90,
            notes: 'warm up the knees, drop set later, go to failure',
            sets: [
              { ...done, id: 's5', setNumber: 1, type: 'normal', weightKg: 90.718474, reps: 5 },
              { ...done, id: 's6', setNumber: 2, type: 'normal', weightKg: 90.718474, reps: 5 },
            ],
          },
          {
            id: 'a3',
            exerciseId: 'Row',
            exercise: exercise('Rowing Machine'),
            restTimerSeconds: 90,
            sets: [
              {
                ...done,
                id: 's7',
                setNumber: 1,
                type: 'normal',
                weightKg: 0,
                reps: 0,
                distanceM: 2000,
                durationSeconds: 480,
              },
            ],
          },
          {
            id: 'a4',
            exerciseId: 'Plank',
            exercise: exercise('Plank'),
            restTimerSeconds: 60,
            sets: [
              {
                ...done,
                id: 's8',
                setNumber: 1,
                type: 'normal',
                weightKg: 0,
                reps: 0,
                durationSeconds: 60,
              },
            ],
          },
        ],
      },
    ];

    const { sessions, detectedFormat } = parseWorkoutCsv(buildWorkoutsCsv(fixture, 'lb'), [], {
      defaultUnit: 'kg',
    });

    assert.equal(detectedFormat, 'strong');
    assert.equal(sessions.length, 1);
    const [session] = sessions;
    assert.equal(session.notes, 'Workout, felt "great"');
    const [bench, squat, row, plank] = session.exerciseGroups;
    assert.deepEqual(
      bench.sets.map(s => s.type),
      ['warmup', 'normal', 'drop', 'failure'],
    );
    assert.deepEqual(
      bench.sets.map(s => s.weightKg),
      [45.36, 90.72, 68.04, 45.36],
    );
    assert.equal(bench.notes, 'pause reps');
    assert.deepEqual(
      squat.sets.map(s => s.type),
      ['normal', 'normal'],
    );
    assert.equal(squat.notes, 'warm up the knees, drop set later, go to failure');
    assert.deepEqual(
      [row.sets[0].distanceM, row.sets[0].durationSeconds, row.sets[0].type],
      [2000, 480, 'normal'],
    );
    assert.deepEqual(
      [plank.sets[0].durationSeconds, plank.sets[0].reps, plank.sets[0].distanceM],
      [60, 0, undefined],
    );
  });
});
