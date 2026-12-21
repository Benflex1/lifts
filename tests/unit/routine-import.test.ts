import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Exercise, Routine } from '../../src/types';
import {
  buildRoutineImportPrompt,
  extractJsonText,
  mostUsedExerciseIds,
  planRoutineImport,
  ROUTINE_IMPORT_FORMAT,
  saveRoutineImportPlan,
  serializeRoutinesForImport,
} from '../../src/workout/routine-import';
import { getDefaultExercises } from '../../src/database/seedData';

const library: Exercise[] = getDefaultExercises();
const custom: Exercise = {
  id: 'custom-lateral',
  name: 'Cable One Arm Lateral Raise',
  category: 'shoulders',
  equipment: 'cable',
  primaryMuscles: ['shoulders'],
  isCustom: true,
};
const exercises = [...library, custom];

let idCounter = 0;
const options = {
  defaultRestSeconds: 75,
  defaultFolder: 'Imported',
  createId: () => `id${++idCounter}`,
};

const plan = (
  value: unknown,
  extra: Partial<typeof options> & { existingRoutines?: Routine[] } = {},
) =>
  planRoutineImport(typeof value === 'string' ? value : JSON.stringify(value), exercises, {
    ...options,
    ...extra,
  });

const doc = (routines: unknown[]) => ({ format: ROUTINE_IMPORT_FORMAT, version: 1, routines });

describe('planRoutineImport', () => {
  it('imports a valid plan by exercise ID and by exact name', () => {
    const result = plan(
      doc([
        {
          name: 'Push A',
          folder: 'PPL',
          notes: 'Heavy day',
          exercises: [
            { exerciseId: 'Triceps_Pushdown', sets: 3, reps: '8-12', restSeconds: 90 },
            { exercise: 'cable one arm lateral raise', sets: 2, reps: 15 },
          ],
        },
      ]),
    );
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    assert.equal(result.routines.length, 1);
    const [routine] = result.routines;
    assert.equal(routine.name, 'Push A');
    assert.equal(routine.folderName, 'PPL');
    assert.equal(routine.notes, 'Heavy day');
    assert.deepEqual(
      routine.exercises.map(e => [e.exerciseId, e.targetSets, e.targetReps, e.restTimerSeconds]),
      [
        ['Triceps_Pushdown', 3, '8-12', 90],
        ['custom-lateral', 2, '15', 75],
      ],
    );
  });

  it('uses the default folder and reads a single routine object or a bare list', () => {
    const single = plan({
      name: 'Legs',
      exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }],
    });
    assert.deepEqual(single.errors, []);
    assert.equal(single.routines[0].folderName, 'Imported');

    const list = plan([
      { name: 'Legs', exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }] },
    ]);
    assert.deepEqual(list.errors, []);
    assert.equal(list.routines.length, 1);
  });

  it('accepts JSON wrapped in a Markdown fence and surrounding text', () => {
    const text = `Here is your plan:\n\`\`\`json\n${JSON.stringify(
      doc([{ name: 'A', exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }] }]),
    )}\n\`\`\`\nEnjoy!`;
    const result = plan(text);
    assert.deepEqual(result.errors, []);
    assert.equal(result.routines.length, 1);
  });

  it('rejects text that is not JSON', () => {
    const result = plan('not json at all');
    assert.equal(result.routines.length, 0);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0], /not valid JSON/);
  });

  it('rejects another format or a newer version', () => {
    const result = plan({ format: 'strong', version: 2, routines: [] });
    assert.ok(result.errors.some(e => /"format" is "strong"/.test(e)));
    assert.ok(result.errors.some(e => /Version 2/.test(e)));
  });

  it('reports every problem at once, with its routine and exercise, and saves nothing', () => {
    const result = plan(
      doc([
        {
          name: 'Upper',
          exercises: [
            { exerciseId: 'Made_Up_Machine_9000', sets: 3, reps: '10' },
            { exerciseId: 'Leg_Press', sets: 0, reps: '10' },
            { exerciseId: 'Leg_Press', sets: 3, reps: '12-8' },
            { exerciseId: 'Leg_Press', sets: 3, reps: '10', restSeconds: -5 },
          ],
        },
        { name: '', exercises: [] },
        { name: 'Ok', exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }] },
      ]),
    );
    assert.equal(result.routines.length, 0, 'an import with errors saves nothing');
    assert.ok(
      result.errors.some(e => /Routine 1 \(Upper\), exercise 1: "Made_Up_Machine_9000"/.test(e)),
    );
    assert.ok(result.errors.some(e => /exercise 2: "sets"/.test(e)));
    assert.ok(result.errors.some(e => /exercise 3: "reps"/.test(e)));
    assert.ok(result.errors.some(e => /exercise 4: "restSeconds"/.test(e)));
    assert.ok(result.errors.some(e => /Routine 2 has no name/.test(e)));
  });

  it('rejects fractional or text sets', () => {
    const result = plan(
      doc([{ name: 'A', exercises: [{ exerciseId: 'Leg_Press', sets: '3', reps: '10' }] }]),
    );
    assert.ok(result.errors.some(e => /"sets"/.test(e)));
    const fractional = plan(
      doc([{ name: 'A', exercises: [{ exerciseId: 'Leg_Press', sets: 2.5, reps: '10' }] }]),
    );
    assert.ok(fractional.errors.some(e => /"sets"/.test(e)));
  });

  it('matches a near name with a warning instead of inventing an exercise', () => {
    const result = plan(
      doc([{ name: 'A', exercises: [{ exercise: 'Tricep Pushdowns', sets: 3, reps: '10' }] }]),
    );
    assert.deepEqual(result.errors, []);
    assert.equal(result.routines[0].exercises[0].exerciseId, 'Triceps_Pushdown');
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0], /was matched to Triceps Pushdown/);
  });

  it('links exercises that share a superset letter and drops a letter used once', () => {
    const result = plan(
      doc([
        {
          name: 'Arms',
          exercises: [
            { exerciseId: 'Triceps_Pushdown', sets: 3, reps: '10', superset: 'a' },
            { exerciseId: 'Machine_Preacher_Curls', sets: 3, reps: '10', superset: 'A' },
            { exerciseId: 'Leg_Press', sets: 3, reps: '10', superset: 'B' },
          ],
        },
      ]),
    );
    assert.deepEqual(result.errors, []);
    const [first, second, third] = result.routines[0].exercises;
    assert.ok(first.supersetId);
    assert.equal(first.supersetId, second.supersetId);
    assert.equal(third.supersetId, undefined);
    assert.ok(result.warnings.some(w => /superset B has only one exercise/.test(w)));
  });

  it('warns when a routine with the same name already exists in the folder', () => {
    const result = plan(
      doc([
        {
          name: 'Push A',
          folder: 'PPL',
          exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }],
        },
      ]),
      { existingRoutines: [{ name: 'push a', folderName: 'ppl' } as Routine] },
    );
    assert.deepEqual(result.errors, []);
    assert.ok(result.warnings.some(w => /already in PPL/.test(w)));
  });

  it('enforces the routine and exercise limits', () => {
    const tooMany = plan(
      doc(
        Array.from({ length: 51 }, (_, i) => ({
          name: `R${i}`,
          exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }],
        })),
      ),
    );
    assert.ok(tooMany.errors.some(e => /At most 50 routines/.test(e)));
  });
});

describe('extractJsonText', () => {
  it('returns plain JSON unchanged and strips leading prose', () => {
    assert.equal(extractJsonText('{"a":1}'), '{"a":1}');
    assert.equal(extractJsonText('Sure! {"a":1}'), '{"a":1}');
  });
});

describe('serializeRoutinesForImport', () => {
  it('writes routines that plan back to the same routines', () => {
    const pushdown = library.find(e => e.id === 'Triceps_Pushdown')!;
    const curls = library.find(e => e.id === 'Machine_Preacher_Curls')!;
    const routine: Routine = {
      id: 'r1',
      name: 'Arms',
      folderName: 'Split',
      notes: 'Pump',
      createdAt: '2026-12-01T00:00:00.000Z',
      exercises: [
        {
          id: 're2',
          exerciseId: curls.id,
          exercise: curls,
          orderIndex: 1,
          targetSets: 2,
          targetReps: '10-12',
          restTimerSeconds: 60,
          supersetId: 'ss-x',
        },
        {
          id: 're1',
          exerciseId: pushdown.id,
          exercise: pushdown,
          orderIndex: 0,
          targetSets: 3,
          targetReps: '8',
          restTimerSeconds: 90,
          supersetId: 'ss-x',
        },
      ],
    };
    const json = serializeRoutinesForImport([routine]);
    const parsed = JSON.parse(json);
    assert.equal(parsed.format, ROUTINE_IMPORT_FORMAT);
    assert.deepEqual(parsed.routines[0].exercises[0], {
      exerciseId: 'Triceps_Pushdown',
      exercise: 'Triceps Pushdown',
      sets: 3,
      reps: '8',
      restSeconds: 90,
      superset: 'A',
    });

    const result = planRoutineImport(json, exercises, options);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    const [planned] = result.routines;
    assert.equal(planned.name, 'Arms');
    assert.equal(planned.folderName, 'Split');
    assert.equal(planned.notes, 'Pump');
    assert.deepEqual(
      planned.exercises.map(e => [e.exerciseId, e.targetSets, e.targetReps, e.restTimerSeconds]),
      [
        ['Triceps_Pushdown', 3, '8', 90],
        ['Machine_Preacher_Curls', 2, '10-12', 60],
      ],
    );
    assert.ok(planned.exercises[0].supersetId);
    assert.equal(planned.exercises[0].supersetId, planned.exercises[1].supersetId);
  });
});

describe('buildRoutineImportPrompt', () => {
  it('lists the format, the used exercises first and every library exercise once', () => {
    const prompt = buildRoutineImportPrompt({
      exercises,
      usedExerciseIds: ['Triceps_Pushdown', 'unknown-id'],
    });
    assert.ok(prompt.includes(`"format": "${ROUTINE_IMPORT_FORMAT}"`));
    const used = prompt.indexOf('## Exercises I already do');
    const all = prompt.indexOf('## Exercise list');
    assert.ok(used > 0 && all > used);
    assert.ok(prompt.slice(used, all).includes('- Triceps_Pushdown: Triceps Pushdown [cable'));
    assert.equal(prompt.split('- Triceps_Pushdown:').length - 1, 1);
    assert.ok(prompt.includes('- custom-lateral: Cable One Arm Lateral Raise [cable; shoulders]'));
    for (const exercise of exercises) {
      assert.ok(prompt.includes(`- ${exercise.id}: `), exercise.id);
    }
  });

  it('every ID in its own example imports', () => {
    const prompt = buildRoutineImportPrompt({ exercises });
    const example = prompt.slice(
      prompt.indexOf('```json') + 7,
      prompt.indexOf('```', prompt.indexOf('```json') + 7),
    );
    const result = planRoutineImport(example, exercises, options);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
  });

  it('includes the current routines when given', () => {
    const prompt = buildRoutineImportPrompt({ exercises, currentRoutines: [] });
    assert.ok(!prompt.includes('## My current routines'));
    const leg = library.find(e => e.id === 'Leg_Press')!;
    const withRoutines = buildRoutineImportPrompt({
      exercises,
      currentRoutines: [
        {
          name: 'Leg A',
          exercises: [
            {
              id: 're',
              exerciseId: leg.id,
              exercise: leg,
              orderIndex: 0,
              targetSets: 3,
              targetReps: '10',
              restTimerSeconds: 120,
            },
          ],
        },
      ],
    });
    assert.ok(withRoutines.includes('## My current routines'));
    assert.ok(withRoutines.includes('"name": "Leg A"'));
  });
});

describe('saveRoutineImportPlan', () => {
  it('saves in order and reports how many were saved before a failure', async () => {
    const result = plan(
      doc([
        { name: 'A', exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }] },
        { name: 'B', exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }] },
        { name: 'C', exercises: [{ exerciseId: 'Leg_Press', sets: 3, reps: '10' }] },
      ]),
    );
    const saved: string[] = [];
    const outcome = await saveRoutineImportPlan(result, async name => {
      if (name === 'B') throw new Error('disk full');
      saved.push(name);
      return name;
    });
    assert.deepEqual(saved, ['A']);
    assert.equal(outcome.saved, 1);
    assert.ok(outcome.error instanceof Error);
  });
});

describe('mostUsedExerciseIds', () => {
  it('orders by count, then by recency', () => {
    assert.deepEqual(
      mostUsedExerciseIds({
        a: { count: 2, lastUsedAt: '2026-01-01' },
        b: { count: 5, lastUsedAt: '2026-01-01' },
        c: { count: 2, lastUsedAt: '2026-02-01' },
      }),
      ['b', 'c', 'a'],
    );
  });
});
