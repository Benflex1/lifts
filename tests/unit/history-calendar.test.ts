import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkoutHistorySummary } from '../../src/types';
import {
  buildMonthGrid,
  formatDayLabel,
  formatMonthTitle,
  shiftMonth,
  weekdayOrder,
} from '../../src/screens/history/calendarLogic';
import { filterHistory, resolveHistoryEmptyMessage } from '../../src/screens/history/historyLogic';
import { translate } from '../../src/i18n/translate';

function workout(id: string, start: Date, gymId = 'g1'): WorkoutHistorySummary {
  return {
    id,
    name: `Workout ${id}`,
    gymId,
    startTime: start.toISOString(),
    durationSeconds: 3600,
    totalVolumeKg: 1000,
    totalSets: 10,
    exerciseNames: ['Bench Press'],
  };
}

const NOW = new Date(2026, 11, 13);

test('buildMonthGrid lays December 2026 out Monday-first with padding days', () => {
  const grid = buildMonthGrid(2026, 11, [], 'monday', NOW);
  assert.equal(grid.length, 5);
  assert.ok(grid.every(row => row.length === 7));
  assert.equal(grid[0][0].dateKey, '2026-11-30');
  assert.equal(grid[0][0].inMonth, false);
  assert.equal(grid[0][1].dateKey, '2026-12-01');
  assert.equal(grid[0][1].inMonth, true);
  assert.equal(grid[0][1].day, 1);
  const today = grid.flat().filter(d => d.isToday);
  assert.deepEqual(
    today.map(d => d.dateKey),
    ['2026-12-13'],
  );
});

test('buildMonthGrid groups workouts by local day of startTime', () => {
  const history = [
    workout('late', new Date(2026, 11, 12, 23, 30)),
    workout('a', new Date(2026, 11, 3, 7, 0)),
    workout('b', new Date(2026, 11, 3, 18, 0)),
  ];
  const days = new Map(
    buildMonthGrid(2026, 11, history, 'monday', NOW)
      .flat()
      .map(d => [d.dateKey, d]),
  );
  assert.deepEqual(days.get('2026-12-12')?.workoutIds, ['late']);
  assert.equal(days.get('2026-12-13')?.workoutIds.length, 0);
  assert.deepEqual(days.get('2026-12-03')?.workoutIds, ['a', 'b']);
});

test('buildMonthGrid row count depends on the week start', () => {
  const monday = buildMonthGrid(2027, 1, [], 'monday', NOW);
  assert.equal(monday.length, 4);
  const sunday = buildMonthGrid(2027, 1, [], 'sunday', NOW);
  assert.equal(sunday.length, 5);
  assert.equal(sunday[0][0].dateKey, '2027-01-31');
});

test('shiftMonth wraps across year boundaries', () => {
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, monthIndex: 0 });
  assert.deepEqual(shiftMonth(2027, 0, -1), { year: 2026, monthIndex: 11 });
  assert.deepEqual(shiftMonth(2026, 5, 0), { year: 2026, monthIndex: 5 });
});

test('weekdayOrder starts on the configured weekday', () => {
  assert.deepEqual(weekdayOrder('sunday'), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(weekdayOrder('monday'), [1, 2, 3, 4, 5, 6, 0]);
});

test('month title and day label come from the catalog, in both languages', () => {
  const en = (key: Parameters<typeof translate>[1]) => translate('en', key);
  const de = (key: Parameters<typeof translate>[1]) => translate('de', key);
  assert.equal(formatMonthTitle(2026, 11, en), 'December 2026');
  assert.equal(formatMonthTitle(2026, 2, de), 'März 2026');
  assert.equal(formatDayLabel('2026-12-12', en), 'Saturday, 12 December 2026');
  assert.equal(formatDayLabel('2026-12-12', de), 'Samstag, 12 Dezember 2026');
});

test('filterHistory narrows to a local day and combines with gym and query', () => {
  const items = [
    workout('late', new Date(2026, 11, 12, 23, 30), 'g1'),
    workout('early', new Date(2026, 11, 12, 0, 15), 'g2'),
    workout('other', new Date(2026, 11, 13, 9, 0), 'g1'),
  ];
  const ids = (dateKey: string | null, gymId: string | null = null, query = '') =>
    filterHistory(items, { gymId, query, dateKey }).map(i => i.id);
  assert.deepEqual(ids('2026-12-12'), ['late', 'early']);
  assert.deepEqual(ids('2026-12-12', 'g2'), ['early']);
  assert.deepEqual(ids('2026-12-12', null, 'zzz'), []);
  assert.deepEqual(ids(null), ['late', 'early', 'other']);
  assert.deepEqual(filterHistory(items, { gymId: null, query: '' }).length, 3);
});

test('resolveHistoryEmptyMessage reports the date between search and gym', () => {
  assert.equal(
    resolveHistoryEmptyMessage({ query: 'x', gymId: 'g1', dateKey: '2026-12-12' }),
    'search',
  );
  assert.equal(
    resolveHistoryEmptyMessage({ query: '', gymId: 'g1', dateKey: '2026-12-12' }),
    'date',
  );
  assert.equal(resolveHistoryEmptyMessage({ query: '', gymId: 'g1', dateKey: null }), 'gym');
});
