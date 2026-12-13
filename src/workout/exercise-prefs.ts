// Helpers for settings that hold a per-exercise (or per-item) map as JSON.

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
