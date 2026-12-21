import fs from 'node:fs';
import path from 'node:path';
import { scanSource } from './i18nGuard';

export const REPO_ROOT = path.resolve(__dirname, '..', '..');

/**
 * Repo-relative files whose text all goes through the catalog. The coverage
 * test scans each one for literal user-visible text.
 */
export const TRANSLATED_FILES: string[] = [
  'App.tsx',
  'src/components/OnboardingModal.tsx',
  'src/hooks/useOnboardingGate.ts',
  'src/workout/onboarding.ts',
  'src/screens/WorkoutScreen.tsx',
  'src/screens/activeWorkout/WorkoutHeader.tsx',
  'src/screens/activeWorkout/WorkoutOptionsMenu.tsx',
  'src/components/RestTimerOverlay.tsx',
  'src/components/ExerciseUnitSheet.tsx',
  'src/components/GoalModal.tsx',
  'src/components/PinnedNoteModal.tsx',
  'src/screens/analytics/StrengthStandardsCard.tsx',
  'src/screens/history/HistoryCalendar.tsx',
  'src/screens/HistoryScreen.tsx',
  'src/screens/history/HistoryCard.tsx',
  'src/screens/history/historyLogic.ts',
  'src/screens/history/useHistoryController.ts',
  'src/screens/history/calendarLogic.ts',
  'src/screens/history/pendingDelete.ts',
  'src/components/WorkoutEditModal.tsx',
  'src/components/WorkoutStartModal.tsx',
  'src/workout/workout-edit.ts',
  'src/screens/ExercisesScreen.tsx',
  'src/components/ExerciseDetailModal.tsx',
  'src/components/ExerciseFilterBar.tsx',
  'src/components/ExerciseListRow.tsx',
  'src/components/ExercisePickerModal.tsx',
  'src/components/ExercisePodiumView.tsx',
  'src/components/ExerciseScopeModal.tsx',
  'src/components/ExerciseNoteInput.tsx',
  'src/components/ExerciseReorderModal.tsx',
  'src/components/ExerciseVisual.tsx',
  'src/components/CustomExerciseModal.tsx',
  'src/workout/exercise-options.ts',
  'src/utils/exercise-ui.ts',
  'src/utils/exercise-sections.ts',
  'src/hooks/useExerciseUsage.ts',
  'src/workout/exercise-prefs.ts',
  'src/utils/exercise-links.ts',
  'src/screens/AnalyticsScreen.tsx',
  'src/screens/analytics/ProgressCharts.tsx',
  'src/screens/analytics/RecordsSection.tsx',
  'src/components/RecordsView.tsx',
  'src/components/ProgressionCurveView.tsx',
  'src/components/BodyWeightCard.tsx',
  'src/components/BodyWeightModal.tsx',
  'src/components/PRBadge.tsx',
  'src/workout/pr.ts',
  'src/workout/progression-metrics.ts',
  'src/workout/body-weight.ts',
  'src/workout/trophy-room.ts',
  'src/workout/strength-standards.ts',
  'src/workout/analytics.ts',
  'src/workout/tracking.ts',
  'src/hooks/useBodyWeightLog.ts',
  'src/hooks/useAnalyticsData.ts',
  'src/hooks/useAnalyticsSnapshot.ts',
  'src/screens/ActiveWorkoutScreen.tsx',
  'src/screens/activeWorkout/activeWorkoutLogic.ts',
  'src/screens/activeWorkout/ExerciseOptionsMenu.tsx',
  'src/screens/activeWorkout/ExerciseStream.tsx',
  'src/screens/activeWorkout/SetOptionsModal.tsx',
  'src/screens/activeWorkout/useActiveWorkoutController.ts',
  'src/components/ActiveExerciseCard.tsx',
  'src/components/ActiveSetRow.tsx',
  'src/components/ActiveWorkoutMiniBar.tsx',
  'src/components/SwipeableSetRow.tsx',
  'src/components/WeightInput.tsx',
  'src/components/RepsInput.tsx',
  'src/components/TrackedValueInput.tsx',
  'src/components/TrackingTypeModal.tsx',
  'src/workout/sets.ts',
  'src/workout/overload.ts',
  'src/workout/session-copy.ts',
  'src/workout/supersets.ts',
  'src/workout/gym-display.ts',
  'src/context/workout/useWorkoutMutations.ts',
  'src/components/WorkoutSummaryModal.tsx',
  'src/components/PRCelebrationToast.tsx',
  'src/components/WarmupModal.tsx',
  'src/components/PlateCalculatorModal.tsx',
  'src/components/BarbellSleeveVisual.tsx',
  'src/components/RestTimeWheelModal.tsx',
  'src/components/SupersetModal.tsx',
  'src/components/WorkoutDurationModal.tsx',
  'src/components/DraftRecoveryModal.tsx',
  'src/components/DraftResumeBanner.tsx',
  'src/components/UndoToast.tsx',
  'src/workout/warmup.ts',
  'src/workout/share-text.ts',
  'src/workout/preferences.ts',
  'src/context/workout/useRestTimerEngine.ts',
  'src/utils/restNotificationContent.ts',
  'src/components/ReminderSettings.tsx',
  'src/hooks/useWorkoutReminderSync.ts',
  'src/utils/workoutReminders.ts',
  'src/utils/workoutReminders.android.ts',
  'src/utils/workoutReminders.ios.ts',
  'src/utils/workoutRemindersAndroid.ts',
  'src/utils/workoutReminders.web.ts',
  'src/utils/workoutReminderSyncer.ts',
  'src/workout/reminders.ts',
  'src/workout/reminderConstants.ts',
  'src/workout/reminderSync.ts',
  'src/utils/restNotifications.web.ts',
  'src/utils/restNotifications.ios.ts',
  'src/utils/calculator.ts',
  'src/screens/workout/RoutineCard.tsx',
  'src/screens/workout/useWorkoutScreenController.ts',
  'src/screens/workout/WeekSummaryCard.tsx',
  'src/screens/workout/workoutScreenLogic.ts',
  'src/components/RoutineEditorModal.tsx',
  'src/components/ProgramCard.tsx',
  'src/components/ProgramEditorModal.tsx',
  'src/components/FolderManageModal.tsx',
  'src/components/GymPickerModal.tsx',
  'src/components/GymProfilesModal.tsx',
  'src/workout/programs.ts',
  'src/workout/gym-profile.ts',
  'src/workout/gym-scope.ts',
  'src/workout/week-summary.ts',
  'src/workout/routine-from-workout.ts',
  'src/components/RoutineImportModal.tsx',
  'src/workout/routine-editor-state.ts',
  'src/hooks/useGymProfiles.ts',
  'src/hooks/useRoutines.ts',
  'src/components/SettingsModal.tsx',
  'src/context/SettingsContext.tsx',
  'src/components/CsvImportModal.tsx',
  'src/hooks/useCsvImportFlow.ts',
  'src/hooks/useBackupTransfer.ts',
  'src/screens/analytics/DataTransferSection.tsx',
  'src/utils/backup.ts',
  'src/utils/restore.ts',
  'src/utils/csvExport.ts',
  'src/utils/export.ts',
  'src/utils/readNativeFile.ts',
  'src/utils/saveBackup.native.ts',
  'src/utils/saveBackup.web.ts',
  'src/utils/saveBackupCommon.ts',
  'src/utils/pickBackup.native.ts',
  'src/utils/pickBackup.web.ts',
  'src/utils/saveTextFile.native.ts',
  'src/utils/saveTextFile.web.ts',
  'src/utils/importer/csv-parser.ts',
  'src/utils/importer/import-planner.ts',
  'src/utils/importer/summary.ts',
  'src/utils/importer/pickCsv.native.ts',
  'src/utils/importer/pickCsv.web.ts',
  'src/health/settings.ts',
  'src/health/sync.ts',
  'src/health/health-connect.ts',
  'src/health/health-connect-payload.ts',
  'src/health/contract.ts',
  'src/health/fingerprint.ts',
  'src/health/healthkit.ts',
  'src/health/healthkit-payload.ts',
  'src/health/index.ts',
  'src/health/index.web.ts',
  'src/health/mapper.ts',
  'src/health/provider.native.ts',
  'src/health/provider.web.ts',
  'src/utils/importer/date-parser.ts',
  'src/utils/importer/tokenizer.ts',
  'src/utils/importer/types.ts',
  'src/utils/importer/index.ts',
  'src/utils/importer/pickCsv.ts',
  'src/utils/pickBackup.ts',
  'src/utils/saveBackup.ts',
  'src/utils/saveTextFile.ts',
  'src/context/usePersistedSetting.ts',
  'src/components/AppErrorBoundary.tsx',
  'src/components/PersistenceErrorBanner.tsx',
  'src/components/ReadOnlyBanner.tsx',
  'src/components/ui.tsx',
  'src/context/DialogContext.tsx',
  'src/context/StorageContext.tsx',
  'src/utils/dialogAction.ts',
  'src/utils/automaticBackup.ts',
  'src/i18n/catalog.ts',
  'src/theme/index.ts',
  'src/components/ConfettiCelebration.tsx',
  'src/components/ExerciseVisualErrorBoundary.tsx',
  'src/components/GlassDock.tsx',
  'src/components/LiveDot.tsx',
  'src/components/MemoizedExerciseVisual.tsx',
  'src/components/RestRing.tsx',
  'src/components/ScrollEdgeFade.tsx',
  'src/components/exercise-assets.ts',
  'src/components/glass/GlassGroup.ios.tsx',
  'src/components/glass/GlassGroup.tsx',
  'src/components/glass/GlassPressable.tsx',
  'src/components/glass/GlassSurface.ios.tsx',
  'src/components/glass/GlassSurface.tsx',
  'src/components/glass/OpticalGlass.tsx',
  'src/components/glass/TravelLens.tsx',
  'src/components/glass/backgroundImage.ts',
  'src/components/glass/backgroundImage.web.ts',
  'src/components/glass/index.ts',
  'src/components/glass/lens.ts',
  'src/components/glass/materials.ts',
  'src/components/glass/refraction.ts',
  'src/components/glass/useAccessibilityPrefs.ts',
  'src/components/glyphs.tsx',
  'src/components/restRing.ts',
  'src/components/setInputHandle.ts',
  'src/components/sheetChrome.ts',
  'src/context/LocaleGate.tsx',
  'src/context/WorkoutContext.tsx',
  'src/context/workout/useDraftRecovery.ts',
  'src/context/workout/useExerciseAccordion.ts',
  'src/context/workout/useGymSwitcher.ts',
  'src/context/workout/useHealthSyncBridge.ts',
  'src/context/workout/useSessionControllerBridge.ts',
  'src/context/workout/useSetStopwatch.ts',
  'src/hooks/useExerciseCatalog.ts',
  'src/hooks/useModalAccessibility.ts',
  'src/hooks/useReloadOnActivate.ts',
  'src/hooks/useRefreshAfterImport.ts',
  'src/hooks/useStableCallback.ts',
  'src/hooks/useTabRetention.ts',
  'src/hooks/useWorkoutHistory.ts',
  'src/i18n/I18nContext.tsx',
  'src/i18n/detectLocale.ts',
  'src/i18n/index.ts',
  'src/i18n/translate.ts',
  'src/navigation/dockInset.ts',
  'src/navigation/tabRoutes.ts',
  'src/navigation/useAndroidBackToWorkout.ts',
  'src/navigation/useWebTabHistory.ts',
  'src/screens/historyStyles.ts',
  'src/screens/workoutStyles.ts',
  'src/theme/fontAssets.ts',
  'src/theme/fontGate.ts',
  'src/theme/fonts.ts',
  'src/theme/motion.ts',
  'src/types/index.ts',
  'src/utils/automaticBackupNames.ts',
  'src/utils/dates.ts',
  'src/utils/debounce.ts',
  'src/utils/errorReporting.ts',
  'src/utils/exactAlarms.android.ts',
  'src/utils/exactAlarms.ts',
  'src/utils/gym-picker.ts',
  'src/utils/gym-restore.ts',
  'src/utils/haptics.ts',
  'src/utils/ids.ts',
  'src/utils/invariant.ts',
  'src/utils/restAlarmAndroid.ts',
  'src/utils/restNotifications.android.ts',
  'src/utils/restNotifications.ts',
  'src/utils/restNotificationsAndroid.ts',
  'src/utils/restSound.ts',
  'src/utils/restSound.web.ts',
  'src/utils/restTimer.ts',
  'src/utils/settings.ts',
  'src/utils/shareText.native.ts',
  'src/utils/shareText.ts',
  'src/utils/shareText.web.ts',
  'src/utils/svgAstCache.ts',
  'src/utils/timer.ts',
  'src/utils/units.ts',
  'src/workout/active-exercises.ts',
  'src/workout/barbell.ts',
  'src/workout/completion.ts',
  'src/workout/duration.ts',
  'src/workout/exercise-detail.ts',
  'src/workout/exercise-history.ts',
  'src/workout/gym-history.ts',
  'src/workout/gym-records.ts',
  'src/workout/gym-session.ts',
  'src/workout/history-summary.ts',
  'src/workout/session.ts',
  'src/workout/set-stopwatch.ts',
  'src/workout/set-undo.ts',
  'src/workout/unitSwitch.ts',
];

export interface Exclusion {
  /** A file, or a directory prefix ending in `/` or `/**`. */
  path: string;
  reason: string;
}

/** Files and directories the guard skips, each with the reason it needs no translation. */
export const UNTRANSLATED_EXCLUSION_LIST: Exclusion[] = [
  {
    path: 'src/workout/routine-import.ts',
    reason:
      'the AI-agent prompt is a file-format specification kept in English for the agent, not shown in the app; every error and warning goes through the translator',
  },
  {
    path: 'src/workout/exercise-ids.ts',
    reason:
      'stored muscle and equipment identifiers and alias tables, saved and compared in English; labels come from exercise-options.ts',
  },
  {
    path: 'src/utils/search.ts',
    reason:
      'search synonyms and ranking tables matched against the English exercise data; no text is shown',
  },
  {
    path: 'src/utils/exercise-media.ts',
    reason:
      'keyword tables that classify English exercise names into illustration templates; the one shown text (the illustration description) goes through the translator',
  },
  {
    path: 'src/screens/activeWorkoutStyles.ts',
    reason:
      'StyleSheet definitions of the logger; its only string the guard sees is a CSS box-shadow value',
  },
  {
    path: 'src/utils/importer/detector.ts',
    reason:
      "column-name signatures of other apps' CSV exports (Hevy, Strong, FitNotes, Lyfta), matched against file headers, and their brand names; the labels of an unknown format are catalog keys",
  },
  {
    path: 'src/utils/importer/exercise-mapper.ts',
    reason:
      'English exercise names, aliases and keyword tables matched against the rows of imported files; no text is shown',
  },
  {
    path: 'src/components/glass/GlassSurface.web.tsx',
    reason: 'the one string the guard sees is the SVG filter primitive name SourceGraphic; no text',
  },
  {
    path: 'src/components/SetBead.tsx',
    reason:
      'drawn set marker with no text; the one string the guard sees is a CSS box-shadow value',
  },
  { path: 'src/i18n/messages/**', reason: 'the message files are the translations' },
  {
    path: 'src/database/',
    reason:
      'storage layer: SQL, table and column names, and the sample routines and default gym stored as user data (not re-translated when the language changes); a failure reaches the person as a translated headline from the UI layer, with the storage message beneath it as detail',
  },
];

/** Plain list of the excluded paths. */
export const UNTRANSLATED_EXCLUSIONS: string[] = UNTRANSLATED_EXCLUSION_LIST.map(e => e.path);

/**
 * Every `.ts` / `.tsx` file under `src/` must be in `TRANSLATED_FILES` or the exclusion list: a
 * new file that is in neither fails `tests/unit/i18n-coverage.test.ts`.
 */
export const ENFORCE_ALL_FILES_TRANSLATED = true;

export function isExcluded(file: string): boolean {
  return UNTRANSLATED_EXCLUSIONS.some(entry =>
    entry.endsWith('/**')
      ? file.startsWith(entry.slice(0, -2))
      : entry.endsWith('/')
        ? file.startsWith(entry)
        : file === entry,
  );
}

function listSources(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(path.join(REPO_ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) listSources(rel, out);
    else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(rel);
  }
}

/**
 * The files in `sources` that are in neither list. A new file must be added to one of them,
 * deliberately, after reading it for text the guard cannot see.
 */
export function unlistedFiles(sources: string[] = listAllSources()): string[] {
  return sources.filter(file => !TRANSLATED_FILES.includes(file) && !isExcluded(file));
}

export function listAllSources(): string[] {
  const all: string[] = [];
  listSources('src', all);
  return all;
}

/**
 * Every `.ts` / `.tsx` file under `src/` that is neither translated nor
 * excluded and still has at least one guard violation, with its violation
 * count, most violations first. Pure-logic files with no human text never appear.
 */
export function untranslatedFiles(): Array<{ file: string; count: number }> {
  const all: string[] = [];
  listSources('src', all);
  return all
    .filter(file => !TRANSLATED_FILES.includes(file) && !isExcluded(file))
    .map(file => ({
      file,
      count: scanSource(file, fs.readFileSync(path.join(REPO_ROOT, file), 'utf8')).length,
    }))
    .filter(entry => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));
}
