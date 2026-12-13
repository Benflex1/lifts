import { ActiveExercise, Gym, Workout, WorkoutHistorySummary, WorkoutSet } from '../../types';
import { SetPRResult, formatPRDescription } from '../../workout/pr';
import { resolveHistoricalTargetReps } from '../../workout/sets';
import { withPreviousTracked } from '../../workout/tracking';
import { WeightUnit } from '../../utils/units';
import { toDateKey } from '../../workout/body-weight';
import type { MessageKey } from '../../i18n/catalog';
import { formatDate } from '../../utils/dates';
import { translate } from '../../i18n/translate';
import type { Translate } from '../../i18n';

const englishTranslate: Translate = (key, params) => translate('en', key, params);

/**
 * ARCH-12: pure helpers backing the history screen. Kept free of React so the
 * derived values, repeat drafts, and notification payloads are directly testable.
 */

/** Short weekday/date label for a workout start time, falling back to the raw value. */
export function formatHistoryDate(isoString: string, localeTag?: string): string {
  return formatDate(isoString, 'weekdayShortDate', localeTag);
}

export function filterHistoryByGym(
  history: WorkoutHistorySummary[],
  selectedGymId: string | null,
): WorkoutHistorySummary[] {
  return selectedGymId ? history.filter(item => item.gymId === selectedGymId) : history;
}

/** Lower-cases and strips diacritics so "Über" matches "uber". */
function normalizeHistoryText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export interface HistoryFilter {
  gymId: string | null;
  query: string;
  /** Local day (`YYYY-MM-DD`) of `startTime`; null or omitted applies no date filter. */
  dateKey?: string | null;
}

/**
 * Gym filter plus text search. Every whitespace-separated query token must appear in the
 * workout name, exercise names or notes. A blank query applies the gym filter only.
 */
export function filterHistory(
  history: WorkoutHistorySummary[],
  filter: HistoryFilter,
): WorkoutHistorySummary[] {
  const byGym = filterHistoryByGym(history, filter.gymId);
  const byDate = filter.dateKey
    ? byGym.filter(item => toDateKey(new Date(item.startTime)) === filter.dateKey)
    : byGym;
  const tokens = normalizeHistoryText(filter.query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return byDate;
  return byDate.filter(item => {
    const haystack = normalizeHistoryText(
      [item.name, ...item.exerciseNames, item.notes ?? ''].join('\n'),
    );
    return tokens.every(token => haystack.includes(token));
  });
}

export type HistoryEmptyMessage = 'search' | 'date' | 'gym' | 'none';

/** Which empty-state title applies: a text query wins over the date, which wins over the gym filter. */
export function resolveHistoryEmptyMessage(filter: HistoryFilter): HistoryEmptyMessage {
  if (filter.query.trim()) return 'search';
  if (filter.dateKey) return 'date';
  return filter.gymId ? 'gym' : 'none';
}

const HISTORY_EMPTY_COPY: Record<
  HistoryEmptyMessage,
  { titleKey: MessageKey; showSubtitle: boolean }
> = {
  search: { titleKey: 'history.emptySearch', showSubtitle: false },
  date: { titleKey: 'history.emptyDate', showSubtitle: false },
  gym: { titleKey: 'history.emptyGym', showSubtitle: false },
  none: { titleKey: 'history.emptyNone', showSubtitle: true },
};

/** Empty-state title key, and whether the "finished workouts show up here" subtitle applies. */
export function historyEmptyCopy(message: HistoryEmptyMessage): {
  titleKey: MessageKey;
  showSubtitle: boolean;
} {
  return HISTORY_EMPTY_COPY[message];
}

export function computeHistoryTotals(history: WorkoutHistorySummary[]): {
  totalWorkouts: number;
  totalVolumeKg: number;
} {
  return {
    totalWorkouts: history.length,
    totalVolumeKg: history.reduce((sum, w) => sum + w.totalVolumeKg, 0),
  };
}

/**
 * Builds the repeat-workout draft from a history detail: fresh IDs everywhere,
 * previous-performance ghosts carried over from the source gym, and target reps
 * resolved from the historical entries.
 */
export function buildRepeatExercises(
  detail: Workout,
  sourceGym: Gym | null | undefined,
  randomUUID: () => string,
): ActiveExercise[] {
  const newWorkoutPrefix = `wo-again-${randomUUID().slice(0, 8)}`;
  return detail.exercises.map((ex, exIdx) => {
    const activeExId = `ae-${newWorkoutPrefix}-${ex.exerciseId}-occ${exIdx}-${randomUUID().slice(0, 6)}`;
    return {
      id: activeExId,
      exerciseId: ex.exerciseId,
      exercise: ex.exercise,
      notes: '',
      targetReps: resolveHistoricalTargetReps(ex.targetReps, ex.sets[0]?.targetReps),
      restTimerSeconds: ex.restTimerSeconds ?? 90,
      supersetId: ex.supersetId,
      ...(ex.trackingType ? { trackingType: ex.trackingType } : {}),
      sets: ex.sets.map((s, sIdx) =>
        withPreviousTracked<WorkoutSet>(
          {
            id: `set-${activeExId}-${sIdx + 1}-${randomUUID().slice(0, 6)}`,
            setNumber: sIdx + 1,
            type: s.type || 'normal',
            weightKg: s.weightKg,
            reps: s.reps,
            targetReps: resolveHistoricalTargetReps(ex.targetReps, s.targetReps),
            rpe: s.rpe,
            isCompleted: false,
            previousWeightKg: s.weightKg,
            previousReps: s.reps,
            previousGymId: sourceGym?.id,
            previousGymName: sourceGym?.name,
            ...(s.durationSeconds !== undefined ? { durationSeconds: s.durationSeconds } : {}),
            ...(s.distanceM !== undefined ? { distanceM: s.distanceM } : {}),
          },
          s.isCompleted ? s : { ...s, type: undefined, rpe: undefined },
        ),
      ),
    };
  });
}

/** Title and body shown when a PR badge is tapped in the expanded history card. */
export function buildPRDetailsNotification(
  exerciseName: string,
  setNumber: number,
  setPR: SetPRResult,
  unit: WeightUnit,
  t: Translate = englishTranslate,
): { title: string; message: string } {
  const desc = setPR.achievements.map(a => `• ${formatPRDescription(a, unit)}`).join('\n');
  const title =
    setPR.primary?.rank === 1
      ? setPR.primary?.isTie
        ? t('history.pr.tied')
        : t('history.pr.record')
      : setPR.primary?.rank === 2
        ? t('history.pr.silver')
        : t('history.pr.bronze');
  return {
    title,
    message: t('history.pr.message', { exercise: exerciseName, number: setNumber, details: desc }),
  };
}
