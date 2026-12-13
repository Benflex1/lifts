/**
 * Workout reminders: the stored choice (days, time), the dates a notification is due on and the
 * text it carries. Everything here is pure; scheduling lives in `utils/workoutReminders*.ts`.
 * Times are local wall-clock times, and `days` holds `Date#getDay()` values (0 = Sunday).
 */
import { englishTranslate, type Translate } from '../i18n';
import type { Routine, WorkoutHistorySummary } from '../types';
import { toDateKey } from './body-weight';
import { WORKOUT_REMINDER_ID_PREFIX } from './reminderConstants';
import { resolveProgramStates, type RoutinePrograms } from './programs';
import type { WeekStart } from './preferences';

/** Device-local setting (see `DEVICE_LOCAL_SETTING_KEYS`): reminders are never backed up. */
export const WORKOUT_REMINDERS_KEY = 'workout_reminders';

export { WORKOUT_REMINDER_ID_PREFIX };

/** Default count for `upcomingReminders`. */
export const REMINDER_LOOKAHEAD = 7;

/**
 * The platforms schedule every reminder in the next four weeks, so someone who stops opening the
 * app (the person a reminder is for) keeps getting them for a while; capped at 28, well below the
 * 64 pending notifications iOS keeps per app (the rest timer's included).
 */
export const REMINDER_LOOKAHEAD_DAYS = 28;
export const MAX_SCHEDULED_REMINDERS = 28;

export interface ReminderSettings {
  enabled: boolean;
  /** `Date#getDay()` values, sorted and unique. */
  days: number[];
  hour: number;
  minute: number;
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  days: [],
  hour: 18,
  minute: 0,
};

const MINUTE_STEP = 5;

function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function normalizeDays(days: readonly unknown[]): number[] {
  return Array.from(new Set(days.filter((day): day is number => isIntegerIn(day, 0, 6)))).sort(
    (a, b) => a - b,
  );
}

/** Reads the stored setting. Never throws: anything unusable falls back field by field. */
export function parseReminderSettings(raw: string | null): ReminderSettings {
  if (!raw) return { ...DEFAULT_REMINDER_SETTINGS };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_REMINDER_SETTINGS };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { ...DEFAULT_REMINDER_SETTINGS };
  }
  const stored = value as Record<string, unknown>;
  return {
    enabled: stored.enabled === true,
    days: Array.isArray(stored.days) ? normalizeDays(stored.days) : [],
    hour: isIntegerIn(stored.hour, 0, 23) ? stored.hour : DEFAULT_REMINDER_SETTINGS.hour,
    minute: isIntegerIn(stored.minute, 0, 59) ? stored.minute : DEFAULT_REMINDER_SETTINGS.minute,
  };
}

export function serializeReminderSettings(settings: ReminderSettings): string {
  return JSON.stringify({
    enabled: settings.enabled,
    days: normalizeDays(settings.days),
    hour: settings.hour,
    minute: settings.minute,
  });
}

/** The local wall-clock moment of a reminder on the day `offset` days after `now`'s date. */
function reminderOnDay(settings: ReminderSettings, now: Date, offset: number): Date {
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + offset,
    settings.hour,
    settings.minute,
  );
}

/**
 * The next `count` reminders, in time order. Today counts only while its time is still ahead of
 * `now`. `skipDateKey` (a local `YYYY-MM-DD`) leaves that day out and the list continues further
 * out, so `count` dates come back whenever reminders are on and days are chosen. A time inside a
 * daylight-saving gap lands on the clock's next valid time that same day.
 */
export function upcomingReminders(
  settings: ReminderSettings,
  now: Date,
  count: number = REMINDER_LOOKAHEAD,
  skipDateKey: string | null = null,
): Date[] {
  const days = normalizeDays(settings.days);
  if (!settings.enabled || days.length === 0 || count <= 0) return [];
  const dates: Date[] = [];
  // Every chosen weekday recurs weekly, so this many days always reach `count` reminders.
  const horizon = 7 * (count + 1);
  for (let offset = 0; offset <= horizon && dates.length < count; offset++) {
    const date = reminderOnDay(settings, now, offset);
    if (!days.includes(date.getDay())) continue;
    if (date.getTime() <= now.getTime()) continue;
    if (skipDateKey !== null && toDateKey(date) === skipDateKey) continue;
    dates.push(date);
  }
  return dates;
}

/**
 * What the platforms schedule: the reminders due within `REMINDER_LOOKAHEAD_DAYS` calendar days of
 * `now` (same wall-clock time), at most `MAX_SCHEDULED_REMINDERS`, leaving out `skipDateKey`.
 */
export function remindersToSchedule(
  settings: ReminderSettings,
  now: Date,
  skipDateKey: string | null = null,
): Date[] {
  const end = new Date(now);
  end.setDate(end.getDate() + REMINDER_LOOKAHEAD_DAYS);
  return upcomingReminders(settings, now, MAX_SCHEDULED_REMINDERS, skipDateKey).filter(
    date => date.getTime() <= end.getTime(),
  );
}

export function reminderIdentifier(date: Date): string {
  return `${WORKOUT_REMINDER_ID_PREFIX}${toDateKey(date)}`;
}

export function reminderContent(
  nextRoutineName: string | undefined,
  t: Translate = englishTranslate,
): { title: string; body: string } {
  return {
    title: t('reminders.title'),
    body: nextRoutineName
      ? t('reminders.bodyNext', { name: nextRoutineName })
      : t('reminders.body'),
  };
}

/** Adds the weekday when it is not chosen, removes it when it is. */
export function toggleReminderDay(settings: ReminderSettings, day: number): ReminderSettings {
  const days = settings.days.includes(day)
    ? settings.days.filter(chosen => chosen !== day)
    : [...settings.days, day];
  return { ...settings, days: normalizeDays(days) };
}

/** One hour forward or back, wrapping 23 to 0; the minute is untouched. */
export function stepHour(settings: ReminderSettings, direction: 1 | -1): ReminderSettings {
  return { ...settings, hour: (settings.hour + direction + 24) % 24 };
}

/** Five minutes forward or back, wrapping 55 to 0; the hour is untouched. */
export function stepMinute(settings: ReminderSettings, direction: 1 | -1): ReminderSettings {
  return { ...settings, minute: (settings.minute + direction * MINUTE_STEP + 60) % 60 };
}

/** Weekdays (`getDay()` values) in display order for the week start. */
export function orderedWeekdays(weekStart: WeekStart): number[] {
  return weekStart === 'sunday' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
}

/** A date carrying the chosen time of day, for formatting it in the app's locale. */
export function reminderTime(settings: ReminderSettings): Date {
  return new Date(2000, 0, 3, settings.hour, settings.minute);
}

/** Whether a workout finished (else started) on that local day. */
export function hasTrainedOn(history: readonly WorkoutHistorySummary[], dateKey: string): boolean {
  return history.some(
    workout => toDateKey(new Date(workout.endTime ?? workout.startTime)) === dateKey,
  );
}

/** The routine the Workout tab suggests next: the first program (by folder name) that has one. */
export function upNextRoutineName(
  programs: RoutinePrograms,
  routines: readonly Routine[],
  history: readonly WorkoutHistorySummary[],
): string | undefined {
  return resolveProgramStates(programs, routines, history)[0]?.next.name;
}
