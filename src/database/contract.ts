import {
  DualExerciseStats,
  Exercise,
  ExerciseGymScope,
  Gym,
  PreviousSetSuggestion,
  Routine,
  Workout,
  WorkoutHistorySummary,
} from '../types';
import type { HealthProviderId, HealthSyncRecord, HealthSyncStatus } from '../health/contract';
import type { Translate } from '../i18n';

export interface WorkoutDraft {
  version: 1;
  workout: Workout;
  savedAt: string;
  revision: number;
  restTimer: { endsAt: number; totalSeconds: number } | null;
}

export interface DataSnapshot {
  workouts: Workout[];
  routines: Routine[];
  exercises: Exercise[];
  drafts: WorkoutDraft[];
  settings: Record<string, string>;
  gyms: Gym[];
  exerciseGymScopes: ExerciseGymScope[];
}

export type DeleteCustomExerciseResult =
  { deleted: true } | { deleted: false; workouts: number; routines: number; drafts: number };

export interface Store {
  init(): Promise<void>;
  /**
   * Cheap monotonic counter that advances on every write attempt. Callers use
   * it to skip expensive reads when nothing has changed since their last load.
   */
  getDataRevision?(): Promise<number>;
  isReadOnly?(): boolean;
  tryAcquireLease?(): Promise<boolean>;
  onReadOnlyChange?(listener: (isReadOnly: boolean) => void): () => void;
  readSnapshot(): Promise<DataSnapshot>;
  saveDraft(draft: WorkoutDraft): Promise<void>;
  getWorkoutDrafts(): Promise<WorkoutDraft[]>;
  getWorkoutDraft(id?: string): Promise<WorkoutDraft | null>;
  finishWorkout(workout: Workout): Promise<void>;
  discardDraft(id: string): Promise<void>;
  mergeSnapshot(snapshot: DataSnapshot): Promise<void>;

  getRoutines(): Promise<Routine[]>;
  saveRoutine(
    name: string,
    folderName: string,
    exercises: {
      exerciseId: string;
      targetSets: number;
      targetReps: string;
      restTimerSeconds: number;
      supersetId?: string;
    }[],
    notes?: string,
    existingId?: string,
  ): Promise<string>;
  deleteRoutine(id: string): Promise<void>;
  duplicateRoutine(id: string): Promise<string>;
  getRoutineById(id: string): Promise<Routine | null>;

  saveCompletedWorkout(workout: Workout): Promise<void>;
  getWorkoutHistory(): Promise<WorkoutHistorySummary[]>;
  getWorkoutDetail(workoutId: string): Promise<Workout | null>;
  deleteWorkout(workoutId: string): Promise<void>;
  getHealthSyncRecord(
    workoutId: string,
    provider: HealthProviderId,
  ): Promise<HealthSyncRecord | null>;
  getHealthSyncRecords(status?: HealthSyncStatus): Promise<HealthSyncRecord[]>;
  saveHealthSyncRecord(record: HealthSyncRecord): Promise<void>;
  getGyms(): Promise<Gym[]>;
  getDefaultGym(): Promise<Gym>;
  createGym(name: string, color?: string): Promise<Gym>;
  updateGym(id: string, updates: { name?: string; color?: string }): Promise<Gym>;
  setDefaultGym(id: string): Promise<void>;
  deleteGym(
    id: string,
    replacementGymId: string,
    activeWorkoutGymId?: string | null,
  ): Promise<void>;
  getExerciseGymScopes(): Promise<ExerciseGymScope[]>;
  getExerciseGymScope(exerciseId: string): Promise<ExerciseGymScope | null>;
  saveExerciseGymScope(scope: ExerciseGymScope): Promise<void>;
  deleteExerciseGymScope(exerciseId: string): Promise<void>;
  getPreviousSetsForExercise(
    exerciseId: string,
    occurrenceIndex?: number,
    currentGymId?: string,
  ): Promise<PreviousSetSuggestion[]>;
  /**
   * Per exercise: completed workouts (not drafts) holding at least one completed set of it, and
   * the latest such workout's start time. Exercises with no such workout have no entry.
   */
  getExerciseUsage(): Promise<Record<string, { count: number; lastUsedAt: string }>>;
  getCompletedWorkoutsForExercise(exerciseId: string): Promise<Workout[]>;
  getCompletedWorkoutsForExercises(exerciseIds: string[]): Promise<Record<string, Workout[]>>;
  getExerciseStats(exerciseId: string, currentGymId?: string): Promise<DualExerciseStats>;
  reassignExerciseHistory(
    sourceExerciseId: string,
    targetExerciseId: string,
  ): Promise<{ updatedWorkouts: number; updatedSets: number }>;

  getAllExercises(): Promise<Exercise[]>;
  /** `t` adds the muscle and equipment names of the language in force to what a query matches. */
  searchExercises(
    query?: string,
    muscle?: string,
    equipment?: string,
    t?: Translate,
  ): Promise<Exercise[]>;
  getExerciseById(id: string): Promise<Exercise | null>;
  createCustomExercise(exercise: Omit<Exercise, 'id' | 'isCustom'>): Promise<Exercise>;
  updateCustomExercise(
    id: string,
    updates: {
      name?: string;
      category?: string;
      equipment?: string;
      primaryMuscles?: string[];
      secondaryMuscles?: string[];
      instructions?: string[];
      instructionUrl?: string;
      instructionUrlType?: 'website' | 'youtube';
    },
  ): Promise<Exercise>;
  /**
   * Deletes a custom exercise nothing uses, with its gym-scope row, atomically with the check.
   * Refuses (and deletes nothing) while a completed workout, a routine or a draft (paused workout)
   * references it, returning the number of distinct workouts, routines and drafts. Rejects with
   * `Only custom exercises can be deleted` for a bundled or unknown id.
   */
  deleteCustomExercise(id: string): Promise<DeleteCustomExerciseResult>;

  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
  renameFolder(oldName: string, newName: string): Promise<void>;
  deleteFolder(name: string): Promise<void>;
}
