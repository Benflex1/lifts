import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { translate } from '../../src/i18n/translate';
import { isMergedOnRestore, SETTING_MERGERS } from '../../src/utils/settings';
import {
  EXERCISE_STICKY_NOTES_KEY,
  EXERCISE_UNITS_KEY,
  parseExerciseUnits,
  unitForExercise,
  weightUnitChoices,
  withExerciseUnit,
  FAVORITE_EXERCISES_KEY,
  mergeFavourites,
  parseFavourites,
  toggleFavourite,
  MAX_STICKY_NOTE_LENGTH,
  mergeRecordsKeepingExisting,
  parseRecord,
  parseStickyNotes,
  serializeRecord,
  withStickyNote,
  withoutExercise,
  describeExerciseInUse,
  EXERCISE_GOALS_KEY,
  extendDomainForGoal,
  goalProgress,
  goalForExercise,
  goalLineVisible,
  goalValueForChart,
  parseExerciseGoals,
  withExerciseGoal,
  goalDisplay,
  goalTexts,
} from '../../src/workout/exercise-prefs';

const isString = (value: unknown): value is string => typeof value === 'string';

describe('exercise preference records', () => {
  it('keeps only valid entries', () => {
    assert.deepEqual(parseRecord('{"a":"kg","b":7}', isString), { a: 'kg' });
  });

  it('returns an empty record for anything that is not an object', () => {
    assert.deepEqual(parseRecord('[1]', isString), {});
    assert.deepEqual(parseRecord('not json', isString), {});
    assert.deepEqual(parseRecord(null, isString), {});
    assert.deepEqual(parseRecord(undefined, isString), {});
    assert.deepEqual(parseRecord('"x"', isString), {});
  });

  it('skips an own __proto__ key instead of replacing the prototype', () => {
    const parsed = parseRecord(
      '{"__proto__":{"x":1},"a":"b"}',
      (_value): _value is unknown => true,
    );
    assert.deepEqual(Object.keys(parsed), ['a']);
    assert.equal(parsed.a, 'b');
    assert.equal(Object.getPrototypeOf(parsed), Object.prototype);
    assert.equal((parsed as Record<string, unknown>).x, undefined);
  });

  it('serialises with sorted keys', () => {
    assert.equal(serializeRecord({ b: 1, a: 2 }), '{"a":2,"b":1}');
  });

  it('merges keeping existing entries', () => {
    assert.equal(mergeRecordsKeepingExisting('{"a":1}', '{"a":2,"b":3}'), '{"a":1,"b":3}');
    assert.equal(mergeRecordsKeepingExisting(undefined, '{"b":3}'), '{"b":3}');
    assert.equal(mergeRecordsKeepingExisting('{"a":1}', 'garbage'), '{"a":1}');
  });
});

describe('pinned exercise notes', () => {
  it('trims the text and stores it under the exercise id', () => {
    assert.deepEqual(withStickyNote({}, 'a', '  seat 4  '), { a: 'seat 4' });
  });

  it('removes the entry when the text is blank', () => {
    assert.deepEqual(withStickyNote({ a: 'x', b: 'y' }, 'a', '   '), { b: 'y' });
  });

  it('cuts the text at the maximum length', () => {
    const notes = withStickyNote({}, 'a', 'x'.repeat(600));
    assert.equal(notes.a.length, MAX_STICKY_NOTE_LENGTH);
    assert.equal(MAX_STICKY_NOTE_LENGTH, 500);
  });

  it('does not change the notes it was given', () => {
    const notes = { a: 'x' };
    withStickyNote(notes, 'a', 'y');
    assert.deepEqual(notes, { a: 'x' });
  });

  it('parses only string entries', () => {
    assert.deepEqual(parseStickyNotes('{"a":"x","b":5}'), { a: 'x' });
    assert.deepEqual(parseStickyNotes('garbage'), {});
    assert.deepEqual(parseStickyNotes(null), {});
  });
});

describe('pinned note restore', () => {
  it('merges restored notes by exercise, keeping the ones already on the device', () => {
    assert.equal(isMergedOnRestore(EXERCISE_STICKY_NOTES_KEY), true);
    const merge = SETTING_MERGERS[EXERCISE_STICKY_NOTES_KEY];
    assert.equal(merge('{"a":"mine"}', '{"a":"theirs","b":"new"}'), '{"a":"mine","b":"new"}');
  });
});

describe('favourite exercises', () => {
  it('keeps strings only, drops duplicates and keeps order', () => {
    assert.deepEqual(parseFavourites('["a","a",3,"b"]'), ['a', 'b']);
  });

  it('falls back to an empty list for anything that is not an array', () => {
    for (const raw of ['{}', 'nope', '"a"', '', null, undefined]) {
      assert.deepEqual(parseFavourites(raw), []);
    }
  });

  it('toggles an id: appended when new, removed when present', () => {
    assert.deepEqual(toggleFavourite(['a'], 'b'), ['a', 'b']);
    assert.deepEqual(toggleFavourite(['a', 'b'], 'a'), ['b']);
  });

  it('merges existing order first, then new ids', () => {
    assert.equal(mergeFavourites('["a"]', '["b","a"]'), '["a","b"]');
    assert.equal(mergeFavourites(undefined, '["b"]'), '["b"]');
  });

  it('treats malformed values as empty and always returns a JSON array', () => {
    assert.equal(mergeFavourites('garbage', '["b"]'), '["b"]');
    assert.equal(mergeFavourites('["a"]', '{"x":1}'), '["a"]');
    assert.equal(mergeFavourites('{', 'x'), '[]');
  });

  it('is registered as a restore merger', () => {
    assert.equal(isMergedOnRestore(FAVORITE_EXERCISES_KEY), true);
    assert.equal(FAVORITE_EXERCISES_KEY, 'favorite_exercises');
    assert.equal(SETTING_MERGERS[FAVORITE_EXERCISES_KEY], mergeFavourites);
  });
});

describe('per-exercise weight units', () => {
  it('uses the override, else the app unit', () => {
    assert.equal(unitForExercise('a', { a: 'lb' }, 'kg'), 'lb');
    assert.equal(unitForExercise('a', { a: 'kg' }, 'lb'), 'kg');
    assert.equal(unitForExercise('b', { a: 'lb' }, 'kg'), 'kg');
  });

  it('is not fooled by prototype keys', () => {
    for (const id of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      assert.equal(unitForExercise(id, {}, 'kg'), 'kg');
      assert.equal(unitForExercise(id, parseExerciseUnits('{}'), 'lb'), 'lb');
    }
  });

  it('parses only kg and lb and never throws', () => {
    assert.deepEqual(parseExerciseUnits('{"a":"lb","b":"stone","c":"kg","d":5}'), {
      a: 'lb',
      c: 'kg',
    });
    for (const raw of ['[]', 'nope', '"lb"', '', null, undefined]) {
      assert.deepEqual(parseExerciseUnits(raw), {});
    }
  });

  it('sets an override and removes the key for null', () => {
    assert.deepEqual(withExerciseUnit({ a: 'kg' }, 'b', 'lb'), { a: 'kg', b: 'lb' });
    assert.deepEqual(withExerciseUnit({ a: 'kg' }, 'a', 'lb'), { a: 'lb' });
    const cleared = withExerciseUnit({ a: 'kg', b: 'lb' }, 'a', null);
    assert.deepEqual(cleared, { b: 'lb' });
    assert.equal(Object.hasOwn(cleared, 'a'), false);
    assert.deepEqual(withExerciseUnit({}, 'a', null), {});
  });

  it('marks the stored choice in the unit sheet, the app default when there is none', () => {
    assert.deepEqual(weightUnitChoices({ a: 'lb' }, 'a'), [
      { value: null, selected: false },
      { value: 'kg', selected: false },
      { value: 'lb', selected: true },
    ]);
    assert.deepEqual(
      weightUnitChoices({}, 'toString').map(choice => choice.selected),
      [true, false, false],
    );
  });

  it('is registered as a restore merger that keeps this device first', () => {
    assert.equal(EXERCISE_UNITS_KEY, 'exercise_units');
    assert.equal(isMergedOnRestore(EXERCISE_UNITS_KEY), true);
    assert.equal(SETTING_MERGERS[EXERCISE_UNITS_KEY], mergeRecordsKeepingExisting);
    assert.equal(
      SETTING_MERGERS[EXERCISE_UNITS_KEY]('{"a":"kg"}', '{"a":"lb","b":"lb"}'),
      '{"a":"kg","b":"lb"}',
    );
  });
});

describe('withoutExercise', () => {
  it('drops the entry and leaves the others', () => {
    assert.deepEqual(withoutExercise({ a: 1, b: 2 }, 'a'), { b: 2 });
  });

  it('returns the same object when there is no entry, including inherited names', () => {
    const record = { a: 1 };
    assert.equal(withoutExercise(record, 'b'), record);
    assert.equal(withoutExercise(record, 'toString'), record);
  });
});

describe('describeExerciseInUse', () => {
  it('names workouts and routines in English by default', () => {
    assert.equal(
      describeExerciseInUse({ workouts: 3, routines: 1, drafts: 0 }),
      'Used in 3 workouts and 1 routine.',
    );
  });

  it('uses the singular for one paused workout', () => {
    assert.equal(
      describeExerciseInUse({ workouts: 0, routines: 0, drafts: 1 }),
      'Used in 1 paused workout.',
    );
  });

  it('lists three kinds with a comma and a final "and"', () => {
    assert.equal(
      describeExerciseInUse({ workouts: 3, routines: 1, drafts: 2 }),
      'Used in 3 workouts, 1 routine and 2 paused workouts.',
    );
  });

  it('leaves out kinds with a zero count', () => {
    assert.equal(
      describeExerciseInUse({ workouts: 0, routines: 2, drafts: 1 }),
      'Used in 2 routines and 1 paused workout.',
    );
  });

  it('is translated through the given translator', () => {
    const de = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
      translate('de', key, params);
    assert.equal(
      describeExerciseInUse({ workouts: 3, routines: 1, drafts: 2 }, de),
      'Verwendet in 3 Trainings, 1 Routine und 2 pausierten Trainings.',
    );
    assert.equal(
      describeExerciseInUse({ workouts: 1, routines: 0, drafts: 1 }, de),
      'Verwendet in 1 Training und 1 pausierten Training.',
    );
  });
});

describe('exercise goals', () => {
  const at = '2026-12-13T10:00:00.000Z';
  const stats = (maxWeightKg: number, estimated1RM = 0) => ({
    maxWeightKg,
    maxSetVolumeKg: 0,
    maxReps: 0,
    estimated1RM,
    sessionCount: 1,
  });

  it('keeps valid goals and drops bad targets and unknown metrics', () => {
    const raw = JSON.stringify({
      ok: { targetKg: 100, metric: 'weight', createdAt: at },
      rm: { targetKg: 140.5, metric: '1rm', createdAt: at },
      zero: { targetKg: 0, metric: 'weight', createdAt: at },
      negative: { targetKg: -5, metric: 'weight', createdAt: at },
      text: { targetKg: '100', metric: 'weight', createdAt: at },
      metric: { targetKg: 100, metric: 'volume', createdAt: at },
      missing: null,
      array: [1],
    });
    assert.deepEqual(Object.keys(parseExerciseGoals(raw)).sort(), ['ok', 'rm']);
    assert.equal(parseExerciseGoals(raw).rm.targetKg, 140.5);
  });

  it('never throws and handles an own-property id like __proto__', () => {
    assert.deepEqual(parseExerciseGoals(null), {});
    assert.deepEqual(parseExerciseGoals('not json'), {});
    assert.deepEqual(parseExerciseGoals('[]'), {});
    const parsed = parseExerciseGoals(
      '{"__proto__":{"targetKg":100,"metric":"weight","createdAt":"x"}}',
    );
    assert.equal(Object.getPrototypeOf(parsed), Object.prototype);
    assert.deepEqual(parsed, {});
  });

  it('keeps an entry with a missing createdAt because nothing reads the date', () => {
    const parsed = parseExerciseGoals('{"a":{"targetKg":100,"metric":"weight"}}');
    assert.deepEqual(parsed.a, { targetKg: 100, metric: 'weight' });
  });

  it('drops a createdAt that is not a string but keeps the goal', () => {
    const parsed = parseExerciseGoals(
      JSON.stringify({
        n: { targetKg: 100, metric: 'weight', createdAt: 5 },
        o: { targetKg: 90, metric: '1rm', createdAt: { at: 1 } },
        s: { targetKg: 80, metric: 'weight', createdAt: at },
      }),
    );
    assert.deepEqual(parsed.n, { targetKg: 100, metric: 'weight' });
    assert.deepEqual(parsed.o, { targetKg: 90, metric: '1rm' });
    assert.deepEqual(parsed.s, { targetKg: 80, metric: 'weight', createdAt: at });
  });

  it('floors the goal percentage and shows 100 only once the goal is reached', () => {
    const goal = { targetKg: 100, metric: 'weight' as const };
    const nearly = goalDisplay('weight_reps', goal, stats(99.6));
    assert.equal(nearly.percent, 99);
    assert.equal(nearly.reached, false);
    assert.equal(goalDisplay('weight_reps', goal, stats(99.99)).percent, 99);
    assert.deepEqual(goalDisplay('weight_reps', goal, stats(100)), {
      applies: true,
      currentKg: 100,
      percent: 100,
      reached: true,
    });
    assert.equal(goalDisplay('weight_reps', goal, stats(120)).percent, 100);
    assert.equal(goalDisplay('weight_reps', goal, stats(29)).percent, 29);
    assert.equal(goalDisplay('weighted_bodyweight', goal, stats(57)).percent, 57);
    assert.deepEqual(goalDisplay('weight_reps', goal, undefined), {
      applies: true,
      currentKg: 0,
      percent: 0,
      reached: false,
    });
    assert.equal(goalDisplay('weight_reps', undefined, stats(50)).percent, 0);
  });

  it('applies goals only to tracking types whose sets carry load', () => {
    const goal = { targetKg: 100, metric: 'weight' as const };
    assert.equal(goalDisplay('weight_reps', goal, stats(50)).applies, true);
    assert.equal(goalDisplay('duration', goal, stats(50)).applies, false);
    assert.equal(goalDisplay('bodyweight_reps', goal, stats(50)).applies, false);
  });

  it('names the target and the metric in the row and progress labels', () => {
    const goal = { targetKg: 100, metric: '1rm' as const };
    const display = goalDisplay('weight_reps', goal, stats(0, 80));
    assert.deepEqual(goalTexts(goal, display, 'kg'), {
      row: 'Goal: 100 kg · Est. 1RM',
      rowA11y: 'Goal: 100 kg, Est. 1RM. Edit goal',
      progress: '80 kg of 100 kg (80%)',
      progressA11y: 'Goal progress, Est. 1RM: 80 kg of 100 kg, 80 percent',
    });
    const de = goalTexts(
      { targetKg: 100, metric: 'weight' },
      goalDisplay('weight_reps', { targetKg: 100, metric: 'weight' }, stats(50)),
      'lb',
      (key, params) => translate('de', key, params),
    );
    assert.equal(de.rowA11y, 'Ziel: 220.5 lb, Top-Satz. Ziel bearbeiten');
    assert.equal(de.progressA11y, 'Zielfortschritt, Top-Satz: 110.2 lb von 220.5 lb, 50 Prozent');
  });

  it('asks to set a goal when there is none', () => {
    const texts = goalTexts(undefined, goalDisplay('weight_reps', undefined, undefined), 'kg');
    assert.equal(texts.row, 'Set a goal');
    assert.equal(texts.rowA11y, 'Edit goal for this exercise');
  });

  it('computes progress against the top set or the estimated 1RM', () => {
    const goal = { targetKg: 100, metric: 'weight' as const, createdAt: at };
    assert.deepEqual(goalProgress(goal, stats(90)), {
      currentKg: 90,
      fraction: 0.9,
      reached: false,
    });
    assert.deepEqual(goalProgress(goal, stats(100)), {
      currentKg: 100,
      fraction: 1,
      reached: true,
    });
    assert.equal(goalProgress(goal, stats(110)).fraction, 1);
    assert.equal(goalProgress(goal, stats(110)).reached, true);
    const rm = { ...goal, metric: '1rm' as const };
    assert.deepEqual(goalProgress(rm, stats(200, 80)), {
      currentKg: 80,
      fraction: 0.8,
      reached: false,
    });
  });

  it('is safe when the stat is missing, zero or not finite', () => {
    const goal = { targetKg: 100, metric: 'weight' as const, createdAt: at };
    const empty = { currentKg: 0, fraction: 0, reached: false };
    assert.deepEqual(goalProgress(goal, stats(0)), empty);
    assert.deepEqual(goalProgress(goal, stats(Number.NaN)), empty);
    assert.deepEqual(goalProgress(goal, stats(Infinity)), empty);
    assert.deepEqual(goalProgress(goal, undefined), empty);
  });

  it('only ever widens the chart domain to hold the goal', () => {
    assert.deepEqual(extendDomainForGoal([40, 90], 100), [40, 100]);
    assert.deepEqual(extendDomainForGoal([40, 90], 60), [40, 90]);
    assert.deepEqual(extendDomainForGoal([40, 90], 30), [30, 90]);
    assert.deepEqual(extendDomainForGoal([40, 90], undefined), [40, 90]);
    assert.deepEqual(extendDomainForGoal([40, 90], Number.NaN), [40, 90]);
    assert.deepEqual(extendDomainForGoal([40, 90], Infinity), [40, 90]);
  });

  it('shows the goal line only when the chart metric matches the goal metric', () => {
    assert.equal(goalLineVisible('weight', 'max_weight'), true);
    assert.equal(goalLineVisible('1rm', 'e1rm'), true);
    assert.equal(goalLineVisible('weight', 'e1rm'), false);
    assert.equal(goalLineVisible('1rm', 'max_weight'), false);
    assert.equal(goalLineVisible('1rm', 'volume'), false);
    assert.equal(goalLineVisible(undefined, 'e1rm'), false);
  });

  it('hands the chart the target in the unit the chart shows, only for a matching metric', () => {
    const goal = { targetKg: 100, metric: 'weight' as const, createdAt: at };
    assert.equal(goalValueForChart(goal, 'max_weight', 'kg'), 100);
    assert.equal(goalValueForChart(goal, 'max_weight', 'lb'), 220.5);
    assert.equal(goalValueForChart(goal, 'e1rm', 'kg'), undefined);
    assert.equal(goalValueForChart(undefined, 'max_weight', 'kg'), undefined);
  });

  it('looks a goal up by own property only', () => {
    const goal = { targetKg: 100, metric: 'weight' as const, createdAt: at };
    assert.equal(goalForExercise({ a: goal }, 'a'), goal);
    assert.equal(goalForExercise({ a: goal }, 'toString'), undefined);
  });

  it('sets and clears one goal and is registered for restore merging', () => {
    const goal = { targetKg: 100, metric: 'weight' as const, createdAt: at };
    const set = withExerciseGoal({ other: goal }, 'a', goal);
    assert.deepEqual(Object.keys(set).sort(), ['a', 'other']);
    assert.deepEqual(Object.keys(withExerciseGoal(set, 'a', null)), ['other']);
    assert.equal(isMergedOnRestore(EXERCISE_GOALS_KEY), true);
    assert.equal(SETTING_MERGERS[EXERCISE_GOALS_KEY], mergeRecordsKeepingExisting);
  });
});
