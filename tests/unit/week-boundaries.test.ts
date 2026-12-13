import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildWeekSnapshot, startOfLocalWeek } from '../../src/workout/week-summary';
import { buildWeeklyVolume } from '../../src/workout/analytics';
import type { WorkoutHistorySummary, Workout } from '../../src/types';
import type { WeekStart } from '../../src/workout/preferences';

// Pins the week boundaries the week card, the streak and the volume chart use, at the edges where
// date arithmetic tends to slip: a month end, New Year, and both 2026 daylight-saving changes in
// Europe/Berlin (29 March, 25 October). Each test sets its time zone itself, so the host zone
// does not matter.

/** Runs `fn` with the process in `timeZone`; Node re-reads `TZ` when it changes. */
function inZone<T>(timeZone: string, fn: () => T): T {
  const previous = process.env.TZ;
  process.env.TZ = timeZone;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

const BERLIN = 'Europe/Berlin';

/** Local `YYYY-MM-DD HH:mm` of a Date in the current zone. */
function local(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A local noon in the current zone. */
const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

const cases: Array<{
  name: string;
  day: [number, number, number];
  monday: string;
  sunday: string;
}> = [
  {
    name: 'month end (Wed 30 Sep)',
    day: [2026, 9, 30],
    monday: '2026-09-28',
    sunday: '2026-09-27',
  },
  {
    name: 'month start (Sat 3 Oct)',
    day: [2026, 10, 3],
    monday: '2026-09-28',
    sunday: '2026-09-27',
  },
  { name: 'New Year (Fri 1 Jan)', day: [2027, 1, 1], monday: '2026-12-28', sunday: '2026-12-27' },
  {
    name: 'New Year Eve (Thu 31 Dec)',
    day: [2026, 12, 31],
    monday: '2026-12-28',
    sunday: '2026-12-27',
  },
  {
    name: 'spring DST day (Sun 29 Mar)',
    day: [2026, 3, 29],
    monday: '2026-03-23',
    sunday: '2026-03-29',
  },
  {
    name: 'after spring DST (Mon 30 Mar)',
    day: [2026, 3, 30],
    monday: '2026-03-30',
    sunday: '2026-03-29',
  },
  {
    name: 'autumn DST day (Sun 25 Oct)',
    day: [2026, 10, 25],
    monday: '2026-10-19',
    sunday: '2026-10-25',
  },
  {
    name: 'after autumn DST (Mon 26 Oct)',
    day: [2026, 10, 26],
    monday: '2026-10-26',
    sunday: '2026-10-25',
  },
];

describe('startOfLocalWeek in Europe/Berlin', () => {
  for (const c of cases) {
    it(`starts the week of ${c.name} at local midnight for both week starts`, () => {
      inZone(BERLIN, () => {
        const day = noon(...c.day);
        assert.equal(local(startOfLocalWeek(day, 'monday')), `${c.monday} 00:00`);
        assert.equal(local(startOfLocalWeek(day, 'sunday')), `${c.sunday} 00:00`);
      });
    });
  }

  it('gives the first minute of a week the same start as its last minute', () => {
    inZone(BERLIN, () => {
      for (const weekStart of ['monday', 'sunday'] as WeekStart[]) {
        const start = startOfLocalWeek(noon(2026, 3, 25), weekStart);
        const lastMinute = new Date(start);
        lastMinute.setDate(lastMinute.getDate() + 7);
        lastMinute.setMinutes(lastMinute.getMinutes() - 1);
        assert.equal(startOfLocalWeek(lastMinute, weekStart).getTime(), start.getTime(), weekStart);
        const nextWeek = new Date(lastMinute.getTime() + 60_000);
        assert.notEqual(startOfLocalWeek(nextWeek, weekStart).getTime(), start.getTime());
      }
    });
  });
});

const summary = (id: string, startTime: Date): WorkoutHistorySummary => ({
  id,
  name: id,
  gymId: 'gym',
  startTime: startTime.toISOString(),
  durationSeconds: 3600,
  totalVolumeKg: 1000,
  totalSets: 10,
  exerciseNames: [],
});

describe('buildWeekSnapshot across the edges in Europe/Berlin', () => {
  it('lays out seven consecutive days through each daylight-saving change', () => {
    inZone(BERLIN, () => {
      for (const [now, weekStart, first, last] of [
        [noon(2026, 3, 29), 'monday', '2026-03-23', '2026-03-29'],
        [noon(2026, 3, 29), 'sunday', '2026-03-29', '2026-04-04'],
        [noon(2026, 10, 25), 'monday', '2026-10-19', '2026-10-25'],
        [noon(2026, 10, 25), 'sunday', '2026-10-25', '2026-10-31'],
        [noon(2027, 1, 1), 'monday', '2026-12-28', '2027-01-03'],
        [noon(2026, 9, 30), 'sunday', '2026-09-27', '2026-10-03'],
      ] as Array<[Date, WeekStart, string, string]>) {
        const keys = buildWeekSnapshot([], now, weekStart, 'en-US').days.map(d => d.dateKey);
        assert.equal(keys.length, 7);
        assert.equal(keys[0], first, `${local(now)} ${weekStart}`);
        assert.equal(keys[6], last, `${local(now)} ${weekStart}`);
        assert.equal(new Set(keys).size, 7, 'no day twice, none skipped');
      }
    });
  });

  it('counts a late Sunday workout in its own week on the night the clocks go back', () => {
    inZone(BERLIN, () => {
      // 23:30 on Sun 25 Oct is after the extra hour; it still belongs to the Monday-start week of 19 Oct.
      const late = new Date(2026, 9, 25, 23, 30);
      const snapshot = buildWeekSnapshot([summary('late', late)], late, 'monday', 'en-US');
      assert.equal(snapshot.workouts, 1);
      assert.equal(snapshot.days[6].dateKey, '2026-10-25');
      assert.equal(snapshot.days[6].trained, true);
    });
  });

  it('keeps a weekly streak unbroken across both daylight-saving changes and New Year', () => {
    inZone(BERLIN, () => {
      for (const weekStart of ['monday', 'sunday'] as WeekStart[]) {
        const spring = [noon(2026, 3, 18), noon(2026, 3, 26), noon(2026, 4, 1)];
        const now = noon(2026, 4, 2);
        assert.equal(
          buildWeekSnapshot(
            spring.map((d, i) => summary(`s${i}`, d)),
            now,
            weekStart,
            'en-US',
          ).streakWeeks,
          3,
          `spring, ${weekStart}`,
        );
        const autumn = [noon(2026, 10, 14), noon(2026, 10, 22), noon(2026, 10, 28)];
        assert.equal(
          buildWeekSnapshot(
            autumn.map((d, i) => summary(`a${i}`, d)),
            noon(2026, 10, 29),
            weekStart,
            'en-US',
          ).streakWeeks,
          3,
          `autumn, ${weekStart}`,
        );
        const newYear = [
          noon(2026, 12, 16),
          noon(2026, 12, 23),
          noon(2026, 12, 30),
          noon(2027, 1, 6),
        ];
        assert.equal(
          buildWeekSnapshot(
            newYear.map((d, i) => summary(`n${i}`, d)),
            noon(2027, 1, 7),
            weekStart,
            'en-US',
          ).streakWeeks,
          4,
          `New Year, ${weekStart}`,
        );
      }
    });
  });
});

describe('buildWeeklyVolume week keys (UTC weeks, fixed instants)', () => {
  const workout = (id: string, iso: string): Workout =>
    ({ id, name: id, startTime: iso, totalVolumeKg: 100, exercises: [] }) as unknown as Workout;

  for (const weekStart of ['monday', 'sunday'] as WeekStart[]) {
    it(`buckets month end, New Year and DST weeks the same in any zone (${weekStart})`, () => {
      const expected =
        weekStart === 'monday'
          ? {
              monthEnd: '2026-09-28',
              newYear: '2026-12-28',
              spring: '2026-03-23',
              autumn: '2026-10-19',
            }
          : {
              monthEnd: '2026-09-27',
              newYear: '2026-12-27',
              spring: '2026-03-29',
              autumn: '2026-10-25',
            };
      for (const zone of [BERLIN, 'America/Los_Angeles', 'UTC']) {
        inZone(zone, () => {
          const at = (iso: string) =>
            buildWeeklyVolume(
              [workout('w', iso)],
              new Date('2027-01-02T12:00:00.000Z'),
              60,
              weekStart,
            ).find(point => point.volumeKg > 0)?.key;
          assert.equal(at('2026-09-30T12:00:00.000Z'), expected.monthEnd, zone);
          assert.equal(at('2027-01-01T12:00:00.000Z'), expected.newYear, zone);
          assert.equal(at('2026-03-29T12:00:00.000Z'), expected.spring, zone);
          assert.equal(at('2026-10-25T12:00:00.000Z'), expected.autumn, zone);
        });
      }
    });
  }
});
