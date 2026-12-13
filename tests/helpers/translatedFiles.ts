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
  'src/utils/automaticBackup.ts',
];

export interface Exclusion {
  /** A file, or a directory prefix ending in `/` or `/**`. */
  path: string;
  reason: string;
}

/** Files and directories the guard skips, each with the reason it needs no translation. */
export const UNTRANSLATED_EXCLUSION_LIST: Exclusion[] = [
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
  { path: 'src/components/glass/**', reason: 'glass kit: surfaces and chrome, no text' },
  { path: 'src/components/glyphs.tsx', reason: 'drawn icons, no text' },
  { path: 'src/components/SetBead.tsx', reason: 'drawn set marker, no text' },
  { path: 'src/components/LiveDot.tsx', reason: 'animated dot, no text' },
  { path: 'src/components/RestRing.tsx', reason: 'drawn progress ring, no text' },
  { path: 'src/components/ScrollEdgeFade.tsx', reason: 'gradient overlay, no text' },
  { path: 'src/components/ConfettiCelebration.tsx', reason: 'particle animation, no text' },
  { path: 'src/i18n/messages/**', reason: 'the message files are the translations' },
  { path: 'src/i18n/catalog.ts', reason: 'merges the message files' },
  {
    path: 'src/database/',
    reason: 'storage layer and SQL; user-facing failure text is produced by the UI layer',
  },
];

/** Plain list of the excluded paths. */
export const UNTRANSLATED_EXCLUSIONS: string[] = UNTRANSLATED_EXCLUSION_LIST.map(e => e.path);

/**
 * Flip to `true` once every screen is translated: the "files still to
 * translate" test then fails while any in-scope file under `src/` has a violation.
 */
export const ENFORCE_ALL_FILES_TRANSLATED = false;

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
