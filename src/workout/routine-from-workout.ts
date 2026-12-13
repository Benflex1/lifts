import type { Exercise, Routine, Workout, ActiveExercise } from '../types';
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

function rowFromExercise(ex: ActiveExercise): RoutineExerciseInput {
  const working = ex.sets.filter(set => set.type !== 'warmup');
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
    targetSets: Math.max(1, working.length),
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

function workingSetCount(ex: ActiveExercise): number {
  return Math.max(1, ex.sets.filter(set => set.type !== 'warmup').length);
}

/**
 * True when exercise order, working set counts or superset grouping differ.
 * Weights, reps, notes, warmups and superset id strings are ignored.
 */
export function routineDiffersFromWorkout(routine: Routine, workout: Workout): boolean {
  if (routine.exercises.length !== workout.exercises.length) return true;
  const sameRows = routine.exercises.every((row, i) => {
    const ex = workout.exercises[i];
    return row.exerciseId === ex.exerciseId && row.targetSets === workingSetCount(ex);
  });
  if (!sameRows) return true;
  const a = supersetLayout(routine.exercises.map(row => row.supersetId));
  const b = supersetLayout(workout.exercises.map(ex => ex.supersetId));
  return a.some((value, i) => value !== b[i]);
}

/**
 * Routine rows reflecting the workout's structure. Exercises the routine already had keep their
 * target reps and rest timer (matched by exercise id and occurrence); new ones take workout values.
 */
export function applyWorkoutToRoutine(routine: Routine, workout: Workout): RoutineExerciseInput[] {
  const seen = new Map<string, number>();
  return routineExercisesFromWorkout(workout).map(derived => {
    const occurrence = seen.get(derived.exerciseId) ?? 0;
    seen.set(derived.exerciseId, occurrence + 1);
    const existing = routine.exercises.filter(row => row.exerciseId === derived.exerciseId)[
      occurrence
    ];
    if (!existing) return derived;
    return {
      ...derived,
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
