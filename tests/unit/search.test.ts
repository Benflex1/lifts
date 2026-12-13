import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { smartSearchExercises } from '../../src/utils/search';
import type { Exercise } from '../../src/types';
import { englishTranslate, translate } from '../../src/i18n';
import { getDefaultExercises } from '../../src/database/seedData';

const catalog: Exercise[] = [
  {
    id: 'a',
    name: 'Barbell Bench Press - Medium Grip',
    category: 'chest',
    equipment: 'barbell',
    primaryMuscles: ['pectorals'],
  },
  {
    id: 'b',
    name: 'Barbell Full Squat',
    category: 'legs',
    equipment: 'barbell',
    primaryMuscles: ['quadriceps'],
  },
  {
    id: 'c',
    name: 'Zercher Squat',
    category: 'legs',
    equipment: 'barbell',
    primaryMuscles: ['quadriceps'],
  },
  {
    id: 'd',
    name: 'My Bench Variation',
    category: 'chest',
    equipment: 'barbell',
    primaryMuscles: ['pectorals'],
    isCustom: true,
  },
];

const ids = (list: Exercise[]): string[] => list.map(e => e.id);

describe('smartSearchExercises', () => {
  it('keeps staple ranking and alias expansion intact', () => {
    assert.deepEqual(ids(smartSearchExercises(catalog, 'bench')), ['a', 'd']);
    assert.deepEqual(ids(smartSearchExercises(catalog, 'squat')), ['b', 'c']);
  });

  it('returns the staple-first list for empty queries', () => {
    assert.deepEqual(ids(smartSearchExercises(catalog, '')), ['a', 'b', 'd', 'c']);
  });

  it('applies muscle and equipment filters', () => {
    assert.deepEqual(ids(smartSearchExercises(catalog, '', 'quadriceps')), ['b', 'c']);
    assert.deepEqual(ids(smartSearchExercises(catalog, 'squat', 'All', 'machine')), []);
  });

  it('normalizes each catalog record once per catalog version', () => {
    const synthetic: Exercise[] = Array.from({ length: 300 }, (_, i) => ({
      id: `ex-${i}`,
      name: i % 2 === 0 ? `Exercise ${i} Barbell Press` : `Exercise ${i} Machine Row`,
      category: 'strength',
      equipment: i % 3 === 0 ? 'barbell' : 'machine',
      primaryMuscles: ['pectorals'],
    }));

    const original = String.prototype.toLowerCase;
    let calls = 0;
    String.prototype.toLowerCase = function patched(this: string) {
      calls += 1;
      return original.call(this);
    } as typeof String.prototype.toLowerCase;

    try {
      smartSearchExercises(synthetic, 'press');
      const firstCalls = calls;
      calls = 0;
      const second = smartSearchExercises(synthetic, 'press');
      const secondCalls = calls;

      assert.ok(firstCalls > 300, `first query normalizes the catalog (${firstCalls} calls)`);
      assert.ok(
        secondCalls <= 5,
        `second query reuses the index instead of re-normalizing (${secondCalls} calls)`,
      );

      calls = 0;
      const freshForEmpty: Exercise[] = Array.from({ length: 300 }, (_, i) => ({
        id: `fresh-${i}`,
        name: i % 2 === 0 ? `Exercise ${i} Barbell Press` : `Exercise ${i} Machine Row`,
        category: 'strength',
        equipment: i % 3 === 0 ? 'barbell' : 'machine',
        primaryMuscles: ['pectorals'],
      }));
      smartSearchExercises(freshForEmpty, '');
      const firstEmptyCalls = calls;
      calls = 0;
      smartSearchExercises(freshForEmpty, '');
      const secondEmptyCalls = calls;
      assert.ok(
        firstEmptyCalls >= 300,
        `first empty query indexes the catalog (${firstEmptyCalls} calls)`,
      );
      assert.ok(
        secondEmptyCalls <= 1,
        `second empty query serves the cached list (${secondEmptyCalls} calls)`,
      );

      assert.equal(second.length, 100, 'results stay capped at 100');
    } finally {
      String.prototype.toLowerCase = original;
    }
  });
});

describe('smartSearchExercises in the language in force', () => {
  const de = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate('de', key, params);
  const muscles: Exercise[] = [
    {
      id: 'push',
      name: 'Push-Up',
      category: 'strength',
      equipment: 'body only',
      primaryMuscles: ['chest'],
    },
    {
      id: 'curl',
      name: 'Preacher Curl',
      category: 'strength',
      equipment: 'barbell',
      primaryMuscles: ['biceps'],
    },
    {
      id: 'back',
      name: 'Hyperextension',
      category: 'strength',
      equipment: 'body only',
      primaryMuscles: ['lower back'],
    },
  ];

  it('finds exercises by their German muscle and equipment names', () => {
    assert.deepEqual(ids(smartSearchExercises(muscles, 'Brust', 'All', 'All', de)), ['push']);
    assert.deepEqual(ids(smartSearchExercises(muscles, 'langhantel', 'All', 'All', de)), ['curl']);
    assert.deepEqual(
      ids(smartSearchExercises(muscles, de('exercises.muscle.lowerBack'), 'All', 'All', de)),
      ['back'],
      'a label with an umlaut is normalised like a name',
    );
  });

  it('still finds the English terms under German', () => {
    assert.deepEqual(ids(smartSearchExercises(muscles, 'chest', 'All', 'All', de)), ['push']);
    assert.deepEqual(ids(smartSearchExercises(muscles, 'barbell', 'All', 'All', de)), ['curl']);
  });

  it('does not find German words in English', () => {
    assert.deepEqual(smartSearchExercises(muscles, 'Brust', 'All', 'All', englishTranslate), []);
    assert.deepEqual(smartSearchExercises(muscles, 'Brust'), []);
  });
});

describe('smartSearchExercises folds umlauts and accents', () => {
  const de = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate('de', key, params);
  const bundled = getDefaultExercises();
  const BACK = ['back', 'lower back', 'middle back'];

  for (const query of ['Gesäß', 'gesass', 'GESÄSS']) {
    it(`"${query}" finds glute exercises and no other gear`, () => {
      const found = smartSearchExercises(bundled, query, 'All', 'All', de);
      assert.ok(found.length > 0);
      for (const exercise of found) {
        assert.ok(
          exercise.primaryMuscles.includes('glutes'),
          `${exercise.name} is a glute exercise`,
        );
      }
    });
  }

  for (const query of ['Rücken', 'rucken']) {
    it(`"${query}" finds back exercises`, () => {
      const found = smartSearchExercises(bundled, query, 'All', 'All', de);
      assert.ok(found.length > 0);
      for (const exercise of found) {
        assert.ok(
          exercise.primaryMuscles.some(m => BACK.includes(m)),
          `${exercise.name} works the back`,
        );
      }
    });
  }

  it('still finds chest exercises for "Brust"', () => {
    const found = smartSearchExercises(bundled, 'Brust', 'All', 'All', de);
    assert.ok(found.length > 0);
    assert.ok(found.every(exercise => exercise.primaryMuscles.includes('chest')));
  });

  it('matches exercise names with diacritics with or without them', () => {
    const custom: Exercise[] = [
      {
        id: 'cafe',
        name: 'Café Curl',
        category: 'strength',
        equipment: 'dumbbell',
        primaryMuscles: ['biceps'],
        isCustom: true,
      },
      {
        id: 'zug',
        name: 'Überzug mit Kurzhantel',
        category: 'strength',
        equipment: 'dumbbell',
        primaryMuscles: ['lats'],
        isCustom: true,
      },
    ];
    assert.deepEqual(ids(smartSearchExercises(custom, 'café')), ['cafe']);
    assert.deepEqual(ids(smartSearchExercises(custom, 'cafe')), ['cafe']);
    assert.deepEqual(ids(smartSearchExercises(custom, 'Überzug')), ['zug']);
    assert.deepEqual(ids(smartSearchExercises(custom, 'uberzug')), ['zug']);
  });
});
