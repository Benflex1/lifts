import { isBackupExcludedSetting, isMergedOnRestore, SETTING_MERGERS } from './settings';
import { Store, DataSnapshot, WorkoutDraft } from '../database/contract';
import { parseBackup, BackupV3 } from './backup';
import { Exercise, ExerciseGymScope, Routine, Workout } from '../types';
import { buildGymRestoreMapping, remapGymReferences } from './gym-restore';
import { validateExerciseGymScope } from '../workout/gym-scope';
import { buildDefaultRoutines } from '../database/seedData';
import { getTrackingType } from '../workout/tracking';
import { englishPlural, englishTranslate, type Translate, type TranslatePlural } from '../i18n';

export interface RestorePreview {
  gymsCount: number;
  defaultGymUpdated: boolean;
  scopeOverridesCount: number;
  workoutsCount: number;
  routinesCount: number;
  customExercisesCount: number;
  draftsCount: number;
  newSettingsCount: number;
  skippedWorkoutsCount: number;
  skippedRoutinesCount: number;
}

function isIdenticalExercise(a: Exercise, b: Exercise): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.category === b.category &&
    a.equipment === b.equipment &&
    Boolean(a.isCustom) === Boolean(b.isCustom) &&
    JSON.stringify(a.primaryMuscles || []) === JSON.stringify(b.primaryMuscles || []) &&
    JSON.stringify(a.secondaryMuscles || []) === JSON.stringify(b.secondaryMuscles || []) &&
    JSON.stringify(a.instructions || []) === JSON.stringify(b.instructions || []) &&
    (a.instructionUrl || '') === (b.instructionUrl || '') &&
    (a.instructionUrlType || '') === (b.instructionUrlType || '')
  );
}

function isIdenticalRoutine(a: Routine, b: Routine): boolean {
  if (
    a.id !== b.id ||
    a.name !== b.name ||
    (a.folderName || '') !== (b.folderName || '') ||
    (a.notes || '') !== (b.notes || '')
  ) {
    return false;
  }
  const aEx = a.exercises || [];
  const bEx = b.exercises || [];
  if (aEx.length !== bEx.length) return false;
  for (let i = 0; i < aEx.length; i++) {
    if (
      aEx[i].exerciseId !== bEx[i].exerciseId ||
      aEx[i].targetSets !== bEx[i].targetSets ||
      aEx[i].targetReps !== bEx[i].targetReps ||
      (aEx[i].restTimerSeconds ?? 0) !== (bEx[i].restTimerSeconds ?? 0) ||
      (aEx[i].orderIndex ?? i) !== (bEx[i].orderIndex ?? i)
    ) {
      return false;
    }
  }
  return true;
}

function isIdenticalScope(a: ExerciseGymScope, b: ExerciseGymScope): boolean {
  return (
    a.exerciseId === b.exerciseId &&
    a.scopeType === b.scopeType &&
    JSON.stringify([...(a.linkedGymIds || [])].sort()) ===
      JSON.stringify([...(b.linkedGymIds || [])].sort())
  );
}

function isIdenticalWorkout(a: Workout, b: Workout): boolean {
  if (
    a.id !== b.id ||
    a.gymId !== b.gymId ||
    (a.routineId || '') !== (b.routineId || '') ||
    a.name !== b.name ||
    a.startTime !== b.startTime ||
    (a.endTime || '') !== (b.endTime || '') ||
    (a.durationSeconds ?? 0) !== (b.durationSeconds ?? 0) ||
    Math.round((a.totalVolumeKg || 0) * 100) !== Math.round((b.totalVolumeKg || 0) * 100) ||
    (a.notes || '') !== (b.notes || '')
  ) {
    return false;
  }
  const aEx = a.exercises || [];
  const bEx = b.exercises || [];
  if (aEx.length !== bEx.length) return false;
  for (let i = 0; i < aEx.length; i++) {
    if (
      aEx[i].exerciseId !== bEx[i].exerciseId ||
      (aEx[i].notes || '') !== (bEx[i].notes || '') ||
      (aEx[i].restTimerSeconds ?? 0) !== (bEx[i].restTimerSeconds ?? 0) ||
      (aEx[i].targetReps || '') !== (bEx[i].targetReps || '') ||
      getTrackingType(aEx[i]) !== getTrackingType(bEx[i])
    ) {
      return false;
    }
    const aSets = aEx[i].sets || [];
    const bSets = bEx[i].sets || [];
    if (aSets.length !== bSets.length) return false;
    for (let j = 0; j < aSets.length; j++) {
      if (
        aSets[j].setNumber !== bSets[j].setNumber ||
        aSets[j].type !== bSets[j].type ||
        aSets[j].weightKg !== bSets[j].weightKg ||
        aSets[j].reps !== bSets[j].reps ||
        (aSets[j].durationSeconds ?? null) !== (bSets[j].durationSeconds ?? null) ||
        (aSets[j].distanceM ?? null) !== (bSets[j].distanceM ?? null) ||
        (aSets[j].rpe ?? null) !== (bSets[j].rpe ?? null) ||
        Boolean(aSets[j].isCompleted) !== Boolean(bSets[j].isCompleted) ||
        (aSets[j].completedAt || '') !== (bSets[j].completedAt || '')
      ) {
        return false;
      }
    }
  }
  return true;
}

function isIdenticalDraft(a: WorkoutDraft, b: WorkoutDraft): boolean {
  if (a.workout.id !== b.workout.id) return false;
  if (!isIdenticalWorkout(a.workout, b.workout)) return false;
  if ((a.savedAt || '') !== (b.savedAt || '')) return false;
  if ((a.revision ?? 0) !== (b.revision ?? 0)) return false;

  const aHasTimer = Boolean(a.restTimer);
  const bHasTimer = Boolean(b.restTimer);
  if (aHasTimer !== bHasTimer) return false;
  if (aHasTimer && bHasTimer) {
    if (
      a.restTimer!.endsAt !== b.restTimer!.endsAt ||
      a.restTimer!.totalSeconds !== b.restTimer!.totalSeconds
    ) {
      return false;
    }
  }
  return true;
}

// Built-in routines the user never edited on this device are replaced by the
// backup's version instead of being treated as a conflict.
function isUntouchedSeedRoutine(routine: Routine): boolean {
  const seed = buildDefaultRoutines().find(candidate => candidate.id === routine.id);
  return Boolean(seed && isIdenticalRoutine(seed, routine));
}

/** The confirmation text of a restore: one line per kind of data, then the question. */
export function restoreSummaryText(
  preview: RestorePreview,
  t: Translate = englishTranslate,
  tn: TranslatePlural = englishPlural,
): string {
  const lines = [
    tn('data.restore.gyms', preview.gymsCount),
    ...(preview.defaultGymUpdated ? [t('data.restore.defaultGym')] : []),
    tn('data.restore.scopes', preview.scopeOverridesCount),
    tn('data.restore.workouts', preview.workoutsCount, { skipped: preview.skippedWorkoutsCount }),
    tn('data.restore.routines', preview.routinesCount, { skipped: preview.skippedRoutinesCount }),
    tn('data.restore.exercises', preview.customExercisesCount),
    tn('data.restore.drafts', preview.draftsCount),
    tn('data.restore.settings', preview.newSettingsCount),
  ];
  return `${t('data.restore.summaryHeader')}\n${lines.join('\n')}\n\n${t('data.restore.proceed')}`;
}

export async function computeRestorePlan(
  backup: BackupV3,
  store: Store,
  t: Translate = englishTranslate,
): Promise<{ snapshotToMerge: DataSnapshot; preview: RestorePreview }> {
  const existing = await store.readSnapshot();

  const gymMapping = buildGymRestoreMapping(backup.gyms, existing.gyms);
  const remappedBackup = remapGymReferences(backup, gymMapping.idMap);
  const knownGymIds = new Set([
    ...existing.gyms.map(gym => gym.id),
    ...gymMapping.gymsToInsert.map(gym => gym.id),
  ]);
  for (const workout of remappedBackup.workouts) {
    if (!knownGymIds.has(workout.gymId)) {
      throw new Error(`Workout references missing gym: ${workout.gymId}`);
    }
  }
  for (const draft of remappedBackup.drafts) {
    if (!knownGymIds.has(draft.workout.gymId)) {
      throw new Error(`Draft references missing gym: ${draft.workout.gymId}`);
    }
  }

  const existingScopes = new Map(
    existing.exerciseGymScopes.map(scope => [scope.exerciseId, scope]),
  );
  const scopesToInsert: ExerciseGymScope[] = [];
  for (const scope of remappedBackup.exerciseGymScopes) {
    validateExerciseGymScope(scope, knownGymIds, t);
    const existingScope = existingScopes.get(scope.exerciseId);
    if (existingScope) {
      if (!isIdenticalScope(scope, existingScope)) {
        throw new Error(`Conflicting exercise gym scope: ${scope.exerciseId}`);
      }
    } else {
      scopesToInsert.push(scope);
    }
  }

  const existingWorkouts = new Map(existing.workouts.map(w => [w.id, w]));
  const existingRoutines = new Map(existing.routines.map(r => [r.id, r]));
  const existingExercises = new Map(existing.exercises.map(e => [e.id, e]));
  const existingDrafts = new Map(existing.drafts.map(d => [d.workout.id, d]));

  const workoutsToInsert: Workout[] = [];
  let skippedWorkoutsCount = 0;
  for (const w of remappedBackup.workouts) {
    const exW = existingWorkouts.get(w.id);
    if (exW) {
      if (isIdenticalWorkout(w, exW)) {
        skippedWorkoutsCount++;
      } else {
        throw new Error(
          `Conflicting workout ID: ${w.id} ("${w.name}") already exists with different data`,
        );
      }
    } else {
      workoutsToInsert.push(w);
    }
  }

  const routinesToInsert: Routine[] = [];
  let skippedRoutinesCount = 0;
  for (const r of remappedBackup.routines) {
    const exR = existingRoutines.get(r.id);
    if (exR) {
      if (isIdenticalRoutine(r, exR)) {
        skippedRoutinesCount++;
      } else if (isUntouchedSeedRoutine(exR)) {
        routinesToInsert.push(r);
      } else {
        throw new Error(
          `Conflicting routine ID: ${r.id} ("${r.name}") already exists with different data`,
        );
      }
    } else {
      routinesToInsert.push(r);
    }
  }

  const exercisesToInsert: Exercise[] = [];
  for (const ex of remappedBackup.exercises) {
    const exE = existingExercises.get(ex.id);
    if (exE) {
      if (!isIdenticalExercise(ex, exE)) {
        throw new Error(
          `Conflicting exercise ID: ${ex.id} ("${ex.name}") already exists with different data`,
        );
      }
    } else {
      exercisesToInsert.push(ex);
    }
  }

  const draftsToInsert: WorkoutDraft[] = [];
  for (const d of remappedBackup.drafts) {
    const exD = existingDrafts.get(d.workout.id);
    if (exD) {
      if (!isIdenticalDraft(d, exD)) {
        throw new Error(
          `Conflicting draft ID: ${d.workout.id} ("${d.workout.name}") already exists with different data`,
        );
      }
    } else {
      draftsToInsert.push(d);
    }
  }

  // Preserve existing settings, import only missing setting keys
  const settingsToInsert: Record<string, string> = {};
  let newSettingsCount = 0;
  for (const [k, v] of Object.entries(remappedBackup.settings || {})) {
    if (isBackupExcludedSetting(k)) continue;
    if (!Object.hasOwn(existing.settings, k)) {
      settingsToInsert[k] = v;
      newSettingsCount++;
    } else if (isMergedOnRestore(k)) {
      // Per-exercise choices, per-folder rotations and per-day weigh-ins merge, with this device's winning.
      const merged = SETTING_MERGERS[k](existing.settings[k], v);
      if (merged !== existing.settings[k]) {
        settingsToInsert[k] = merged;
        newSettingsCount++;
      }
    }
  }

  const snapshotToMerge: DataSnapshot = {
    exercises: exercisesToInsert,
    routines: routinesToInsert,
    workouts: workoutsToInsert,
    drafts: draftsToInsert,
    settings: settingsToInsert,
    gyms: gymMapping.defaultGymUpdate
      ? [gymMapping.defaultGymUpdate, ...gymMapping.gymsToInsert]
      : gymMapping.gymsToInsert,
    exerciseGymScopes: scopesToInsert,
  };

  const preview: RestorePreview = {
    gymsCount: gymMapping.gymsToInsert.length,
    defaultGymUpdated: Boolean(gymMapping.defaultGymUpdate),
    scopeOverridesCount: scopesToInsert.length,
    workoutsCount: workoutsToInsert.length,
    routinesCount: routinesToInsert.length,
    customExercisesCount: exercisesToInsert.filter(e => e.isCustom).length,
    draftsCount: draftsToInsert.length,
    newSettingsCount,
    skippedWorkoutsCount,
    skippedRoutinesCount,
  };

  return { snapshotToMerge, preview };
}

export async function restoreBackup(
  json: string,
  store: Store,
  t: Translate = englishTranslate,
): Promise<void> {
  const backup = parseBackup(json, t);
  const { snapshotToMerge } = await computeRestorePlan(backup, store, t);
  await store.mergeSnapshot(snapshotToMerge);
}
