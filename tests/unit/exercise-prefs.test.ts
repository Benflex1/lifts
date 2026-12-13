import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  mergeRecordsKeepingExisting,
  parseRecord,
  serializeRecord,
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
