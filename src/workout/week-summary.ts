import { WorkoutHistorySummary } from '../types';
import type { WeekStart } from './preferences';
import { formatDate } from '../utils/dates';

export interface WeekDay {
  /** One-letter weekday label in the app language, in the week-start order. */
  label: string;
  /** Local calendar date, YYYY-MM-DD. */
  dateKey: string;
  trained: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface WeekSnapshot {
  days: WeekDay[];
  workouts: number;
  volumeKg: number;
  durationSeconds: number;
  /** Consecutive weeks with at least one workout, counting back from this week (or last week if
   *  nothing is logged yet this week). */
  streakWeeks: number;
}

function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 00:00 local time of the first day (Monday or Sunday) of the week containing `date`. */
export function startOfLocalWeek(date: Date, weekStart: WeekStart = 'monday'): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = weekStart === 'monday' ? 6 : 0;
  result.setDate(result.getDate() - ((result.getDay() + offset) % 7));
  return result;
}

/**
 * Summarizes the current week (local time, starting on `weekStartDay`) for the home screen.
 * Day letters follow `localeTag` (default: the app locale).
 */
export function buildWeekSnapshot(
  history: WorkoutHistorySummary[],
  now: Date = new Date(),
  weekStartDay: WeekStart = 'monday',
  localeTag?: string,
): WeekSnapshot {
  const weekStart = startOfLocalWeek(now, weekStartDay);
  const todayKey = localDateKey(now);
  const trainedDays = new Set<string>();
  const trainedWeeks = new Set<number>();
  let workouts = 0;
  let volumeKg = 0;
  let durationSeconds = 0;

  for (const item of history) {
    const start = new Date(item.startTime);
    if (Number.isNaN(start.getTime())) continue;
    trainedWeeks.add(startOfLocalWeek(start, weekStartDay).getTime());
    if (start >= weekStart && start <= now) {
      trainedDays.add(localDateKey(start));
      workouts += 1;
      volumeKg += item.totalVolumeKg || 0;
      durationSeconds += item.durationSeconds || 0;
    }
  }

  const days: WeekDay[] = Array.from({ length: 7 }, (_, idx) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + idx);
    const key = localDateKey(day);
    return {
      label: formatDate(day, 'weekdayNarrow', localeTag),
      dateKey: key,
      trained: trainedDays.has(key),
      isToday: key === todayKey,
      isFuture: key > todayKey,
    };
  });

  let streakWeeks = 0;
  const cursor = new Date(weekStart);
  if (!trainedWeeks.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);
  while (trainedWeeks.has(cursor.getTime())) {
    streakWeeks += 1;
    cursor.setDate(cursor.getDate() - 7);
  }

  return { days, workouts, volumeKg, durationSeconds, streakWeeks };
}
