import { Exercise } from '../types';

/**
 * Stored identifiers of the exercise filters and the custom-exercise options, and the alias
 * normalization onto them (ARCH-05). These values are saved and compared, so they stay English;
 * `exercise-options.ts` turns them into labels for the person.
 */
/** The "no filter" entry of the muscle and equipment filters. */
export const ALL_FILTER = 'All';

export const MUSCLE_GROUPS = [
  ALL_FILTER,
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quadriceps',
  'Hamstrings',
  'Glutes',
  'Abdominals',
  'Calves',
];

export const EQUIPMENT_LIST = [ALL_FILTER, 'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Body Only'];

export const CUSTOM_MUSCLE_OPTIONS = MUSCLE_GROUPS.filter(m => m !== ALL_FILTER);

export const DEFAULT_CUSTOM_MUSCLE = 'Chest';
export const DEFAULT_CUSTOM_EQUIPMENT = 'Barbell';

export const CUSTOM_EQUIPMENT_OPTIONS = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight'];

const MUSCLE_ALIAS_MAP: Record<string, string> = {
  lats: 'Back',
  lat: 'Back',
  traps: 'Back',
  trap: 'Back',
  rhomboids: 'Back',
  lower_back: 'Back',
  'lower back': 'Back',
  quads: 'Quadriceps',
  quad: 'Quadriceps',
  quadriceps: 'Quadriceps',
  hamstrings: 'Hamstrings',
  hamstring: 'Hamstrings',
  glutes: 'Glutes',
  glute: 'Glutes',
  abs: 'Abdominals',
  core: 'Abdominals',
  abdominals: 'Abdominals',
  calves: 'Calves',
  calf: 'Calves',
  chest: 'Chest',
  pectorals: 'Chest',
  shoulders: 'Shoulders',
  delts: 'Shoulders',
  deltoids: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
};

const EQUIPMENT_ALIAS_MAP: Record<string, string> = {
  barbell: 'Barbell',
  bb: 'Barbell',
  dumbbell: 'Dumbbell',
  db: 'Dumbbell',
  machine: 'Machine',
  'smith machine': 'Machine',
  cable: 'Cable',
  bodyweight: 'Bodyweight',
  'body weight': 'Bodyweight',
  'body only': 'Bodyweight',
  body: 'Bodyweight',
  kettlebell: 'Dumbbell',
  bands: 'Cable',
  band: 'Cable',
};

/** Maps a stored primary muscle onto one of the custom-exercise pill options. */
export function resolveCustomMuscle(raw: string): string {
  const normalized = raw.toLowerCase().trim();
  return (
    CUSTOM_MUSCLE_OPTIONS.find(m => m.toLowerCase() === normalized) ||
    MUSCLE_ALIAS_MAP[normalized] ||
    DEFAULT_CUSTOM_MUSCLE
  );
}

/** Maps a stored equipment value onto one of the custom-exercise pill options. */
export function resolveCustomEquipment(raw: string): string {
  const normalized = raw.toLowerCase().trim();
  return (
    CUSTOM_EQUIPMENT_OPTIONS.find(eq => eq.toLowerCase() === normalized) ||
    EQUIPMENT_ALIAS_MAP[normalized] ||
    (['kettlebell', 'db'].some(k => normalized.includes(k))
      ? 'Dumbbell'
      : normalized.includes('body')
        ? 'Bodyweight'
        : normalized.includes('cable') || normalized.includes('band')
          ? 'Cable'
          : normalized.includes('smith') || normalized.includes('machine')
            ? 'Machine'
            : DEFAULT_CUSTOM_EQUIPMENT)
  );
}

/** Prefills the custom-exercise form from an existing exercise. */
export function customExerciseDefaults(exercise: Exercise | null): {
  name: string;
  muscle: string;
  equipment: string;
} {
  if (!exercise) {
    return { name: '', muscle: DEFAULT_CUSTOM_MUSCLE, equipment: DEFAULT_CUSTOM_EQUIPMENT };
  }
  return {
    name: exercise.name,
    muscle: resolveCustomMuscle(exercise.primaryMuscles?.[0] || ''),
    equipment: resolveCustomEquipment(exercise.equipment || ''),
  };
}
