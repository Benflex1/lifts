// Android workout reminders through the local rest-alarm module (AlarmManager + framework
// notifications), because expo-notifications is excluded from Android: it bundles Firebase.
import type { RestAlarmNativeModule } from '../../modules/rest-alarm/RestAlarm.types';
import { REMINDER_LOOKAHEAD, reminderContent, upcomingReminders } from '../workout/reminders';
import type { WorkoutReminderSyncInput, WorkoutReminderSyncResult } from './workoutReminders';

export function createAndroidWorkoutReminders(native: RestAlarmNativeModule | null) {
  function workoutRemindersSupported(): boolean {
    return native !== null;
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
      const allowed = native.canPostNotifications() || (await native.requestPostNotifications());
      if (!allowed) return 'denied';

      const times = upcomingReminders(
        input.settings,
        input.now,
        REMINDER_LOOKAHEAD,
        input.trainedTodayKey,
      ).map(date => date.getTime());
      const { title, body } = reminderContent(input.nextRoutineName, input.t);
      await native.scheduleReminders(times, title, body);
      return 'scheduled';
    } catch (e) {
      console.warn('Failed to sync workout reminders:', e);
      return 'unsupported';
    }
  }

  return { workoutRemindersSupported, syncWorkoutReminders };
}
