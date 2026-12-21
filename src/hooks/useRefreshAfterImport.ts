import { useCallback, useContext } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useWorkoutActions } from '../context/WorkoutContext';
import { useI18n } from '../i18n';
import { reportError } from '../utils/errorReporting';
import { workoutReminderSyncer } from '../utils/workoutReminderSyncer';
import { ReloadAllTabsContext } from './useReloadOnActivate';

/**
 * After a backup restore or a CSV import, shows what was brought in without a restart: re-reads the
 * settings, the gyms and the paused drafts, asks every tab to reload its lists, then re-schedules
 * the reminders once (the routine that is up next may have changed). Never rejects.
 */
export function useRefreshAfterImport(): () => Promise<void> {
  const { reloadFromStore } = useSettings();
  const { refreshGyms, refreshDrafts } = useWorkoutActions();
  const reloadAllTabs = useContext(ReloadAllTabsContext);
  const { t } = useI18n();

  return useCallback(async () => {
    try {
      await reloadFromStore();
      await Promise.all([refreshGyms(), refreshDrafts()]);
    } catch (error) {
      reportError(error, { scope: 'data.refresh' });
    }
    reloadAllTabs();
    await workoutReminderSyncer.run({ t });
  }, [reloadFromStore, refreshGyms, refreshDrafts, reloadAllTabs, t]);
}
