import type { WorkoutReminderSyncInput, WorkoutReminderSyncResult } from './workoutReminders';

// Browsers cannot schedule a notification for a later time while the tab is closed.
export function workoutRemindersSupported(): boolean {
  return false;
}

export async function syncWorkoutReminders(
  _input: WorkoutReminderSyncInput,
): Promise<WorkoutReminderSyncResult> {
  return 'unsupported';
}
