import type { Workout } from '../types';
import type { Translate } from '../i18n';
import { formatDuration } from '../utils/calculator';
import { kgToDisplay, type WeightUnit } from '../utils/units';
import { formatTrackedSet, getTrackingType, workoutVolumeKg } from './tracking';

export interface ShareTextLabels {
  sets: string;
  warmupPrefix: string;
  footer: string;
}

const DEFAULT_LABELS: ShareTextLabels = {
  sets: 'sets',
  warmupPrefix: 'W ',
  footer: 'Logged with Lifts',
};

/**
 * Plain-text summary of a finished workout. `dateLabel` is formatted by the caller; only completed
 * sets are listed and exercises without any are left out. Volume is the app's completed-set volume.
 */
export function formatWorkoutShareText(
  workout: Workout,
  unit: WeightUnit,
  dateLabel: string,
  labels: ShareTextLabels = DEFAULT_LABELS,
): string {
  const exerciseBlocks: string[] = [];
  let setCount = 0;

  for (const exercise of workout.exercises) {
    const completed = exercise.sets.filter(set => set.isCompleted);
    if (completed.length === 0) continue;
    setCount += completed.length;
    const type = getTrackingType(exercise);
    const lines = completed.map(
      set =>
        `  ${set.type === 'warmup' ? labels.warmupPrefix : ''}${formatTrackedSet(set, type, unit)}`,
    );
    exerciseBlocks.push([exercise.exercise.name, ...lines].join('\n'));
  }

  const volume = Math.round(kgToDisplay(workoutVolumeKg(workout.exercises), unit));
  const header = [
    `${workout.name} · ${dateLabel}`,
    `${formatDuration(workout.durationSeconds)} · ${volume} ${unit} · ${setCount} ${labels.sets}`,
  ].join('\n');

  const sections = [header];
  if (exerciseBlocks.length > 0) sections.push(exerciseBlocks.join('\n'));
  sections.push(labels.footer);
  return sections.join('\n\n');
}

/** Catalog labels for the share text in the active language. */
export function shareLabels(t: Translate): ShareTextLabels {
  return {
    sets: t('share.sets'),
    warmupPrefix: t('share.warmupPrefix'),
    footer: t('share.footer'),
  };
}

/** The dialog to show after a share attempt; a completed share sheet needs none. */
export function shareNotice(
  result: 'shared' | 'copied' | 'unavailable',
  t: Translate,
): { title: string; message: string } | null {
  switch (result) {
    case 'copied':
      return { title: t('share.action'), message: t('share.copied') };
    case 'unavailable':
      return { title: 'Error', message: t('share.unavailable') };
    default:
      return null;
  }
}
