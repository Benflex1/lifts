import type { Exercise, Routine } from '../types';
import type { RoutineDraft } from './routine-from-workout';

export interface RoutineDraftExercise {
  id: string;
  exercise: Exercise;
  targetSets: number;
  targetReps: string;
  restTimerSeconds: number;
  supersetId?: string;
}

export interface RoutineEditorStart {
  name: string;
  folderName: string;
  notes: string;
  exercises: RoutineDraftExercise[];
}

/** Starting state of the routine editor. An edited routine wins; the draft is only for new ones. */
export function resolveRoutineEditorStart(
  routineToEdit: Routine | null | undefined,
  initialDraft: RoutineDraft | undefined,
  makeId: (index: number) => string,
): RoutineEditorStart {
  if (routineToEdit) {
    return {
      name: routineToEdit.name,
      folderName: routineToEdit.folderName || '',
      notes: routineToEdit.notes || '',
      exercises: routineToEdit.exercises.map((e, idx) => ({
        id: e.id || makeId(idx),
        exercise: e.exercise,
        targetSets: e.targetSets,
        targetReps: e.targetReps,
        restTimerSeconds: e.restTimerSeconds,
        supersetId: e.supersetId,
      })),
    };
  }
  return {
    name: initialDraft?.name ?? '',
    folderName: '',
    notes: '',
    exercises: (initialDraft?.exercises ?? []).map((e, idx) => ({
      id: makeId(idx),
      exercise: e.exercise,
      targetSets: e.targetSets,
      targetReps: e.targetReps,
      restTimerSeconds: e.restTimerSeconds,
      supersetId: e.supersetId,
    })),
  };
}
