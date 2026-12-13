import type { Exercise, Workout, ActiveExercise } from '../types';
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
