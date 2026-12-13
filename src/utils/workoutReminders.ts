// Node/fallback entry point. Metro resolves workoutReminders.ios.ts on iOS and
// workoutReminders.web.ts on web (Android resolves here until its own variant exists, so it reports
// `unsupported` and the settings row hides itself). The base file never touches a native module.
// See docs/platform-dispatch.md.

import type { Translate } from '../i18n';
import type { ReminderSettings } from '../workout/reminders';

export interface WorkoutReminderSyncInput {
  settings: ReminderSettings;
  now: Date;
  /** Local date key of today when a workout already finished today, else null. */
  trainedTodayKey: string | null;
  /** Name of the routine the Workout tab suggests next, if any. */
  nextRoutineName?: string;
  /** Translator for the notification text, which is fixed when it is scheduled. */
  t?: Translate;
}

export type WorkoutReminderSyncResult = 'scheduled' | 'cleared' | 'denied' | 'unsupported';

/** Cheap capability check (schedules nothing): whether this platform can deliver reminders. */
export function workoutRemindersSupported(): boolean {
  return false;
}

export async function syncWorkoutReminders(
  _input: WorkoutReminderSyncInput,
): Promise<WorkoutReminderSyncResult> {
  return 'unsupported';
}
