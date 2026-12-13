import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import {
  DEFAULT_REMINDER_SETTINGS,
  WORKOUT_REMINDERS_KEY,
  WORKOUT_REMINDER_ID_PREFIX,
  hasTrainedOn,
  orderedWeekdays,
  parseReminderSettings,
  reminderContent,
  reminderIdentifier,
  reminderTime,
  serializeReminderSettings,
  stepHour,
  stepMinute,
  toggleReminderDay,
  upNextRoutineName,
  upcomingReminders,
  remindersToSchedule,
  MAX_SCHEDULED_REMINDERS,
  REMINDER_LOOKAHEAD_DAYS,
  type ReminderSettings,
} from '../../src/workout/reminders';
import { WORKOUT_REMINDER_ID_PREFIX as REMINDER_ID_PREFIX_FROM_CONSTANTS } from '../../src/workout/reminderConstants';
import { toDateKey } from '../../src/workout/body-weight';
import { isDeviceLocalSetting } from '../../src/utils/settings';
import { translate } from '../../src/i18n';
import type { Routine, WorkoutHistorySummary } from '../../src/types';
import type { RoutinePrograms } from '../../src/workout/programs';

const on = (days: number[], hour = 18, minute = 0): ReminderSettings => ({
  enabled: true,
  days,
  hour,
  minute,
});
// Local wall-clock times, so the cases hold in every time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0) =>
  new Date(y, m - 1, d, h, min, s);

test('the storage key is the device-local setting', () => {
  assert.equal(WORKOUT_REMINDERS_KEY, 'workout_reminders');
  assert.equal(isDeviceLocalSetting(WORKOUT_REMINDERS_KEY), true);
});

test('defaults are off, no days, 18:00', () => {
  assert.deepEqual(DEFAULT_REMINDER_SETTINGS, { enabled: false, days: [], hour: 18, minute: 0 });
});

test('the first reminder is the next chosen day at the chosen time', () => {
  const s = on([1, 3, 5]);
  assert.deepEqual(upcomingReminders(s, at(2026, 12, 13, 10), 1), [at(2026, 12, 14, 18)]);
  assert.deepEqual(upcomingReminders(s, at(2026, 12, 14, 17, 59), 1), [at(2026, 12, 14, 18)]);
  assert.deepEqual(upcomingReminders(s, at(2026, 12, 14, 18, 0, 0), 1), [at(2026, 12, 16, 18)]);
});

test('seven reminders are strictly increasing, on the chosen weekdays at the chosen time', () => {
  const dates = upcomingReminders(on([1, 3, 5]), at(2026, 12, 13, 10));
  assert.equal(dates.length, 7);
  for (let i = 0; i < dates.length; i++) {
    assert.ok([1, 3, 5].includes(dates[i].getDay()));
    assert.equal(dates[i].getHours(), 18);
    assert.equal(dates[i].getMinutes(), 0);
    if (i > 0) assert.ok(dates[i].getTime() > dates[i - 1].getTime());
  }
});

test('one chosen day still yields the requested count, a week apart', () => {
  const dates = upcomingReminders(on([0]), at(2026, 12, 13, 19), 3);
  assert.deepEqual(dates, [at(2026, 12, 20, 18), at(2026, 12, 27, 18), at(2027, 1, 3, 18)]);
});

test('a skipped day is left out and the count is still met', () => {
  const dates = upcomingReminders(on([1, 3, 5]), at(2026, 12, 13, 10), 7, '2026-12-14');
  assert.equal(dates.length, 7);
  assert.ok(dates.every(date => toDateKey(date) !== '2026-12-14'));
  assert.deepEqual(dates[0], at(2026, 12, 16, 18));
});

test('the platforms schedule four weeks ahead, at most 28 reminders', () => {
  assert.equal(REMINDER_LOOKAHEAD_DAYS, 28);
  assert.equal(MAX_SCHEDULED_REMINDERS, 28);
  const daily = remindersToSchedule(on([0, 1, 2, 3, 4, 5, 6]), at(2026, 12, 13, 10));
  assert.equal(daily.length, 28);
  assert.deepEqual(daily[0], at(2026, 12, 13, 18));
  assert.deepEqual(daily[27], at(2027, 1, 9, 18));
  // After today's time the window still holds 28 daily reminders, the cap stops the 29th.
  assert.equal(remindersToSchedule(on([0, 1, 2, 3, 4, 5, 6]), at(2026, 12, 13, 19)).length, 28);
  assert.equal(remindersToSchedule(on([1, 3, 5]), at(2026, 12, 13, 10)).length, 12);
  const weekly = remindersToSchedule(on([1]), at(2026, 12, 13, 10));
  assert.deepEqual(weekly, [
    at(2026, 12, 14, 18),
    at(2026, 12, 21, 18),
    at(2026, 12, 28, 18),
    at(2027, 1, 4, 18),
  ]);
});

test('the four-week window still leaves out the day already trained', () => {
  const dates = remindersToSchedule(on([0, 1, 2, 3, 4, 5, 6]), at(2026, 12, 13, 10), '2026-12-13');
  assert.equal(dates.length, 27);
  assert.ok(dates.every(date => toDateKey(date) !== '2026-12-13'));
  assert.deepEqual(dates[0], at(2026, 12, 14, 18));
  assert.deepEqual(remindersToSchedule({ ...on([1]), enabled: false }, at(2026, 12, 13)), []);
});

test('disabled settings and empty days give nothing', () => {
  assert.deepEqual(upcomingReminders({ ...on([1]), enabled: false }, at(2026, 12, 13)), []);
  assert.deepEqual(upcomingReminders(on([]), at(2026, 12, 13)), []);
  assert.deepEqual(upcomingReminders(on([1]), at(2026, 12, 13), 0), []);
});

test('a reminder inside the spring-forward gap lands on a real time that day', () => {
  // The Berlin clocks jump from 02:00 to 03:00 on 2027-03-28; other zones have no gap that night,
  // so the check runs in a child process pinned to Berlin.
  const script = `
    const { upcomingReminders } = require('./src/workout/reminders');
    const dates = upcomingReminders(
      { enabled: true, days: [0, 6], hour: 2, minute: 30 },
      new Date(2027, 2, 26, 12),
      4,
    );
    console.log(JSON.stringify(dates.map(d => [d.toISOString(), d.getDay(), d.getHours(), d.getMinutes()])));
  `;
  const out = execFileSync(process.execPath, ['--import', 'tsx', '-e', script], {
    env: { ...process.env, TZ: 'Europe/Berlin' },
    cwd: process.cwd(),
    encoding: 'utf8',
  });
  const rows = JSON.parse(out.trim()) as [string, number, number, number][];
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map(row => row[1]),
    [6, 0, 6, 0],
  );
  const times = rows.map(row => Date.parse(row[0]));
  assert.ok(times.every(Number.isFinite));
  assert.ok(times.every((time, i) => i === 0 || time > times[i - 1]));
  // Saturday 27 March 02:30 is normal (CET); Sunday 28 March 02:30 does not exist and becomes 03:30.
  assert.deepEqual(rows[0].slice(2), [2, 30]);
  assert.deepEqual(rows[1].slice(2), [3, 30]);
  assert.equal(rows[1][0], '2027-03-28T01:30:00.000Z');
  assert.deepEqual(rows[2].slice(2), [2, 30]);
});

test('parsing keeps valid fields and replaces invalid ones with the defaults', () => {
  assert.deepEqual(
    parseReminderSettings('{"enabled":true,"days":[1,1,9,"x"],"hour":24,"minute":5}'),
    { enabled: true, days: [1], hour: 18, minute: 5 },
  );
  assert.deepEqual(parseReminderSettings('{"enabled":true,"days":[5,0,3,3],"hour":7,"minute":7}'), {
    enabled: true,
    days: [0, 3, 5],
    hour: 7,
    minute: 7,
  });
  assert.deepEqual(parseReminderSettings('{"enabled":"yes","days":"1","hour":1.5,"minute":60}'), {
    ...DEFAULT_REMINDER_SETTINGS,
  });
});

test('parsing never throws', () => {
  for (const raw of [null, '', 'nope', '[]', 'null', '7', '"x"']) {
    assert.deepEqual(parseReminderSettings(raw), DEFAULT_REMINDER_SETTINGS);
  }
});

test('serializing round-trips and normalises the days', () => {
  const settings = on([3, 1, 3], 6, 45);
  assert.deepEqual(parseReminderSettings(serializeReminderSettings(settings)), {
    ...settings,
    days: [1, 3],
  });
  assert.equal(
    serializeReminderSettings(DEFAULT_REMINDER_SETTINGS),
    '{"enabled":false,"days":[],"hour":18,"minute":0}',
  );
});

test('notification content names the next routine, or falls back', () => {
  assert.deepEqual(reminderContent('Push Day'), {
    title: 'Time to train',
    body: 'Up next: Push Day',
  });
  assert.deepEqual(reminderContent(undefined), {
    title: 'Time to train',
    body: 'Your workout is waiting.',
  });
  const de = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
    translate('de', key, params);
  assert.deepEqual(reminderContent('Push', de), {
    title: 'Zeit fürs Training',
    body: 'Als Nächstes: Push',
  });
  assert.deepEqual(reminderContent(undefined, de), {
    title: 'Zeit fürs Training',
    body: 'Dein Training wartet.',
  });
});

test('steppers wrap around without touching the other field', () => {
  assert.deepEqual(stepHour(on([1], 23, 15), 1), on([1], 0, 15));
  assert.deepEqual(stepHour(on([1], 0, 15), -1), on([1], 23, 15));
  assert.deepEqual(stepHour(on([1], 6, 15), 1), on([1], 7, 15));
  assert.deepEqual(stepMinute(on([1], 9, 55), 1), on([1], 9, 0));
  assert.deepEqual(stepMinute(on([1], 9, 0), -1), on([1], 9, 55));
  assert.deepEqual(stepMinute(on([1], 9, 30), 1), on([1], 9, 35));
});

test('toggling a day adds it sorted or removes it', () => {
  assert.deepEqual(toggleReminderDay(on([1, 5]), 3).days, [1, 3, 5]);
  assert.deepEqual(toggleReminderDay(on([1, 3, 5]), 3).days, [1, 5]);
  assert.deepEqual(toggleReminderDay(on([]), 0).days, [0]);
});

test('the week order follows the week start', () => {
  assert.deepEqual(orderedWeekdays('monday'), [1, 2, 3, 4, 5, 6, 0]);
  assert.deepEqual(orderedWeekdays('sunday'), [0, 1, 2, 3, 4, 5, 6]);
});

test('the displayed time is the chosen wall-clock time', () => {
  const time = reminderTime(on([1], 7, 5));
  assert.equal(time.getHours(), 7);
  assert.equal(time.getMinutes(), 5);
});

test('the id prefix lives in the constants module and is re-exported', () => {
  assert.equal(WORKOUT_REMINDER_ID_PREFIX, REMINDER_ID_PREFIX_FROM_CONSTANTS);
});

test('identifiers share the prefix and differ per day', () => {
  const a = reminderIdentifier(at(2026, 12, 14, 18));
  const b = reminderIdentifier(at(2026, 12, 16, 18));
  assert.ok(a.startsWith(WORKOUT_REMINDER_ID_PREFIX));
  assert.equal(WORKOUT_REMINDER_ID_PREFIX, 'workout-reminder-');
  assert.notEqual(a, b);
});

const summary = (over: Partial<WorkoutHistorySummary>): WorkoutHistorySummary => ({
  id: 'w',
  name: 'W',
  gymId: 'g',
  startTime: new Date(2026, 11, 14, 17).toISOString(),
  endTime: new Date(2026, 11, 14, 18).toISOString(),
  durationSeconds: 3600,
  totalVolumeKg: 0,
  totalSets: 0,
  exerciseNames: [],
  ...over,
});

test('trained today means a workout finished on that local day', () => {
  const history = [
    summary({ id: 'a', endTime: new Date(2026, 11, 13, 23, 30).toISOString() }),
    summary({ id: 'b', startTime: new Date(2026, 11, 12, 9).toISOString(), endTime: undefined }),
  ];
  assert.equal(hasTrainedOn(history, '2026-12-14'), false);
  assert.equal(hasTrainedOn(history, '2026-12-13'), true);
  assert.equal(hasTrainedOn(history, '2026-12-12'), true);
  assert.equal(hasTrainedOn([], '2026-12-12'), false);
});

const routine = (id: string, name: string): Routine => ({
  id,
  name,
  folderName: 'PPL',
  createdAt: `2026-01-0${id}`,
  exercises: [],
});

test('the up-next name comes from the first program with a next routine', () => {
  const routines = [routine('1', 'Push'), routine('2', 'Pull')];
  const programs: RoutinePrograms = {
    PPL: { folderName: 'PPL', startedAt: '2026-01-01T00:00:00.000Z', routineIds: ['1', '2'] },
  };
  assert.equal(upNextRoutineName(programs, routines, []), 'Push');
  // After Push is done, Pull is next.
  const afterPush = [summary({ routineId: '1', startTime: '2026-06-01T10:00:00.000Z' })];
  assert.equal(upNextRoutineName(programs, routines, afterPush), 'Pull');
  assert.equal(upNextRoutineName({}, routines, []), undefined);
});
