import { DataSnapshot } from '../../database/contract';
import { validateSnapshotForMerge } from '../../database/snapshot-validation';
import { ActiveExercise, Gym, TrackingType, Workout, WorkoutSet } from '../../types';
import { GYM_COLOR_PALETTE } from '../../workout/gym-profile';
import { DEFAULT_TRACKING_TYPE, exerciseVolumeKg, withTrackingType } from '../../workout/tracking';
import { createScopedId } from '../ids';
import { parseWorkoutCsv } from './csv-parser';
import { englishTranslate, type Translate } from '../../i18n';
import { CsvImportOptions, CsvImportPreview } from './types';

/**
 * Imported sets with a time or distance but no weight or reps came from a timed or cardio
 * exercise, so they keep that type. Everything else imports as weight × reps, as before.
 */
export function inferImportedTrackingType(sets: WorkoutSet[]): TrackingType {
  const hasTimeOrDistance = sets.some(
    set => (set.durationSeconds ?? 0) > 0 || (set.distanceM ?? 0) > 0,
  );
  const hasLoadOrReps = sets.some(set => set.weightKg > 0 || set.reps > 0);
  if (!hasTimeOrDistance || hasLoadOrReps) return DEFAULT_TRACKING_TYPE;
  return sets.some(set => (set.distanceM ?? 0) > 0) ? 'distance_duration' : 'duration';
}

export function computeCsvImportPlan(
  csvText: string,
  existingSnapshot: DataSnapshot,
  options: CsvImportOptions,
  t: Translate = englishTranslate,
): CsvImportPreview {
  const { sessions, detectedFormat, formatLabel, mapper, warnings } = parseWorkoutCsv(
    csvText,
    existingSnapshot.exercises,
    options,
    t,
  );

  const targetGymId =
    options.targetGymId || existingSnapshot.gyms.find(g => g.isDefault)?.id || 'gym-default';
  const skipExisting = options.skipExistingWorkouts !== false;
  const resolveGymId = createImportGymResolver(existingSnapshot.gyms, targetGymId);

  // Build existing start-time index to detect duplicate workouts
  const existingStartTimeSet = new Set(existingSnapshot.workouts.map(w => w.startTime));
  // Names of the workouts stored before this import, by start time. Only these can be an earlier
  // import of a row at its legacy instant; this index never grows while the file is planned.
  const storedNamesByStartTime = new Map<string, Set<string>>();
  for (const workout of existingSnapshot.workouts) {
    const names = storedNamesByStartTime.get(workout.startTime) ?? new Set<string>();
    names.add(workout.name);
    storedNamesByStartTime.set(workout.startTime, names);
  }

  const workoutsToInsert: Workout[] = [];
  let duplicateWorkoutsCount = 0;
  let totalSetsCount = 0;
  let earliestDate: number | null = null;
  let latestDate: number | null = null;

  for (const session of sessions) {
    const sessionTimeMs = Date.parse(session.startTime);
    if (!Number.isNaN(sessionTimeMs)) {
      if (earliestDate === null || sessionTimeMs < earliestDate) earliestDate = sessionTimeMs;
      if (latestDate === null || sessionTimeMs > latestDate) latestDate = sessionTimeMs;
    }

    // Check duplicate. A file imported before wall times were read locally was stored at the
    // legacy instant under the file's workout name; a stored workout with that instant and that
    // name is the earlier import of this row. Rows planned from this file never count here.
    const isDuplicate =
      existingStartTimeSet.has(session.startTime) ||
      (session.legacyStartTime !== undefined &&
        storedNamesByStartTime.get(session.legacyStartTime)?.has(session.name) === true);
    if (isDuplicate) {
      duplicateWorkoutsCount++;
      if (skipExisting) {
        continue;
      }
    }
    existingStartTimeSet.add(session.startTime);

    const workoutId = createScopedId('w');
    let workoutVolumeKg = 0;

    const activeExercises: ActiveExercise[] = [];
    for (const group of session.exerciseGroups) {
      const activeExerciseId = createScopedId('we');
      const sets: WorkoutSet[] = [];

      for (let sIdx = 0; sIdx < group.sets.length; sIdx++) {
        const pSet = group.sets[sIdx];
        const setId = createScopedId('set');
        totalSetsCount++;

        sets.push({
          id: setId,
          setNumber: pSet.setNumber || sIdx + 1,
          type: pSet.type,
          weightKg: pSet.weightKg,
          reps: pSet.reps,
          ...(pSet.durationSeconds !== undefined ? { durationSeconds: pSet.durationSeconds } : {}),
          ...(pSet.distanceM !== undefined ? { distanceM: pSet.distanceM } : {}),
          rpe: pSet.rpe,
          isCompleted: true,
          completedAt: session.startTime,
        });
      }

      const activeExercise = withTrackingType<ActiveExercise>(
        {
          id: activeExerciseId,
          exerciseId: group.matchedExercise.id,
          exercise: group.matchedExercise,
          sets,
          restTimerSeconds: 0,
          notes: group.notes,
        },
        inferImportedTrackingType(sets),
      );
      workoutVolumeKg += exerciseVolumeKg(activeExercise);
      activeExercises.push(activeExercise);
    }

    workoutsToInsert.push({
      id: workoutId,
      name: session.name,
      gymId: resolveGymId(session.gymName),
      startTime: session.startTime,
      endTime: session.endTime,
      durationSeconds: session.durationSeconds,
      totalVolumeKg: Math.round(workoutVolumeKg * 100) / 100,
      exercises: activeExercises,
      notes: session.notes,
    });
  }

  const exerciseAssignments = mapper.getExerciseAssignments();
  const newCustomExercises = mapper
    .getNewlyCreatedExercises()
    .filter(ce => !existingSnapshot.exercises.some(ee => ee.id === ce.id));

  const snapshotToMerge: DataSnapshot = {
    workouts: workoutsToInsert,
    routines: [],
    exercises: newCustomExercises,
    drafts: [],
    settings: {},
    gyms: resolveGymId.newGyms(),
    exerciseGymScopes: [],
  };

  // Validate structural integrity and schema constraints
  validateSnapshotForMerge(snapshotToMerge, existingSnapshot);

  // Build sample preview of up to 5 workouts
  const sampleWorkouts = workoutsToInsert.slice(0, 5).map(w => ({
    name: w.name,
    date: w.startTime.slice(0, 10),
    exerciseCount: w.exercises.length,
    setCount: w.exercises.reduce((acc, ex) => acc + ex.sets.length, 0),
    volumeKg: w.totalVolumeKg,
  }));

  const dateRange =
    earliestDate !== null && latestDate !== null
      ? {
          start: new Date(earliestDate).toISOString().slice(0, 10),
          end: new Date(latestDate).toISOString().slice(0, 10),
        }
      : null;

  const matchedExercisesCount = exerciseAssignments.filter(ea => !ea.isCustom).length;
  const newCustomExercisesCount = exerciseAssignments.filter(ea => ea.isCustom).length;

  return {
    detectedFormat,
    formatLabel,
    totalWorkouts: sessions.length,
    totalSets: totalSetsCount,
    newWorkoutsCount: workoutsToInsert.length,
    duplicateWorkoutsCount,
    matchedExercisesCount,
    newCustomExercisesCount,
    exerciseAssignments,
    dateRange,
    sampleWorkouts,
    snapshotToMerge,
    newGymNames: resolveGymId.newGyms().map(gym => gym.name),
    warnings,
  };
}

const normalizeGymName = (name: string): string => name.trim().toLocaleLowerCase();

/**
 * Maps a file's Gym column to this device's gyms by name, case-insensitively. A name this device
 * does not have becomes a new gym, so machine history from two gyms never lands in one. Rows
 * without a gym go to the gym picked for the import.
 */
export function createImportGymResolver(
  existingGyms: Gym[],
  targetGymId: string,
): ((gymName?: string) => string) & { newGyms: () => Gym[] } {
  const byName = new Map(existingGyms.map(gym => [normalizeGymName(gym.name), gym.id]));
  const created: Gym[] = [];
  const createdAt = new Date().toISOString();
  const resolve = (gymName?: string): string => {
    const trimmed = gymName?.trim().slice(0, 80);
    if (!trimmed) return targetGymId;
    const key = normalizeGymName(trimmed);
    const known = byName.get(key);
    if (known) return known;
    const gym: Gym = {
      id: createScopedId('gym-import'),
      name: trimmed,
      isDefault: false,
      color: GYM_COLOR_PALETTE[(existingGyms.length + created.length) % GYM_COLOR_PALETTE.length],
      createdAt,
    };
    created.push(gym);
    byName.set(key, gym.id);
    return gym.id;
  };
  return Object.assign(resolve, { newGyms: () => [...created] });
}
