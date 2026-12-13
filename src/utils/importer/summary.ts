import { englishTranslate, type MessageKey, type Translate } from '../../i18n';

/** One sentence per singular/plural pair, so a sentence that counts workouts and sets stays whole. */
function importCompleteKey(workouts: number, sets: number): MessageKey {
  if (workouts === 1) {
    return sets === 1 ? 'data.import.complete.oneOne' : 'data.import.complete.oneMany';
  }
  return sets === 1 ? 'data.import.complete.manyOne' : 'data.import.complete.manyMany';
}

/** "Successfully imported 12 workouts and 340 sets from Hevy." */
export function importCompleteText(
  workouts: number,
  sets: number,
  format: string,
  t: Translate = englishTranslate,
): string {
  return t(importCompleteKey(workouts, sets), { workouts, sets, format });
}
