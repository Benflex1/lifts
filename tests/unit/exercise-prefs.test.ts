import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { isMergedOnRestore, SETTING_MERGERS } from '../../src/utils/settings';
import {
  EXERCISE_STICKY_NOTES_KEY,
  MAX_STICKY_NOTE_LENGTH,
  mergeRecordsKeepingExisting,
  parseRecord,
  parseStickyNotes,
  serializeRecord,
  withStickyNote,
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
