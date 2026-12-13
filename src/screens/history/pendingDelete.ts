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
