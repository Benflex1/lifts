import { before, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import type { Exercise } from '../../src/types';
import { getDefaultExercises } from '../../src/database/seedData';

let getExerciseFormGuideViewModel: typeof import('../../src/utils/exercise-ui').getExerciseFormGuideViewModel;
let getExerciseRowLabel: typeof import('../../src/utils/exercise-ui').getExerciseRowLabel;
let getExerciseRowViewModel: typeof import('../../src/utils/exercise-ui').getExerciseRowViewModel;

const exercise = (overrides: Partial<Exercise> = {}): Exercise => ({
  id: 'ui-test-exercise',
  name: 'Test Exercise',
  category: 'strength',
  equipment: 'body only',
  primaryMuscles: ['chest'],
  ...overrides,
});

before(async t => {
  (
    t as unknown as { mock: { module: (specifier: string, options: { exports: object }) => void } }
  ).mock.module('react-native', {
    exports: {
      Linking: {
        openURL: async () => {},
      },
    },
  });
  ({ getExerciseFormGuideViewModel, getExerciseRowLabel, getExerciseRowViewModel } =
    await import('../../src/utils/exercise-ui'));
});

describe('exercise UI view models', () => {
  it('exposes the curated website label for a form-guide action', () => {
    const viewModel = getExerciseFormGuideViewModel(
      exercise({
        instructionUrl: 'https://example.com/bench',
        instructionUrlType: 'website',
      }),
    );

    assert.equal(viewModel.label, 'Open exercise guide');
    assert.equal(viewModel.link.isFallback, false);
  });

  it('exposes the direct YouTube label for a form-guide action', () => {
    const viewModel = getExerciseFormGuideViewModel(
      exercise({
        instructionUrl: 'https://www.youtube.com/watch?v=bench',
        instructionUrlType: 'youtube',
      }),
    );

    assert.equal(viewModel.label, 'Watch form video');
    assert.equal(viewModel.link.isFallback, false);
  });

  it('exposes the fallback label for missing and invalid form-guide links', () => {
    for (const candidate of [
      exercise(),
      exercise({ instructionUrl: 'not a URL', instructionUrlType: 'website' }),
    ]) {
      const viewModel = getExerciseFormGuideViewModel(candidate);

      assert.equal(viewModel.label, 'Find form videos on YouTube');
      assert.equal(viewModel.link.isFallback, true);
    }
  });

  it('keeps an unknown visual mapping row-safe with a generated fallback', () => {
    const viewModel = getExerciseRowViewModel(
      exercise({
        id: 'unknown-ui-exercise',
        name: 'Unmapped Movement',
        category: 'unknown-category',
        primaryMuscles: ['unknown muscle'],
      }),
    );

    assert.deepEqual(viewModel.visual, {
      kind: 'generated',
      template: 'general',
      alt: 'Unmapped Movement exercise illustration',
    });
    assert.equal(viewModel.visualAccessibilityLabel, 'Unmapped Movement exercise illustration');
  });

  it('exposes remote imagery for a bundled exercise row', () => {
    const viewModel = getExerciseRowViewModel(getDefaultExercises()[0]);

    assert.equal(viewModel.visual.kind, 'remote-image');
    assert.equal(
      viewModel.visualAccessibilityLabel,
      `${getDefaultExercises()[0].name} exercise illustration`,
    );
  });
});

describe('exercise row label', () => {
  it('is the plain name unless the exercise is a favourite', () => {
    assert.equal(getExerciseRowLabel('Squat', false), 'Squat');
  });

  it('appends the favourite word, defaulting to English', () => {
    assert.equal(getExerciseRowLabel('Squat', true), 'Squat, favourite');
    assert.equal(getExerciseRowLabel('Kniebeuge', true, 'Favorit'), 'Kniebeuge, Favorit');
  });
});
