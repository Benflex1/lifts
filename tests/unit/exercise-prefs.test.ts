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
