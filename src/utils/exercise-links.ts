import { Exercise } from '../types';
import { getDefaultExercises } from '../database/seedData';
import { getMuscleWikiGuideUrl } from '../database/exercise-guides';
import { Linking } from 'react-native';
import { englishTranslate, type Translate } from '../i18n';

export interface ExerciseInstructionLink {
  url: string;
  type: 'website' | 'youtube';
  label: string;
  isFallback: boolean;
}

const isYouTubeUrl = (url: URL): boolean => {
  const hostname = url.hostname.toLowerCase();
  return hostname === 'youtu.be' || hostname === 'youtube.com' || hostname.endsWith('.youtube.com');
};

let bundledExerciseIdCache: Set<string> | null = null;

// Built lazily so importing this module never parses the bundled catalog (PERF-06).
function getBundledExerciseIds(): Set<string> {
  if (!bundledExerciseIdCache) {
    bundledExerciseIdCache = new Set(getDefaultExercises().map(exercise => exercise.id));
  }
  return bundledExerciseIdCache;
}

const isGitHubHost = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase().replace(/\.+$/, '');
  return normalized === 'github.com' || normalized.endsWith('.github.com');
};

const isValidCuratedLink = (url: unknown, type: unknown): url is string => {
  if (typeof url !== 'string' || !url || url.trim() !== url) return false;
  if (type !== 'website' && type !== 'youtube') return false;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (!parsed.hostname || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:'))
    return false;
  if (isGitHubHost(parsed.hostname)) return false;
  return (type === 'youtube') === isYouTubeUrl(parsed);
};

export function getExerciseInstructionLink(
  exercise: Exercise,
  t: Translate = englishTranslate,
): ExerciseInstructionLink {
  const type = exercise.instructionUrlType;
  if (
    isValidCuratedLink(exercise.instructionUrl, type) &&
    (type === 'website' || type === 'youtube')
  ) {
    return {
      url: exercise.instructionUrl,
      type,
      label: t(type === 'youtube' ? 'exercises.linkWatchVideo' : 'exercises.linkOpenGuide'),
      isFallback: false,
    };
  }

  if (exercise.isCustom !== true && getBundledExerciseIds().has(exercise.id)) {
    const muscleWikiGuideUrl = getMuscleWikiGuideUrl(exercise.id);
    if (muscleWikiGuideUrl) {
      return {
        url: muscleWikiGuideUrl,
        type: 'website',
        label: t('exercises.linkOpenGuide'),
        isFallback: true,
      };
    }
  }

  const query = exercise.name + ' exercise form'; // i18n-ignore: English search query for the video site, not shown
  return {
    url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query),
    type: 'youtube',
    label: t('exercises.linkFindVideos'),
    isFallback: true,
  };
}

export async function openExerciseInstructionLink(link: ExerciseInstructionLink): Promise<void> {
  await Linking.openURL(link.url);
}
