import { Routine } from '../../types';
import { formatDate, formatNumber } from '../../utils/dates';
import { englishPlural, englishTranslate, type Translate, type TranslatePlural } from '../../i18n';
import { getSupersetMetadata } from '../../workout/supersets';

/**
 * ARCH-13: pure helpers backing the workout (routines) screen. Kept free of
 * React so folder handling and routine summaries are directly testable.
 */

/** The folder filter that shows every routine: a compared value, labelled through `workout.folderAll`. */
export const ALL_FOLDERS = 'All'; // i18n-ignore: filter value compared in code, never shown as is

/** 'All' followed by every distinct folder name, in routine order. */
export function collectRoutineFolders(routines: Routine[]): string[] {
  return [
    ALL_FOLDERS,
    ...Array.from(new Set(routines.map(r => r.folderName).filter(Boolean) as string[])),
  ];
}

/** Every distinct folder name without the 'All' entry, as the routine editor's picker takes it. */
export function existingRoutineFolders(routines: Routine[]): string[] {
  return collectRoutineFolders(routines).filter(f => f !== ALL_FOLDERS);
}

export function filterRoutinesByFolder(routines: Routine[], selectedFolder: string): Routine[] {
  return selectedFolder === ALL_FOLDERS
    ? routines
    : routines.filter(r => r.folderName === selectedFolder);
}

export interface RoutineSummary {
  hasSupersets: boolean;
  exerciseCount: number;
  setCount: number;
  preview: string;
}

export function buildRoutineSummary(routine: Routine): RoutineSummary {
  return {
    hasSupersets: getSupersetMetadata(routine.exercises).size > 0,
    exerciseCount: routine.exercises.length,
    setCount: routine.exercises.reduce((sum, re) => sum + (re.targetSets || 0), 0),
    preview: routine.exercises.map(re => re.exercise.name).join(' · '),
  };
}

/**
 * "4 exercises · 12 sets" under a routine or program card; `lighter` adds the deload note. One key per
 * exercise count holds the sentence, and the sets part is its own plural phrase.
 */
export function formatRoutineMeta(
  exerciseCount: number,
  setCount: number,
  lighter = false,
  t: Translate = englishTranslate,
  tn: TranslatePlural = englishPlural,
): string {
  const one = exerciseCount === 1;
  const key = lighter
    ? one
      ? 'routines.program.metaLighterOne'
      : 'routines.program.metaLighterOther'
    : one
      ? 'workout.routineMetaOne'
      : 'workout.routineMetaOther';
  return t(key, { exercises: exerciseCount, sets: tn('progress.setsCount', setCount) });
}

/** Long weekday label shown above the screen title. */
export function formatTodayLabel(date: Date, localeTag?: string): string {
  return formatDate(date, 'weekdayLongDate', localeTag);
}

/** '1.5h' for an hour or more, otherwise rounded minutes; the number follows `localeTag`. */
export function formatWeekDuration(
  totalSeconds: number,
  t: Translate = englishTranslate,
  localeTag?: string,
): string {
  return totalSeconds >= 3600
    ? t('workout.week.hours', { hours: formatNumber(totalSeconds / 3600, localeTag, 1) })
    : t('common.duration.minutesOnly', { minutes: Math.round(totalSeconds / 60) });
}
