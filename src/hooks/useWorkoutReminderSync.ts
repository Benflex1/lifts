import { useEffect, useRef } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../i18n';
import { workoutReminderSyncer } from '../utils/workoutReminderSyncer';

/**
 * Re-schedules the workout reminders when settings have loaded (app start), when the language
 * changes (the notification text is fixed when it is scheduled) and when the rotation that decides
 * the up-next routine changes. The sync itself never throws.
 */
export function useWorkoutReminderSync(): void {
  const { loading, routinePrograms, reminderSettings } = useSettings();
  const { t } = useI18n();
  // Sync with what is on screen without making a settings change a trigger: that one syncs itself.
  const latestSettings = useRef(reminderSettings);
  latestSettings.current = reminderSettings;

  useEffect(() => {
    if (loading) return;
    void workoutReminderSyncer.run({
      settings: latestSettings.current,
      programs: routinePrograms,
      t,
    });
  }, [loading, routinePrograms, t]);
}
