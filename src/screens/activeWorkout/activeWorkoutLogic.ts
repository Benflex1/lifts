import { ActiveExercise, Gym, TrackingType, WorkoutSet } from '../../types';
import { WeightUnit, displayToKg, kgToDisplay } from '../../utils/units';
import { getDefaultIncrement, roundToIncrement } from '../../workout/warmup';
import {
  getTrackingType,
  setVolumeKg,
  usesDistance,
  usesDuration,
  usesReps,
  usesWeight,
} from '../../workout/tracking';

/**
 * ARCH-01: pure helpers backing the active-workout screen. Kept free of React so the derived
 * values and suggestions they produce are directly testable.
 */

export interface LiveSetStats {
  liveVolume: number;
  completedSetsCount: number;
  totalSetsCount: number;
}

export function computeLiveSetStats(exercises: ActiveExercise[]): LiveSetStats {
  let volume = 0;
  let completed = 0;
  let total = 0;

  for (const ex of exercises) {
    const trackingType = getTrackingType(ex);
    for (const s of ex.sets) {
      total++;
      if (s.isCompleted) {
        volume += setVolumeKg(s, trackingType);
        completed++;
      }
    }
  }

  return { liveVolume: volume, completedSetsCount: completed, totalSetsCount: total };
}

/** All completed set IDs in the workout, used to detect freshly completed sets. */
export function getCompletedSetIds(exercises: ActiveExercise[]): Set<string> {
  const completedIds = new Set<string>();
  for (const ex of exercises) {
    for (const s of ex.sets) {
      if (s.isCompleted) {
        completedIds.add(s.id);
      }
    }
  }
  return completedIds;
}

/** The active gym when selected, else the workout's gym from the loaded list. */
export function resolveDisplayedActiveGym(
  activeGym: Gym | null,
  gyms: Gym[],
  workoutGymId: string | undefined,
): Gym | null {
  return activeGym || gyms.find(gym => gym.id === workoutGymId) || null;
}

/** Nearest preceding set that is a weighted working set (skips warmups and unweighted sets). */
export function findPreviousWorkingSet(
  sets: WorkoutSet[],
  setIndex: number,
): WorkoutSet | undefined {
  return sets
    .slice(0, setIndex)
    .reverse()
    .find(s => s.type !== 'warmup' && s.weightKg > 0);
}

/** The 20/25/30 % drop-set weight suggestions derived from a working set. */
export function computeDropSetSuggestions(
  previousWorkingSet: WorkoutSet,
  unit: WeightUnit,
): { pct: number; kg: number }[] {
  const inc = getDefaultIncrement(unit);
  const prevDisplay = kgToDisplay(previousWorkingSet.weightKg, unit);
  return [
    { pct: 20, kg: displayToKg(roundToIncrement(prevDisplay * 0.8, inc), unit) },
    { pct: 25, kg: displayToKg(roundToIncrement(prevDisplay * 0.75, inc), unit) },
    { pct: 30, kg: displayToKg(roundToIncrement(prevDisplay * 0.7, inc), unit) },
  ];
}

export function isMoveUpDisabled(index: number): boolean {
  return index <= 0;
}

export function isMoveDownDisabled(index: number, exerciseCount: number): boolean {
  return index < 0 || index >= exerciseCount - 1;
}

export type SetField = 'weight' | 'reps' | 'distance' | 'duration';

/** The input fields a set shows for a tracking type, in tab order. */
function setFieldsFor(trackingType: TrackingType): SetField[] {
  const fields: SetField[] = [];
  if (usesWeight(trackingType)) fields.push('weight');
  if (usesReps(trackingType)) fields.push('reps');
  if (usesDistance(trackingType)) fields.push('distance');
  if (usesDuration(trackingType)) fields.push('duration');
  return fields;
}

/** What Enter does in a set field: move on, or finish the set from its last field. */
export function nextSubmitAction(
  field: SetField,
  trackingType: TrackingType,
  isCompleted: boolean,
): 'focus-next' | 'complete' | 'none' {
  const fields = setFieldsFor(trackingType);
  if (fields.indexOf(field) < fields.length - 1) return 'focus-next';
  return isCompleted ? 'none' : 'complete';
}

/** The field that follows `field` in the set row, if there is one. */
export function nextSetField(field: SetField, trackingType: TrackingType): SetField | undefined {
  const fields = setFieldsFor(trackingType);
  return fields[fields.indexOf(field) + 1];
}
