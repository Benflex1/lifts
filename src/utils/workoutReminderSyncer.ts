/**
 * The app's one reminder syncer, wired to the database, the platform scheduler and error reporting.
 * Every sync point (settings change, app start, language or program change, finished workout) goes
 * through this instance, so their syncs run one after another.
 */
import { getRoutines, getSetting, getWorkoutHistory } from '../database/db';
import { toDateKey } from '../workout/body-weight';
import { parseRoutinePrograms, ROUTINE_PROGRAMS_KEY } from '../workout/programs';
import {
  hasTrainedOn,
  parseReminderSettings,
  upNextRoutineName,
  WORKOUT_REMINDERS_KEY,
} from '../workout/reminders';
import { createReminderSyncer } from '../workout/reminderSync';
import { reportError } from './errorReporting';
import { syncWorkoutReminders, workoutRemindersSupported } from './workoutReminders';

// Whether a workout is in progress: today then counts as trained, so no reminder fires mid-workout.
let workoutRunning = false;

export function setWorkoutRunning(running: boolean): void {
  workoutRunning = running;
}

export const workoutReminderSyncer = createReminderSyncer({
  supported: workoutRemindersSupported,
  sync: syncWorkoutReminders,
  loadSettings: async () => parseReminderSettings(await getSetting(WORKOUT_REMINDERS_KEY)),
  loadContext: async (now, programs) => {
    const [history, routines, storedPrograms] = await Promise.all([
      getWorkoutHistory(),
      getRoutines(),
      programs ? Promise.resolve(null) : getSetting(ROUTINE_PROGRAMS_KEY),
    ]);
    const today = toDateKey(now);
    return {
      trainedTodayKey: workoutRunning || hasTrainedOn(history, today) ? today : null,
      nextRoutineName: upNextRoutineName(
        programs ?? parseRoutinePrograms(storedPrograms),
        routines,
        history,
      ),
    };
  },
  now: () => new Date(),
  report: (error, scope) => {
    reportError(error, { scope });
  },
});
