import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dateLocale, formatDate, formatNumber, setDateLocale } from '../../src/utils/dates';

// Local-time constructors keep these tests independent of the host time zone.
const SAT = new Date(2026, 11, 12, 10, 0, 0);

describe('formatDate', () => {
  afterEach(() => setDateLocale('en-US'));

  it('formats every style in en-US', () => {
    assert.equal(formatDate('2026-12-12T10:00:00', 'weekdayShortDate', 'en-US'), 'Sat, Dec 12');
    assert.equal(formatDate(SAT, 'weekdayLongDate', 'en-US'), 'Saturday, Dec 12');
    assert.equal(formatDate(SAT, 'shortDate', 'en-US'), 'Dec 12');
    assert.equal(formatDate(SAT, 'shortDateYear', 'en-US'), 'Dec 12, 2026');
    assert.equal(formatDate(SAT, 'monthShort', 'en-US'), 'Dec');
    assert.equal(formatDate(SAT, 'weekdayShort', 'en-US'), 'Sat');
    assert.equal(formatDate(SAT, 'dateTime', 'en-US'), 'Dec 12, 10:00 AM');
    assert.equal(formatDate(SAT, 'dateTimeNumeric', 'en-US'), '12/12/2026, 10:00:00 AM');
  });

  it('formats the weekday name and the time of day by locale', () => {
    assert.equal(formatDate(SAT, 'weekdayLong', 'en-US'), 'Saturday');
    assert.equal(formatDate(SAT, 'weekdayLong', 'de-DE'), 'Samstag');
    assert.equal(formatDate(SAT, 'time', 'en-US'), '10:00 AM');
    assert.equal(formatDate(new Date(2026, 11, 12, 18, 5), 'time', 'en-US'), '6:05 PM');
    assert.equal(formatDate(new Date(2026, 11, 12, 18, 5), 'time', 'de-DE'), '18:05');
  });

  it('follows a German tag', () => {
    assert.match(
      formatDate('2026-12-12T10:00:00', 'weekdayShortDate', 'de-DE'),
      /^Sa\.?,? 12\. Dez\.?$/,
    );
    assert.match(formatDate(SAT, 'shortDate', 'de-DE'), /^12\. Dez\.?$/);
  });

  it('uses the module locale by default and resets', () => {
    assert.equal(dateLocale(), 'en-US');
    setDateLocale('de-DE');
    assert.equal(dateLocale(), 'de-DE');
    assert.match(formatDate(SAT, 'shortDate'), /^12\. Dez/);
    assert.equal(formatDate(SAT, 'shortDate', 'en-US'), 'Dec 12');
  });

  it('returns the input for an invalid date', () => {
    assert.equal(formatDate('nonsense', 'shortDate'), 'nonsense');
    assert.equal(formatDate(new Date(NaN), 'shortDate'), 'Invalid Date');
  });

  it('falls back to en-US for an invalid locale tag', () => {
    assert.equal(formatDate(SAT, 'shortDate', 'not a tag!!'), 'Dec 12');
    setDateLocale('???');
    assert.equal(formatDate(SAT, 'monthShort'), 'Dec');
  });

  it('writes a day-first date as one locale pattern in German and in the established English form', () => {
    const mon = new Date(2026, 11, 7, 12);
    const lastYear = new Date(2025, 9, 6, 12);
    assert.equal(formatDate(mon, 'weekdayDayMonth', 'en-US'), 'Mon 7 Dec');
    assert.equal(formatDate(mon, 'weekdayDayMonth', 'en-GB'), 'Mon 7 Dec');
    assert.equal(formatDate(lastYear, 'weekdayDayMonthYear', 'en-US'), 'Mon 6 Oct 2025');
    assert.equal(formatDate(mon, 'dayMonth', 'en-US'), '7 Dec');
    assert.equal(formatDate(mon, 'weekdayDayMonth', 'de-DE'), 'Mo., 7. Dez.');
    assert.equal(formatDate(lastYear, 'weekdayDayMonthYear', 'de-DE'), 'Mo., 6. Okt. 2025');
    assert.equal(formatDate(mon, 'dayMonth', 'de-DE'), '7. Dez.');
    assert.equal(formatDate(mon, 'dayMonth', 'not a tag!!'), '7 Dec');
  });

  it('keeps English day-first dates fixed whatever the regional tag, numbering or calendar', () => {
    const june = new Date(Date.UTC(2025, 5, 6, 12));
    const july = new Date(Date.UTC(2025, 6, 4, 12));
    assert.equal(formatDate(june, 'weekdayDayMonth', 'en-AU', 'UTC'), 'Fri 6 Jun');
    assert.equal(formatDate(july, 'weekdayDayMonthYear', 'en-AU', 'UTC'), 'Fri 4 Jul 2025');
    assert.equal(formatDate(july, 'dayMonth', 'en-AU', 'UTC'), '4 Jul');
    assert.equal(
      formatDate(june, 'weekdayDayMonthYear', 'en-US-u-nu-arab', 'UTC'),
      'Fri 6 Jun 2025',
    );
    assert.equal(formatDate(june, 'dayMonth', 'en-US-u-nu-arab', 'UTC'), '6 Jun');
    assert.equal(
      formatDate(june, 'weekdayDayMonthYear', 'en-US-u-ca-japanese', 'UTC'),
      'Fri 6 Jun 2025',
    );
  });

  it('writes German day-first dates with Latin digits and the Gregorian year', () => {
    const june = new Date(Date.UTC(2025, 5, 6, 12));
    assert.equal(
      formatDate(june, 'weekdayDayMonthYear', 'de-DE-u-nu-arab', 'UTC'),
      'Fr., 6. Juni 2025',
    );
    assert.equal(formatDate(june, 'dayMonth', 'de-DE-u-nu-arab', 'UTC'), '6. Juni');
    assert.equal(
      formatDate(june, 'weekdayDayMonthYear', 'de-DE-u-ca-japanese', 'UTC'),
      'Fr., 6. Juni 2025',
    );
  });

  it('formats UTC midnight dates in UTC when asked', () => {
    assert.equal(formatDate(new Date(Date.UTC(2026, 11, 7)), 'shortDate', 'en-US', 'UTC'), 'Dec 7');
  });
});

describe('formatNumber', () => {
  it('groups digits per locale and survives a bad tag', () => {
    assert.equal(formatNumber(12345, 'en-US'), '12,345');
    assert.match(formatNumber(12345, 'de-DE'), /^12[.\u202f\u00a0]?345$/);
    assert.equal(formatNumber(12345, 'bad tag!!'), '12,345');
  });
});
