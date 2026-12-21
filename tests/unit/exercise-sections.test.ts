import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExerciseListRows,
  buildPickerSections,
  toPickerRows,
  type ExerciseUsage,
} from '../../src/utils/exercise-sections';
import type { Exercise } from '../../src/types';

function ex(id: string): Exercise {
  return {
    id,
    name: `Exercise ${id}`,
    category: 'strength',
    equipment: 'barbell',
    primaryMuscles: [],
  };
}

const titles = { favourites: 'Fav', recent: 'Recent', rest: 'All' };
const ids = (list: Exercise[]) => list.map(e => e.id);

describe('buildPickerSections', () => {
  const all = ['a', 'b', 'c', 'd', 'e'].map(ex);

  it('orders recent by lastUsedAt, newest first', () => {
    const usage: ExerciseUsage = {
      a: { count: 9, lastUsedAt: '2026-01-01T00:00:00.000Z' },
      c: { count: 1, lastUsedAt: '2026-03-01T00:00:00.000Z' },
      d: { count: 1, lastUsedAt: '2026-02-01T00:00:00.000Z' },
    };
    const sections = buildPickerSections(all, usage, []);
    assert.deepEqual(ids(sections.recent), ['c', 'd', 'a']);
    assert.deepEqual(ids(sections.rest), ['b', 'e']);
    assert.deepEqual(sections.favourites, []);
  });

  it('excludes favourites from recent and rest', () => {
    const usage: ExerciseUsage = {
      a: { count: 1, lastUsedAt: '2026-01-01T00:00:00.000Z' },
      b: { count: 1, lastUsedAt: '2026-02-01T00:00:00.000Z' },
    };
    const sections = buildPickerSections(all, usage, ['b', 'e']);
    assert.deepEqual(ids(sections.favourites), ['b', 'e']);
    assert.deepEqual(ids(sections.recent), ['a']);
    assert.deepEqual(ids(sections.rest), ['c', 'd']);
  });

  it('applies the recent limit, defaulting to 8, and keeps the overflow in rest', () => {
    const many = Array.from({ length: 12 }, (_, i) => ex(`x${String(i).padStart(2, '0')}`));
    const usage: ExerciseUsage = {};
    many.forEach((e, i) => {
      usage[e.id] = {
        count: 1,
        lastUsedAt: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`,
      };
    });
    const sections = buildPickerSections(many, usage, []);
    assert.equal(sections.recent.length, 8);
    assert.equal(sections.recent[0].id, 'x11');
    assert.deepEqual(ids(sections.rest), ['x00', 'x01', 'x02', 'x03']);
    assert.equal(buildPickerSections(many, usage, [], 2).recent.length, 2);
  });

  it('gives no recent entries for empty usage and ignores usage of unknown exercises', () => {
    assert.deepEqual(buildPickerSections(all, {}, []).recent, []);
    const sections = buildPickerSections(
      all,
      { ghost: { count: 1, lastUsedAt: '2026-01-01' } },
      [],
    );
    assert.deepEqual(sections.recent, []);
    assert.deepEqual(ids(sections.rest), ['a', 'b', 'c', 'd', 'e']);
  });

  it('does not mutate its inputs', () => {
    const input = [...all];
    const usage: ExerciseUsage = { b: { count: 1, lastUsedAt: '2026-01-01' } };
    const favs = ['c'];
    buildPickerSections(input, usage, favs);
    assert.deepEqual(input, all);
    assert.deepEqual(favs, ['c']);
    assert.deepEqual(Object.keys(usage), ['b']);
  });
});

describe('toPickerRows', () => {
  it('returns bare exercise rows when only rest has items', () => {
    const rows = toPickerRows({ favourites: [], recent: [], rest: [ex('a'), ex('b')] }, titles);
    assert.deepEqual(
      rows.map(r => r.type),
      ['exercise', 'exercise'],
    );
  });

  it('adds a header per non-empty section with unique keys', () => {
    const rows = toPickerRows(
      { favourites: [ex('f')], recent: [ex('r')], rest: [ex('a')] },
      titles,
    );
    assert.deepEqual(
      rows.map(r => (r.type === 'header' ? `h:${r.title}` : `e:${r.exercise.id}`)),
      ['h:Fav', 'e:f', 'h:Recent', 'e:r', 'h:All', 'e:a'],
    );
    assert.equal(new Set(rows.map(r => r.key)).size, rows.length);
  });

  it('omits empty sections and keeps the rest header when recent is present', () => {
    const rows = toPickerRows({ favourites: [], recent: [ex('r')], rest: [ex('a')] }, titles);
    assert.deepEqual(
      rows.map(r => r.type),
      ['header', 'exercise', 'header', 'exercise'],
    );
  });

  it('returns no rows for no exercises', () => {
    assert.deepEqual(toPickerRows({ favourites: [], recent: [], rest: [] }, titles), []);
  });
});

describe('buildExerciseListRows', () => {
  const all = ['a', 'b', 'c'].map(ex);
  const usage: ExerciseUsage = { c: { count: 1, lastUsedAt: '2026-01-01' } };

  it('shows sections when the search text is empty or blank', () => {
    for (const text of ['', '   ']) {
      const rows = buildExerciseListRows(all, usage, [], text, titles);
      assert.deepEqual(
        rows.map(r => (r.type === 'header' ? `h:${r.title}` : r.exercise.id)),
        ['h:Recent', 'c', 'h:All', 'a', 'b'],
      );
    }
  });

  it('keeps the plain search order without headers when searching', () => {
    const rows = buildExerciseListRows(all, usage, [], 'ab', titles);
    assert.deepEqual(
      rows.map(r => (r.type === 'exercise' ? r.exercise.id : 'header')),
      ['a', 'b', 'c'],
    );
  });
});
