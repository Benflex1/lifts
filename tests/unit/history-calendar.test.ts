import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkoutHistorySummary } from '../../src/types';
import {
  buildMonthGrid,
  dayAccessibilityLabel,
  formatDayLabel,
  monthAfterSelectingDay,
  selectionAfterPaging,
  formatMonthTitle,
  shiftMonth,
  weekdayOrder,
} from '../../src/screens/history/calendarLogic';
import {
  filterHistory,
  historyEmptyCopy,
  resolveHistoryEmptyMessage,
} from '../../src/screens/history/historyLogic';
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

test('selecting a padding day switches the shown month to that day', () => {
  const december = { year: 2026, monthIndex: 11 };
  assert.deepEqual(monthAfterSelectingDay(december, '2027-01-02'), { year: 2027, monthIndex: 0 });
  assert.deepEqual(monthAfterSelectingDay(december, '2026-11-30'), { year: 2026, monthIndex: 10 });
  assert.equal(monthAfterSelectingDay(december, '2026-12-13'), december);
});

test('paging keeps a selected day only when the new grid shows it', () => {
  // January 2027, Monday first: the grid runs from 28 December 2026 to 31 January 2027.
  assert.equal(selectionAfterPaging('2026-12-28', 2027, 0, 'monday'), '2026-12-28');
  assert.equal(selectionAfterPaging('2026-12-27', 2027, 0, 'monday'), null);
  assert.equal(selectionAfterPaging('2027-01-31', 2027, 0, 'monday'), '2027-01-31');
  assert.equal(selectionAfterPaging('2027-02-01', 2027, 0, 'monday'), null);
  // Sunday first, the grid starts on 27 December 2026.
  assert.equal(selectionAfterPaging('2026-12-27', 2027, 0, 'sunday'), '2026-12-27');
  assert.equal(selectionAfterPaging(null, 2027, 0, 'monday'), null);
});

test('the day label says today for the current day, in both languages', () => {
  const en = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate('en', key, params);
  const de = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate('de', key, params);
  const day = { dateKey: '2026-12-13', day: 13, inMonth: true, isToday: true, workoutIds: ['a'] };
  assert.equal(dayAccessibilityLabel(day, en), 'Sunday, 13 December 2026, 1 workout, today');
  assert.equal(dayAccessibilityLabel(day, de), 'Sonntag, 13 Dezember 2026, 1 Training, heute');
  assert.equal(
    dayAccessibilityLabel({ ...day, isToday: false, workoutIds: [] }, en),
    'Sunday, 13 December 2026, no workouts',
  );
  assert.equal(
    dayAccessibilityLabel({ ...day, isToday: false, workoutIds: ['a', 'b'] }, en),
    'Sunday, 13 December 2026, 2 workouts',
  );
});

test('only the no-workouts empty state shows the subtitle', () => {
  assert.deepEqual(historyEmptyCopy('none'), { titleKey: 'history.emptyNone', showSubtitle: true });
  assert.deepEqual(historyEmptyCopy('search'), {
    titleKey: 'history.emptySearch',
    showSubtitle: false,
  });
  assert.deepEqual(historyEmptyCopy('date'), {
    titleKey: 'history.emptyDate',
    showSubtitle: false,
  });
  assert.deepEqual(historyEmptyCopy('gym'), { titleKey: 'history.emptyGym', showSubtitle: false });
});
