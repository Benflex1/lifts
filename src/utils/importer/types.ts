import { DataSnapshot } from '../../database/contract';
import { Exercise, SetType } from '../../types';

export type DetectedTrackerFormat = 'hevy' | 'strong' | 'lyfta' | 'fitnotes' | 'generic';

export interface ParsedSet {
  setNumber: number;
  type: SetType;
  weightKg: number;
  reps: number;
  durationSeconds?: number;
  distanceM?: number;
  rpe?: number;
  isCompleted: boolean;
  notes?: string;
}

export interface ParsedExerciseGroup {
  rawName: string;
  matchedExercise: Exercise;
  notes?: string;
  sets: ParsedSet[];
}

export interface ParsedWorkoutSession {
  name: string;
  startTime: string; // ISO 8601
  /** The start time earlier versions stored for the same text, when it differs; only for duplicate detection. */
  legacyStartTime?: string;
  endTime?: string; // ISO 8601
  durationSeconds: number;
  notes?: string;
  /** The gym named in the file's Gym column (Lifts' own export), when it has one. */
  gymName?: string;
  exerciseGroups: ParsedExerciseGroup[];
}

export interface ExerciseAssignmentItem {
  rawName: string;
  workoutCount: number;
  setCount: number;
  assignedExercise: Exercise;
  isCustom: boolean;
  isAutoMatched: boolean;
  confidence: 'exact' | 'alias' | 'fuzzy' | 'custom' | 'manual';
}

export interface CsvImportOptions {
  /** The gym for workouts whose row names no gym. A named gym wins over it. */
  targetGymId: string;
  skipExistingWorkouts?: boolean;
  defaultUnit?: 'kg' | 'lb';
  exerciseOverrides?: Record<string, Exercise>;
}

export interface CsvImportPreview {
  detectedFormat: DetectedTrackerFormat;
  formatLabel: string;
  totalWorkouts: number;
  totalSets: number;
  newWorkoutsCount: number;
  duplicateWorkoutsCount: number;
  matchedExercisesCount: number;
  newCustomExercisesCount: number;
  exerciseAssignments: ExerciseAssignmentItem[];
  dateRange: {
    start: string;
    end: string;
  } | null;
  sampleWorkouts: Array<{
    name: string;
    date: string;
    exerciseCount: number;
    setCount: number;
    volumeKg: number;
  }>;
  snapshotToMerge: DataSnapshot;
  /** Gyms the file names that this device does not have yet; the import adds them. */
  newGymNames: string[];
  warnings: string[];
}
