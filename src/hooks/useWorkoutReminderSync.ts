import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useSettings } from '../context/SettingsContext';
import { useIsWorkingOut } from '../context/WorkoutContext';
import { useI18n } from '../i18n';
import { setWorkoutRunning, workoutReminderSyncer } from '../utils/workoutReminderSyncer';
import { toDateKey } from '../workout/body-weight';

/**
 * Re-schedules the workout reminders when settings have loaded (app start), whenever the app
 * returns to the foreground (reminders are only scheduled a few ahead, so opening the app renews
 * them), when the language changes (the notification text is fixed when it is scheduled), when the
 * rotation that decides the up-next routine changes, and when a workout starts or is discarded
 * (today's reminder is dropped while one runs). The sync itself never throws.
 */
export function useWorkoutReminderSync(): void {
  const { loading, routinePrograms } = useSettings();
  const { t } = useI18n();
  const workingOut = useIsWorkingOut();
  // Sync with what is on screen without making a settings change a trigger: that one syncs itself.
  const latest = useRef({ routinePrograms, t, workingOut, loading });
  latest.current = { routinePrograms, t, workingOut, loading };

  const sync = useRef(() => {
    const current = latest.current;
    void workoutReminderSyncer.run({
      // No settings snapshot: the sync reads the stored ones when it runs, so a switch-off that
      // happens meanwhile (after a refused permission) is honoured.
      programs: current.routinePrograms,
      t: current.t,
      trainedTodayKey: current.workingOut ? toDateKey(new Date()) : undefined,
    });
  }).current;

  useEffect(() => {
    setWorkoutRunning(workingOut);
  }, [workingOut]);

  useEffect(() => {
    if (loading) return;
    sync();
    // A workout starting or ending is a trigger too, so it is listed with the others.
  }, [loading, routinePrograms, t, workingOut, sync]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && !latest.current.loading) sync();
    });
    return () => subscription.remove();
  }, [sync]);
}
