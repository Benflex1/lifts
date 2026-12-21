import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { computeCsvImportPlan } from '../../src/utils/importer/import-planner';
import { DataSnapshot } from '../../src/database/contract';
import { getDefaultExercises } from '../../src/database/seedData';
import { parseWorkoutDateWithLegacy } from '../../src/utils/importer/date-parser';

/** Runs `fn` with the process in `timeZone`; Node re-reads `TZ` when it changes. */
function inZone<T>(timeZone: string, fn: () => T): T {
  const previous = process.env.TZ;
  process.env.TZ = timeZone;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

/** Makes the engine's `Date.parse` reject `texts`, as Hermes does for textual dates. */
function withoutNativeParse<T>(texts: string[], fn: () => T): T {
  const original = Date.parse;
  Date.parse = (value: string) => (texts.includes(value) ? NaN : original(value));
  try {
    return fn();
  } finally {
    Date.parse = original;
  }
}

describe('CSV Import Planner', () => {
  const baseSnapshot: DataSnapshot = {
    workouts: [
      {
        id: 'existing-w-1',
        name: 'Existing Push Day',
        gymId: 'gym-default',
        startTime: '2024-05-20T18:00:00.000Z',
        durationSeconds: 3600,
        totalVolumeKg: 1000,
        exercises: [],
      },
    ],
    routines: [],
    exercises: getDefaultExercises(),
    drafts: [],
    settings: {},
    gyms: [
      {
        id: 'gym-default',
        name: 'Default Gym',
        isDefault: true,
        color: '#3B82F6',
        createdAt: '2024-01-01T00:00:00.000Z',
      },
      {
        id: 'gym-secondary',
        name: 'Secondary Gym',
        isDefault: false,
        color: '#10B981',
        createdAt: '2024-01-01T00:00:00.000Z',
      },
    ],
    exerciseGymScopes: [],
  };

  const csv = `"title","start_time","end_time","description","exercise_title","set_index","set_type","weight_kg","reps","rpe"
"New Workout","2024-06-01T10:00:00.000Z","2024-06-01T11:00:00.000Z","","Bench Press (Barbell)",1,"normal",100,8,8
"Existing Workout","2024-05-20T18:00:00.000Z","2024-05-20T19:00:00.000Z","","Bench Press (Barbell)",1,"normal",90,8,8`;

  it('detects duplicate workouts and skips them when skipExistingWorkouts is true', () => {
    const plan = computeCsvImportPlan(csv, baseSnapshot, {
      targetGymId: 'gym-secondary',
      skipExistingWorkouts: true,
    });

    assert.equal(plan.totalWorkouts, 2);
    assert.equal(plan.duplicateWorkoutsCount, 1);
    assert.equal(plan.newWorkoutsCount, 1);
    assert.equal(plan.snapshotToMerge.workouts.length, 1);
    assert.equal(plan.snapshotToMerge.workouts[0].name, 'New Workout');
    assert.equal(plan.snapshotToMerge.workouts[0].gymId, 'gym-secondary');
  });

  it('imports duplicate workouts with new IDs when skipExistingWorkouts is false', () => {
    const plan = computeCsvImportPlan(csv, baseSnapshot, {
      targetGymId: 'gym-secondary',
      skipExistingWorkouts: false,
    });

    assert.equal(plan.totalWorkouts, 2);
    assert.equal(plan.duplicateWorkoutsCount, 1);
    assert.equal(plan.newWorkoutsCount, 2);
    assert.equal(plan.snapshotToMerge.workouts.length, 2);
  });

  it('computes correct date range and volume', () => {
    const plan = computeCsvImportPlan(csv, baseSnapshot, {
      targetGymId: 'gym-default',
      skipExistingWorkouts: false,
    });

    assert.ok(plan.dateRange);
    assert.equal(plan.dateRange?.start, '2024-05-20');
    assert.equal(plan.dateRange?.end, '2024-06-01');

    const firstWorkout = plan.snapshotToMerge.workouts.find(w => w.name === 'New Workout');
    assert.ok(firstWorkout);
    // 100 kg * 8 reps = 800 kg
    assert.equal(firstWorkout?.totalVolumeKg, 800);
  });

  it('detects in-file duplicate workouts within the same CSV', () => {
    const csvWithInFileDup = `"title","start_time","end_time","description","exercise_title","set_index","set_type","weight_kg","reps","rpe"
"Morning Session A","2024-08-01T08:00:00.000Z","2024-08-01T09:00:00.000Z","","Squat (Barbell)",1,"normal",120,5,8
"Morning Session B","2024-08-01T08:00:00.000Z","2024-08-01T09:00:00.000Z","","Squat (Barbell)",1,"normal",120,5,8`;

    const plan = computeCsvImportPlan(
      csvWithInFileDup,
      { ...baseSnapshot, workouts: [] },
      {
        targetGymId: 'gym-default',
        skipExistingWorkouts: true,
      },
    );

    assert.equal(plan.totalWorkouts, 2);
    assert.equal(plan.duplicateWorkoutsCount, 1);
    assert.equal(plan.newWorkoutsCount, 1);
    assert.equal(plan.snapshotToMerge.workouts.length, 1);
  });
});

describe('re-importing a file imported before wall times were read locally', () => {
  // The old import stored the file's workout name; `csvFor` names its rows "Workout 0", "Workout 1"…
  const snapshotWith = (startTime: string | null, name = 'Workout 0'): DataSnapshot => ({
    workouts:
      startTime === null
        ? []
        : [
            {
              id: 'old',
              name,
              gymId: 'gym-default',
              startTime,
              durationSeconds: 3600,
              totalVolumeKg: 800,
              exercises: [],
            },
          ],
    routines: [],
    exercises: getDefaultExercises(),
    drafts: [],
    settings: {},
    gyms: [
      {
        id: 'gym-default',
        name: 'Default Gym',
        isDefault: true,
        color: '#3B82F6',
        createdAt: '2024-01-01T00:00:00.000Z',
      },
    ],
    exerciseGymScopes: [],
  });
  const csvFor = (...starts: string[]) =>
    [
      '"title","start_time","end_time","description","exercise_title","set_index","set_type","weight_kg","reps","rpe"',
      ...starts.map(
        (start, i) => `"Workout ${i}","${start}","","","Bench Press (Barbell)",1,"normal",100,8,8`,
      ),
    ].join('\n');

  // What the previous parser stored for each text (it read these wall times as UTC).
  const formats: Array<{
    name: string;
    text: string;
    oldIso: string;
    sameDay: string;
    hermes?: boolean;
  }> = [
    {
      name: 'date only',
      text: '2024-07-01',
      oldIso: '2024-07-01T00:00:00.000Z',
      sameDay: '2024-07-01 07:00:00',
    },
    {
      name: 'dot date',
      text: '15.03.2024 18:30',
      oldIso: '2024-03-15T18:30:00.000Z',
      sameDay: '15.03.2024 07:00',
    },
    {
      name: 'slash date',
      text: '15/03/2024 18:30',
      oldIso: '2024-03-15T18:30:00.000Z',
      sameDay: '15/03/2024 07:00',
    },
    {
      name: 'textual month (engine without a native parse)',
      text: '15 Jul 2024, 09:30',
      oldIso: '2024-07-15T09:30:00.000Z',
      sameDay: '15 Jul 2024, 18:00',
      hermes: true,
    },
  ];

  for (const zone of ['Europe/Berlin', 'America/Los_Angeles']) {
    for (const f of formats) {
      it(`skips the ${f.name} workout stored by the old parser (${zone})`, () => {
        inZone(zone, () => {
          const run = () =>
            computeCsvImportPlan(csvFor(f.text, f.sameDay), snapshotWith(f.oldIso), {
              targetGymId: 'gym-default',
              skipExistingWorkouts: true,
            });
          const plan = f.hermes ? withoutNativeParse([f.text, f.sameDay], run) : run();
          assert.equal(plan.totalWorkouts, 2);
          assert.equal(plan.duplicateWorkoutsCount, 1, 'the earlier import is recognised');
          assert.equal(plan.newWorkoutsCount, 1, 'a new workout on the same day still imports');
          assert.deepEqual(
            plan.snapshotToMerge.workouts.map(w => w.name),
            ['Workout 1'],
          );
          assert.ok(
            plan.snapshotToMerge.workouts.every(w => !('legacyStartTime' in w)),
            'the legacy instant is never stored',
          );
        });
      });
    }
  }

  it('recognises a date-only file in UTC too, where the instant moved from midnight to 10:00', () => {
    inZone('UTC', () => {
      const plan = computeCsvImportPlan(
        csvFor('2024-07-01'),
        snapshotWith('2024-07-01T00:00:00.000Z'),
        {
          targetGymId: 'gym-default',
          skipExistingWorkouts: true,
        },
      );
      assert.equal(plan.newWorkoutsCount, 0);
    });
  });

  it('imports a workout whose legacy instant matches a stored workout of another name', () => {
    for (const zone of ['Europe/Berlin', 'America/Los_Angeles']) {
      for (const f of formats) {
        inZone(zone, () => {
          const run = () =>
            computeCsvImportPlan(
              csvFor(f.text, f.sameDay),
              snapshotWith(f.oldIso, 'Something else'),
              { targetGymId: 'gym-default', skipExistingWorkouts: true },
            );
          const plan = f.hermes ? withoutNativeParse([f.text, f.sameDay], run) : run();
          assert.equal(plan.duplicateWorkoutsCount, 0, `${f.name} in ${zone}`);
          assert.equal(plan.newWorkoutsCount, 2, `${f.name} in ${zone}`);
        });
      }
    }
  });

  // Two timed workouts whose local start times differ by exactly the zone's UTC offset: the later
  // one's new instant equals the earlier one's legacy instant. Neither may hide the other.
  const offsetPairs: Array<{ zone: string; a: string; b: string; hermes?: boolean }> = [
    { zone: 'Europe/Berlin', a: '15 Jan 2024, 19:30', b: '15 Jan 2024, 18:30', hermes: true },
    { zone: 'Europe/Berlin', a: '15.07.2024 20:00', b: '15.07.2024 18:00' },
    { zone: 'America/Los_Angeles', a: '15/07/2024 07:00', b: '15/07/2024 14:00' },
  ];
  for (const pair of offsetPairs) {
    for (const rows of [
      [pair.a, pair.b],
      [pair.b, pair.a],
    ]) {
      it(`imports both "${rows[0]}" and "${rows[1]}" from one file (${pair.zone})`, () => {
        inZone(pair.zone, () => {
          const run = () =>
            computeCsvImportPlan(csvFor(...rows), snapshotWith(null), {
              targetGymId: 'gym-default',
              skipExistingWorkouts: true,
            });
          const plan = pair.hermes ? withoutNativeParse(rows, run) : run();
          assert.equal(plan.duplicateWorkoutsCount, 0);
          assert.equal(plan.newWorkoutsCount, 2);
        });
      });
    }
  }

  for (const rows of [
    ['15.01.2024 19:30', '15.01.2024 18:30'],
    ['15.01.2024 18:30', '15.01.2024 19:30'],
  ]) {
    it(`does not take a new workout for one the current parser stored (${rows.join(' / ')})`, () => {
      inZone('Europe/Berlin', () => {
        // 19:30 in Berlin in January, as the current parser stores it (18:30Z), under its own name.
        const plan = computeCsvImportPlan(
          csvFor(...rows),
          snapshotWith('2024-01-15T18:30:00.000Z', 'Evening'),
          { targetGymId: 'gym-default', skipExistingWorkouts: true },
        );
        assert.equal(plan.duplicateWorkoutsCount, 1, 'the 19:30 row is the stored workout');
        assert.equal(plan.newWorkoutsCount, 1, 'the 18:30 row is new');
        assert.deepEqual(
          plan.snapshotToMerge.workouts.map(w => w.startTime),
          ['2024-01-15T17:30:00.000Z'],
        );
      });
    });
  }

  it('gives no legacy instant to texts whose reading did not change', () => {
    for (const zone of ['Europe/Berlin', 'America/Los_Angeles', 'UTC']) {
      inZone(zone, () => {
        for (const text of [
          '2024-05-15T10:30:00.000Z',
          '2024-05-20 18:00:00',
          '15 Jul 2024, 09:30',
          'Jul 15, 2024, 5:30 PM',
        ]) {
          assert.equal(parseWorkoutDateWithLegacy(text).legacyIso, undefined, `${text} in ${zone}`);
        }
      });
    }
  });
});
