import type { ActiveExercise } from '../types';

/** The one running stopwatch. `exerciseId` is the active-exercise instance id. */
export interface SetStopwatch {
  exerciseId: string;
  setId: string;
  startedAt: number;
}

export interface StopwatchWrite {
  exerciseId: string;
  setId: string;
  durationSeconds: number;
}

export interface StopwatchToggleResult {
  stopwatch: SetStopwatch | null;
  /** Duration to store on the set the previous stopwatch was running for. */
  write?: StopwatchWrite;
}

/** Whole seconds since the stopwatch started, never negative. */
export function elapsedSeconds(stopwatch: SetStopwatch, now: number): number {
  return Math.max(0, Math.floor((now - stopwatch.startedAt) / 1000));
}

export function stopwatchTargetExists(
  stopwatch: SetStopwatch,
  exercises: ActiveExercise[],
): boolean {
  return exercises.some(
    exercise =>
      exercise.id === stopwatch.exerciseId && exercise.sets.some(set => set.id === stopwatch.setId),
  );
}

/** The running stopwatch together with the workout it was started in. */
export interface OwnedStopwatch {
  workoutId: string;
  stopwatch: SetStopwatch;
}

/**
 * Whether the stopwatch outlives a change of the active workout. Minimizing the logger leaves the
 * workout as it is, so the stopwatch keeps running. It is dropped, without writing, once the
 * workout is finished or discarded (`workout` is null), replaced by another workout, or its set or
 * exercise is gone. Returns `owned` itself while it is kept.
 */
export function retainStopwatch(
  owned: OwnedStopwatch | null,
  workout: { id: string; exercises: ActiveExercise[] } | null,
): OwnedStopwatch | null {
  if (!owned || !workout || owned.workoutId !== workout.id) return null;
  return stopwatchTargetExists(owned.stopwatch, workout.exercises) ? owned : null;
}

/** The write that stopping `stopwatch` at `now` produces: max(1, elapsed) seconds. */
function stopWrite(stopwatch: SetStopwatch, now: number): StopwatchWrite {
  return {
    exerciseId: stopwatch.exerciseId,
    setId: stopwatch.setId,
    durationSeconds: Math.max(1, elapsedSeconds(stopwatch, now)),
  };
}

/** True when the stopwatch's set still exists and is not yet completed. */
function targetIsOpen(stopwatch: SetStopwatch, exercises: ActiveExercise[]): boolean {
  const set = exercises
    .find(exercise => exercise.id === stopwatch.exerciseId)
    ?.sets.find(candidate => candidate.id === stopwatch.setId);
  return set !== undefined && !set.isCompleted;
}

/**
 * Next stopwatch state after the user pressed the timer button of `target`.
 * Stopping (or switching away) writes max(1, elapsed) for the running set, unless that set
 * no longer exists or is already completed, in which case the stopwatch is simply dropped.
 */
export function toggleStopwatch(
  current: SetStopwatch | null,
  target: { exerciseId: string; setId: string },
  now: number,
  exercises: ActiveExercise[],
): StopwatchToggleResult {
  const write = current && targetIsOpen(current, exercises) ? stopWrite(current, now) : undefined;
  const isSame =
    current !== null && current.exerciseId === target.exerciseId && current.setId === target.setId;
  if (isSame) return { stopwatch: null, write };
  const next = { ...target, startedAt: now };
  return {
    stopwatch: stopwatchTargetExists(next, exercises) ? next : null,
    write,
  };
}

/**
 * Called when a set's completion is toggled. If that set owns the running stopwatch, the
 * stopwatch stops and its time is written so completion validation sees it.
 */
export function stopForCompletion(
  current: SetStopwatch | null,
  exerciseId: string,
  setId: string,
  now: number,
): StopwatchToggleResult {
  if (!current || current.exerciseId !== exerciseId || current.setId !== setId) {
    return { stopwatch: current };
  }
  return { stopwatch: null, write: stopWrite(current, now) };
}
