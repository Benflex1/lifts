// Helpers for settings that hold a per-exercise (or per-item) map as JSON.
import type { MessageKey } from '../i18n/catalog';
import { translate } from '../i18n/translate';
import type { Translate } from '../i18n/I18nContext';
import { formatWeight, kgToDisplay, type WeightUnit } from '../utils/units';
import type { ExerciseStats, TrackingType } from '../types';
import type { ProgressionMetric } from './analytics';
import { countsLoad } from './tracking';

const englishTranslate: Translate = (key, params) => translate('en', key, params);

export function parseRecord<T>(
  raw: string | null | undefined,
  isValid: (value: unknown) => value is T,
): Record<string, T> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const result: Record<string, T> = {};
  for (const [key, value] of Object.entries(parsed)) {
    // An own `__proto__` key would replace the result's prototype instead of adding an entry.
    if (key === '__proto__') continue;
    if (isValid(value)) result[key] = value;
  }
  return result;
}

export function serializeRecord<T>(record: Record<string, T>): string {
  const sorted: Record<string, T> = {};
  for (const key of Object.keys(record).sort()) sorted[key] = record[key];
  return JSON.stringify(sorted);
}

const isAny = (_value: unknown): _value is unknown => true;

/** Restore merge for opaque maps: entries already on this device win. */
export function mergeRecordsKeepingExisting(
  existing: string | undefined,
  incoming: string,
): string {
  return serializeRecord({ ...parseRecord(incoming, isAny), ...parseRecord(existing, isAny) });
}

export const EXERCISE_STICKY_NOTES_KEY = 'exercise_sticky_notes';
export const MAX_STICKY_NOTE_LENGTH = 500;

/** Pinned note text per library exercise id. */
export type StickyNotes = Record<string, string>;

const isString = (value: unknown): value is string => typeof value === 'string';

export function parseStickyNotes(raw: string | null | undefined): StickyNotes {
  return parseRecord(raw, isString);
}

/** Sets or clears one exercise's pinned note: trimmed, cut at the maximum, removed when empty. */
export function withStickyNote(notes: StickyNotes, exerciseId: string, text: string): StickyNotes {
  const { [exerciseId]: _previous, ...others } = notes;
  const trimmed = text.trim().slice(0, MAX_STICKY_NOTE_LENGTH);
  return trimmed ? { ...others, [exerciseId]: trimmed } : others;
}

export const FAVORITE_EXERCISES_KEY = 'favorite_exercises';

/** Starred exercise ids: strings only, duplicates removed, order kept. Never throws. */
export function parseFavourites(raw: string | null | undefined): string[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return [...new Set(parsed.filter(isString))];
}

/** Adds the id at the end, or removes it when it is already a favourite. */
export function toggleFavourite(ids: string[], exerciseId: string): string[] {
  return ids.includes(exerciseId) ? ids.filter(id => id !== exerciseId) : [...ids, exerciseId];
}

/** Restore merge: ids already on this device keep their order, then the new ones follow. */
export function mergeFavourites(existing: string | undefined, incoming: string): string {
  return JSON.stringify([...new Set([...parseFavourites(existing), ...parseFavourites(incoming)])]);
}

export const EXERCISE_UNITS_KEY = 'exercise_units';

/** Weight unit override per library exercise id. Exercises without an entry follow the app unit. */
export type ExerciseUnits = Record<string, WeightUnit>;

const isWeightUnit = (value: unknown): value is WeightUnit => value === 'kg' || value === 'lb';

/** Keeps only valid `kg` / `lb` entries. Never throws. */
export function parseExerciseUnits(raw: string | null | undefined): ExerciseUnits {
  return parseRecord(raw, isWeightUnit);
}

/** The unit one exercise is logged in: its own override, else the app unit. */
export function unitForExercise(
  exerciseId: string,
  units: ExerciseUnits,
  appUnit: WeightUnit,
): WeightUnit {
  return Object.hasOwn(units, exerciseId) ? units[exerciseId] : appUnit;
}

/** Sets one exercise's unit, or removes the entry when `unit` is null (follow the app unit). */
export function withExerciseUnit(
  units: ExerciseUnits,
  exerciseId: string,
  unit: WeightUnit | null,
): ExerciseUnits {
  const { [exerciseId]: _previous, ...others } = units;
  return unit ? { ...others, [exerciseId]: unit } : others;
}

export interface WeightUnitChoice {
  /** The override to save: a unit, or null to follow the app unit again. */
  value: WeightUnit | null;
  selected: boolean;
}

/** The three choices of the per-exercise unit sheet, with the stored override marked. */
export function weightUnitChoices(units: ExerciseUnits, exerciseId: string): WeightUnitChoice[] {
  const current = Object.hasOwn(units, exerciseId) ? units[exerciseId] : null;
  return ([null, 'kg', 'lb'] as const).map(value => ({ value, selected: value === current }));
}

export const EXERCISE_GOALS_KEY = 'exercise_goals';

/** A target for one exercise, stored in kg. `weight` is the top set, `1rm` the estimated 1RM. */
export interface ExerciseGoal {
  targetKg: number;
  metric: 'weight' | '1rm';
  /** ISO time the goal was set. Written on save; backups from other builds may lack it. */
  createdAt?: string;
}

const isExerciseGoal = (value: unknown): value is ExerciseGoal => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const goal = value as Record<string, unknown>;
  return (
    typeof goal.targetKg === 'number' &&
    Number.isFinite(goal.targetKg) &&
    goal.targetKg > 0 &&
    (goal.metric === 'weight' || goal.metric === '1rm')
  );
};

/** Keeps goals with a positive finite target and a known metric; a non-string date is dropped. */
export function parseExerciseGoals(raw: string | null | undefined): Record<string, ExerciseGoal> {
  const goals = parseRecord(raw, isExerciseGoal);
  const result: Record<string, ExerciseGoal> = {};
  for (const [id, { targetKg, metric, createdAt }] of Object.entries(goals)) {
    result[id] =
      typeof createdAt === 'string' ? { targetKg, metric, createdAt } : { targetKg, metric };
  }
  return result;
}

/** One exercise's goal, if it has one. */
export function goalForExercise(
  goals: Record<string, ExerciseGoal>,
  exerciseId: string,
): ExerciseGoal | undefined {
  return Object.hasOwn(goals, exerciseId) ? goals[exerciseId] : undefined;
}

/** Sets one exercise's goal, or removes it when `goal` is null. */
export function withExerciseGoal(
  goals: Record<string, ExerciseGoal>,
  exerciseId: string,
  goal: ExerciseGoal | null,
): Record<string, ExerciseGoal> {
  const { [exerciseId]: _previous, ...others } = goals;
  return goal ? { ...others, [exerciseId]: goal } : others;
}

export interface GoalProgress {
  currentKg: number;
  /** 0 to 1. */
  fraction: number;
  reached: boolean;
}

/** How close the exercise's best is to its goal. A missing, zero or non-finite best counts as 0. */
export function goalProgress(
  goal: ExerciseGoal,
  stats: Pick<ExerciseStats, 'maxWeightKg' | 'estimated1RM'> | undefined,
): GoalProgress {
  const stat = stats ? (goal.metric === '1rm' ? stats.estimated1RM : stats.maxWeightKg) : 0;
  const currentKg = Number.isFinite(stat) && stat > 0 ? stat : 0;
  const fraction = Math.min(1, currentKg / goal.targetKg);
  return { currentKg, fraction, reached: currentKg >= goal.targetKg };
}

export interface GoalDisplay {
  /** Goals are weights, so they exist only for tracking types whose sets carry load. */
  applies: boolean;
  currentKg: number;
  /** 0 to 100, floored: 100 only once the goal is reached. */
  percent: number;
  reached: boolean;
}

/** What the goal row of an exercise shows. Without a goal the progress is empty. */
export function goalDisplay(
  trackingType: TrackingType,
  goal: ExerciseGoal | undefined,
  stats: Pick<ExerciseStats, 'maxWeightKg' | 'estimated1RM'> | undefined,
): GoalDisplay {
  const applies = countsLoad(trackingType);
  if (!goal) return { applies, currentKg: 0, percent: 0, reached: false };
  const { currentKg, fraction, reached } = goalProgress(goal, stats);
  // The small epsilon keeps 0.29 * 100 from flooring to 28.
  const percent = reached ? 100 : Math.min(99, Math.floor(fraction * 100 + 1e-9));
  return { applies, currentKg, percent, reached };
}

export interface GoalTexts {
  row: string;
  rowA11y: string;
  progress: string;
  progressA11y: string;
}

/** The goal row's text and screen-reader labels, naming the target and the metric. */
export function goalTexts(
  goal: ExerciseGoal | undefined,
  display: GoalDisplay,
  unit: WeightUnit,
  t: Translate = englishTranslate,
): GoalTexts {
  if (!goal)
    return { row: t('goal.set'), rowA11y: t('goal.rowA11y'), progress: '', progressA11y: '' };
  const target = formatWeight(goal.targetKg, unit);
  const current = formatWeight(display.currentKg, unit);
  const metric = t(goal.metric === '1rm' ? 'goal.metric1rm' : 'goal.metricWeight');
  const percent = display.percent;
  return {
    row: t('goal.rowValue', { target, metric }),
    rowA11y: t('goal.rowA11yValue', { target, metric }),
    progress: t('goal.progress', { current, target, percent }),
    progressA11y: t('goal.progressA11y', { current, target, percent, metric }),
  };
}

/** Widens a chart's value range so the goal line is inside it; never narrows it. */
export function extendDomainForGoal(
  domain: [number, number],
  goalValue: number | undefined,
): [number, number] {
  if (goalValue === undefined || !Number.isFinite(goalValue)) return domain;
  return [Math.min(domain[0], goalValue), Math.max(domain[1], goalValue)];
}

/** Whether a chart showing `chartMetric` should draw the goal line for a goal of `goalMetric`. */
export function goalLineVisible(
  goalMetric: ExerciseGoal['metric'] | undefined,
  chartMetric: ProgressionMetric,
): boolean {
  return (
    (goalMetric === 'weight' && chartMetric === 'max_weight') ||
    (goalMetric === '1rm' && chartMetric === 'e1rm')
  );
}

/** The goal as a chart value in the chart's unit, or undefined when the chart shows another metric. */
export function goalValueForChart(
  goal: ExerciseGoal | undefined,
  chartMetric: ProgressionMetric,
  unit: WeightUnit,
): number | undefined {
  return goal && goalLineVisible(goal.metric, chartMetric)
    ? kgToDisplay(goal.targetKg, unit)
    : undefined;
}

/** The record without one exercise's entry; the same object when it has none. */
export function withoutExercise<T>(
  record: Record<string, T>,
  exerciseId: string,
): Record<string, T> {
  if (!Object.hasOwn(record, exerciseId)) return record;
  const { [exerciseId]: _removed, ...others } = record;
  return others;
}

export interface ExerciseUseCounts {
  workouts: number;
  routines: number;
  drafts: number;
}

/**
 * Says what still uses an exercise, e.g. `Used in 3 workouts, 1 routine and 2 paused workouts.`
 * Kinds with a zero count are left out. Pass the UI translator for other languages.
 */
export function describeExerciseInUse(
  counts: ExerciseUseCounts,
  t: Translate = englishTranslate,
): string {
  const part = (count: number, one: MessageKey, other: MessageKey): string[] =>
    count > 0 ? [t(count === 1 ? one : other, { count })] : [];
  const parts = [
    ...part(counts.workouts, 'exercises.inUseWorkoutsOne', 'exercises.inUseWorkoutsOther'),
    ...part(counts.routines, 'exercises.inUseRoutinesOne', 'exercises.inUseRoutinesOther'),
    ...part(counts.drafts, 'exercises.inUseDraftsOne', 'exercises.inUseDraftsOther'),
  ];
  const joined =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} ${t('exercises.inUseAnd')} ${parts[parts.length - 1]}`
      : parts.join('');
  return t('exercises.inUseSentence', { parts: joined });
}
