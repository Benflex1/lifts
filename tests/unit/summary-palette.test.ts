import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

// Obsidian colour rules: blue marks what is live, gold marks records and amber
// warns; the rest of a finished workout's summary stays neutral.
const source = readFileSync(
  join(__dirname, '..', '..', 'src', 'components', 'WorkoutSummaryModal.tsx'),
  'utf8',
);

test('the workout summary uses no green or red accents', () => {
  assert.doesNotMatch(source, /colors\.(success|successSoft|successLight|danger|dangerSoft)\b/);
});

test('the workout summary marks personal records in gold', () => {
  assert.match(source, /<Trophy[^>]*color=\{colors\.gold\}/);
});

test('the duration, volume and sets icons share one neutral tone', () => {
  const statIcons = [
    ...source.matchAll(/<(?:Clock size=\{18\}|Dumbbell|Flame)[^>]*color=\{colors\.(\w+)\}/g),
  ];
  assert.deepEqual(
    statIcons.map(match => match[1]),
    ['textSecondary', 'textSecondary', 'textSecondary'],
  );
});
