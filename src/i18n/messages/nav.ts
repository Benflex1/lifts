export const en = {
  'nav.workout': 'Workout',
  'nav.history': 'History',
  'nav.exercises': 'Exercises',
  'nav.progress': 'Progress',
} as const;

export const de: Record<keyof typeof en, string> = {
  'nav.workout': 'Training',
  'nav.history': 'Verlauf',
  'nav.exercises': 'Übungen',
  'nav.progress': 'Fortschritt',
};
