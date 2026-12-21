import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  CSV_EXPORT_HEADER,
  buildWorkoutsCsv,
  csvExportFilename,
  formatCsvDuration,
} from '../../src/utils/csvExport';
import { detectTrackerFormat } from '../../src/utils/importer/detector';
import type { ActiveExercise, Workout, WorkoutSet } from '../../src/types';

function set(overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id: 's',
    setNumber: 1,
    type: 'normal',
    weightKg: 100,
    reps: 5,
    isCompleted: true,
    ...overrides,
  };
}

function exercise(name: string, sets: WorkoutSet[], notes?: string): ActiveExercise {
  return {
    id: `ae-${name}`,
    exerciseId: `ex-${name}`,
    exercise: { id: `ex-${name}`, name } as ActiveExercise['exercise'],
    sets,
    restTimerSeconds: 90,
    notes,
  };
}

function workout(overrides: Partial<Workout> = {}): Workout {
  return {
    id: 'w',
    name: 'Push',
    gymId: 'g',
    startTime: new Date(2024, 4, 20, 18, 5, 9).toISOString(),
    endTime: new Date(2024, 4, 20, 19, 15, 9).toISOString(),
    durationSeconds: 4200,
    totalVolumeKg: 0,
    exercises: [exercise('Bench Press', [set()])],
    ...overrides,
  };
}

const lines = (csv: string) => csv.split('\r\n');

describe('buildWorkoutsCsv', () => {
  it('writes only the header for zero workouts', () => {
    assert.equal(buildWorkoutsCsv([], 'kg'), `${CSV_EXPORT_HEADER}\r\n`);
  });

  it('uses a header the importer detects as Strong', () => {
    assert.equal(detectTrackerFormat(CSV_EXPORT_HEADER.split(',')).format, 'strong');
  });

  it("keeps Strong's fifteen columns first and appends the Lifts columns", () => {
    const columns = CSV_EXPORT_HEADER.split(',');
    assert.equal(columns[14], 'Set Type');
    assert.deepEqual(columns.slice(15), ['Gym', 'Exercise ID', 'Equipment', 'Primary Muscles']);
  });

  it('writes every set type explicitly', () => {
    const types = ['normal', 'warmup', 'drop', 'failure'] as const;
    const csv = buildWorkoutsCsv(
      [
        workout({
          exercises: [
            exercise(
              'Bench Press',
              types.map(type => set({ type })),
            ),
          ],
        }),
      ],
      'kg',
    );
    assert.deepEqual(
      lines(csv)
        .slice(1, 5)
        .map(row => row.split(',')[14]),
      ['normal', 'warmup', 'drop', 'failure'],
    );
  });

  it('writes one CRLF row per completed set with local date and duration', () => {
    const csv = buildWorkoutsCsv([workout()], 'kg');
    assert.ok(!csv.startsWith('﻿'));
    assert.deepEqual(lines(csv), [
      CSV_EXPORT_HEADER,
      '2024-05-20 18:05:09,Push,1h 10m,Bench Press,1,100,kg,5,,,,,,,normal,,ex-Bench Press,,',
      '',
    ]);
  });

  it('writes the gym name, exercise ID, equipment and primary muscles', () => {
    const gyms = [
      { id: 'g', name: 'Uni, Studio', color: '#3B82F6', isDefault: true, createdAt: '' },
    ];
    const pushdown = {
      ...exercise('Triceps Pushdown', [set()]),
      exerciseId: 'Triceps_Pushdown',
      exercise: {
        id: 'Triceps_Pushdown',
        name: 'Triceps Pushdown',
        category: 'strength',
        equipment: 'cable',
        primaryMuscles: ['triceps', 'forearms'],
      },
    };
    const rows = lines(buildWorkoutsCsv([workout({ exercises: [pushdown] })], 'kg', gyms));
    assert.ok(rows[1].endsWith(',normal,"Uni, Studio",Triceps_Pushdown,cable,triceps; forearms'));
  });

  it('leaves the gym column empty for a gym it does not know', () => {
    const rows = lines(buildWorkoutsCsv([workout()], 'kg', []));
    assert.ok(rows[1].endsWith(',normal,,ex-Bench Press,,'));
  });

  it('writes an empty RPE for a set whose RPE was cleared to null', () => {
    const cleared = set({ rpe: null as unknown as number });
    const rows = lines(
      buildWorkoutsCsv([workout({ exercises: [exercise('Bench Press', [cleared])] })], 'kg'),
    );
    assert.ok(!rows[1].includes('null'));
    assert.equal(rows[1].split(',')[8], '');
  });

  it('quotes commas and doubles quotes', () => {
    const csv = buildWorkoutsCsv(
      [workout({ exercises: [exercise('Bench, "Paused"', [set()])] })],
      'kg',
    );
    assert.ok(csv.includes(',"Bench, ""Paused""",'));
  });

  it('keeps a line break inside one quoted field', () => {
    const csv = buildWorkoutsCsv([workout({ notes: 'one\ntwo' })], 'kg');
    assert.ok(csv.includes('"one\ntwo"'));
  });

  it('quotes fields that begin or end with a space', () => {
    const csv = buildWorkoutsCsv([workout({ name: ' Push ' })], 'kg');
    assert.ok(csv.includes('," Push ",'));
  });

  it('does not prefix formula-like names so the import round-trips', () => {
    const csv = buildWorkoutsCsv([workout({ name: '=Leg Day' })], 'kg');
    assert.ok(csv.includes(',=Leg Day,'));
  });

  it('converts weights for pounds with a dot decimal and lbs unit', () => {
    const csv = buildWorkoutsCsv([workout()], 'lb');
    assert.ok(csv.includes(',Bench Press,1,220.5,lbs,5,'));
  });

  it('writes rpe, distance in metres and seconds', () => {
    const csv = buildWorkoutsCsv(
      [
        workout({
          exercises: [
            exercise('Row', [set({ rpe: 8.5, distanceM: 500.5, durationSeconds: 95, reps: 0 })]),
          ],
        }),
      ],
      'kg',
    );
    assert.ok(csv.includes(',Row,1,100,kg,0,8.5,500.5,m,95,,'));
  });

  it('repeats exercise notes per row and writes workout notes', () => {
    const csv = buildWorkoutsCsv(
      [
        workout({
          notes: 'felt good',
          exercises: [exercise('Bench Press', [set(), set()], 'pause reps')],
        }),
      ],
      'kg',
    );
    const rows = lines(csv);
    assert.ok(rows[1].includes(',pause reps,felt good,normal,'));
    assert.ok(rows[2].includes(',pause reps,felt good,normal,'));
  });

  it('skips uncompleted sets and workouts without an end time, numbering sets in order', () => {
    const csv = buildWorkoutsCsv(
      [
        workout({ endTime: undefined, name: 'Unfinished' }),
        workout({
          exercises: [
            exercise('Squat', [
              set({ setNumber: 1, isCompleted: false }),
              set({ setNumber: 2, weightKg: 80 }),
              set({ setNumber: 3, weightKg: 90 }),
            ]),
          ],
        }),
      ],
      'kg',
    );
    const rows = lines(csv);
    assert.equal(rows.length, 4);
    assert.ok(!csv.includes('Unfinished'));
    assert.ok(rows[1].includes(',Squat,1,80,'));
    assert.ok(rows[2].includes(',Squat,2,90,'));
  });

  it('orders workouts newest first', () => {
    const older = workout({ name: 'Older', startTime: new Date(2024, 0, 1, 9).toISOString() });
    const newer = workout({ name: 'Newer', startTime: new Date(2024, 5, 1, 9).toISOString() });
    const rows = lines(buildWorkoutsCsv([older, newer], 'kg'));
    assert.ok(rows[1].includes(',Newer,'));
    assert.ok(rows[2].includes(',Older,'));
  });
});

describe('formatCsvDuration', () => {
  it('writes hours, minutes and seconds the importer parses', () => {
    assert.equal(formatCsvDuration(4200), '1h 10m');
    assert.equal(formatCsvDuration(3600), '1h');
    assert.equal(formatCsvDuration(45), '45s');
    assert.equal(formatCsvDuration(3661), '1h 1m 1s');
    assert.equal(formatCsvDuration(0), '0s');
  });
});

describe('csvExportFilename', () => {
  it('uses the local date of the injected Date', () => {
    assert.equal(csvExportFilename(new Date(2024, 0, 5, 23, 59)), 'lifts-workouts-2024-01-05.csv');
    assert.equal(csvExportFilename(new Date(2024, 11, 31, 0, 1)), 'lifts-workouts-2024-12-31.csv');
  });
});

describe('saveTextFile (web)', () => {
  it('downloads the contents as a named file and revokes the URL only later', async t => {
    const { saveTextFile } = await import('../../src/utils/saveTextFile.web');
    const g = globalThis as unknown as Record<string, unknown>;
    const saved = {
      document: g.document,
      createObjectURL: URL.createObjectURL,
      revokeObjectURL: URL.revokeObjectURL,
    };
    const clicks: Array<{ href: string; download: string }> = [];
    const revoked: string[] = [];
    let blob: Blob | undefined;
    g.document = {
      createElement: () => {
        const anchor = {
          href: '',
          download: '',
          click: () => clicks.push({ href: anchor.href, download: anchor.download }),
        };
        return anchor;
      },
    };
    URL.createObjectURL = (b: Blob | MediaSource) => {
      blob = b as Blob;
      return 'blob:test';
    };
    URL.revokeObjectURL = (url: string) => void revoked.push(url);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      await saveTextFile('a.csv', 'text/csv', 'x,y\r\n');
      assert.deepEqual(clicks, [{ href: 'blob:test', download: 'a.csv' }]);
      assert.equal(blob?.type, 'text/csv');
      assert.equal(await blob?.text(), 'x,y\r\n');
      assert.deepEqual(revoked, [], 'the URL stays valid while the browser starts the download');
      t.mock.timers.tick(999);
      assert.deepEqual(revoked, []);
      t.mock.timers.runAll();
      assert.deepEqual(revoked, ['blob:test']);
    } finally {
      t.mock.timers.reset();
      g.document = saved.document;
      URL.createObjectURL = saved.createObjectURL;
      URL.revokeObjectURL = saved.revokeObjectURL;
    }
  });

  it('rejects without a DOM', async () => {
    const { saveTextFile } = await import('../../src/utils/saveTextFile.web');
    await assert.rejects(saveTextFile('a.csv', 'text/csv', ''), /unavailable/);
  });
});
