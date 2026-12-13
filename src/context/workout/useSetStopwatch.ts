import { useCallback, useEffect, useRef, useState } from 'react';
import type { Workout } from '../../types';
import {
  retainStopwatch,
  type OwnedStopwatch,
  type SetStopwatch,
} from '../../workout/set-stopwatch';

/**
 * ARCH-03: the set stopwatch slot. It lives in the provider, next to the rest timer, so it keeps
 * running while the logger is minimized and unmounted. Deliberately not part of the draft: after
 * an app kill the set is simply unchanged.
 */
export interface SetStopwatchSlot {
  activeStopwatch: SetStopwatch | null;
  /** Replaces the running stopwatch; it belongs to the workout that is active right now. */
  setActiveStopwatch: (next: SetStopwatch | null) => void;
}

export function useSetStopwatch(workout: Workout | null): SetStopwatchSlot {
  const [owned, setOwned] = useState<OwnedStopwatch | null>(null);
  const workoutRef = useRef(workout);
  workoutRef.current = workout;

  const retained = retainStopwatch(owned, workout);
  useEffect(() => {
    if (retained !== owned) setOwned(retained);
  }, [retained, owned]);

  const setActiveStopwatch = useCallback((next: SetStopwatch | null) => {
    const current = workoutRef.current;
    setOwned(next && current ? { workoutId: current.id, stopwatch: next } : null);
  }, []);

  return { activeStopwatch: retained?.stopwatch ?? null, setActiveStopwatch };
}
