import { before, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { translate, translatePlural } from '../../src/i18n';

let formatTransferDoneMessage: typeof import('../../src/utils/exercise-ui').formatTransferDoneMessage;

before(async t => {
  (
    t as unknown as { mock: { module: (specifier: string, options: { exports: object }) => void } }
  ).mock.module('react-native', { exports: { Linking: { openURL: async () => {} } } });
  ({ formatTransferDoneMessage } = await import('../../src/utils/exercise-ui'));
});

const de = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
  translate('de', key, params);
const deN = (
  key: Parameters<typeof translatePlural>[1],
  count: number,
  params?: Record<string, string | number>,
) => translatePlural('de', key, count, params);

it('pluralises the sets and workouts in the transfer message', () => {
  assert.equal(
    formatTransferDoneMessage({ updatedSets: 1, updatedWorkouts: 1 }, 'Squat'),
    'Successfully transferred 1 set across 1 workout to "Squat".',
  );
  assert.equal(
    formatTransferDoneMessage({ updatedSets: 12, updatedWorkouts: 3 }, 'Squat'),
    'Successfully transferred 12 sets across 3 workouts to "Squat".',
  );
  assert.equal(
    formatTransferDoneMessage({ updatedSets: 1, updatedWorkouts: 1 }, 'Kniebeuge', de, deN),
    'Zu „Kniebeuge“ verschoben: 1 Satz aus 1 Training.',
  );
  assert.equal(
    formatTransferDoneMessage({ updatedSets: 12, updatedWorkouts: 3 }, 'Kniebeuge', de, deN),
    'Zu „Kniebeuge“ verschoben: 12 Sätze aus 3 Trainings.',
  );
});
