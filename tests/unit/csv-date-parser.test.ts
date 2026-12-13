import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { parseDurationSeconds, parseWorkoutDate } from '../../src/utils/importer/date-parser';

/**
 * Runs `fn` with the process in `timeZone`, so the assertions do not depend on the host zone.
 * Node re-reads `TZ` when it changes.
 */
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

/** The calendar day and wall time the person sees for a stored ISO instant, in the current zone. */
function localWallTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ZONES = ['America/Los_Angeles', 'Europe/Berlin', 'Pacific/Auckland', 'UTC'];

describe('CSV Date & Duration Parser', () => {
  it('parses standard ISO strings', () => {
    const iso = '2024-05-15T10:30:00.000Z';
    assert.equal(parseWorkoutDate(iso), iso);
  });

  it('parses Hevy textual date format ("15 Jul 2024, 09:30") as the local wall time', () => {
    for (const zone of [...ZONES, 'Australia/Sydney', 'Pacific/Chatham', 'Australia/Lord_Howe']) {
      inZone(zone, () => {
        assert.equal(
          localWallTime(parseWorkoutDate('15 Jul 2024, 09:30')),
          '2024-07-15 09:30',
          zone,
        );
      });
    }
  });

  it('parses Hevy textual date with AM/PM ("Jul 15, 2024, 5:30 PM") as the local wall time', () => {
    for (const zone of ZONES) {
      inZone(zone, () => {
        const res = parseWorkoutDate('Jul 15, 2024, 5:30 PM');
        assert.equal(localWallTime(res), '2024-07-15 17:30', zone);
      });
    }
  });

  it('parses Strong date with space ("2024-05-20 18:00:00") as the local wall time', () => {
    for (const zone of ZONES) {
      inZone(zone, () => {
        assert.equal(
          localWallTime(parseWorkoutDate('2024-05-20 18:00:00')),
          '2024-05-20 18:00',
          zone,
        );
      });
    }
  });

  it('parses European dot date ("15.03.2024 10:30") as the local wall time', () => {
    for (const zone of ZONES) {
      inZone(zone, () => {
        assert.equal(localWallTime(parseWorkoutDate('15.03.2024 10:30')), '2024-03-15 10:30', zone);
      });
    }
  });

  it('keeps a late-evening workout on its own day in every format', () => {
    for (const zone of ZONES) {
      inZone(zone, () => {
        for (const [input, expected] of [
          ['15.03.2024 23:30', '2024-03-15 23:30'],
          ['15/03/2024 23:30', '2024-03-15 23:30'],
          ['15 Mar 2024 23:30', '2024-03-15 23:30'],
          ['2024-03-15 23:30:00', '2024-03-15 23:30'],
          ['15.03.2024 00:15', '2024-03-15 00:15'],
        ]) {
          assert.equal(localWallTime(parseWorkoutDate(input)), expected, `${input} in ${zone}`);
        }
      });
    }
  });

  it('parses FitNotes date only ("2024-07-01") onto that day in every zone', () => {
    for (const zone of ZONES) {
      inZone(zone, () => {
        assert.equal(
          localWallTime(parseWorkoutDate('2024-07-01')).slice(0, 10),
          '2024-07-01',
          zone,
        );
        assert.equal(
          localWallTime(parseWorkoutDate('15.03.2024')).slice(0, 10),
          '2024-03-15',
          zone,
        );
      });
    }
  });

  it('keeps an instant with an explicit offset as that instant', () => {
    inZone('America/Los_Angeles', () => {
      assert.equal(parseWorkoutDate('2024-05-15T10:30:00+02:00'), '2024-05-15T08:30:00.000Z');
    });
  });

  it('parses duration strings accurately', () => {
    assert.equal(parseDurationSeconds('1h 10m'), 4200);
    assert.equal(parseDurationSeconds('45m'), 2700);
    assert.equal(parseDurationSeconds('1h'), 3600);
    assert.equal(parseDurationSeconds('2h 5m 30s'), 7530);
    assert.equal(parseDurationSeconds('01:15:30'), 4530);
    assert.equal(parseDurationSeconds('45:00'), 2700);
    assert.equal(parseDurationSeconds('4200'), 4200);
    assert.equal(parseDurationSeconds('45'), 2700); // 45 minutes
    assert.equal(parseDurationSeconds('240', 'seconds'), 240); // Respects seconds hint
    assert.equal(parseDurationSeconds('45', 'minutes'), 2700);
  });
});
