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

/**
 * Next stopwatch state after the user pressed the timer button of `target`.
 * Stopping (or switching away) writes max(1, elapsed) for the running set, unless that set
 * no longer exists, in which case the stopwatch is simply dropped.
 */
export function toggleStopwatch(
  current: SetStopwatch | null,
  target: { exerciseId: string; setId: string },
  now: number,
  exercises: ActiveExercise[],
): StopwatchToggleResult {
  const write =
    current && stopwatchTargetExists(current, exercises)
      ? {
          exerciseId: current.exerciseId,
          setId: current.setId,
          durationSeconds: Math.max(1, elapsedSeconds(current, now)),
        }
      : undefined;
  const isSame =
    current !== null && current.exerciseId === target.exerciseId && current.setId === target.setId;
  if (isSame) return { stopwatch: null, write };
  const next = { ...target, startedAt: now };
  return {
    stopwatch: stopwatchTargetExists(next, exercises) ? next : null,
    write,
  };
}
