// iOS workout reminders via expo-notifications: one date-triggered local notification per upcoming
// reminder. Android gets its own variant so its build carries no Firebase.
import {
  REMINDER_LOOKAHEAD,
  WORKOUT_REMINDER_ID_PREFIX,
  reminderContent,
  reminderIdentifier,
  upcomingReminders,
} from '../workout/reminders';
import type { WorkoutReminderSyncInput, WorkoutReminderSyncResult } from './workoutReminders';

type NotificationsModule = typeof import('expo-notifications');

let notificationsModule: NotificationsModule | null = null;
let notificationsModuleLoaded = false;

function getNotificationsModule(): NotificationsModule | null {
  if (notificationsModuleLoaded) return notificationsModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazily loaded so Node tests can stub expo-notifications
    notificationsModule = require('expo-notifications');
  } catch (error) {
    if ((globalThis as { __DEV__?: boolean }).__DEV__) {
      console.warn('[workoutReminders] Failed to load expo-notifications module:', error);
    }
    notificationsModule = null;
  }
  notificationsModuleLoaded = true;
  return notificationsModule;
}

export function workoutRemindersSupported(): boolean {
  return true;
}

/** Removes only reminder notifications; the rest timer's notification is never touched. */
async function cancelReminders(Notifications: NotificationsModule): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(request => request.identifier.startsWith(WORKOUT_REMINDER_ID_PREFIX))
      .map(request => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );
}

async function ensurePermission(
  Notifications: NotificationsModule,
  mayPrompt: boolean,
): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  // The dialog is only for the person's own change of the settings; other syncs just check.
  if (!mayPrompt) return false;
  const requested = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  return requested.status === 'granted';
}

/**
 * Replaces the pending reminders with the upcoming ones. Callers run syncs one after another (see
 * `createReminderSyncer`), so a cancel and a schedule never interleave. Throws on a native failure.
 */
export async function syncWorkoutReminders(
  input: WorkoutReminderSyncInput,
): Promise<WorkoutReminderSyncResult> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return 'unsupported';

  await cancelReminders(Notifications);

  const dates = upcomingReminders(
    input.settings,
    input.now,
    REMINDER_LOOKAHEAD,
    input.trainedTodayKey,
  );
  // Without a day to remind on there is nothing to ask permission for.
  if (!input.settings.enabled || input.settings.days.length === 0) return 'cleared';
  if (!(await ensurePermission(Notifications, input.mayPrompt === true))) return 'denied';

  const { title, body } = reminderContent(input.nextRoutineName, input.t);
  for (const date of dates) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminderIdentifier(date),
      content: { title, body, sound: 'default' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
    });
  }
  return 'scheduled';
}
