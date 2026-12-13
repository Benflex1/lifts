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
