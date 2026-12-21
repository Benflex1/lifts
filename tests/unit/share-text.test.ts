import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import type { ActiveExercise, Workout, WorkoutSet } from '../../src/types';
import { formatWorkoutShareText, shareLabels, shareNotice } from '../../src/workout/share-text';
import { translate } from '../../src/i18n/translate';
import { shareText } from '../../src/utils/shareText.web';

function makeSet(id: string, overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    setNumber: 1,
    type: 'normal',
    weightKg: 100,
    reps: 5,
    isCompleted: true,
    ...overrides,
  };
}

function makeExercise(
  id: string,
  name: string,
  sets: WorkoutSet[],
  overrides: Partial<ActiveExercise> = {},
): ActiveExercise {
  return {
    id,
    exerciseId: `ex-${id}`,
    exercise: {
      id: `ex-${id}`,
      name,
      category: 'strength',
      equipment: 'barbell',
      primaryMuscles: [],
    },
    restTimerSeconds: 90,
    sets,
    ...overrides,
  };
}

const workout: Workout = {
  id: 'w1',
  name: 'Push Day',
  gymId: 'g1',
  startTime: '2026-12-10T10:00:00.000Z',
  durationSeconds: 3120,
  totalVolumeKg: 0,
  exercises: [
    makeExercise('1', 'Bench Press', [
      makeSet('a', { type: 'warmup', weightKg: 60, reps: 8 }),
      makeSet('b'),
      makeSet('c'),
    ]),
    makeExercise('2', 'Overhead Press', [makeSet('d', { weightKg: 40, isCompleted: false })]),
    makeExercise('3', 'Plank', [makeSet('e', { weightKg: 0, reps: 0, durationSeconds: 60 })], {
      trackingType: 'duration',
    }),
  ],
};

test('formats the workout in kg and omits exercises without completed sets', () => {
  assert.equal(
    formatWorkoutShareText(workout, 'kg', 'Thu, Dec 10'),
    [
      'Push Day · Thu, Dec 10',
      '52m 0s · 1480 kg · 4 sets',
      '',
      'Bench Press',
      '  W 60 kg × 8',
      '  100 kg × 5',
      '  100 kg × 5',
      'Plank',
      '  1:00',
      '',
      'Logged with Lifts',
    ].join('\n'),
  );
});

test('converts weights and volume to lb', () => {
  const text = formatWorkoutShareText(workout, 'lb', 'Thu, Dec 10');
  assert.match(text, /\n {2}220\.5 lb × 5\n {2}220\.5 lb × 5\n/);
  assert.match(text, /\n52m 0s · 3263 lb · 4 sets\n/);
  assert.ok(!text.includes('Overhead Press'));
});

test('uses translated labels when given', () => {
  const text = formatWorkoutShareText(workout, 'kg', 'Do., 10. Dez.', {
    sets: 'Sätze',
    warmupPrefix: 'A ',
    footer: 'Erfasst mit Lifts',
  });
  assert.match(text, /4 Sätze\n/);
  assert.match(text, /\n {2}A 60 kg × 8\n/);
  assert.ok(text.endsWith('\n\nErfasst mit Lifts'));
});

const tEn = (key: Parameters<typeof translate>[1]) => translate('en', key);
const tDe = (key: Parameters<typeof translate>[1]) => translate('de', key);

test('share labels come from the catalog and drive the text', () => {
  assert.deepEqual(shareLabels(tEn), {
    sets: 'sets',
    warmupPrefix: 'W ',
    footer: 'Logged with Lifts',
  });
  assert.equal(shareLabels(tDe).footer, 'Erfasst mit Lifts');
  assert.ok(formatWorkoutShareText(workout, 'kg', 'x', shareLabels(tDe)).includes('4 Sätze'));
});

test('share notices: copied and unavailable are translated, shared shows nothing', () => {
  assert.deepEqual(shareNotice('copied', tEn), { title: 'Share', message: 'Copied to clipboard' });
  assert.equal(
    shareNotice('unavailable', tEn)?.message,
    'Sharing is not available on this device.',
  );
  assert.equal(
    shareNotice('unavailable', tDe)?.message,
    'Teilen ist auf diesem Gerät nicht verfügbar.',
  );
  assert.equal(shareNotice('shared', tEn), null);
});

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
function stubNavigator(value: unknown) {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
}
afterEach(() => {
  if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
  else delete (globalThis as { navigator?: unknown }).navigator;
});

test('web shareText copies when only the clipboard exists', async () => {
  const written: string[] = [];
  stubNavigator({ clipboard: { writeText: async (t: string) => void written.push(t) } });
  assert.equal(await shareText('hello'), 'copied');
  assert.deepEqual(written, ['hello']);
});

test('web shareText is unavailable without share or clipboard', async () => {
  stubNavigator({});
  assert.equal(await shareText('hello'), 'unavailable');
});

test('web shareText treats a dismissed share sheet as shared', async () => {
  stubNavigator({
    share: async () => {
      throw Object.assign(new Error('dismissed'), { name: 'AbortError' });
    },
  });
  assert.equal(await shareText('hello'), 'shared');
});

test('web shareText resolves shared when navigator.share succeeds', async () => {
  const shared: unknown[] = [];
  stubNavigator({ share: async (data: unknown) => void shared.push(data) });
  assert.equal(await shareText('hello'), 'shared');
  assert.deepEqual(shared, [{ text: 'hello' }]);
});

test('web shareText falls back to the clipboard when share fails', async () => {
  const written: string[] = [];
  stubNavigator({
    share: async () => {
      throw new Error('NotAllowedError');
    },
    clipboard: { writeText: async (t: string) => void written.push(t) },
  });
  assert.equal(await shareText('hello'), 'copied');
  assert.deepEqual(written, ['hello']);
});

test('web shareText is unavailable when share and the clipboard both fail', async () => {
  stubNavigator({
    share: async () => {
      throw new Error('NotAllowedError');
    },
    clipboard: {
      writeText: async () => {
        throw new Error('denied');
      },
    },
  });
  assert.equal(await shareText('hello'), 'unavailable');
});

test('set lines of a bodyweight workout follow the translator', () => {
  const bodyweight: Workout = {
    ...workout,
    exercises: [
      makeExercise('9', 'Push-up', [makeSet('p', { weightKg: 0, reps: 12 })], {
        trackingType: 'bodyweight_reps',
      }),
    ],
  };
  const tDe = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate('de', key, params);
  const german = formatWorkoutShareText(bodyweight, 'kg', 'x', undefined, tDe);
  assert.ok(german.includes('\n  12 Wdh.'), german);
  assert.ok(!german.includes('reps'));
  assert.ok(formatWorkoutShareText(bodyweight, 'kg', 'x').includes('\n  12 reps'));
});
