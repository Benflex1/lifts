import { Exercise } from '../types';
import { getDefaultExercises } from '../database/seedData';
import { getFreeExerciseDbImageUrls } from '../database/exercise-source';
import { englishTranslate, type Translate } from '../i18n';

export type ExerciseVisualTemplate =
  'push' | 'pull' | 'squat' | 'hinge' | 'carry' | 'core' | 'stretch' | 'cardio' | 'general';

export type ExerciseVisualDescriptor =
  | { kind: 'open-asset'; assetKey: string; alt: string }
  | {
      kind: 'remote-image';
      imageUrl: string;
      imageUrls: readonly [string, string];
      reverseFrameOrder?: boolean;
      alt: string;
      fallbackTemplate: ExerciseVisualTemplate;
    }
  | { kind: 'generated'; template: ExerciseVisualTemplate; alt: string };

/**
 * This is intentionally an ID-keyed allowlist. A new asset needs a reviewed
 * provenance entry before it can be returned by the resolver.
 */
export const REVIEWED_EXERCISE_ASSETS: Readonly<Record<string, string>> = Object.freeze({
  Plank: 'workout-guide/plank/frame-1.svg',
});

let bundledExerciseIdCache: Set<string> | null = null;

// Built lazily so importing this module never parses the bundled catalog (PERF-06).
function getBundledExerciseIds(): Set<string> {
  if (!bundledExerciseIdCache) {
    bundledExerciseIdCache = new Set(getDefaultExercises().map(exercise => exercise.id));
  }
  return bundledExerciseIdCache;
}

// The upstream image sequence is not consistently ordered as setup then
// contraction. These reviewed IDs have the contraction image at 0.jpg.
const reversedFrameOrderExerciseIds = new Set([
  'Barbell_Bench_Press_-_Medium_Grip',
  'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'Bench_Press_-_Powerlifting',
  'Pushups',
  'Leg_Press',
  'Narrow_Stance_Leg_Press',
  'Smith_Machine_Leg_Press',
]);

const normalize = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  return value
    .toLocaleLowerCase('en-US')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
};

const includesAny = (value: string, phrases: readonly string[]): boolean => {
  const tokens = value.split(' ').filter(Boolean);

  return phrases.some(phrase => {
    const phraseTokens = phrase.split(' ').filter(Boolean);
    if (phraseTokens.length === 0 || phraseTokens.length > tokens.length) return false;

    return tokens.some((_, index) =>
      phraseTokens.every((token, offset) => tokens[index + offset] === token),
    );
  });
};

const selectTemplate = (exercise: Exercise): ExerciseVisualTemplate => {
  const name = normalize(exercise.name);
  const category = normalize(exercise.category);
  const equipment = normalize(exercise.equipment);
  const muscles = [
    ...(Array.isArray(exercise.primaryMuscles) ? exercise.primaryMuscles : []),
    ...(Array.isArray(exercise.secondaryMuscles) ? exercise.secondaryMuscles : []),
  ]
    .map(normalize)
    .join(' ');

  // These checks are ordered from the most specific movement family to the
  // broadest, so a "chest stretch" remains a stretch rather than a push.
  if (
    includesAny(category, ['stretch', 'mobility']) ||
    includesAny(name, ['stretch', 'mobility', 'yoga'])
  ) {
    return 'stretch';
  }
  if (
    includesAny(category, ['cardio', 'aerobic', 'conditioning']) ||
    includesAny(name, [
      'run',
      'running',
      'jog',
      'jogging',
      'sprint',
      'sprinting',
      'cycle',
      'cycling',
      'bike',
      'burpee',
      'jump rope',
      'jumping jack',
    ])
  ) {
    return 'cardio';
  }
  if (includesAny(name, ['farmer walk', 'suitcase carry', 'carry', 'yoke walk', 'waiter walk'])) {
    return 'carry';
  }
  if (
    includesAny(name, [
      'plank',
      'crunch',
      'sit up',
      'situp',
      'leg raise',
      'knee raise',
      'russian twist',
      'wood chop',
      'pallof',
      'ab wheel',
      'dead bug',
      'hollow',
    ]) ||
    includesAny(muscles, ['abdominals', 'abdominal', 'abs', 'core'])
  ) {
    return 'core';
  }
  if (includesAny(name, ['squat', 'lunge', 'leg press', 'step up', 'stepup'])) {
    return 'squat';
  }
  if (
    includesAny(name, [
      'deadlift',
      'romanian deadlift',
      'stiff leg',
      'straight leg',
      'good morning',
      'hip thrust',
      'glute bridge',
      'back extension',
      'hyperextension',
      'kettlebell swing',
    ]) ||
    includesAny(muscles, ['hamstrings', 'glutes', 'lower back'])
  ) {
    return 'hinge';
  }
  if (
    includesAny(name, [
      'pull up',
      'pullup',
      'chin up',
      'chinup',
      'pulldown',
      'pull down',
      'row',
      'curl',
      'face pull',
      'shrug',
      'rear delt',
      'reverse fly',
      'reverse flye',
    ]) ||
    includesAny(muscles, ['lats', 'biceps', 'middle back', 'upper back'])
  ) {
    return 'pull';
  }
  if (
    includesAny(name, [
      'push up',
      'pushup',
      'press',
      'bench',
      'chest fly',
      'pec deck',
      'dip',
      'triceps extension',
      'skull crusher',
    ]) ||
    includesAny(muscles, ['chest', 'triceps'])
  ) {
    return 'push';
  }
  if (includesAny(equipment, ['barbell', 'dumbbell', 'cable', 'machine', 'kettlebell', 'band'])) {
    return 'general';
  }
  return 'general';
};

// Deriving a descriptor scans the exercise name and muscles for keywords. Lists render the same
// exercises over and over, so results are cached by the fields that feed the derivation.
const MAX_CACHED_VISUALS = 4000;
const visualCache = new Map<string, ExerciseVisualDescriptor>();

function visualCacheKey(exercise: Exercise): string {
  return [
    exercise.id,
    exercise.name,
    exercise.isCustom === true ? 1 : 0,
    exercise.category,
    exercise.equipment,
    Array.isArray(exercise.primaryMuscles) ? exercise.primaryMuscles.join(',') : '',
    Array.isArray(exercise.secondaryMuscles) ? exercise.secondaryMuscles.join(',') : '',
  ].join('|');
}

/** Screen-reader description of an exercise's illustration. */
export function exerciseIllustrationAlt(
  exercise: Exercise,
  t: Translate = englishTranslate,
): string {
  const name = typeof exercise.name === 'string' ? exercise.name.trim() : '';
  return name ? t('exercises.illustrationAlt', { name }) : t('exercises.illustrationAltUnnamed');
}

export function getExerciseVisual(
  exercise: Exercise,
  t: Translate = englishTranslate,
): ExerciseVisualDescriptor {
  const key = visualCacheKey(exercise);
  const alt = exerciseIllustrationAlt(exercise, t);
  const cached = visualCache.get(key);
  // A cached descriptor carries its description in one language; a language switch recomputes it.
  if (cached && cached.alt === alt) return cached;
  const descriptor = computeExerciseVisual(exercise, alt);
  if (visualCache.size >= MAX_CACHED_VISUALS) visualCache.clear();
  visualCache.set(key, descriptor);
  return descriptor;
}

function computeExerciseVisual(exercise: Exercise, alt: string): ExerciseVisualDescriptor {
  const assetKey =
    exercise.isCustom !== true && typeof exercise.id === 'string'
      ? REVIEWED_EXERCISE_ASSETS[exercise.id]
      : undefined;

  if (
    exercise.isCustom !== true &&
    typeof exercise.id === 'string' &&
    getBundledExerciseIds().has(exercise.id)
  ) {
    const imageUrls = getFreeExerciseDbImageUrls(exercise.id);
    return {
      kind: 'remote-image',
      imageUrl: imageUrls[0],
      imageUrls,
      ...(reversedFrameOrderExerciseIds.has(exercise.id) ? { reverseFrameOrder: true } : {}),
      alt,
      fallbackTemplate: selectTemplate(exercise),
    };
  }

  if (assetKey) {
    return { kind: 'open-asset', assetKey, alt };
  }

  return { kind: 'generated', template: selectTemplate(exercise), alt };
}

export function resolveExerciseVisual(
  descriptor: ExerciseVisualDescriptor,
  remoteImagesEnabled: boolean,
): ExerciseVisualDescriptor {
  if (remoteImagesEnabled || descriptor.kind !== 'remote-image') return descriptor;
  return { kind: 'generated', template: descriptor.fallbackTemplate, alt: descriptor.alt };
}
