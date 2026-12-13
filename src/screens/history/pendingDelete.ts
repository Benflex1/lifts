export interface PendingDelete {
  id: string | null;
}

export type PendingDeleteAction =
  { type: 'request'; id: string } | { type: 'undo' } | { type: 'expire' } | { type: 'flush' };

/**
 * A deleted workout is hidden at once and only written to the store when it is committed.
 * `commitId` is the workout whose delete must now be written, if any.
 */
export function reducePendingDelete(
  state: PendingDelete,
  action: PendingDeleteAction,
): { state: PendingDelete; commitId: string | null } {
  switch (action.type) {
    case 'request':
      return { state: { id: action.id }, commitId: state.id };
    case 'undo':
      return { state: { id: null }, commitId: null };
    case 'expire':
    case 'flush':
      return { state: { id: null }, commitId: state.id };
  }
}

export function withoutPending<T extends { id: string }>(
  items: T[],
  pendingId: string | null,
): T[] {
  if (pendingId === null) return items;
  return items.filter(item => item.id !== pendingId);
}

/** A workout hidden from the list because its delete is being written (`deleted: false`) or was. */
export interface HiddenDelete {
  id: string;
  deleted: boolean;
}

/**
 * The hidden workouts that must stay hidden given the loaded history. A workout whose delete has
 * been written is released once the loaded list no longer has it, so a stale or superseded reload
 * cannot bring the row back. Returns `hidden` itself when nothing is released.
 */
export function releaseHiddenDeletes(
  hidden: HiddenDelete[],
  loaded: { id: string }[],
): HiddenDelete[] {
  if (!hidden.some(entry => entry.deleted)) return hidden;
  const loadedIds = new Set(loaded.map(item => item.id));
  const kept = hidden.filter(entry => !entry.deleted || loadedIds.has(entry.id));
  return kept.length === hidden.length ? hidden : kept;
}
