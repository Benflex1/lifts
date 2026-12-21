import { Platform } from 'react-native';
import { getSetting, setSetting } from '../database/db';
import { buildBackupJson, MAX_BACKUP_SIZE_BYTES } from './backup';
import { backupTimestampFromUri } from './automaticBackupNames';
import { englishTranslate, type MessageKey, type Translate } from '../i18n';
import { UserMessageError } from './invariant';

const DIRECTORY_KEY = 'automatic_backup_directory_uri';
const ENABLED_KEY = 'automatic_backup_enabled';
const LAST_SUCCESS_KEY = 'automatic_backup_last_success_at';
const LAST_ERROR_KEY = 'automatic_backup_last_error';
const RETAINED_BACKUPS = 10;

/** Stored in `lastError` when a backup is over the size limit; the screen maps it to text. */
export const BACKUP_TOO_LARGE_CODE = 'backup-too-large';
const STORED_ERROR_KEYS: Record<string, MessageKey> = {
  [BACKUP_TOO_LARGE_CODE]: 'settings.backupTooLarge',
};

/** The backup is larger than a restore accepts; its message is already translated. */
class BackupTooLargeError extends UserMessageError {}

/** Text for a stored `lastError`: a known code reads in the current language, other text as stored. */
export function automaticBackupErrorText(stored: string, t: Translate = englishTranslate): string {
  return Object.hasOwn(STORED_ERROR_KEYS, stored) ? t(STORED_ERROR_KEYS[stored]) : stored;
}

type FileSystemModule = typeof import('expo-file-system/legacy');

export interface AutomaticBackupDependencies {
  /** Injected in tests; production loads expo-file-system lazily. */
  fileSystem?: FileSystemModule;
}

async function loadFileSystem(
  dependencies: AutomaticBackupDependencies,
): Promise<FileSystemModule> {
  return dependencies.fileSystem ?? (await import('expo-file-system/legacy'));
}

export interface AutomaticBackupState {
  directoryUri: string | null;
  enabled: boolean;
  lastSuccessAt: string | null;
  lastError: string | null;
}

export async function getAutomaticBackupState(): Promise<AutomaticBackupState> {
  const [directoryUri, enabled, lastSuccessAt, lastError] = await Promise.all([
    getSetting(DIRECTORY_KEY),
    getSetting(ENABLED_KEY),
    getSetting(LAST_SUCCESS_KEY),
    getSetting(LAST_ERROR_KEY),
  ]);

  return {
    directoryUri,
    enabled: enabled === 'true',
    lastSuccessAt,
    lastError,
  };
}

export async function chooseAutomaticBackupFolder(
  initialUri?: string | null,
  dependencies: AutomaticBackupDependencies = {},
  t: Translate = englishTranslate,
): Promise<string | null> {
  if (Platform.OS !== 'android') {
    throw new UserMessageError(t('settings.autoBackupAndroidOnly'));
  }

  const fileSystem = await loadFileSystem(dependencies);
  const result =
    await fileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync(initialUri);
  if (!result.granted || !result.directoryUri) return null;

  await setSetting(DIRECTORY_KEY, result.directoryUri);
  await setSetting(LAST_ERROR_KEY, '');
  return result.directoryUri;
}

export async function setAutomaticBackupEnabled(
  enabled: boolean,
  t: Translate = englishTranslate,
): Promise<void> {
  if (enabled && !(await getSetting(DIRECTORY_KEY))) {
    throw new UserMessageError(t('settings.autoBackupNeedsFolder'));
  }
  await setSetting(ENABLED_KEY, enabled ? 'true' : 'false');
}

function getTimestamp(now: Date): string {
  return now.toISOString().replace(/\D/g, '');
}

function errorMessage(error: unknown): string {
  if (error instanceof BackupTooLargeError) return BACKUP_TOO_LARGE_CODE;
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 500);
}

async function performAutomaticBackup(
  force: boolean,
  now: Date,
  dependencies: AutomaticBackupDependencies,
  t: Translate,
): Promise<boolean> {
  if (Platform.OS !== 'android') return false;

  const state = await getAutomaticBackupState();
  if (!state.directoryUri || (!force && !state.enabled)) return false;

  let createdFileUri: string | null = null;
  let fileWritten = false;
  try {
    const fileSystem = await loadFileSystem(dependencies);
    const storage = fileSystem.StorageAccessFramework;
    const timestamp = getTimestamp(now);
    const fileUri = await storage.createFileAsync(
      state.directoryUri,
      `lifts-backup-${timestamp}`,
      'application/json',
    );
    createdFileUri = fileUri;

    const json = await buildBackupJson();
    if (json.length > MAX_BACKUP_SIZE_BYTES) {
      throw new BackupTooLargeError(t('settings.backupTooLarge'));
    }
    await storage.writeAsStringAsync(fileUri, json, {
      encoding: fileSystem.EncodingType.UTF8,
    });
    fileWritten = true;
    await setSetting(LAST_SUCCESS_KEY, now.toISOString());

    const backupUris = (await storage.readDirectoryAsync(state.directoryUri))
      .map(uri => ({ uri, timestamp: backupTimestampFromUri(uri) }))
      .filter((item): item is { uri: string; timestamp: string } => item.timestamp !== null)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    for (const backup of backupUris.slice(RETAINED_BACKUPS)) {
      await storage.deleteAsync(backup.uri);
    }

    await setSetting(LAST_ERROR_KEY, '');
    return true;
  } catch (error) {
    if (createdFileUri && !fileWritten) {
      try {
        const fileSystem = await loadFileSystem(dependencies);
        await fileSystem.StorageAccessFramework.deleteAsync(createdFileUri);
      } catch (cleanupError) {
        console.warn('Unable to remove incomplete automatic backup', cleanupError);
      }
    }

    try {
      await setSetting(LAST_ERROR_KEY, errorMessage(error));
    } catch (settingError) {
      console.warn('Unable to save automatic backup error status', settingError);
    }
    throw error;
  }
}

export function runAutomaticBackup(
  options: { force?: boolean; now?: Date; t?: Translate } & AutomaticBackupDependencies = {},
): Promise<boolean> {
  return performAutomaticBackup(
    Boolean(options.force),
    options.now ?? new Date(),
    { fileSystem: options.fileSystem },
    options.t ?? englishTranslate,
  );
}
