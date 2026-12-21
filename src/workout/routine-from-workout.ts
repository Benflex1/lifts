import type { Exercise, Routine, RoutineExercise, Workout, ActiveExercise } from '../types';
import { resolveHistoricalTargetReps } from './sets';

export interface RoutineExerciseInput {
  exerciseId: string;
  targetSets: number;
  targetReps: string;
  restTimerSeconds: number;
  supersetId?: string;
}

export interface RoutineDraft {
  name: string;
  exercises: (RoutineExerciseInput & { exercise: Exercise })[];
}

const FALLBACK_REPS = '10';

/** Most common positive reps; ties go to the higher number. Undefined when no set has reps. */
function mostCommonReps(reps: number[]): number | undefined {
  const counts = new Map<number, number>();
  for (const value of reps) {
    if (Number.isFinite(value) && value > 0) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  let best: number | undefined;
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount || (count === bestCount && best !== undefined && value > best)) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/** A working set is a completed, non-warmup set. */
function completedWorkingSets(ex: ActiveExercise) {
  return ex.sets.filter(set => set.isCompleted && set.type !== 'warmup');
}

/** Routine target sets for an exercise: its completed working sets, at least 1. */
function workingSetCount(ex: ActiveExercise): number {
  return Math.max(1, completedWorkingSets(ex).length);
}

function rowFromExercise(ex: ActiveExercise): RoutineExerciseInput {
  const working = completedWorkingSets(ex);
  const exerciseTarget = ex.targetReps?.trim() ? ex.targetReps : undefined;
  const setTarget = working.find(set => set.targetReps?.trim())?.targetReps;
  const common = mostCommonReps(working.map(set => set.reps));
  const targetReps =
    exerciseTarget || setTarget
      ? resolveHistoricalTargetReps(exerciseTarget, setTarget)
      : common !== undefined
        ? String(common)
        : FALLBACK_REPS;
  return {
    exerciseId: ex.exerciseId,
    targetSets: workingSetCount(ex),
    targetReps,
    restTimerSeconds: ex.restTimerSeconds,
    ...(ex.supersetId ? { supersetId: ex.supersetId } : {}),
  };
}

export function routineExercisesFromWorkout(workout: Workout): RoutineExerciseInput[] {
  return workout.exercises.map(rowFromExercise);
}

/** Editor prefill for "Save as Routine"; rows whose exercise is missing are left out. */
export function buildRoutineDraftFromWorkout(workout: Workout): RoutineDraft {
  return {
    name: workout.name,
    exercises: workout.exercises.flatMap(ex =>
      ex.exercise ? [{ ...rowFromExercise(ex), exercise: ex.exercise }] : [],
    ),
  };
}

/** Per position: index of the first position in the same superset, or -1 when not in one. */
function supersetLayout(ids: (string | undefined)[]): number[] {
  return ids.map(id => (id ? ids.indexOf(id) : -1));
}

interface MatchedExercise {
  ex: ActiveExercise;
  /** The routine row matched by exercise id and occurrence, if any. */
  existing: RoutineExercise | undefined;
  /** No completed working set: a routine exercise in this state counts as unchanged. */
  skipped: boolean;
}

/**
 * The workout's exercises matched to routine rows (by exercise id and occurrence). Exercises the
 * routine does not have and that have no completed set at all are left out.
 */
function matchWorkoutToRoutine(routine: Routine, workout: Workout): MatchedExercise[] {
  const seen = new Map<string, number>();
  return workout.exercises.flatMap(ex => {
    const occurrence = seen.get(ex.exerciseId) ?? 0;
    seen.set(ex.exerciseId, occurrence + 1);
    const existing = routine.exercises.filter(row => row.exerciseId === ex.exerciseId)[occurrence];
    if (!existing && !ex.sets.some(set => set.isCompleted)) return [];
    return [{ ex, existing, skipped: completedWorkingSets(ex).length === 0 }];
  });
}

/**
 * True when exercise order, working set counts or superset grouping differ.
 * Weights, reps, notes, warmups, uncompleted sets and superset id strings are ignored, and so is
 * the set count of a routine exercise that was skipped (no completed working set).
 */
export function routineDiffersFromWorkout(routine: Routine, workout: Workout): boolean {
  const matched = matchWorkoutToRoutine(routine, workout);
  if (routine.exercises.length !== matched.length) return true;
  const sameRows = routine.exercises.every((row, i) => {
    const { ex, skipped } = matched[i];
    return row.exerciseId === ex.exerciseId && (skipped || row.targetSets === workingSetCount(ex));
  });
  if (!sameRows) return true;
  const a = supersetLayout(routine.exercises.map(row => row.supersetId));
  const b = supersetLayout(matched.map(({ ex }) => ex.supersetId));
  return a.some((value, i) => value !== b[i]);
}

/**
 * Routine rows reflecting the workout's structure. Exercises the routine already had keep their
 * target reps and rest timer (matched by exercise id and occurrence), and also their target sets
 * when skipped; new ones take workout values. Untouched new exercises are not added.
 */
export function applyWorkoutToRoutine(routine: Routine, workout: Workout): RoutineExerciseInput[] {
  return matchWorkoutToRoutine(routine, workout).map(({ ex, existing, skipped }) => {
    const derived = rowFromExercise(ex);
    if (!existing) return derived;
    return {
      ...derived,
      ...(skipped ? { targetSets: existing.targetSets } : {}),
      targetReps: existing.targetReps,
      restTimerSeconds: existing.restTimerSeconds,
    };
  });
}

/** Whether the summary shows the "You changed this workout" card. */
export function shouldOfferRoutineUpdate(
  workout: Workout | null,
  routine: Routine | null,
  updated: boolean,
): boolean {
  return (
    !updated &&
    !!workout?.routineId &&
    !!routine &&
    routine.id === workout.routineId &&
    routineDiffersFromWorkout(routine, workout)
  );
}
