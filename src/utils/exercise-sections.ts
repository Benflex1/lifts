import type { Exercise } from '../types';

export type ExerciseUsage = Record<string, { count: number; lastUsedAt: string }>;

export interface PickerSections {
  favourites: Exercise[];
  recent: Exercise[];
  rest: Exercise[];
}

export type PickerRow =
  | { type: 'header'; key: string; title: string }
  | { type: 'exercise'; key: string; exercise: Exercise };

const DEFAULT_RECENT_LIMIT = 8;

/**
 * Splits the exercise list into favourites, recently used and the rest. Usage entries for ids
 * missing from `exercises` are ignored; inputs are never mutated.
 */
export function buildPickerSections(
  exercises: Exercise[],
  usage: ExerciseUsage,
  favouriteIds: string[],
  recentLimit: number = DEFAULT_RECENT_LIMIT,
): PickerSections {
  const favouriteSet = new Set(favouriteIds);
  const favourites: Exercise[] = [];
  const candidates: Exercise[] = [];
  for (const exercise of exercises) {
    if (favouriteSet.has(exercise.id)) favourites.push(exercise);
    else candidates.push(exercise);
  }

  const used = candidates
    .filter(exercise => Object.hasOwn(usage, exercise.id))
    .sort((a, b) => {
      const left = usage[a.id].lastUsedAt;
      const right = usage[b.id].lastUsedAt;
      return left < right ? 1 : left > right ? -1 : 0;
    });
  const recent = used.slice(0, Math.max(0, recentLimit));
  const recentSet = new Set(recent);
  const rest = candidates.filter(exercise => !recentSet.has(exercise));
  return { favourites, recent, rest };
}

/** Flattens sections into list rows. Empty sections get no header; a lone `rest` gets none. */
export function toPickerRows(
  sections: PickerSections,
  titles: { favourites: string; recent: string; rest: string },
): PickerRow[] {
  const rows: PickerRow[] = [];
  const onlyRest = sections.favourites.length === 0 && sections.recent.length === 0;
  const add = (id: 'favourites' | 'recent' | 'rest', list: Exercise[]) => {
    if (list.length === 0) return;
    if (!onlyRest) rows.push({ type: 'header', key: `header:${id}`, title: titles[id] });
    for (const exercise of list) {
      rows.push({ type: 'exercise', key: `exercise:${exercise.id}`, exercise });
    }
  };
  add('favourites', sections.favourites);
  add('recent', sections.recent);
  add('rest', sections.rest);
  return rows;
}

/**
 * Rows for the picker and the Exercises tab. Sections only apply while the search text is empty
 * (the active filters have already been applied to `exercises`); any search text keeps the plain
 * list in the order the search produced.
 */
export function buildExerciseListRows(
  exercises: Exercise[],
  usage: ExerciseUsage,
  favouriteIds: string[],
  searchText: string,
  titles: { favourites: string; recent: string; rest: string },
): PickerRow[] {
  if (searchText.trim().length > 0) {
    return exercises.map(exercise => ({
      type: 'exercise',
      key: `exercise:${exercise.id}`,
      exercise,
    }));
  }
  return toPickerRows(buildPickerSections(exercises, usage, favouriteIds), titles);
}
