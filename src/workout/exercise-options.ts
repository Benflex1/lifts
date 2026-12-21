import { englishTranslate, type MessageKey, type Translate } from '../i18n';
import { ALL_FILTER } from './exercise-ids';

/**
 * Display labels for the exercise filters and options. The identifiers themselves (and the alias
 * normalization onto them) live in `exercise-ids.ts` and stay English because they are stored and
 * compared; only what the person reads goes through the translator.
 */
export * from './exercise-ids';

const MUSCLE_KEYS: Record<string, MessageKey> = {
  chest: 'exercises.muscle.chest',
  back: 'exercises.muscle.back',
  shoulders: 'exercises.muscle.shoulders',
  biceps: 'exercises.muscle.biceps',
  triceps: 'exercises.muscle.triceps',
  quadriceps: 'exercises.muscle.quadriceps',
  hamstrings: 'exercises.muscle.hamstrings',
  glutes: 'exercises.muscle.glutes',
  abdominals: 'exercises.muscle.abdominals',
  calves: 'exercises.muscle.calves',
  forearms: 'exercises.muscle.forearms',
  'lower back': 'exercises.muscle.lowerBack',
  'middle back': 'exercises.muscle.middleBack',
  traps: 'exercises.muscle.traps',
  lats: 'exercises.muscle.lats',
  adductors: 'exercises.muscle.adductors',
  abductors: 'exercises.muscle.abductors',
  neck: 'exercises.muscle.neck',
};

const EQUIPMENT_KEYS: Record<string, MessageKey> = {
  barbell: 'exercises.equipment.barbell',
  dumbbell: 'exercises.equipment.dumbbell',
  machine: 'exercises.equipment.machine',
  cable: 'exercises.equipment.cable',
  'body only': 'exercises.equipment.bodyOnly',
  bodyweight: 'exercises.equipment.bodyweight',
  other: 'exercises.equipment.otherGear',
  kettlebells: 'exercises.equipment.kettlebells',
  bands: 'exercises.equipment.bands',
  'medicine ball': 'exercises.equipment.medicineBall',
  'exercise ball': 'exercises.equipment.exerciseBall',
  'foam roll': 'exercises.equipment.foamRoll',
  'e-z curl bar': 'exercises.equipment.ezCurlBar',
};

function labelFor(table: Record<string, MessageKey>, id: string, t: Translate): string {
  const key = id.trim().toLowerCase();
  return Object.hasOwn(table, key) ? t(table[key]) : id;
}

/** The muscle's name for display; a stored muscle without a translation is shown as stored. */
export function muscleLabel(id: string, t: Translate = englishTranslate): string {
  return labelFor(MUSCLE_KEYS, id, t);
}

/** The equipment's name for display; unknown equipment is shown as stored. */
export function equipmentLabel(id: string, t: Translate = englishTranslate): string {
  return labelFor(EQUIPMENT_KEYS, id, t);
}

/** Label of a muscle filter chip, where the "no filter" entry reads "All Muscles". */
export function muscleFilterLabel(id: string, t: Translate = englishTranslate): string {
  return id === ALL_FILTER ? t('exercises.filterAllMuscles') : muscleLabel(id, t);
}

/** Label of an equipment filter chip, where the "no filter" entry reads "Any Equipment". */
export function equipmentFilterLabel(id: string, t: Translate = englishTranslate): string {
  return id === ALL_FILTER ? t('exercises.filterAnyEquipment') : equipmentLabel(id, t);
}
