// Android workout reminders through the local rest-alarm module (AlarmManager + framework
// notifications), because expo-notifications is excluded from Android: it bundles Firebase.
import type { RestAlarmNativeModule } from '../../modules/rest-alarm/RestAlarm.types';
import { REMINDER_LOOKAHEAD, reminderContent, upcomingReminders } from '../workout/reminders';
import type { WorkoutReminderSyncInput, WorkoutReminderSyncResult } from './workoutReminders';

// How long the system permission dialog is awaited. If its result is lost (the activity was
// recreated while it showed) the sync gives up instead of stalling the serial syncer for good.
const PERMISSION_TIMEOUT_MS = 60_000;

export interface ReminderTimer {
  elapsed: Promise<void>;
  cancel(): void;
}

function startTimer(ms: number): ReminderTimer {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const elapsed = new Promise<void>(resolve => {
    handle = setTimeout(resolve, ms);
  });
  return { elapsed, cancel: () => clearTimeout(handle) };
}

export function createAndroidWorkoutReminders(
  native: RestAlarmNativeModule | null,
  timer: (ms: number) => ReminderTimer = startTimer,
) {
  function workoutRemindersSupported(): boolean {
    return native !== null;
  }

  async function requestPermission(module: RestAlarmNativeModule): Promise<boolean> {
    const limit = timer(PERMISSION_TIMEOUT_MS);
    try {
      return await Promise.race([
        module.requestPostNotifications(),
        limit.elapsed.then(() => false),
      ]);
    } finally {
      limit.cancel();
    }
  }

  // Never rejects: a native failure reads as "not available", like a missing module.
  async function syncWorkoutReminders(
    input: WorkoutReminderSyncInput,
  ): Promise<WorkoutReminderSyncResult> {
    if (!native) return 'unsupported';
    try {
      // Without a day to remind on there is nothing to ask permission for.
      if (!input.settings.enabled || input.settings.days.length === 0) {
        await native.cancelReminders();
        return 'cleared';
      }
      // The dialog only follows the person's own change of the settings; other syncs just check.
      const allowed =
        native.canPostNotifications() ||
        (input.mayPrompt === true && (await requestPermission(native)));
      if (!allowed) {
        // Nothing may stay armed (or be re-armed at boot) without the permission.
        await native.cancelReminders();
        return 'denied';
      }

      const times = upcomingReminders(
        input.settings,
        input.now,
        REMINDER_LOOKAHEAD,
        input.trainedTodayKey,
      ).map(date => date.getTime());
      const { title, body } = reminderContent(input.nextRoutineName, input.t);
      // False means the native side armed nothing, so the reminders are not on.
      return (await native.scheduleReminders(times, title, body)) ? 'scheduled' : 'unsupported';
    } catch (e) {
      console.warn('Failed to sync workout reminders:', e);
      return 'unsupported';
    }
  }

  return { workoutRemindersSupported, syncWorkoutReminders };
}
