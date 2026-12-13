import { ONBOARDING_COMPLETED_KEY } from '../workout/onboarding';
import { EXERCISE_TRACKING_TYPES_KEY, mergeTrackingTypeOverrides } from '../workout/tracking';
import {
  DELOAD_WORKOUTS_KEY,
  mergeDeloadWorkoutIds,
  mergeRoutinePrograms,
  ROUTINE_PROGRAMS_KEY,
} from '../workout/programs';
import {
  EXERCISE_STICKY_NOTES_KEY,
  EXERCISE_GOALS_KEY,
  EXERCISE_UNITS_KEY,
  FAVORITE_EXERCISES_KEY,
  mergeFavourites,
  mergeRecordsKeepingExisting,
} from '../workout/exercise-prefs';
import { BODY_WEIGHT_LOG_KEY, mergeBodyWeightLogs } from '../workout/body-weight';
import { CUSTOM_BARS_KEY, mergeCustomBars } from '../workout/barbell';

export function parseGymTrackingEnabled(value: string | null): boolean {
  return value !== 'false';
}

export function parseHealthSyncEnabled(value: string | null, platform: string = 'native'): boolean {
  return platform !== 'web' && value === 'true';
}

export function parseRemoteExerciseImagesEnabled(value: string | null): boolean {
  return value !== 'false';
}

// Per-device preferences: never exported in backups and never overwritten by a restore.
const DEVICE_LOCAL_SETTING_KEYS = new Set([
  'health_sync_enabled',
  'remote_exercise_images',
  'locale',
  'haptics_enabled',
  'rest_sound_enabled',
  ONBOARDING_COMPLETED_KEY,
  'workout_reminders',
]);

export function isDeviceLocalSetting(key: string): boolean {
  return DEVICE_LOCAL_SETTING_KEYS.has(key);
}

// Keys that never go into a backup file and are never imported from one: device-local preferences and app internals.
export function isBackupExcludedSetting(key: string): boolean {
  return (
    isDeviceLocalSetting(key) ||
    key.startsWith('schema_') ||
    key.startsWith('writer_') ||
    key.startsWith('migration_') ||
    key.startsWith('automatic_backup_')
  );
}

// Settings holding per-item maps: a restore merges them (see restore.ts) and writes the merged value.
export const SETTING_MERGERS: Record<
  string,
  (existing: string | undefined, incoming: string) => string
> = {
  [EXERCISE_TRACKING_TYPES_KEY]: mergeTrackingTypeOverrides,
  [ROUTINE_PROGRAMS_KEY]: mergeRoutinePrograms,
  [DELOAD_WORKOUTS_KEY]: mergeDeloadWorkoutIds,
  [BODY_WEIGHT_LOG_KEY]: mergeBodyWeightLogs,
  [EXERCISE_STICKY_NOTES_KEY]: mergeRecordsKeepingExisting,
  [FAVORITE_EXERCISES_KEY]: mergeFavourites,
  [EXERCISE_UNITS_KEY]: mergeRecordsKeepingExisting,
  [EXERCISE_GOALS_KEY]: mergeRecordsKeepingExisting,
  [CUSTOM_BARS_KEY]: mergeCustomBars,
};

export function isMergedOnRestore(key: string): boolean {
  return Object.hasOwn(SETTING_MERGERS, key);
}
