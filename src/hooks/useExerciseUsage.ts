import { useCallback, useEffect, useRef, useState } from 'react';
import { getExerciseUsage } from '../database/db';
import { reportError } from '../utils/errorReporting';
import type { ExerciseUsage } from '../utils/exercise-sections';

/**
 * Loads per-exercise usage for the "Recent" section. Loads once when `active` turns true (and
 * whenever `reload` is called), never per keystroke. A failed load is reported and leaves usage
 * empty, so the list simply has no recents.
 */
export function useExerciseUsage(active: boolean): {
  usage: ExerciseUsage;
  reload: () => Promise<void>;
} {
  const [usage, setUsage] = useState<ExerciseUsage>({});
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++requestRef.current;
    try {
      const next = await getExerciseUsage();
      if (requestId === requestRef.current) setUsage(next);
    } catch (e) {
      reportError(e, { scope: 'exercises.usage' });
      if (requestId === requestRef.current) setUsage({});
    }
  }, []);

  useEffect(() => {
    if (active) void reload();
  }, [active, reload]);

  return { usage, reload };
}
