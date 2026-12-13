// Helpers for settings that hold a per-exercise (or per-item) map as JSON.
import type { MessageKey } from '../i18n/catalog';
import { translate } from '../i18n/translate';
import type { Translate } from '../i18n/I18nContext';
import type { WeightUnit } from '../utils/units';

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

const englishTranslate: Translate = (key, params) => translate('en', key, params);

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
