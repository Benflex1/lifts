import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';
import type { ExerciseProgressionSeries } from '../../src/workout/analytics';

installReactNativeMock();
mockModule('react-native-svg', {
  __esModule: true,
  default: 'Svg',
  Path: 'Path',
  Defs: 'Defs',
  LinearGradient: 'LinearGradient',
  Stop: 'Stop',
  Circle: 'Circle',
  Line: 'Line',
  G: 'G',
  Text: 'Text',
});
mockModule('expo-haptics', { selectionAsync: async () => {} });
mockModule('../../src/utils/haptics', { bestEffortHaptic: () => {} });

const { ProgressionCurveView } =
  require('../../src/components/ProgressionCurveView') as typeof import('../../src/components/ProgressionCurveView');
const { render } = loadRNTL();

const point = (n: number, weightKg: number) =>
  ({
    workoutId: `w${n}`,
    workoutName: 'Push',
    date: `2026-12-0${n}`,
    dateLabel: `Dec ${n}`,
    timestamp: n,
    gymId: 'g',
    e1rmKg: weightKg * 1.2,
    maxWeightKg: weightKg,
    totalVolumeKg: weightKg * 5,
    maxReps: 5,
    maxDurationSeconds: 0,
    totalDurationSeconds: 0,
    maxDistanceM: 0,
    bestPaceSecondsPerKm: 0,
    isPr: false,
    topSet: { weightKg, reps: 5 },
  }) as unknown as ExerciseProgressionSeries['points'][number];

const seriesOf = (weights: number[]): ExerciseProgressionSeries => ({
  exerciseId: 'bench',
  trackingType: 'weight_reps',
  points: weights.map((w, i) => point(i + 1, w)),
  summary: {
    allTimeBest1RM: 0,
    allTimeBestWeight: 0,
    allTimeBestReps: 0,
    current1RM: 0,
    currentWeight: 0,
    currentReps: 0,
    changePercent1RM: 0,
    changePercentReps: 0,
    totalSessions: weights.length,
    totalVolumeKg: 0,
  },
});

const draw = (weights: number[], goalValue?: number) =>
  render(
    React.createElement(ProgressionCurveView, {
      series: seriesOf(weights),
      metric: 'max_weight',
      unit: 'kg',
      goalValue,
    }),
  );

test('a goal draws a dashed line with a Goal label, also with a single point', async () => {
  for (const weights of [[60, 80, 90], [80]]) {
    const view = await draw(weights, 120);
    assert.ok(view.getByText('Goal'), `label for ${weights.length} point(s)`);
    await view.unmount();
  }
});

test('no goal value means no goal label', async () => {
  const view = await draw([60, 80, 90]);
  assert.equal(view.queryByText('Goal'), null);
  await view.unmount();
});

test('an empty series renders the empty state without a goal label or a crash', async () => {
  const view = await draw([], 120);
  assert.equal(view.queryByText('Goal'), null);
  assert.ok(view.getByText('No progression data yet'));
  await view.unmount();
});
