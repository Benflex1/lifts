import { useRef, useState } from 'react';
import { useDialog } from '../context/DialogContext';
import { useIsWorkingOut } from '../context/WorkoutContext';
import { getStore, readSnapshot } from '../database/db';
import { useI18n } from '../i18n';
import { parseBackup } from '../utils/backup';
import { exportBackup } from '../utils/export';
import { pickBackupJson } from '../utils/pickBackup';
import { computeRestorePlan, restoreSummaryText } from '../utils/restore';
import { saveBackupToFiles } from '../utils/saveBackup';
import { buildWorkoutsCsv, csvExportFilename } from '../utils/csvExport';
import { reportError } from '../utils/errorReporting';
import { failureText } from '../utils/invariant';
import { saveTextFile } from '../utils/saveTextFile';
import type { WeightUnit } from '../utils/units';

/**
 * ARCH-02 domain hook: the Tools tab's backup transfer commands — save to files, share to
 * another app, and restore a backup file into the live store.
 */
export interface BackupTransfer {
  /** Writes a full backup to a user-picked file location. */
  saveBackup: () => Promise<void>;
  /** Shares a full backup through the platform share sheet. */
  shareBackup: () => Promise<void>;
  /** Picks a backup file, previews the merge, and merges it after confirmation. */
  restoreBackup: () => Promise<void>;
  /** Saves every completed set as a CSV file. */
  exportCsv: () => Promise<void>;
  /** True while a CSV export is running. */
  isExportingCsv: boolean;
}

export function useBackupTransfer({
  onRestored,
  unit = 'kg',
}: {
  /** Runs after a successful merge, before the "restored" notice; should not reject. */
  onRestored?: () => void | Promise<void>;
  unit?: WeightUnit;
} = {}): BackupTransfer {
  const { confirm, notify } = useDialog();
  const { t, tn } = useI18n();
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const exportingRef = useRef(false);
  const isWorkingOut = useIsWorkingOut();

  const shareBackup = async () => {
    try {
      await exportBackup(t);
      await notify({ title: t('data.exportDoneTitle'), message: t('data.exportDone') });
    } catch (e: unknown) {
      await notify({
        title: t('data.exportErrorTitle'),
        message: failureText(e, t('data.exportFailed')),
      });
    }
  };

  const saveBackup = async () => {
    try {
      const result = await saveBackupToFiles(t);
      if (result === 'cancelled') return;
      await notify({ title: t('data.saveDoneTitle'), message: t('data.saveDone') });
    } catch (e: unknown) {
      await notify({
        title: t('data.saveErrorTitle'),
        message: failureText(e, t('data.saveFailed')),
      });
    }
  };

  const restoreBackup = async () => {
    if (isWorkingOut) {
      await notify({
        title: t('data.sessionActiveTitle'),
        message: t('data.restoreBlocked'),
      });
      return;
    }

    try {
      const json = await pickBackupJson(t);
      if (!json) return;

      const backup = parseBackup(json, t);
      const store = await getStore();
      const { preview, snapshotToMerge } = await computeRestorePlan(backup, store, t);

      const message = restoreSummaryText(preview, t, tn);

      const proceed = await confirm({
        title: t('data.restoreBackup'),
        message,
        confirmLabel: t('data.restore'),
        cancelLabel: t('common.cancel'),
      });

      if (!proceed) return;

      await store.mergeSnapshot(snapshotToMerge);
      await onRestored?.();
      await notify({
        title: t('data.restoreDoneTitle'),
        message: t('data.restoreDone'),
      });
    } catch (err: unknown) {
      await notify({
        title: t('data.restoreFailedTitle'),
        message: failureText(err, t('data.restoreFailed')),
      });
    }
  };

  const exportCsv = async () => {
    if (exportingRef.current) return;
    exportingRef.current = true;
    setIsExportingCsv(true);
    try {
      const { workouts, gyms } = await readSnapshot();
      await saveTextFile(
        csvExportFilename(new Date()),
        'text/csv',
        buildWorkoutsCsv(workouts, unit, gyms),
      );
    } catch (e: unknown) {
      reportError(e, { scope: 'data.csv-export' });
      await notify({ title: t('data.exportCsv'), message: t('data.exportCsvFailed') });
    } finally {
      exportingRef.current = false;
      setIsExportingCsv(false);
    }
  };

  return { saveBackup, shareBackup, restoreBackup, exportCsv, isExportingCsv };
}
