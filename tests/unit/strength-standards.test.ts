import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STANDARD_LIFTS,
  classifyLift,
  loadBestE1rms,
  pickBodyWeightKg,
  thresholdsFor,
} from '../../src/workout/strength-standards';
import { getDefaultExercises } from '../../src/database/seedData';

const bench = STANDARD_LIFTS.find(l => l.key === 'bench')!;

test('thresholds use the 80 kg reference without a body weight', () => {
  assert.deepEqual(thresholdsFor(bench, null), {
    beginnerKg: 60,
    intermediateKg: 100,
    advancedKg: 135,
  });
});

test('thresholds scale with body weight', () => {
  assert.deepEqual(thresholdsFor(bench, 100), {
    beginnerKg: 75,
    intermediateKg: 125,
    advancedKg: 168.75,
  });
});

test('the reference table matches the previous static card for every lift', () => {
  const expected: Record<string, number[]> = {
    bench: [60, 100, 135],
    squat: [80, 130, 175],
    deadlift: [95, 155, 210],
    ohp: [40, 65, 90],
  };
  for (const lift of STANDARD_LIFTS) {
    const t = thresholdsFor(lift, null);
    assert.deepEqual([t.beginnerKg, t.intermediateKg, t.advancedKg], expected[lift.key]);
  }
});

test('non-finite, zero or negative body weight falls back to the reference', () => {
  for (const bad of [NaN, Infinity, 0, -70]) {
    assert.deepEqual(thresholdsFor(bench, bad), thresholdsFor(bench, null));
    assert.deepEqual(classifyLift(110, bench, bad), classifyLift(110, bench, null));
  }
});

test('classifies an intermediate lift with progress to advanced', () => {
  const result = classifyLift(110, bench, 80);
  assert.equal(result.level, 'intermediate');
  assert.equal(result.ratio, 1.375);
  assert.equal(result.nextLevelKg, 135);
  assert.ok(Math.abs(result.progressToNext - 10 / 35) < 1e-9);
});

test('below beginner is untrained and aims at beginner', () => {
  const result = classifyLift(50, bench, 80);
  assert.equal(result.level, 'untrained');
  assert.equal(result.nextLevelKg, 60);
  assert.ok(Math.abs(result.progressToNext - 50 / 60) < 1e-9);
});

test('advanced has no next level and full progress', () => {
  const result = classifyLift(200, bench, 80);
  assert.equal(result.level, 'advanced');
  assert.equal(result.nextLevelKg, null);
  assert.equal(result.progressToNext, 1);
});

test('zero e1RM is untrained with ratio 0', () => {
  const result = classifyLift(0, bench, null);
  assert.equal(result.level, 'untrained');
  assert.equal(result.ratio, 0);
  assert.equal(result.progressToNext, 0);
});

test('a threshold value itself reaches the level', () => {
  assert.equal(classifyLift(60, bench, null).level, 'beginner');
  assert.equal(classifyLift(135, bench, null).level, 'advanced');
});

test('invalid e1RM counts as 0 and progress stays within 0..1', () => {
  for (const bad of [NaN, -5, -Infinity]) {
    const result = classifyLift(bad, bench, 80);
    assert.equal(result.level, 'untrained');
    assert.equal(result.ratio, 0);
    assert.equal(result.progressToNext, 0);
  }
  const huge = classifyLift(Infinity, bench, 80);
  assert.equal(huge.level, 'untrained');
  for (const e of [0, 30, 60, 99, 100, 134, 135, 500]) {
    const { progressToNext } = classifyLift(e, bench, 80);
    assert.ok(progressToNext >= 0 && progressToNext <= 1);
  }
});

test('every standard lift id exists in the default exercises', () => {
  const ids = new Set(getDefaultExercises().map(e => e.id));
  for (const lift of STANDARD_LIFTS) {
    assert.ok(lift.exerciseIds.length > 0);
    for (const id of lift.exerciseIds) assert.ok(ids.has(id), `${lift.key}: ${id}`);
  }
});

test('pickBodyWeightKg: empty log, disabled, unusable entries, latest by date', () => {
  assert.equal(pickBodyWeightKg([], true), null);
  assert.equal(pickBodyWeightKg([{ date: '2026-01-01', weightKg: 90 }], false), null);
  assert.equal(
    pickBodyWeightKg(
      [
        { date: '2026-01-01', weightKg: 0 },
        { date: '2026-01-02', weightKg: NaN },
      ],
      true,
    ),
    null,
  );
  assert.equal(
    pickBodyWeightKg(
      [
        { date: '2026-03-01', weightKg: 85 },
        { date: '2026-05-01', weightKg: 0 },
        { date: '2026-01-15', weightKg: 90 },
        { date: '2026-04-10', weightKg: 83 },
      ],
      true,
    ),
    83,
  );
});

test('loadBestE1rms takes the best across ids and null when nothing is logged', async () => {
  const stats: Record<string, number> = {
    'Barbell_Bench_Press_-_Medium_Grip': 90,
    'Bench_Press_-_Powerlifting': 105,
    Barbell_Squat: NaN,
  };
  const best = await loadBestE1rms(async id => stats[id] ?? 0);
  assert.deepEqual(best, { bench: 105, squat: null, deadlift: null, ohp: null });
});

test('loadBestE1rms rejects when a read fails', async () => {
  await assert.rejects(
    loadBestE1rms(async () => {
      throw new Error('boom');
    }),
    /boom/,
  );
});
