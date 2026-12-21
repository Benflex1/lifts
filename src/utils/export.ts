import type { WorkoutHistorySummary, Routine, Exercise } from '../types';
import { buildBackupJson as buildV3BackupJson } from './backup';
import { englishTranslate, type Translate } from '../i18n';

export function shapeBackup(
  workouts: WorkoutHistorySummary[],
  routines: Routine[],
  exercises: Exercise[],
  settings: Record<string, string>,
): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      workouts,
      routines,
      exercises,
      settings,
    },
    null,
    2,
  );
}

export async function buildBackupJson(): Promise<string> {
  return buildV3BackupJson();
}

export async function exportBackup(t: Translate = englishTranslate): Promise<void> {
  const json = await buildBackupJson();

  // ARCH-08 exception: this is a capability check (a browser download needs the
  // DOM), not module selection; web and native builds share this module. See
  // docs/platform-dispatch.md.
  if (typeof document !== 'undefined') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifts-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const FileSystem = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) {
    throw new Error('Storage is unavailable on this device');
  }
  const cacheDir = baseDir.endsWith('/') ? baseDir : `${baseDir}/`;
  const filename = `lifts-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const uri = `${cacheDir}${filename}`;
  await FileSystem.writeAsStringAsync(uri, json, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: t('data.shareSheetTitle'),
    });
  } else {
    throw new Error('File sharing is unavailable on this device');
  }
}
