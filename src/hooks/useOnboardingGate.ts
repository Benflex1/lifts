import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStorage } from '../context/StorageContext';
import { useWorkout } from '../context/WorkoutContext';
import { getSetting, getStore, setSetting } from '../database/db';
import { reportError } from '../utils/errorReporting';
import { decideOnboarding, ONBOARDING_COMPLETED_KEY } from '../workout/onboarding';

/**
 * Decides once per launch whether the welcome flow opens. It waits until settings and storage have
 * loaded (never decides on default values), writes the flag for an install that already has
 * workouts, and keeps the flow hidden while a workout runs or the draft recovery UI is up.
 */
export function useOnboardingGate(): { visible: boolean; finish: () => void } {
  const { loading: settingsLoading } = useSettings();
  const { isReady, isReadOnly } = useStorage();
  const { isWorkingOut, availableDrafts, isDraftModalOpen } = useWorkout();
  const [open, setOpen] = useState(false);
  const decided = useRef(false);
  // The decision awaits the store; it must look at the state of that moment, not of the render it began in.
  const live = useRef({ isWorkingOut, draftCount: availableDrafts.length });
  live.current = { isWorkingOut, draftCount: availableDrafts.length };

  useEffect(() => {
    if (settingsLoading || !isReady || isReadOnly || decided.current) return;
    decided.current = true;
    void (async () => {
      try {
        const store = await getStore();
        const [completedFlag, usage, drafts] = await Promise.all([
          getSetting(ONBOARDING_COMPLETED_KEY),
          store.getExerciseUsage(),
          store.getWorkoutDrafts(),
        ]);
        const decision = decideOnboarding({
          completedFlag,
          // Any exercise used in a completed workout means history exists; its highest count is a lower bound.
          workoutCount: Object.values(usage).reduce(
            (most, entry) => Math.max(most, entry.count),
            0,
          ),
          draftCount: Math.max(drafts.length, live.current.draftCount),
        });
        if (decision === 'mark-completed') await setSetting(ONBOARDING_COMPLETED_KEY, 'true');
        if (decision === 'show' && !live.current.isWorkingOut) setOpen(true);
      } catch (error) {
        reportError(error, { scope: 'onboarding.gate' });
      }
    })();
  }, [settingsLoading, isReady, isReadOnly]);

  return {
    visible: open && !isWorkingOut && availableDrafts.length === 0 && !isDraftModalOpen,
    finish: () => setOpen(false),
  };
}
