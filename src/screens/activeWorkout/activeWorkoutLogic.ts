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

/** Width of the stopwatch cell on timed rows; equals the minimum touch target. */
export const STOPWATCH_SLOT_WIDTH = 44;

export interface SetTableLayout {
  /** Width of each distance and time input column. */
  timedInputWidth: number;
  /** Timed rows keep a STOPWATCH_SLOT_WIDTH cell (empty once the set is done), as does the header. */
  stopwatchSlot: boolean;
  /** Whether the inline RPE column is shown. */
  rpeColumn: boolean;
}

/**
 * Column layout shared by the set table header and its rows, so labels and cells line up.
 *
 * Budget on a 360 dp phone: 316 dp inside the card, 314 dp after its borders. Fixed cells are the
 * set badge (38), the completion bead (48) and the value columns; "Previous" gets the rest.
 * Distance + time is the widest case: two narrower 64 dp inputs, the stopwatch slot and no inline
 * RPE column (RPE stays in the set options) leave Previous 56 dp. Time only with RPE leaves 64 dp.
 */
export function setTableLayout(trackingType: TrackingType, showRpeColumn: boolean): SetTableLayout {
  const distanceAndTime = usesDistance(trackingType) && usesDuration(trackingType);
  return {
    timedInputWidth: distanceAndTime ? 64 : 76,
    stopwatchSlot: usesDuration(trackingType),
    rpeColumn: showRpeColumn && !distanceAndTime,
  };
}

/** Bottom offset of the floating logger overlays: above the keyboard, or the default inset. */
export function floatingBaseOffset(keyboardHeight: number): number {
  return keyboardHeight > 0 ? keyboardHeight + 16 : 24;
}

/** Bottom offset of the undo toast: stacked above the rest overlay only while that is on screen. */
export function undoToastOffset(
  baseOffset: number,
  restOverlay: { visible: boolean; height: number; gap: number },
): number {
  return restOverlay.visible ? baseOffset + restOverlay.height + restOverlay.gap : baseOffset;
}
