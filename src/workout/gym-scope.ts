import { Exercise, ExerciseGymScope, ExerciseScopeType } from '../types';
import { englishTranslate, type Translate } from '../i18n';
import { GymValidationError } from './gym-profile';

const GYM_SPECIFIC_EQUIPMENT = new Set(['machine', 'cable']);

export function defaultScopeForEquipment(equipment: string): ExerciseScopeType {
  return GYM_SPECIFIC_EQUIPMENT.has(equipment.trim().toLowerCase()) ? 'gym_specific' : 'global';
}

export function resolveExerciseScope(
  exercise: Exercise,
  override?: ExerciseGymScope,
): ExerciseScopeType {
  return override?.scopeType ?? defaultScopeForEquipment(exercise.equipment);
}

export function getAllowedGymIds(
  exercise: Exercise,
  override: ExerciseGymScope | undefined,
  currentGymId: string,
): Set<string> | null {
  const scope = resolveExerciseScope(exercise, override);
  if (scope === 'global') return null;
  if (scope === 'gym_specific') return new Set([currentGymId]);
  return new Set(override?.linkedGymIds ?? []);
}

export function validateExerciseGymScope(
  scope: ExerciseGymScope,
  knownGymIds: ReadonlySet<string>,
  t: Translate = englishTranslate,
): void {
  if (!scope.exerciseId.trim()) throw new GymValidationError(t('routines.scopeError.idEmpty'));
  if (!['global', 'gym_specific', 'linked_group'].includes(scope.scopeType)) {
    throw new GymValidationError(t('routines.scopeError.typeInvalid', { type: scope.scopeType }));
  }
  const linkedGymIds = scope.linkedGymIds ?? [];
  if (scope.scopeType !== 'linked_group' && linkedGymIds.length > 0) {
    throw new GymValidationError(t('routines.scopeError.linkedNotAllowed'));
  }
  if (scope.scopeType === 'linked_group') {
    if (linkedGymIds.length < 2) throw new GymValidationError(t('routines.scopeError.linkedMin'));
    if (new Set(linkedGymIds).size !== linkedGymIds.length)
      throw new GymValidationError(t('routines.scopeError.linkedDuplicate'));
    for (const gymId of linkedGymIds) {
      if (!knownGymIds.has(gymId)) {
        throw new GymValidationError(t('routines.scopeError.gymUnknown', { id: gymId }));
      }
    }
  }
}
