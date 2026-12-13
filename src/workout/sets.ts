import { ActiveExercise, WorkoutSet } from '../types';
import { englishTranslate, type Translate } from '../i18n';

export const RPE_CHIPS: (number | null)[] = [null, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

export function resolveRestTimerSeconds(seconds: number | null | undefined): number {
  return seconds ?? 0;
}

/** Label for a rest setting: "Off" for 0, otherwise m:ss. */
export function formatRestSetting(
  seconds: number,
  offLabel: string = englishTranslate('settings.off'),
): string {
  if (seconds <= 0) return offLabel;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function resolveHistoricalTargetReps(
  exerciseTargetReps: string | undefined,
  setTargetReps: string | undefined,
): string {
  if (exerciseTargetReps?.trim()) return exerciseTargetReps;
  if (setTargetReps?.trim()) return setTargetReps;
  return '10';
}

export function validateTargetReps(
  target: string | undefined,
  t: Translate = englishTranslate,
): {
  isValid: boolean;
  error?: string;
} {
  if (!target || typeof target !== 'string' || !target.trim()) {
    return { isValid: false, error: t('logger.validation.targetEmpty') };
  }

  const trimmed = target.trim();

  // AMRAP (case-insensitive)
  if (/^amrap$/i.test(trimmed)) {
    return { isValid: true };
  }

  // Single positive integer: e.g. "5", "10"
  if (/^\d+$/.test(trimmed)) {
    const val = parseInt(trimmed, 10);
    if (val <= 0) {
      return { isValid: false, error: t('logger.validation.targetPositive') };
    }
    if (val > 100) {
      return { isValid: false, error: t('logger.validation.targetMax') };
    }
    return { isValid: true };
  }

  // Range: e.g. "8-12", "6 - 8"
  if (/^\d+\s*-\s*\d+$/.test(trimmed)) {
    const [minStr, maxStr] = trimmed.split('-');
    const min = parseInt(minStr.trim(), 10);
    const max = parseInt(maxStr.trim(), 10);
    if (min <= 0 || max <= 0) {
      return { isValid: false, error: t('logger.validation.rangePositive') };
    }
    if (min > max) {
      return { isValid: false, error: t('logger.validation.rangeOrder') };
    }
    if (max > 100) {
      return { isValid: false, error: t('logger.validation.targetMax') };
    }
    return { isValid: true };
  }

  // Comma-separated list: e.g. "12, 10, 8, 6"
  if (/^\d+(\s*,\s*\d+)+$/.test(trimmed)) {
    const parts = trimmed.split(',').map(p => parseInt(p.trim(), 10));
    for (const num of parts) {
      if (num <= 0) {
        return { isValid: false, error: t('logger.validation.listPositive') };
      }
      if (num > 100) {
        return { isValid: false, error: t('logger.validation.targetMax') };
      }
    }
    return { isValid: true };
  }

  return {
    isValid: false,
    error: t('logger.validation.targetFormat'),
  };
}

export function initialReps(
  target: string | undefined,
  setIndex: number,
  previousReps?: number,
): number {
  if (!target || typeof target !== 'string') {
    return previousReps !== undefined && previousReps > 0 ? previousReps : 10;
  }

  const trimmed = target.trim();
  if (!trimmed) {
    return previousReps !== undefined && previousReps > 0 ? previousReps : 10;
  }

  if (trimmed.toUpperCase() === 'AMRAP') {
    return previousReps !== undefined && previousReps > 0 ? previousReps : 10;
  }

  // Comma-separated list: e.g. "10, 8, 6"
  if (/^\d+(\s*,\s*\d+)+$/.test(trimmed)) {
    const parts = trimmed.split(',').map(p => p.trim());
    const validNumbers = parts.map(p => parseInt(p, 10)).filter(n => !isNaN(n) && n > 0);
    if (validNumbers.length > 0) {
      if (setIndex < validNumbers.length) {
        return validNumbers[setIndex];
      }
      // Repeat final target for sets beyond list
      return validNumbers[validNumbers.length - 1];
    }
  }

  // Range: e.g. "6-8" or "8 - 12"
  if (/^\d+\s*-\s*\d+$/.test(trimmed)) {
    const [lowerStr] = trimmed.split('-');
    const lower = parseInt(lowerStr.trim(), 10);
    if (!isNaN(lower) && lower > 0) {
      return lower;
    }
  }

  // Single fixed numeric target: e.g. "5"
  const single = parseInt(trimmed, 10);
  if (!isNaN(single) && single > 0 && String(single) === trimmed) {
    return single;
  }

  // Unsupported free-form text: falls back to previous reps or 10
  return previousReps !== undefined && previousReps > 0 ? previousReps : 10;
}

export function validateCompletedSet(
  set: WorkoutSet,
  t: Translate = englishTranslate,
): string | null {
  if (typeof set.weightKg !== 'number' || !Number.isFinite(set.weightKg)) {
    return t('common.validation.weightInvalid');
  }
  if (set.weightKg < 0) {
    return t('common.validation.weightNegative');
  }
  if (typeof set.reps !== 'number' || !Number.isFinite(set.reps)) {
    return t('common.validation.repsInvalid');
  }
  if (!Number.isInteger(set.reps)) {
    return t('common.validation.repsWhole');
  }
  if (set.reps <= 0) {
    return t('common.validation.repsPositive');
  }
  return null;
}

export function sanitizeWeightInput(input: string): string {
  // Normalize commas to dots for international keyboard decimal inputs
  let s = input.replace(/,/g, '.');
  // Remove all characters except digits and decimal point
  s = s.replace(/[^0-9.]/g, '');
  // Keep only the first decimal point
  const firstDotIndex = s.indexOf('.');
  if (firstDotIndex !== -1) {
    s = s.slice(0, firstDotIndex + 1) + s.slice(firstDotIndex + 1).replace(/\./g, '');
  }
  return s;
}

export function sanitizeRepsInput(input: string): string {
  // Whole numbers only
  return input.replace(/[^0-9]/g, '');
}

export function moveWorkoutSet(sets: WorkoutSet[], setId: string, direction: -1 | 1): WorkoutSet[] {
  const currentIndex = sets.findIndex(s => s.id === setId);
  const targetIndex = currentIndex + direction;
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= sets.length) {
    return sets;
  }
  const updated = [...sets];
  const [moved] = updated.splice(currentIndex, 1);
  updated.splice(targetIndex, 0, moved);
  return updated.map((s, idx) => ({ ...s, setNumber: idx + 1 }));
}

export interface RemovedSet {
  activeExerciseId: string;
  set: WorkoutSet;
  index: number;
}

const renumber = (sets: WorkoutSet[]): WorkoutSet[] =>
  sets.map((s, idx) => ({ ...s, setNumber: idx + 1 }));

/** Removes a set and renumbers the rest; `removed` carries what `restoreSetAt` needs to undo it. */
export function removeSetAt(
  exercises: ActiveExercise[],
  activeExerciseId: string,
  setId: string,
): { exercises: ActiveExercise[]; removed: RemovedSet | null } {
  const exercise = exercises.find(ex => ex.id === activeExerciseId);
  const index = exercise ? exercise.sets.findIndex(s => s.id === setId) : -1;
  if (!exercise || index < 0) return { exercises, removed: null };
  const removed: RemovedSet = { activeExerciseId, set: exercise.sets[index], index };
  const next = exercises.map(ex =>
    ex.id === activeExerciseId
      ? { ...ex, sets: renumber(ex.sets.filter(s => s.id !== setId)) }
      : ex,
  );
  return { exercises: next, removed };
}

/** Puts a removed set back at its old position (clamped); a no-op if it cannot apply. */
export function restoreSetAt(exercises: ActiveExercise[], removed: RemovedSet): ActiveExercise[] {
  const exercise = exercises.find(ex => ex.id === removed.activeExerciseId);
  if (!exercise || exercise.sets.some(s => s.id === removed.set.id)) return exercises;
  const at = Math.max(0, Math.min(removed.index, exercise.sets.length));
  const sets = [...exercise.sets.slice(0, at), removed.set, ...exercise.sets.slice(at)];
  return exercises.map(ex =>
    ex.id === removed.activeExerciseId ? { ...ex, sets: renumber(sets) } : ex,
  );
}
