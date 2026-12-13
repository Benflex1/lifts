import { Exercise } from '../types';
import { englishTranslate, type Translate } from '../i18n';
import { ExerciseVisualDescriptor, getExerciseVisual } from './exercise-media';
import { ExerciseInstructionLink, getExerciseInstructionLink } from './exercise-links';

export interface ExerciseRowViewModel {
  visual: ExerciseVisualDescriptor;
  visualAccessibilityLabel: string;
}

export interface ExerciseFormGuideViewModel {
  link: ExerciseInstructionLink;
  label: string;
}

export function getExerciseRowViewModel(
  exercise: Exercise,
  t: Translate = englishTranslate,
): ExerciseRowViewModel {
  const visual = getExerciseVisual(exercise, t);
  return {
    visual,
    visualAccessibilityLabel: visual.alt,
  };
}

export function getExerciseFormGuideViewModel(
  exercise: Exercise,
  t: Translate = englishTranslate,
): ExerciseFormGuideViewModel {
  const link = getExerciseInstructionLink(exercise, t);
  return {
    link,
    label: link.label,
  };
}

/** Screen-reader label of an exercise row; `favouriteWord` is the translated suffix. */
export function getExerciseRowLabel(
  name: string,
  favourite: boolean,
  favouriteWord: string = 'favourite',
): string {
  return favourite ? `${name}, ${favouriteWord}` : name;
}
