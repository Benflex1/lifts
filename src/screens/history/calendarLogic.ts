import { WorkoutHistorySummary } from '../../types';
import type { MessageKey } from '../../i18n/catalog';
import { toDateKey } from '../../workout/body-weight';
import type { WeekStart } from '../../workout/preferences';

export interface CalendarDay {
  dateKey: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  workoutIds: string[];
}

/** `getDay()` values (0 = Sunday), first column first. */
export function weekdayOrder(weekStart: WeekStart): number[] {
  return weekStart === 'monday' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  delta: number,
): { year: number; monthIndex: number } {
  const shifted = new Date(year, monthIndex + delta, 1);
  return { year: shifted.getFullYear(), monthIndex: shifted.getMonth() };
}

/**
 * Whole weeks covering the month, grouped by the device's local day of `startTime`.
 * Days outside the month pad the first and last week.
 */
export function buildMonthGrid(
  year: number,
  monthIndex: number,
  history: WorkoutHistorySummary[],
  weekStart: WeekStart,
  now: Date,
): CalendarDay[][] {
  const idsByDay = new Map<string, string[]>();
  for (const workout of history) {
    const start = new Date(workout.startTime);
    if (Number.isNaN(start.getTime())) continue;
    const key = toDateKey(start);
    const ids = idsByDay.get(key);
    if (ids) ids.push(workout.id);
    else idsByDay.set(key, [workout.id]);
  }

  const firstColumnDay = weekdayOrder(weekStart)[0];
  const leading = (new Date(year, monthIndex, 1).getDay() - firstColumnDay + 7) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const rowCount = Math.ceil((leading + daysInMonth) / 7);
  const todayKey = toDateKey(now);

  const rows: CalendarDay[][] = [];
  for (let row = 0; row < rowCount; row++) {
    const week: CalendarDay[] = [];
    for (let col = 0; col < 7; col++) {
      const date = new Date(year, monthIndex, 1 - leading + row * 7 + col);
      const dateKey = toDateKey(date);
      week.push({
        dateKey,
        day: date.getDate(),
        inMonth: date.getMonth() === monthIndex && date.getFullYear() === year,
        isToday: dateKey === todayKey,
        workoutIds: idsByDay.get(dateKey) ?? [],
      });
    }
    rows.push(week);
  }
  return rows;
}

export const MONTH_KEYS: MessageKey[] = [
  'calendar.month.0',
  'calendar.month.1',
  'calendar.month.2',
  'calendar.month.3',
  'calendar.month.4',
  'calendar.month.5',
  'calendar.month.6',
  'calendar.month.7',
  'calendar.month.8',
  'calendar.month.9',
  'calendar.month.10',
  'calendar.month.11',
];

/** Indexed by `getDay()`. */
export const WEEKDAY_SHORT_KEYS: MessageKey[] = [
  'calendar.weekdayShort.0',
  'calendar.weekdayShort.1',
  'calendar.weekdayShort.2',
  'calendar.weekdayShort.3',
  'calendar.weekdayShort.4',
  'calendar.weekdayShort.5',
  'calendar.weekdayShort.6',
];

/** Indexed by `getDay()`. */
export const WEEKDAY_LONG_KEYS: MessageKey[] = [
  'calendar.weekdayLong.0',
  'calendar.weekdayLong.1',
  'calendar.weekdayLong.2',
  'calendar.weekdayLong.3',
  'calendar.weekdayLong.4',
  'calendar.weekdayLong.5',
  'calendar.weekdayLong.6',
];

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export function formatMonthTitle(year: number, monthIndex: number, t: Translate): string {
  return `${t(MONTH_KEYS[monthIndex])} ${year}`;
}

/** Full date for screen readers, for example "Saturday, 12 December 2026". */
export function formatDayLabel(dateKey: string, t: Translate): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const weekday = t(WEEKDAY_LONG_KEYS[new Date(year, month - 1, day).getDay()]);
  return `${weekday}, ${day} ${t(MONTH_KEYS[month - 1])} ${year}`;
}
