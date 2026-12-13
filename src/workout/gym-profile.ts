import { Gym, Workout } from '../types';
import { englishTranslate, type Translate } from '../i18n';

export const GYM_COLOR_PALETTE = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
] as const;
export const DEFAULT_GYM_COLOR = '#3B82F6';
export const DEFAULT_GYM_ID = 'gym-default';

/**
 * A gym or gym-scope input the person can fix. Its message is already in the language the thrower
 * was given, so a screen shows it as is; any other error is a storage failure.
 */
export class GymValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/**
 * The sentence to show for a caught error: a validation error reads as itself, a storage failure
 * as `headline` with the raw message beneath it as detail.
 */
export function gymFailureText(error: unknown, headline: string): string {
  if (error instanceof GymValidationError) return error.message;
  return error instanceof Error && error.message ? `${headline}\n${error.message}` : headline;
}

export function validateGymName(name: string, t: Translate = englishTranslate): string {
  if (typeof name !== 'string') throw new GymValidationError(t('routines.gymError.nameType'));
  const trimmed = name.trim();
  if (!trimmed) throw new GymValidationError(t('routines.gymError.nameEmpty'));
  if ([...trimmed].length > 80) throw new GymValidationError(t('routines.gymError.nameTooLong'));
  return trimmed;
}

export function validateGymColor(color: string, t: Translate = englishTranslate): string {
  if (!(GYM_COLOR_PALETTE as readonly string[]).includes(color))
    throw new GymValidationError(t('routines.gymError.colorInvalid'));
  return color;
}

export function isGymUsedByActiveWorkout(
  gymId: string,
  activeWorkoutGymId?: string | null,
): boolean {
  return Boolean(activeWorkoutGymId) && gymId === activeWorkoutGymId;
}

export function isActiveWorkoutForGym(
  workout: Pick<Workout, 'gymId' | 'endTime'>,
  gymId: string,
): boolean {
  return workout.gymId === gymId && !workout.endTime;
}

export function resolveActiveGymAfterRefresh(
  gyms: readonly Gym[],
  defaultGym: Gym | null,
  activeWorkoutGymId?: string | null,
): Gym | null {
  if (activeWorkoutGymId) {
    return gyms.find(gym => gym.id === activeWorkoutGymId) || null;
  }
  if (defaultGym) {
    return (
      gyms.find(gym => gym.id === defaultGym.id) ||
      gyms.find(gym => gym.isDefault) ||
      gyms[0] ||
      null
    );
  }
  return gyms.find(gym => gym.isDefault) || gyms[0] || null;
}

export function validateGymDeletion(
  gymId: string,
  replacementGymId: string,
  gyms: readonly Gym[],
  activeWorkoutGymId?: string | null,
): void {
  if (gyms.length < 2) throw new Error('at least two gyms must exist before deletion');
  if (!gyms.some(gym => gym.id === gymId)) throw new Error(`unknown gym: ${gymId}`);
  if (isGymUsedByActiveWorkout(gymId, activeWorkoutGymId)) {
    throw new Error('cannot delete the gym used by an active workout');
  }
  if (!replacementGymId || replacementGymId === gymId)
    throw new Error('replacement gym must be different');
  if (!gyms.some(gym => gym.id === replacementGymId))
    throw new Error(`unknown replacement gym: ${replacementGymId}`);
}

export function validateWorkoutGymId(gymId: unknown, gyms: readonly Gym[]): string {
  if (typeof gymId !== 'string' || !gymId.trim()) {
    throw new Error('gym ID cannot be empty');
  }
  if (!gyms.some(gym => gym.id === gymId)) {
    throw new Error(`unknown gym: ${gymId}`);
  }
  return gymId;
}
