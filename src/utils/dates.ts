/**
 * Locale-aware date and number formatting. This is the only module under `src/` that calls the
 * `Intl` / `toLocale*` formatting APIs (a scan test enforces it), so every date follows the app
 * language through one module-level tag that `I18nProvider` keeps current.
 *
 * Each `DateStyle` maps to the `Intl.DateTimeFormat` options below. In `en-US` they reproduce the
 * strings the app showed before dates became locale-aware.
 *
 * | style               | options                                                  | en-US example           |
 * | ------------------- | -------------------------------------------------------- | ----------------------- |
 * | `weekdayShortDate`  | weekday short, month short, day numeric                  | Sat, Dec 12             |
 * | `weekdayLongDate`   | weekday long, month short, day numeric                   | Saturday, Dec 12        |
 * | `shortDate`         | month short, day numeric                                 | Dec 12                  |
 * | `shortDateYear`     | month short, day numeric, year numeric                   | Dec 12, 2026            |
 * | `monthShort`        | month short                                              | Dec                     |
 * | `weekdayShort`      | weekday short                                            | Sat                     |
 * | `weekdayNarrow`     | weekday narrow (one letter)                              | S                       |
 * | `weekdayLong`       | weekday long                                             | Saturday                |
 * | `time`              | hour numeric, minute 2-digit (12 or 24 hour by locale)    | 10:00 AM                |
 * | `dateTime`          | month short, day numeric, hour 2-digit, minute 2-digit   | Dec 12, 10:00 AM        |
 * | `dateTimeNumeric`   | the platform default of `toLocaleString()`: numeric      | 12/12/2026, 10:00:00 AM |
 * |                     | year, month, day, hour, minute and second               |                         |
 * | `weekdayDayMonth`   | weekday short, day numeric, month short (day first)      | Sat 12 Dec              |
 * | `weekdayDayMonthYear` | as above with year numeric                             | Sat 12 Dec 2026         |
 * | `dayMonth`          | day numeric, month short (day first)                     | 12 Dec                  |
 *
 * The three day-first styles are the locale's own pattern in every language but English, where
 * they keep the app's established form "Sat 12 Dec 2026" on every region: English regions disagree
 * on order, commas and month names ("Sat, Dec 12" in en-US, "Sat, 12 Dec 2026" in en-GB, "June" in
 * en-AU), so English takes the names from one fixed en-US Gregorian Latin-digit formatter and puts
 * them in that order. Other languages use their pattern with Gregorian years and Latin digits
 * whatever the tag's extensions: German reads "Sa., 12. Dez.".
 */

export type DateStyle =
  | 'weekdayShortDate'
  | 'weekdayLongDate'
  | 'shortDate'
  | 'shortDateYear'
  | 'monthShort'
  | 'weekdayShort'
  | 'weekdayNarrow'
  | 'weekdayLong'
  | 'time'
  | 'dateTime'
  | 'dateTimeNumeric'
  | 'weekdayDayMonth'
  | 'weekdayDayMonthYear'
  | 'dayMonth';

const FALLBACK_LOCALE = 'en-US';

const STYLE_OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  weekdayShortDate: { weekday: 'short', month: 'short', day: 'numeric' },
  weekdayLongDate: { weekday: 'long', month: 'short', day: 'numeric' },
  shortDate: { month: 'short', day: 'numeric' },
  shortDateYear: { month: 'short', day: 'numeric', year: 'numeric' },
  monthShort: { month: 'short' },
  weekdayShort: { weekday: 'short' },
  weekdayNarrow: { weekday: 'narrow' },
  weekdayLong: { weekday: 'long' },
  time: { hour: 'numeric', minute: '2-digit' },
  dateTime: { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' },
  dateTimeNumeric: {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  },
  weekdayDayMonth: { weekday: 'short', day: 'numeric', month: 'short' },
  weekdayDayMonthYear: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
  dayMonth: { day: 'numeric', month: 'short' },
};

const DAY_FIRST_STYLES: ReadonlySet<DateStyle> = new Set([
  'weekdayDayMonth',
  'weekdayDayMonthYear',
  'dayMonth',
]);

/** The English names and numbers behind the fixed day-first form, whatever the regional tag. */
const ENGLISH_DAY_FIRST_TAG = 'en-US-u-ca-gregory-nu-latn';

/** English day-first dates in the app's fixed order: "Sat 12 Dec", "Sat 12 Dec 2026", "12 Dec". */
function englishDayFirst(formatter: Intl.DateTimeFormat, date: Date): string {
  const parts = new Map(formatter.formatToParts(date).map(part => [part.type, part.value]));
  return [parts.get('weekday'), parts.get('day'), parts.get('month'), parts.get('year')]
    .filter(Boolean)
    .join(' ');
}

/**
 * The tag with its Unicode extensions replaced by Gregorian calendar and Latin digits, so a day-first
 * date reads "6. Juni 2025" even on a device set to Arabic digits or the Japanese calendar.
 */
function latinGregorian(tag: string): string {
  return `${tag.split(/-u-/i)[0]}-u-ca-gregory-nu-latn`;
}

let currentLocale = FALLBACK_LOCALE;

/** Sets the tag `formatDate` and `formatNumber` use when a call passes none. */
export function setDateLocale(tag: string): void {
  currentLocale = tag;
}

export function dateLocale(): string {
  return currentLocale;
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const numberFormatters = new Map<string, Intl.NumberFormat>();

function cached<T>(cache: Map<string, T>, key: string, build: (tag: string) => T, tag: string): T {
  let value = cache.get(key);
  if (!value) {
    value = build(tag);
    cache.set(key, value);
  }
  return value;
}

function dateFormatter(tag: string, style: DateStyle, timeZone?: string): Intl.DateTimeFormat {
  const key = `${tag}|${style}|${timeZone ?? ''}`;
  const build = (t: string) =>
    new Intl.DateTimeFormat(t, { ...STYLE_OPTIONS[style], ...(timeZone ? { timeZone } : {}) });
  try {
    return cached(dateFormatters, key, build, tag);
  } catch {
    // Intentional: a malformed tag falls back to English instead of breaking the screen.
    return cached(
      dateFormatters,
      `${FALLBACK_LOCALE}|${style}|${timeZone ?? ''}`,
      build,
      FALLBACK_LOCALE,
    );
  }
}

/**
 * Formats a date in the given style and locale (default: the app locale). Never throws: an invalid
 * date returns the input as a string. Pass `timeZone: 'UTC'` for dates built at UTC midnight.
 */
export function formatDate(
  value: Date | string,
  style: DateStyle,
  localeTag: string = currentLocale,
  timeZone?: 'UTC',
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  const formatter = dateFormatter(localeTag, style, timeZone);
  if (DAY_FIRST_STYLES.has(style)) {
    if (formatter.resolvedOptions().locale.startsWith('en')) {
      return englishDayFirst(dateFormatter(ENGLISH_DAY_FIRST_TAG, style, timeZone), date);
    }
    return dateFormatter(latinGregorian(localeTag), style, timeZone).format(date);
  }
  return formatter.format(date);
}

/**
 * Formats a number with the locale's digit grouping. Never throws. `fractionDigits` fixes the
 * number of decimals (`1.0`, `1,5`); omit it for the locale default.
 */
export function formatNumber(
  value: number,
  localeTag: string = currentLocale,
  fractionDigits?: number,
): string {
  const suffix = fractionDigits === undefined ? '' : `|${fractionDigits}`;
  const build = (t: string) =>
    new Intl.NumberFormat(
      t,
      fractionDigits === undefined
        ? undefined
        : { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits },
    );
  try {
    return cached(numberFormatters, `${localeTag}${suffix}`, build, localeTag).format(value);
  } catch {
    return cached(numberFormatters, `${FALLBACK_LOCALE}${suffix}`, build, FALLBACK_LOCALE).format(
      value,
    );
  }
}
