import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Platform } from 'react-native';
import { WeightUnit } from '../utils/units';
import { getSetting, setSetting } from '../database/db';
import { BODY_WEIGHT_ENABLED_KEY, parseBodyWeightEnabled } from '../workout/body-weight';
import { useDialog } from './DialogContext';
import { getPlatformHealthProvider, retryPendingHealthSyncs } from '../health';
import { updateHealthSyncSetting } from '../health/settings';
import {
  parseGymTrackingEnabled,
  parseHealthSyncEnabled,
  parseRemoteExerciseImagesEnabled,
} from '../utils/settings';
import { setHapticsEnabled as applyHapticsEnabled } from '../utils/haptics';
import { setOneRmFormula as applyOneRmFormula } from '../utils/calculator';
import { usePersistedSetting } from './usePersistedSetting';
import {
  boolSetting,
  DEFAULT_REST_SECONDS_KEY,
  HAPTICS_ENABLED_KEY,
  ONE_RM_FORMULA_KEY,
  LOCALE_KEY,
  LocalePreference,
  OneRmFormula,
  parseLocalePreference,
  parseWeekStart,
  WEEK_START_KEY,
  WeekStart,
  parseOneRmFormula,
  parseDefaultRestSeconds,
  parseHapticsEnabled,
  parseRestSoundEnabled,
  REST_SOUND_ENABLED_KEY,
  parseShowRpeColumn,
  SHOW_RPE_COLUMN_KEY,
} from '../workout/preferences';
import {
  EXERCISE_STICKY_NOTES_KEY,
  EXERCISE_GOALS_KEY,
  EXERCISE_UNITS_KEY,
  ExerciseGoal,
  ExerciseUnits,
  parseExerciseGoals,
  withExerciseGoal,
  FAVORITE_EXERCISES_KEY,
  parseExerciseUnits,
  withExerciseUnit,
  parseFavourites,
  toggleFavourite,
  parseStickyNotes,
  serializeRecord,
  StickyNotes,
  withStickyNote,
  withoutExercise,
} from '../workout/exercise-prefs';
import { CUSTOM_BARS_KEY, CustomBar, parseCustomBars } from '../workout/barbell';
import {
  DEFAULT_REMINDER_SETTINGS,
  parseReminderSettings,
  ReminderSettings,
  serializeReminderSettings,
  WORKOUT_REMINDERS_KEY,
} from '../workout/reminders';
import { workoutReminderSyncer } from '../utils/workoutReminderSyncer';
import type { ReminderSyncOutcome } from '../workout/reminderSync';
import { failureText } from '../utils/invariant';
import { reportError } from '../utils/errorReporting';
import { useI18n } from '../i18n';
import { TrackingType } from '../types';
import {
  EXERCISE_TRACKING_TYPES_KEY,
  parseTrackingTypeOverrides,
  parseTrackingTypesEnabled,
  serializeTrackingTypeOverrides,
  TRACKING_TYPES_ENABLED_KEY,
  TrackingTypeOverrides,
} from '../workout/tracking';
import { parseProgressiveOverloadEnabled, PROGRESSIVE_OVERLOAD_KEY } from '../workout/overload';
import {
  parseRoutinePrograms,
  ROUTINE_PROGRAMS_KEY,
  RoutinePrograms,
  serializeRoutinePrograms,
} from '../workout/programs';

export interface SettingsContextType {
  unit: WeightUnit;
  setUnit: (unit: WeightUnit) => Promise<void>;
  gymTrackingEnabled: boolean;
  setGymTrackingEnabled: (enabled: boolean) => Promise<void>;
  healthSyncEnabled: boolean;
  setHealthSyncEnabled: (enabled: boolean) => Promise<void>;
  remoteImagesEnabled: boolean;
  setRemoteImagesEnabled: (enabled: boolean) => Promise<void>;
  trackingTypesEnabled: boolean;
  setTrackingTypesEnabled: (enabled: boolean) => Promise<void>;
  trackingTypeOverrides: TrackingTypeOverrides;
  setExerciseTrackingType: (exerciseId: string, type: TrackingType) => Promise<void>;
  overloadEnabled: boolean;
  setOverloadEnabled: (enabled: boolean) => Promise<void>;
  routinePrograms: RoutinePrograms;
  /** Applies a change to the stored programs (read fresh, so restores in between are kept). */
  updateRoutinePrograms: (change: (programs: RoutinePrograms) => RoutinePrograms) => Promise<void>;
  bodyWeightEnabled: boolean;
  setBodyWeightEnabled: (enabled: boolean) => Promise<void>;
  showRpeColumn: boolean;
  setShowRpeColumn: (show: boolean) => Promise<void>;
  defaultRestSeconds: number;
  setDefaultRestSeconds: (seconds: number) => Promise<void>;
  hapticsEnabled: boolean;
  setHapticsEnabled: (enabled: boolean) => Promise<void>;
  oneRmFormula: OneRmFormula;
  setOneRmFormula: (formula: OneRmFormula) => Promise<void>;
  weekStart: WeekStart;
  setWeekStart: (weekStart: WeekStart) => Promise<void>;
  localePreference: LocalePreference;
  setLocalePreference: (preference: LocalePreference) => Promise<void>;
  restSoundEnabled: boolean;
  setRestSoundEnabled: (enabled: boolean) => Promise<void>;
  /** Pinned note per library exercise id. */
  stickyNotes: StickyNotes;
  setStickyNote: (exerciseId: string, text: string) => Promise<void>;
  favouriteExerciseIds: string[];
  toggleFavouriteExercise: (exerciseId: string) => Promise<void>;
  /** Per-exercise weight unit overrides; exercises without an entry follow `unit`. */
  exerciseUnits: ExerciseUnits;
  /** Sets one exercise's unit; `null` removes the override. */
  setExerciseUnit: (exerciseId: string, unit: WeightUnit | null) => Promise<void>;
  /** Target per library exercise id, stored in kg. */
  exerciseGoals: Record<string, ExerciseGoal>;
  /** Sets one exercise's goal; `null` removes it. */
  setExerciseGoal: (exerciseId: string, goal: ExerciseGoal | null) => Promise<void>;
  /**
   * Removes a deleted exercise from every per-exercise setting. Tries each setting even when
   * one fails, then rethrows the first failure.
   */
  forgetExercise: (exerciseId: string) => Promise<void>;
  /** Bars the user added to the plate calculator. */
  customBars: CustomBar[];
  updateCustomBars: (change: (bars: CustomBar[]) => CustomBar[]) => Promise<void>;
  /** Workout reminder days and time (device-local). */
  reminderSettings: ReminderSettings;
  /**
   * Saves, then schedules the reminders. When the system refuses notifications it saves the
   * reminders as off and tells the person why.
   */
  setReminderSettings: (settings: ReminderSettings) => Promise<void>;
  /** What the latest reminder sync reported; `'denied'` means the system refuses notifications. */
  reminderSyncOutcome: ReminderSyncOutcome | null;
  /**
   * Reads every setting from storage again, after a restore or import brought some in. Never
   * rejects, never shows defaults meanwhile, and leaves `loading` alone.
   */
  reloadFromStore: () => Promise<void>;
  loading: boolean;
}

const SettingsContext = createContext<SettingsContextType>({
  unit: 'kg',
  setUnit: async () => {},
  gymTrackingEnabled: true,
  setGymTrackingEnabled: async () => {},
  healthSyncEnabled: false,
  setHealthSyncEnabled: async () => {},
  remoteImagesEnabled: false,
  setRemoteImagesEnabled: async () => {},
  trackingTypesEnabled: false,
  setTrackingTypesEnabled: async () => {},
  trackingTypeOverrides: {},
  setExerciseTrackingType: async () => {},
  overloadEnabled: true,
  setOverloadEnabled: async () => {},
  routinePrograms: {},
  updateRoutinePrograms: async () => {},
  bodyWeightEnabled: false,
  setBodyWeightEnabled: async () => {},
  showRpeColumn: false,
  setShowRpeColumn: async () => {},
  defaultRestSeconds: 0,
  setDefaultRestSeconds: async () => {},
  hapticsEnabled: true,
  setHapticsEnabled: async () => {},
  oneRmFormula: 'average',
  setOneRmFormula: async () => {},
  weekStart: 'monday',
  setWeekStart: async () => {},
  localePreference: 'system',
  setLocalePreference: async () => {},
  restSoundEnabled: false,
  setRestSoundEnabled: async () => {},
  stickyNotes: {},
  setStickyNote: async () => {},
  favouriteExerciseIds: [],
  toggleFavouriteExercise: async () => {},
  exerciseUnits: {},
  setExerciseUnit: async () => {},
  exerciseGoals: {},
  setExerciseGoal: async () => {},
  forgetExercise: async () => {},
  customBars: [],
  updateCustomBars: async () => {},
  reminderSettings: DEFAULT_REMINDER_SETTINGS,
  setReminderSettings: async () => {},
  reminderSyncOutcome: null,
  reloadFromStore: async () => {},
  loading: true,
});

const HEALTH_SYNC_KEY = 'health_sync_enabled';

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unit, setUnitState] = useState<WeightUnit>('kg');
  const [gymTrackingEnabled, setGymTrackingEnabledState] = useState(true);
  const [healthSyncEnabled, setHealthSyncEnabledState] = useState(false);
  // Off until the stored preference is read, so a slow or failed read never fetches photos the user turned off.
  const [remoteImagesEnabled, setRemoteImagesEnabledState] = useState(false);
  const [trackingTypesEnabled, setTrackingTypesEnabledState] = useState(false);
  const [trackingTypeOverrides, setTrackingTypeOverridesState] = useState<TrackingTypeOverrides>(
    {},
  );
  const [overloadEnabled, setOverloadEnabledState] = useState(true);
  const [routinePrograms, setRoutineProgramsState] = useState<RoutinePrograms>({});
  const [bodyWeightEnabled, setBodyWeightEnabledState] = useState(false);
  const [loading, setLoading] = useState(true);
  const { notify } = useDialog();
  const { t } = useI18n();
  // Keys written through a setter since launch. The launch load skips them, so a slow load (the app
  // opens before it finishes) cannot put an older stored value back over the person's change; the
  // skipped value is kept and applied only if that write fails.
  const writtenKeys = useRef(new Set<string>());
  const skippedLoads = useRef(new Map<string, () => void>());
  const hydrateKey = useCallback((key: string, applyStored: () => void) => {
    if (writtenKeys.current.has(key)) skippedLoads.current.set(key, applyStored);
    else applyStored();
  }, []);
  /** Marks `key` as written; returns whether it already was. */
  const markWritten = useCallback((key: string) => {
    const already = writtenKeys.current.has(key);
    writtenKeys.current.add(key);
    return already;
  }, []);
  /** After a failed first write, the key counts as untouched again and a skipped load applies. */
  const releaseAfterFailure = useCallback((key: string, alreadyWritten: boolean) => {
    if (alreadyWritten) return;
    writtenKeys.current.delete(key);
    const skipped = skippedLoads.current.get(key);
    skippedLoads.current.delete(key);
    skipped?.();
  }, []);
  const rpeColumn = usePersistedSetting<boolean>({
    key: SHOW_RPE_COLUMN_KEY,
    parse: parseShowRpeColumn,
    serialize: boolSetting,
    failureMessage: t('settings.failed.rpeColumn'),
  });
  const hydrateRpeColumn = rpeColumn.hydrate;
  const defaultRest = usePersistedSetting<number>({
    key: DEFAULT_REST_SECONDS_KEY,
    parse: parseDefaultRestSeconds,
    serialize: String,
    failureMessage: t('settings.failed.defaultRest'),
  });
  const hydrateDefaultRest = defaultRest.hydrate;
  const haptics = usePersistedSetting<boolean>({
    key: HAPTICS_ENABLED_KEY,
    parse: parseHapticsEnabled,
    serialize: boolSetting,
    failureMessage: t('settings.failed.haptics'),
  });
  const hydrateHaptics = haptics.hydrate;
  const oneRmFormulaSetting = usePersistedSetting<OneRmFormula>({
    key: ONE_RM_FORMULA_KEY,
    parse: parseOneRmFormula,
    serialize: String,
    failureMessage: t('settings.failed.oneRm'),
  });
  const hydrateOneRmFormula = oneRmFormulaSetting.hydrate;
  const localeSetting = usePersistedSetting<LocalePreference>({
    key: LOCALE_KEY,
    parse: parseLocalePreference,
    serialize: String,
    failureMessage: t('settings.failed.language'),
  });
  const hydrateLocale = localeSetting.hydrate;
  const weekStartSetting = usePersistedSetting<WeekStart>({
    key: WEEK_START_KEY,
    parse: parseWeekStart,
    serialize: String,
    failureMessage: t('settings.failed.weekStart'),
  });
  const hydrateWeekStart = weekStartSetting.hydrate;
  const restSound = usePersistedSetting<boolean>({
    key: REST_SOUND_ENABLED_KEY,
    parse: parseRestSoundEnabled,
    serialize: boolSetting,
    failureMessage: t('settings.failed.restSound'),
  });
  const hydrateRestSound = restSound.hydrate;
  const stickyNotesSetting = usePersistedSetting<StickyNotes>({
    key: EXERCISE_STICKY_NOTES_KEY,
    parse: parseStickyNotes,
    serialize: serializeRecord,
    failureMessage: t('settings.failed.pinnedNote'),
  });
  const hydrateStickyNotes = stickyNotesSetting.hydrate;
  const updateStickyNotes = stickyNotesSetting.update;
  const setStickyNote = useCallback(
    (exerciseId: string, text: string) =>
      updateStickyNotes(notes => withStickyNote(notes, exerciseId, text)),
    [updateStickyNotes],
  );
  const favouritesSetting = usePersistedSetting<string[]>({
    key: FAVORITE_EXERCISES_KEY,
    parse: parseFavourites,
    serialize: JSON.stringify,
    failureMessage: t('settings.failed.favourites'),
  });
  const hydrateFavourites = favouritesSetting.hydrate;
  const updateFavourites = favouritesSetting.update;
  const toggleFavouriteExercise = useCallback(
    (exerciseId: string) => updateFavourites(ids => toggleFavourite(ids, exerciseId)),
    [updateFavourites],
  );
  const exerciseUnitsSetting = usePersistedSetting<ExerciseUnits>({
    key: EXERCISE_UNITS_KEY,
    parse: parseExerciseUnits,
    serialize: serializeRecord,
    failureMessage: t('settings.failed.exerciseUnit'),
  });
  const hydrateExerciseUnits = exerciseUnitsSetting.hydrate;
  const updateExerciseUnits = exerciseUnitsSetting.update;
  const setExerciseUnit = useCallback(
    (exerciseId: string, unit: WeightUnit | null) =>
      updateExerciseUnits(units => withExerciseUnit(units, exerciseId, unit)),
    [updateExerciseUnits],
  );
  const exerciseGoalsSetting = usePersistedSetting<Record<string, ExerciseGoal>>({
    key: EXERCISE_GOALS_KEY,
    parse: parseExerciseGoals,
    serialize: serializeRecord,
    failureMessage: t('settings.failed.exerciseGoal'),
  });
  const hydrateExerciseGoals = exerciseGoalsSetting.hydrate;
  const updateExerciseGoals = exerciseGoalsSetting.update;
  const setExerciseGoal = useCallback(
    (exerciseId: string, goal: ExerciseGoal | null) =>
      updateExerciseGoals(goals => withExerciseGoal(goals, exerciseId, goal)),
    [updateExerciseGoals],
  );
  const customBarsSetting = usePersistedSetting<CustomBar[]>({
    key: CUSTOM_BARS_KEY,
    parse: parseCustomBars,
    serialize: JSON.stringify,
    failureMessage: t('settings.failed.customBars'),
  });
  const hydrateCustomBars = customBarsSetting.hydrate;
  const updateCustomBars = customBarsSetting.update;
  const remindersSetting = usePersistedSetting<ReminderSettings>({
    key: WORKOUT_REMINDERS_KEY,
    parse: parseReminderSettings,
    serialize: serializeReminderSettings,
    failureMessage: t('reminders.failedSave'),
  });
  const hydrateReminders = remindersSetting.hydrate;
  const saveReminders = remindersSetting.set;
  const updateReminders = remindersSetting.update;
  const [reminderSyncOutcome, setReminderSyncOutcome] = useState<ReminderSyncOutcome | null>(() =>
    workoutReminderSyncer.lastOutcome(),
  );
  useEffect(() => workoutReminderSyncer.subscribe(setReminderSyncOutcome), []);
  const setReminderSettings = useCallback(
    async (next: ReminderSettings) => {
      await saveReminders(next);
      const outcome = await workoutReminderSyncer.run({ settings: next, t, mayPrompt: true });
      if (outcome !== 'denied') return;
      // The system refuses notifications: keep the choice of days and time, but switch off. Read
      // fresh, so a change made while the sync ran keeps its days and time.
      let switchedOff = false;
      await updateReminders(stored => {
        switchedOff = stored.enabled;
        return { ...stored, enabled: false };
      });
      // Syncs denied together find it already off after the first, so the notice shows once.
      if (!switchedOff) return;
      await notify({
        title: t('reminders.deniedTitle'),
        message: t('reminders.deniedMessage'),
      });
    },
    [saveReminders, updateReminders, notify, t],
  );
  const hapticsValue = haptics.value;

  useEffect(() => {
    applyHapticsEnabled(hapticsValue);
  }, [hapticsValue]);

  // Set while rendering, not in an effect: children's memos and effects run before this provider's
  // effects, so an effect would let them estimate with the previous formula. The write is idempotent.
  applyOneRmFormula(oneRmFormulaSetting.value);

  /**
   * Reads every setting from storage. At launch (`force` false) a key the person has written since
   * launch keeps their value. After a restore or import (`force` true) every key is applied: a
   * restore never overwrites a stored value, so storage already holds the person's own changes.
   * Values are replaced only once the read has finished, so nothing falls back to a default meanwhile.
   */
  const readStoredSettings = useCallback(
    async (force: boolean) => {
      const applyKey = (key: string, applyStored: () => void) => {
        if (!force) {
          hydrateKey(key, applyStored);
          return;
        }
        skippedLoads.current.delete(key);
        applyStored();
      };
      const hydrateOptions = { force };
      const [
        storedUnit,
        storedGymTracking,
        storedHealthSync,
        storedRemoteImages,
        storedTrackingTypes,
        storedTrackingTypeOverrides,
        storedOverload,
        storedPrograms,
        storedBodyWeight,
        storedRpeColumn,
        storedDefaultRest,
        storedHaptics,
        storedOneRmFormula,
        storedLocale,
        storedWeekStart,
        storedRestSound,
        storedStickyNotes,
        storedFavourites,
        storedExerciseUnits,
        storedExerciseGoals,
        storedCustomBars,
        storedReminders,
      ] = await Promise.all([
        getSetting('unit'),
        getSetting('gym_tracking_enabled'),
        getSetting(HEALTH_SYNC_KEY),
        getSetting('remote_exercise_images'),
        getSetting(TRACKING_TYPES_ENABLED_KEY),
        getSetting(EXERCISE_TRACKING_TYPES_KEY),
        getSetting(PROGRESSIVE_OVERLOAD_KEY),
        getSetting(ROUTINE_PROGRAMS_KEY),
        getSetting(BODY_WEIGHT_ENABLED_KEY),
        getSetting(SHOW_RPE_COLUMN_KEY),
        getSetting(DEFAULT_REST_SECONDS_KEY),
        getSetting(HAPTICS_ENABLED_KEY),
        getSetting(ONE_RM_FORMULA_KEY),
        getSetting(LOCALE_KEY),
        getSetting(WEEK_START_KEY),
        getSetting(REST_SOUND_ENABLED_KEY),
        getSetting(EXERCISE_STICKY_NOTES_KEY),
        getSetting(FAVORITE_EXERCISES_KEY),
        getSetting(EXERCISE_UNITS_KEY),
        getSetting(EXERCISE_GOALS_KEY),
        getSetting(CUSTOM_BARS_KEY),
        getSetting(WORKOUT_REMINDERS_KEY),
      ]);
      applyKey('unit', () => {
        if (storedUnit === 'kg' || storedUnit === 'lb') setUnitState(storedUnit);
      });
      applyKey('gym_tracking_enabled', () =>
        setGymTrackingEnabledState(parseGymTrackingEnabled(storedGymTracking)),
      );
      const persistedHealthSync = parseHealthSyncEnabled(storedHealthSync, Platform.OS);
      // Pending workouts go to Health only when the stored switch is the one in force: if the
      // person changed it since launch, this load is skipped (turning it on retries by itself). A
      // reload leaves that to launch: the switch is device-local, so a restore never changes it.
      applyKey(HEALTH_SYNC_KEY, () => {
        setHealthSyncEnabledState(persistedHealthSync);
        if (persistedHealthSync && !force) {
          void retryPendingHealthSyncs().catch(error => {
            console.error('Unable to retry pending health syncs', error);
          });
        }
      });
      applyKey('remote_exercise_images', () =>
        setRemoteImagesEnabledState(parseRemoteExerciseImagesEnabled(storedRemoteImages)),
      );
      applyKey(TRACKING_TYPES_ENABLED_KEY, () =>
        setTrackingTypesEnabledState(parseTrackingTypesEnabled(storedTrackingTypes)),
      );
      applyKey(EXERCISE_TRACKING_TYPES_KEY, () =>
        setTrackingTypeOverridesState(parseTrackingTypeOverrides(storedTrackingTypeOverrides)),
      );
      applyKey(PROGRESSIVE_OVERLOAD_KEY, () =>
        setOverloadEnabledState(parseProgressiveOverloadEnabled(storedOverload)),
      );
      applyKey(ROUTINE_PROGRAMS_KEY, () => {
        const programs = parseRoutinePrograms(storedPrograms);
        // Unchanged programs keep their identity: a new object would re-run everything keyed on them.
        setRoutineProgramsState(previous =>
          serializeRoutinePrograms(previous) === serializeRoutinePrograms(programs)
            ? previous
            : programs,
        );
      });
      applyKey(BODY_WEIGHT_ENABLED_KEY, () =>
        setBodyWeightEnabledState(parseBodyWeightEnabled(storedBodyWeight)),
      );
      hydrateRpeColumn(storedRpeColumn, hydrateOptions);
      hydrateDefaultRest(storedDefaultRest, hydrateOptions);
      hydrateHaptics(storedHaptics, hydrateOptions);
      hydrateOneRmFormula(storedOneRmFormula, hydrateOptions);
      hydrateLocale(storedLocale, hydrateOptions);
      hydrateWeekStart(storedWeekStart, hydrateOptions);
      hydrateRestSound(storedRestSound, hydrateOptions);
      hydrateStickyNotes(storedStickyNotes, hydrateOptions);
      hydrateFavourites(storedFavourites, hydrateOptions);
      hydrateExerciseUnits(storedExerciseUnits, hydrateOptions);
      hydrateExerciseGoals(storedExerciseGoals, hydrateOptions);
      hydrateCustomBars(storedCustomBars, hydrateOptions);
      hydrateReminders(storedReminders, hydrateOptions);
    },
    [
      hydrateKey,
      hydrateRpeColumn,
      hydrateDefaultRest,
      hydrateHaptics,
      hydrateOneRmFormula,
      hydrateLocale,
      hydrateWeekStart,
      hydrateRestSound,
      hydrateStickyNotes,
      hydrateFavourites,
      hydrateExerciseUnits,
      hydrateExerciseGoals,
      hydrateCustomBars,
      hydrateReminders,
    ],
  );

  useEffect(() => {
    void readStoredSettings(false)
      .catch(() => {
        // Fallback to default
      })
      .finally(() => setLoading(false));
  }, [readStoredSettings]);

  const reloadFromStore = useCallback(async () => {
    try {
      await readStoredSettings(true);
    } catch (error) {
      // The values on screen stay as they were; the next launch reads storage again.
      reportError(error, { scope: 'settings.reload' });
    }
  }, [readStoredSettings]);

  const setUnit = useCallback(
    async (u: WeightUnit) => {
      const prev = unit;
      const alreadyWritten = markWritten('unit');
      setUnitState(u);
      try {
        await setSetting('unit', u);
      } catch (err: unknown) {
        setUnitState(prev);
        releaseAfterFailure('unit', alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.unit')),
        });
        throw err;
      }
    },
    [unit, notify, t, markWritten, releaseAfterFailure],
  );

  const setGymTrackingEnabled = useCallback(
    async (enabled: boolean) => {
      const previous = gymTrackingEnabled;
      const alreadyWritten = markWritten('gym_tracking_enabled');
      setGymTrackingEnabledState(enabled);
      try {
        await setSetting('gym_tracking_enabled', enabled ? 'true' : 'false');
      } catch (err: unknown) {
        setGymTrackingEnabledState(previous);
        releaseAfterFailure('gym_tracking_enabled', alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.gymTracking')),
        });
        throw err;
      }
    },
    [gymTrackingEnabled, notify, t, markWritten, releaseAfterFailure],
  );

  const setRemoteImagesEnabled = useCallback(
    async (enabled: boolean) => {
      const previous = remoteImagesEnabled;
      const alreadyWritten = markWritten('remote_exercise_images');
      setRemoteImagesEnabledState(enabled);
      try {
        await setSetting('remote_exercise_images', enabled ? 'true' : 'false');
      } catch (err: any) {
        setRemoteImagesEnabledState(previous);
        releaseAfterFailure('remote_exercise_images', alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.photos')),
        });
        throw err;
      }
    },
    [remoteImagesEnabled, notify, t, markWritten, releaseAfterFailure],
  );

  const setTrackingTypesEnabled = useCallback(
    async (enabled: boolean) => {
      const previous = trackingTypesEnabled;
      const alreadyWritten = markWritten(TRACKING_TYPES_ENABLED_KEY);
      setTrackingTypesEnabledState(enabled);
      try {
        await setSetting(TRACKING_TYPES_ENABLED_KEY, enabled ? 'true' : 'false');
      } catch (err: any) {
        setTrackingTypesEnabledState(previous);
        releaseAfterFailure(TRACKING_TYPES_ENABLED_KEY, alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.trackingTypes')),
        });
        throw err;
      }
    },
    [trackingTypesEnabled, notify, t, markWritten, releaseAfterFailure],
  );

  const setOverloadEnabled = useCallback(
    async (enabled: boolean) => {
      const previous = overloadEnabled;
      const alreadyWritten = markWritten(PROGRESSIVE_OVERLOAD_KEY);
      setOverloadEnabledState(enabled);
      try {
        await setSetting(PROGRESSIVE_OVERLOAD_KEY, enabled ? 'true' : 'false');
      } catch (err: any) {
        setOverloadEnabledState(previous);
        releaseAfterFailure(PROGRESSIVE_OVERLOAD_KEY, alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.nextTargets')),
        });
        throw err;
      }
    },
    [overloadEnabled, notify, t, markWritten, releaseAfterFailure],
  );

  const setBodyWeightEnabled = useCallback(
    async (enabled: boolean) => {
      const previous = bodyWeightEnabled;
      const alreadyWritten = markWritten(BODY_WEIGHT_ENABLED_KEY);
      setBodyWeightEnabledState(enabled);
      try {
        await setSetting(BODY_WEIGHT_ENABLED_KEY, enabled ? 'true' : 'false');
      } catch (err: any) {
        setBodyWeightEnabledState(previous);
        releaseAfterFailure(BODY_WEIGHT_ENABLED_KEY, alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.bodyWeight')),
        });
        throw err;
      }
    },
    [bodyWeightEnabled, notify, t, markWritten, releaseAfterFailure],
  );

  const updateRoutinePrograms = useCallback(
    async (change: (programs: RoutinePrograms) => RoutinePrograms) => {
      const previous = routinePrograms;
      let stored = previous;
      try {
        stored = parseRoutinePrograms(await getSetting(ROUTINE_PROGRAMS_KEY));
      } catch {
        // Unreadable or missing stored programs fall back to the in-memory copy.
      }
      const next = change(stored);
      const alreadyWritten = markWritten(ROUTINE_PROGRAMS_KEY);
      setRoutineProgramsState(next);
      try {
        await setSetting(ROUTINE_PROGRAMS_KEY, serializeRoutinePrograms(next));
      } catch (err: any) {
        setRoutineProgramsState(previous);
        releaseAfterFailure(ROUTINE_PROGRAMS_KEY, alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.rotation')),
        });
        throw err;
      }
    },
    [routinePrograms, notify, t, markWritten, releaseAfterFailure],
  );

  const setExerciseTrackingType = useCallback(
    async (exerciseId: string, type: TrackingType) => {
      const previous = trackingTypeOverrides;
      // Start from what is stored, so choices a backup restore merged in since launch are kept.
      let stored = previous;
      try {
        stored = parseTrackingTypeOverrides(await getSetting(EXERCISE_TRACKING_TYPES_KEY));
      } catch {
        // Unreadable or missing overrides fall back to the in-memory copy.
      }
      const next = { ...stored, [exerciseId]: type };
      const alreadyWritten = markWritten(EXERCISE_TRACKING_TYPES_KEY);
      setTrackingTypeOverridesState(next);
      try {
        await setSetting(EXERCISE_TRACKING_TYPES_KEY, serializeTrackingTypeOverrides(next));
      } catch (err: any) {
        setTrackingTypeOverridesState(previous);
        releaseAfterFailure(EXERCISE_TRACKING_TYPES_KEY, alreadyWritten);
        await notify({
          title: t('settings.errorTitle'),
          message: failureText(err, t('settings.failed.exerciseTracking')),
        });
        throw err;
      }
    },
    [trackingTypeOverrides, notify, t, markWritten, releaseAfterFailure],
  );

  const forgetExercise = useCallback(
    async (exerciseId: string) => {
      // One line per per-exercise setting; add new maps here.
      const forgetters: Array<() => Promise<void>> = [
        () => updateStickyNotes(notes => withoutExercise(notes, exerciseId)),
        () => updateFavourites(ids => ids.filter(id => id !== exerciseId)),
        () => updateExerciseUnits(units => withoutExercise(units, exerciseId)),
        () => updateExerciseGoals(goals => withoutExercise(goals, exerciseId)),
        async () => {
          let stored = trackingTypeOverrides;
          try {
            stored = parseTrackingTypeOverrides(await getSetting(EXERCISE_TRACKING_TYPES_KEY));
          } catch {
            // Unreadable or missing overrides fall back to the in-memory copy.
          }
          if (!Object.hasOwn(stored, exerciseId)) return;
          const next = withoutExercise(stored, exerciseId);
          markWritten(EXERCISE_TRACKING_TYPES_KEY);
          setTrackingTypeOverridesState(next);
          await setSetting(EXERCISE_TRACKING_TYPES_KEY, serializeTrackingTypeOverrides(next));
        },
      ];
      let firstFailure: unknown;
      let failed = false;
      for (const forget of forgetters) {
        try {
          await forget();
        } catch (error) {
          if (!failed) firstFailure = error;
          failed = true;
        }
      }
      if (failed) throw firstFailure;
    },
    [
      trackingTypeOverrides,
      markWritten,
      updateStickyNotes,
      updateFavourites,
      updateExerciseUnits,
      updateExerciseGoals,
    ],
  );

  const setHealthSyncEnabled = useCallback(
    async (enabled: boolean) => {
      let alreadyWritten: boolean | null = null;
      try {
        await updateHealthSyncSetting(enabled, healthSyncEnabled, {
          loadProvider: getPlatformHealthProvider,
          persist: value => {
            alreadyWritten = markWritten(HEALTH_SYNC_KEY);
            return setSetting(HEALTH_SYNC_KEY, value ? 'true' : 'false');
          },
          setState: setHealthSyncEnabledState,
          notify,
          t,
          retryPendingHealthSyncs,
          logRetryFailure: error => {
            console.error('Unable to retry pending health syncs', error);
          },
        });
      } catch (error) {
        if (alreadyWritten !== null) releaseAfterFailure(HEALTH_SYNC_KEY, alreadyWritten);
        throw error;
      }
    },
    [healthSyncEnabled, notify, t, markWritten, releaseAfterFailure],
  );

  return (
    <SettingsContext.Provider
      value={{
        unit,
        setUnit,
        gymTrackingEnabled,
        setGymTrackingEnabled,
        healthSyncEnabled,
        setHealthSyncEnabled,
        remoteImagesEnabled,
        setRemoteImagesEnabled,
        trackingTypesEnabled,
        setTrackingTypesEnabled,
        trackingTypeOverrides,
        setExerciseTrackingType,
        overloadEnabled,
        setOverloadEnabled,
        routinePrograms,
        updateRoutinePrograms,
        bodyWeightEnabled,
        setBodyWeightEnabled,
        showRpeColumn: rpeColumn.value,
        setShowRpeColumn: rpeColumn.set,
        defaultRestSeconds: defaultRest.value,
        setDefaultRestSeconds: defaultRest.set,
        hapticsEnabled: haptics.value,
        setHapticsEnabled: haptics.set,
        oneRmFormula: oneRmFormulaSetting.value,
        setOneRmFormula: oneRmFormulaSetting.set,
        weekStart: weekStartSetting.value,
        setWeekStart: weekStartSetting.set,
        localePreference: localeSetting.value,
        setLocalePreference: localeSetting.set,
        restSoundEnabled: restSound.value,
        setRestSoundEnabled: restSound.set,
        stickyNotes: stickyNotesSetting.value,
        setStickyNote,
        favouriteExerciseIds: favouritesSetting.value,
        toggleFavouriteExercise,
        exerciseUnits: exerciseUnitsSetting.value,
        setExerciseUnit,
        exerciseGoals: exerciseGoalsSetting.value,
        setExerciseGoal,
        forgetExercise,
        customBars: customBarsSetting.value,
        updateCustomBars,
        reminderSettings: remindersSetting.value,
        setReminderSettings,
        reminderSyncOutcome,
        reloadFromStore,
        loading,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => useContext(SettingsContext);
